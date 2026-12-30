import { ABILITIES, CLASS_IDS } from "../engine/rules";
import type {
  DndAbility,
  DndAbilityId,
  DndAction,
  DndPlayerRolls,
  DndTurnInput,
} from "../engine/types";
import {
  expectsCharacter,
  explicitlyAsksToRestart,
  isAMove,
  settleTalk,
  type ParseContext,
  type ParsedReply,
} from "./reply-types";

/**
 * A conservative keyword reader — the fallback when Gemini is unavailable
 * (no key, an outage) and the parser behind `preview --offline`. It only acts
 * on words it's sure of; anything else comes back "unclear" rather than
 * guessed, so a bad read costs a day, never a wrong move.
 */

const ACTION_WORDS: [DndAction, RegExp][] = [
  // Engine priority order: sneak > flee > dodge > attack.
  ["sneak", /\b(sneak|sneaking|stealth(il)?y?|creep|tiptoe|slip past)\b/i],
  ["flee", /\b(flee|run away|run for it|retreat|escape)\b/i],
  ["dodge", /\b(dodge|defend|parry|take cover)\b/i],
  ["attack", /\b(attack|hit|strike|swing|fight|kill|stab|slash|shoot|smash|chop)\b/i],
];

const ROLL_WORDS: [keyof DndPlayerRolls, string][] = [
  ["toHit", "to[ -]?hit"],
  ["damage", "damage|dmg"],
  ["stealth", "stealth"],
  ["perception", "perception"],
  ["initiative", "initiative|init"],
  ["heal", "heal(?:ing)?"],
  ["social", "persuasion|intimidation|deception|charisma"],
];

const ABILITY_WORDS: Record<DndAbility, string> = {
  strength: "str(?:ength)?",
  dexterity: "dex(?:terity)?",
  constitution: "con(?:stitution)?",
  intelligence: "int(?:elligence)?",
  wisdom: "wis(?:dom)?",
  charisma: "cha(?:risma)?",
};

/** Interacting with something in the room ("check the glint of metal",
 *  "grab the key") is what the engine calls searching it. */
const SEARCH_RE =
  /\b(search|look around|look at|loot|inspect|investigate|examine|check|grab|pick up|pocket|rummage|dig|take(?!\s+cover))\b/i;

const PLAIN_SEARCH_RE = /\b(search|look around|loot|rummage)\b/i;
const REST_RE = /\b(rest|sleep|nap|breather|catch my breath)\b/i;
const TRAVEL_RE = /\b(back|return|go to|head to|walk to|travel|visit)\b/i;
const EQUIP_RE = /\b(equip|wear|wield|put on|switch to|swap)\b/i;
const TALK_RE = /\b(talk|speak|chat|ask|tell|greet|say|buy)\b/i;

const ABILITY_RE: [DndAbilityId, RegExp][] = [
  ["second_wind", /\bsecond wind\b/i],
  ["action_surge", /\b(action )?surge\b/i],
  ["vanish", /\bvanish\b/i],
  ["rage", /\brag(e|ing)\b/i],
  ["reckless", /\breckless(ly)?\b/i],
];

/** An explored room named in the text: its title, a telling word of it, or "camp". */
function findRoom(text: string, ctx: ParseContext): string | null {
  const lower = text.toLowerCase();
  const byTitle = ctx.rooms.find((r) => lower.includes(r.title.toLowerCase().replace(/^the /, "")));
  const byWord = ctx.rooms.find((r) =>
    r.title
      .toLowerCase()
      .split(/[^a-z']+/)
      .some((w) => w.length >= 5 && new RegExp(`\\b${w}\\b`).test(lower)),
  );
  const camp = /\bcamp\b/i.test(text) ? ctx.rooms.find((r) => r.camp) : undefined;
  return (byTitle ?? byWord ?? camp)?.id ?? null;
}

/** Words that introduce the player's own dice: numbers after one of these,
 *  without a label of their own, count in order for the action they took. */
const ROLLED_RE = /\b(rolled|rolls?|got|scored|totals?|results?)\b/i;

/** Bare rolls ("attack — rolled 15 and 6"): which totals, in order, an
 *  unlabeled number fills for each action. */
const BARE_ROLL_ORDER: Record<DndAction, (keyof DndPlayerRolls)[]> = {
  attack: ["toHit", "damage"],
  sneak: ["stealth"],
  flee: [],
  dodge: [],
  none: [],
};

/** "to hit 15", "15 to hit", "to-hit: 15", "damage of 6". */
function findNumberNear(text: string, words: string): number | null {
  const after = new RegExp(`\\b(?:${words})\\b\\s*(?:of|was|is|=|:)?\\s*(-?\\d{1,2})\\b`, "i").exec(
    text,
  );
  if (after) return Number(after[1]);
  const before = new RegExp(`\\b(-?\\d{1,2})\\s+(?:${words})\\b`, "i").exec(text);
  return before ? Number(before[1]) : null;
}

function parseCharacter(text: string): ParsedReply {
  const classId = CLASS_IDS.find((c) => new RegExp(`\\b${c}\\b`, "i").test(text)) ?? null;
  const named =
    /\b(?:name(?:'s| is)?|call me|i am|i'm)\s*:?\s*([A-Z][\w'-]{1,30})/i.exec(text) ??
    /^\s*([A-Z][\w'-]{1,30})\s*,/.exec(text);
  const name = named && !CLASS_IDS.includes(named[1].toLowerCase() as never) ? named[1] : null;

  const scores: Partial<Record<DndAbility, number | null>> = {};
  for (const ability of ABILITIES) {
    const value = findNumberNear(text, ABILITY_WORDS[ability]);
    scores[ability] = value != null && value >= 1 && value <= 20 ? value : null;
  }

  const parts = [name ?? "an unnamed hero", classId ? `the ${classId}` : "class left to the dice"];
  return {
    intent: "character",
    character: { name, class: classId, scores },
    summary: `New character: ${parts.join(", ")}.`,
    source: "heuristic",
  };
}

export function heuristicParse(text: string, ctx: ParseContext): ParsedReply {
  if (expectsCharacter(ctx.status)) return parseCharacter(text);

  if (explicitlyAsksToRestart(text)) {
    return { intent: "restart", summary: "Start over with a new character.", source: "heuristic" };
  }

  let action = ACTION_WORDS.find(([, re]) => re.test(text))?.[0] ?? "none";
  const matches = (re: string) => new RegExp(re, "i").test(text);
  // Talking wins over fighting words when there's nobody to fight ("persuade
  // Skiv to fight with me"), and loses to them when there is.
  let topics =
    action === "none" || ctx.monsters.length === 0
      ? ctx.topics.filter((t) => matches(t.keywords))
      : [];
  // Something said to a person who isn't here needs their name (or "buy").
  topics = topics.filter(
    (t) => !t.room || matches(t.who.split(" ").at(-1)!) || /\bbuy\b/i.test(text),
  );
  const here = topics.filter((t) => !t.room);
  if (here.length > 0) topics = here;
  if (topics.length > 0) action = "none";
  const talk = topics.slice(0, 2).map((t) => t.key);
  const talkTo =
    talk.length === 0 && TALK_RE.test(text)
      ? (ctx.people.find((p) => matches(p.aka))?.id ?? null)
      : null;
  const rest = REST_RE.test(text);
  const abilities = ABILITY_RE.filter(
    ([id, re]) => re.test(text) && ctx.abilities.some((a) => a.id === id),
  ).map(([id]) => id);
  const equip = EQUIP_RE.test(text)
    ? (ctx.spareGear.find((g) =>
        g.name
          .toLowerCase()
          .split(/[^a-z']+/)
          .some((w) => w.length >= 4 && matches(`\\b${w}\\b`)),
      )?.id ?? null)
    : null;
  const travelTo = TRAVEL_RE.test(text) || rest ? findRoom(text, ctx) : null;
  const target = ctx.monsters.find((m) => matches(`\\b${m}\\b`)) ?? null;
  const exit = ctx.exits.find((dir) => new RegExp(`\\b${dir}\\b`, "i").test(text)) ?? null;
  const drinkPotion = (topics.length > 0 ? /\b(drink|quaff)\b/i : /\b(potion|drink|quaff)\b/i).test(
    text,
  );
  const search = (topics.length > 0 || talkTo || equip ? PLAIN_SEARCH_RE : SEARCH_RE).test(text);

  const rolls: DndPlayerRolls = {};
  let unlabeled = text;
  for (const [key, words] of ROLL_WORDS) {
    const value = findNumberNear(unlabeled, words);
    if (value == null) continue;
    rolls[key] = value;
    unlabeled = unlabeled.replace(
      new RegExp(
        `\\b(?:${words})\\b\\s*(?:of|was|is|=|:)?\\s*-?\\d{1,2}\\b|\\b-?\\d{1,2}\\s+(?:${words})\\b`,
        "i",
      ),
      " ",
    );
  }
  // Numbers after "rolled"/"got" with no label of their own fill the
  // action's rolls in order: "attack, rolled 15 and 6" → to hit 15, damage 6.
  const rolledAt = unlabeled.search(ROLLED_RE);
  if (rolledAt >= 0) {
    const order = [
      ...BARE_ROLL_ORDER[action],
      ...(talk.length > 0 ? (["social"] as const) : []),
      ...(search ? (["perception"] as const) : []),
      ...(drinkPotion ? (["heal"] as const) : []),
    ].filter((key) => rolls[key] == null);
    const bare = [...unlabeled.slice(rolledAt).matchAll(/(?<![\w-])(\d{1,2})(?![\w])/g)].map((m) =>
      Number(m[1]),
    );
    order.forEach((key, i) => {
      if (bare[i] != null) rolls[key] = bare[i];
    });
  }

  const move: DndTurnInput = {
    action,
    exit,
    drinkPotion,
    search,
    rolls,
    ...(target && action === "attack" ? { target } : {}),
    ...(abilities.length > 0 ? { abilities } : {}),
    ...(talk.length > 0 ? { talk } : {}),
    ...(talkTo ? { talkTo } : {}),
    ...(equip ? { equip } : {}),
    ...(rest ? { rest } : {}),
    ...(travelTo ? { travelTo } : {}),
  };
  settleTalk(move, ctx);
  if (!isAMove(move)) {
    return {
      intent: "unclear",
      summary: "",
      clarification:
        "I couldn't find a move in that. Try something like “attack the rat”, “sneak past and go east”, “drink a potion” or “search the room”.",
      source: "heuristic",
    };
  }

  const bits: string[] = [];
  if (equip) bits.push(`put on the ${ctx.spareGear.find((g) => g.id === equip)?.name}`);
  for (const key of move.talk ?? []) bits.push(ctx.topics.find((t) => t.key === key)!.label);
  if (talkTo) bits.push(`talk to ${ctx.people.find((p) => p.id === talkTo)?.name}`);
  for (const id of abilities) bits.push(`use ${ctx.abilities.find((a) => a.id === id)?.name}`);
  if (action !== "none") bits.push(action);
  if (drinkPotion) bits.push("drink a potion");
  if (search) bits.push("search the room");
  if (move.travelTo) {
    bits.push(`go back to ${ctx.rooms.find((r) => r.id === move.travelTo)?.title}`);
  }
  if (exit) bits.push(`go ${exit}`);
  if (rest) bits.push("rest");
  move.summary = `${bits.join(", ")}.`.replace(/^./, (c) => c.toUpperCase());
  return { intent: "move", move, summary: move.summary, source: "heuristic" };
}
