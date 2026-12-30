import {
  formatModifier,
  roll4d6DropLowest,
  rollD20,
  rollDice,
  type D20Mode,
  type Dice,
} from "./dice";
import {
  ABILITIES,
  ABILITY_ABBREVIATIONS,
  CLASS_IDS,
  RAGE_DAMAGE,
  SHORT_RESTS,
  arrangeScores,
  characterBonuses,
  combatTraits,
  deriveCharacter,
  gainGear,
  gainXp,
  heroAbilities,
  normalizeClass,
  refreshCharacter,
} from "./rules";
import type {
  DndAbility,
  DndAbilityId,
  DndCampaignDefinition,
  DndCampaignNode,
  DndChapter,
  DndCharacter,
  DndCharacterSheetInput,
  DndCombatTracker,
  DndCondition,
  DndEffect,
  DndEnding,
  DndEngineResult,
  DndGameState,
  DndMonster,
  DndNpc,
  DndPlayState,
  DndRollRecord,
  DndRules,
  DndTopic,
  DndTurnInput,
} from "./types";

/**
 * Apply one interpreted move (or a character sheet) to campaign state. Pure
 * and deterministic given its `dice` — ported from the old repo's
 * `dnd/engine.py`. The player may roll their own dice and report totals
 * (`input.rolls`); any roll they leave out is rolled here with their
 * modifiers, and monsters always roll their own attacks. Every roll is
 * returned in `rolls` so the email can show the numbers behind the story.
 * Functions return new state rather than mutating their input.
 */

/** The original rules, for campaigns that don't set their own: one round per
 *  email, death is final, and a room gets one search. */
export const CLASSIC_RULES: DndRules = {
  roundsPerTurn: 1,
  onDefeat: "end",
  searchDc: 12,
  retrySearch: false,
};

/** Healing potions, as in 5e. */
const POTION_HEAL = "2d4+2";
const GREATER_POTION_HEAL = "4d4+4";

/** How many topics one email can raise. */
const MAX_TOPICS_PER_TURN = 4;

/** A fight pauses for the player's say once they're at or below this share of max HP. */
const PAUSE_AT = 1 / 3;

function consumePotion(inventory: string[], idx: number): string[] {
  const item = inventory[idx];
  const match = /x\s*(\d+)/i.exec(item);
  const next = [...inventory];
  if (match) {
    const remaining = Number(match[1]) - 1;
    if (remaining <= 0) {
      next.splice(idx, 1);
    } else {
      next[idx] = item.replace(/x\s*\d+/i, `x${remaining}`);
    }
  } else {
    next.splice(idx, 1);
  }
  return next;
}

/** Add "Health Potion x2" to an inventory, merging with a stack already there. */
export function addItem(inventory: string[], item: string): string[] {
  const split = (s: string) => {
    const m = /^(.*?)\s*x\s*(\d+)$/i.exec(s);
    return m ? { name: m[1], count: Number(m[2]) } : { name: s, count: null };
  };
  const added = split(item);
  if (added.count === null) return [...inventory, item];
  const at = inventory.findIndex((i) => split(i).name === added.name);
  if (at === -1) return [...inventory, item];
  const next = [...inventory];
  next[at] = `${added.name} x${(split(inventory[at]).count ?? 1) + added.count}`;
  return next;
}

/** Whether something conditional on story flags is there right now. */
export function isPresent(c: DndCondition, flags: string[] = []): boolean {
  return (
    (c.when ?? []).every((f) => flags.includes(f)) &&
    !(c.unless ?? []).some((f) => flags.includes(f))
  );
}

type FightState = Pick<DndGameState, "monsterHp"> & { flags?: string[] };

/** Monsters in `node` still standing (and still hostile), given the saved game. */
export function livingMonsters(node: DndCampaignNode, gs: FightState): DndMonster[] {
  return node.monsters.filter((m) => isPresent(m, gs.flags) && (gs.monsterHp[m.id] ?? m.hp) > 0);
}

/** People in `node` right now. */
export function peopleHere(node: DndCampaignNode, gs: { flags?: string[] }): DndNpc[] {
  return (node.npcs ?? []).filter((n) => isPresent(n, gs.flags));
}

export interface OpenTopic {
  /** "npc.topic" — how the parser names it. */
  key: string;
  npc: DndNpc;
  topic: DndTopic;
}

/** Everything you could raise with the people in `node` right now. */
export function openTopics(
  node: DndCampaignNode,
  gs: Pick<DndGameState, "monsterHp" | "flags" | "settledTopics">,
  ch: Pick<DndCharacter, "inventory">,
): OpenTopic[] {
  const fighting = livingMonsters(node, gs).length > 0;
  return peopleHere(node, gs)
    .filter((npc) => !fighting || npc.parley)
    .flatMap((npc) =>
      npc.topics
        .map((topic) => ({ key: `${npc.id}.${topic.id}`, npc, topic }))
        .filter(
          ({ key, topic }) =>
            isPresent(topic, gs.flags) &&
            !gs.settledTopics.includes(key) &&
            (!topic.gives || ch.inventory.includes(topic.gives)),
        ),
    );
}

/** The lock on an exit, if it's still shut. */
export function lockOn(
  node: DndCampaignNode,
  direction: string,
  gs: { flags?: string[] },
): { flag: string; text: string } | null {
  const lock = node.locks?.[direction];
  return lock && !(gs.flags ?? []).includes(lock.flag) ? lock : null;
}

/**
 * The way through explored, cleared rooms from where the hero stands: each
 * reachable discovered room mapped to the exits to take. Fighting (or sneaking)
 * out of the current room is the caller's business.
 */
export function explorePaths(
  campaign: DndCampaignDefinition,
  gs: Pick<DndGameState, "currentNode" | "discoveredNodes" | "monsterHp" | "flags">,
): Map<string, string[]> {
  const paths = new Map<string, string[]>([[gs.currentNode, []]]);
  const queue = [gs.currentNode];
  while (queue.length > 0) {
    const id = queue.shift()!;
    const node = campaign.nodes[id];
    if (id !== gs.currentNode && livingMonsters(node, gs).length > 0) continue;
    for (const [dir, dest] of Object.entries(node.exits)) {
      const direction = dir.toLowerCase();
      if (paths.has(dest) || !gs.discoveredNodes.includes(dest)) continue;
      if (lockOn(node, direction, gs)) continue;
      paths.set(dest, [...paths.get(id)!, direction]);
      queue.push(dest);
    }
  }
  paths.delete(gs.currentNode);
  return paths;
}

/** The ending this game has reached, if any. */
export function endingReached(
  campaign: DndCampaignDefinition,
  gs: { flags: string[] },
): DndEnding | undefined {
  return campaign.endings?.find((e) => gs.flags.includes(e.flag));
}

/** "the Goblin", but "Nokka". */
function theName(m: DndMonster): string {
  return m.proper ? m.name : `the ${m.name}`;
}

function ensureMonsters(node: DndCampaignNode, monsterHp: Record<string, number>): void {
  for (const m of node.monsters) {
    if (!(m.id in monsterHp)) monsterHp[m.id] = m.hp;
  }
}

export function monsterPassivePerception(m: DndMonster): number {
  return m.passivePerception ?? 10;
}

/** Deterministic "take 10" initiative for monsters — shown on the email so
 *  the player knows the number to beat. */
export function monsterInitiative(m: DndMonster): number {
  return 10 + (m.dexMod ?? 0);
}

/**
 * What the room looks like right now: its permanent description plus, from
 * the saved game, the encounter while every monster is alive, the aftermath
 * once they're all dead (nothing while it's mid-fight, since the enemy list
 * shows who's left), and the loot hint until the room has been searched.
 */
export function roomScene(
  node: DndCampaignNode,
  gs: Pick<DndGameState, "monsterHp" | "searchedNodes"> & { flags?: string[] },
  nodeId: string,
): string {
  const present = node.monsters.filter((m) => isPresent(m, gs.flags));
  const alive = livingMonsters(node, gs).length;
  const allAlive = present.length > 0 && alive === present.length;
  const parts = [node.description];
  if (allAlive) parts.push(node.encounter ?? "");
  else if (present.length > 0 && alive === 0) parts.push(node.cleared ?? "");
  else if (node.monsters.length > 0 && present.length === 0) parts.push(node.calm ?? "");
  const encounterShown = allAlive && Boolean(node.encounter);
  if (node.lootHint && !gs.searchedNodes.includes(nodeId) && !encounterShown) {
    parts.push(node.lootHint);
  }
  return parts.filter(Boolean).join(" ");
}

/** Exit directions out of a room, lowercased, in campaign order. */
export function exitDirections(node: DndCampaignNode): string[] {
  return Object.keys(node.exits).map((k) => k.toLowerCase());
}

/** Put the hero in a room: discover it, seed its monsters, remember a camp,
 *  open its chapter, and reset the per-encounter combat tracker. */
function enterRoom(
  gs: DndGameState,
  campaign: DndCampaignDefinition,
  dest: string,
): DndChapter | undefined {
  const node = campaign.nodes[dest];
  const newChapter =
    node.chapter && !gs.discoveredNodes.some((id) => campaign.nodes[id]?.chapter === node.chapter);
  gs.currentNode = dest;
  if (!gs.discoveredNodes.includes(dest)) gs.discoveredNodes.push(dest);
  ensureMonsters(node, gs.monsterHp);
  gs.combat = { node: dest, playerFirst: null };
  if (node.safe) gs.camp = dest;
  return newChapter ? campaign.chapters?.find((c) => c.id === node.chapter) : undefined;
}

function newGameState(
  campaign: DndCampaignDefinition,
  status: DndGameState["status"],
): DndGameState {
  const start = campaign.startNode;
  return {
    currentNode: start,
    discoveredNodes: [start],
    defeatedMonsters: [],
    monsterHp: {},
    searchedNodes: [],
    combat: { node: null, playerFirst: null },
    status,
    turnCount: 0,
    flags: [],
    settledTopics: [],
    camp: campaign.nodes[start].safe ? start : null,
    setbacks: 0,
  };
}

/** A fresh campaign waiting on the player's first character. The placeholder
 *  hero is never shown: while status is "awaiting_character" the email asks
 *  for a character. */
export function awaitingCharacterState(campaign: DndCampaignDefinition): DndPlayState {
  return {
    character: deriveCharacter({ name: "Hero", class: "fighter", scores: {} }),
    gameState: newGameState(campaign, "awaiting_character"),
    turnLog: [],
  };
}

/** Fill in what a game saved before levels, gear and story flags lacks. */
export function upgradePlayState(play: DndPlayState): DndPlayState {
  const blank = deriveCharacter({ class: play.character.class, scores: play.character.scores });
  const old = play.gameState;
  return {
    ...play,
    character: { ...blank, ...play.character },
    gameState: {
      ...old,
      flags: old.flags ?? [],
      settledTopics: old.settledTopics ?? [],
      camp: old.camp ?? null,
      setbacks: old.setbacks ?? 0,
    },
  };
}

export function applyTurn(
  state: DndPlayState,
  campaign: DndCampaignDefinition,
  input: DndTurnInput,
  dice: Dice,
): DndEngineResult {
  const rules = campaign.rules ?? CLASSIC_RULES;
  /** Fights play several rounds per email, so rounds are labelled and told in order. */
  const multiRound = rules.roundsPerTurn > 1;
  const gs = structuredClone(state.gameState);
  const ch = structuredClone(state.character);
  const events: string[] = [];
  const scenes: string[] = [];
  let chapter: DndChapter | undefined;
  const rolls: DndRollRecord[] = [];
  const given = { ...input.rolls };
  const monsterHp = gs.monsterHp;

  const here = () => campaign.nodes[gs.currentNode];
  const living = () => livingMonsters(here(), gs);
  ensureMonsters(here(), monsterHp);

  /** A total the player gave is used once, for the first roll it fits. */
  function takeGiven(key: keyof typeof given): number | null {
    const value = given[key] ?? null;
    given[key] = null;
    return value;
  }

  /** A d20 check for the player: their own total if they gave one, else rolled
   *  here with `modifier`. `natural` is only known for engine rolls. */
  function playerD20(
    label: string,
    key: keyof typeof given,
    modifier: number,
    mode: D20Mode = "normal",
    round?: number,
  ) {
    const own = takeGiven(key);
    if (own != null) {
      rolls.push({ label, by: "you", total: own, ...(round ? { round } : {}) });
      return { total: own, natural: null as number | null };
    }
    const r = rollD20(dice, modifier, mode);
    rolls.push({
      label,
      by: "dice",
      expr: r.expr,
      dice: r.dice,
      total: r.total,
      ...(round ? { round } : {}),
    });
    return { total: r.total, natural: r.natural as number | null };
  }

  /** A damage/healing amount: the player's total if given, else rolled. */
  function playerAmount(
    label: string,
    key: keyof typeof given | null,
    expr: string,
    critical = false,
    round?: number,
  ): number {
    const own = key ? takeGiven(key) : null;
    if (own != null) {
      rolls.push({ label, by: "you", total: own, ...(round ? { round } : {}) });
      return Math.max(0, own);
    }
    const r = rollDice(dice, expr, { critical });
    rolls.push({
      label,
      by: "dice",
      expr: r.expr,
      dice: r.dice,
      total: r.total,
      ...(round ? { round } : {}),
    });
    return Math.max(0, r.total);
  }

  const lastRoll = () => rolls[rolls.length - 1];

  /** Hand over everything an effect grants, saying so. */
  function grant(effect: DndEffect, say: (line: string) => void = (l) => events.push(l)): void {
    if (effect.text) scenes.push(effect.text);
    for (const flag of effect.flags ?? []) if (!gs.flags.includes(flag)) gs.flags.push(flag);
    if (effect.gold) {
      ch.gold += effect.gold;
      say(`You gain ${effect.gold} gold (now ${ch.gold}).`);
    }
    for (const item of effect.items ?? []) {
      ch.inventory = addItem(ch.inventory, item);
      say(`You gain: ${item}.`);
    }
    for (const gear of effect.gear ?? []) say(gainGear(ch, gear));
    if (effect.xp) {
      const levels = gainXp(ch, effect.xp);
      say(`+${effect.xp} XP.`);
      levels.forEach(say);
    }
  }

  // --- Class moves ------------------------------------------------------------
  const wanted = new Set<DndAbilityId>(input.abilities ?? []);
  /** Spend a use of a class move the player called for, if they have one. */
  function useAbility(id: DndAbilityId): boolean {
    if (!wanted.delete(id)) return false;
    const info = heroAbilities(ch).find((a) => a.id === id);
    if (!info) {
      events.push("That isn't a move you know (yet).");
      return false;
    }
    if (info.left <= 0) {
      events.push(`${info.name} is spent until you rest.`);
      return false;
    }
    ch.abilitiesUsed[id] = (ch.abilitiesUsed[id] ?? 0) + 1;
    return true;
  }

  function secondWind(): void {
    if (!wanted.has("second_wind")) return;
    if (ch.currentHp >= ch.maxHp) {
      wanted.delete("second_wind");
      events.push("You're at full health, so you save your Second Wind.");
      return;
    }
    if (!useAbility("second_wind")) return;
    const heal = playerAmount("Your Second Wind", null, `1d10${formatModifier(ch.level)}`);
    const before = ch.currentHp;
    ch.currentHp = Math.min(ch.maxHp, before + heal);
    events.push(
      `You catch your Second Wind and recover ${ch.currentHp - before} HP (now ${ch.currentHp}/${ch.maxHp}).`,
    );
  }

  let drankPotion = false;
  function drinkPotion(): void {
    const missing = ch.maxHp - ch.currentHp;
    const isGreater = (it: string) => /greater .*potion/i.test(it);
    const isPotion = (it: string) => /potion/i.test(it);
    // The strong stuff only when it wouldn't go to waste.
    const pick = (greater: boolean) =>
      ch.inventory.findIndex((it) => isPotion(it) && isGreater(it) === greater);
    let idx = missing > 12 ? pick(true) : pick(false);
    if (idx === -1) idx = ch.inventory.findIndex(isPotion);
    if (idx === -1) {
      events.push("You reach for a potion, but have none left.");
    } else if (missing <= 0) {
      events.push("You're already at full health, so you keep the potion for later.");
    } else {
      const heal = playerAmount(
        "Your potion healing",
        "heal",
        isGreater(ch.inventory[idx]) ? GREATER_POTION_HEAL : POTION_HEAL,
      );
      const before = ch.currentHp;
      ch.currentHp = Math.min(ch.maxHp, before + heal);
      ch.inventory = consumePotion(ch.inventory, idx);
      drankPotion = true;
      events.push(
        `You drink a potion and recover ${ch.currentHp - before} HP (now ${ch.currentHp}/${ch.maxHp}).`,
      );
    }
  }

  // --- Fighting -----------------------------------------------------------------
  const raging = () => gs.combat.raging === true;
  let vanished = false;
  let reckless = false;

  /** Every attacker's swings at the hero, always rolled by the engine. */
  function monstersAttack(
    attackers: DndMonster[],
    baseMode: D20Mode,
    say: (line: string) => void,
    round?: number,
  ): void {
    const disadvantage = baseMode === "disadvantage" || vanished;
    const mode: D20Mode =
      disadvantage === reckless ? "normal" : disadvantage ? "disadvantage" : "advantage";
    let dodgeReady = combatTraits(ch).uncannyDodge;
    for (const m of attackers) {
      for (let i = 0; i < (m.attacks ?? 1); i++) {
        if (ch.currentHp <= 0) return;
        const r = rollD20(dice, m.toHit, mode);
        const crit = r.natural === 20;
        const hit = crit || (r.natural !== 1 && r.total >= ch.ac);
        rolls.push({
          label: `${m.name}'s attack on you`,
          by: "dice",
          expr: r.expr,
          dice: r.dice,
          total: r.total,
          outcome: `vs your AC ${ch.ac} — ${crit ? "critical hit" : hit ? "hit" : "miss"}`,
          ...(round ? { round } : {}),
        });
        if (!hit) {
          say(`${m.name} attacks and misses.`);
          continue;
        }
        const dmg = rollDice(dice, m.damage, { critical: crit });
        let taken = Math.max(0, dmg.total);
        const halved: string[] = [];
        if (raging()) {
          taken = Math.floor(taken / 2);
          halved.push("rage");
        }
        if (dodgeReady) {
          taken = Math.floor(taken / 2);
          dodgeReady = false;
          halved.push("Uncanny Dodge");
        }
        rolls.push({
          label: `${m.name}'s damage to you`,
          by: "dice",
          expr: dmg.expr,
          dice: dmg.dice,
          total: taken,
          ...(halved.length > 0 ? { outcome: `halved by ${halved.join(" and ")}` } : {}),
          ...(round ? { round } : {}),
        });
        ch.currentHp = Math.max(0, ch.currentHp - taken);
        say(
          `${crit ? "Critical! " : ""}${m.name} hits you for ${taken} (HP ${ch.currentHp}/${ch.maxHp}).`,
        );
      }
    }
  }

  /** The enemy to swing at: the one the player named, else the first standing. */
  function pickTarget(): DndMonster | null {
    const standing = living();
    const name = input.target?.trim().toLowerCase();
    const named = name && standing.find((m) => m.name.toLowerCase().includes(name));
    return named || standing[0] || null;
  }

  function hurtMonster(m: DndMonster, dealt: number, say: (line: string) => void): void {
    monsterHp[m.id] = Math.max(0, (monsterHp[m.id] ?? m.hp) - dealt);
    if (monsterHp[m.id] > 0) return;
    if (!gs.defeatedMonsters.includes(m.id)) gs.defeatedMonsters.push(m.id);
    say(`${m.name} defeated!`);
    grant({ ...m.reward, xp: (m.reward?.xp ?? 0) + (m.xp ?? 0) }, say);
  }

  function heroAttacks(count: number, say: (line: string) => void, round?: number): void {
    const traits = combatTraits(ch);
    let sneakReady = traits.sneakAttack !== null;
    for (let i = 0; i < count; i++) {
      const target = pickTarget();
      if (!target) return;
      const bonus = characterBonuses(ch);
      const toHit = playerD20(
        `Your attack on ${theName(target)}`,
        "toHit",
        bonus.toHit,
        reckless ? "advantage" : "normal",
        round,
      );
      const crit = toHit.natural !== null && toHit.natural >= traits.critOn;
      const hit = crit || (toHit.natural !== 1 && toHit.total >= target.ac);
      lastRoll().outcome = `vs AC ${target.ac} — ${crit ? "critical hit" : hit ? "hit" : "miss"}`;
      if (!hit) {
        say(`Missed ${target.name} (rolled ${toHit.total} vs AC ${target.ac}).`);
        continue;
      }
      const mod = bonus.damage + (raging() ? RAGE_DAMAGE : 0);
      let dealt = playerAmount(
        `Your damage to ${theName(target)}`,
        "damage",
        `${ch.damageDie}${formatModifier(mod)}`,
        crit,
        round,
      );
      if (sneakReady && traits.sneakAttack) {
        sneakReady = false;
        dealt += playerAmount("Your Sneak Attack", null, traits.sneakAttack, crit, round);
      }
      say(
        `${crit ? "Critical hit! " : ""}Hit ${target.name} for ${dealt} (rolled ${toHit.total} vs AC ${target.ac}).`,
      );
      hurtMonster(target, dealt, say);
    }
  }

  function alliesAttack(say: (line: string) => void, round?: number): void {
    for (const ally of campaign.allies ?? []) {
      if (!gs.flags.includes(ally.flag) || !ally.nodes.includes(gs.currentNode)) continue;
      const target = pickTarget();
      if (!target) return;
      const r = rollD20(dice, ally.toHit);
      const hit = r.natural === 20 || (r.natural !== 1 && r.total >= target.ac);
      rolls.push({
        label: `${ally.name}'s attack on ${theName(target)}`,
        by: "dice",
        expr: r.expr,
        dice: r.dice,
        total: r.total,
        outcome: `vs AC ${target.ac} — ${hit ? "hit" : "miss"}`,
        ...(round ? { round } : {}),
      });
      if (!hit) {
        say(`${ally.name} swings at ${theName(target)} and misses.`);
        continue;
      }
      const dmg = rollDice(dice, ally.damage);
      rolls.push({
        label: `${ally.name}'s damage to ${theName(target)}`,
        by: "dice",
        expr: dmg.expr,
        dice: dmg.dice,
        total: dmg.total,
        ...(round ? { round } : {}),
      });
      say(`${ally.name} hits ${theName(target)} for ${dmg.total}.`);
      hurtMonster(target, dmg.total, say);
    }
  }

  /** Initiative, resolved once per encounter. */
  function rollInitiative(): void {
    if (gs.combat.node !== gs.currentNode) gs.combat = { node: gs.currentNode, playerFirst: null };
    const enemies = living();
    if (gs.combat.playerFirst !== null || enemies.length === 0) return;
    const init = playerD20("Your initiative", "initiative", characterBonuses(ch).initiative);
    const monInit = Math.max(...enemies.map(monsterInitiative));
    gs.combat.playerFirst = init.total >= monInit;
    lastRoll().outcome = `vs ${monInit} — ${gs.combat.playerFirst ? "you act first" : "they act first"}`;
    const verdict = gs.combat.playerFirst ? "you act first!" : "the enemy acts first.";
    events.push(`Initiative: ${init.total} vs ${monInit} — ${verdict}`);
  }

  function readyClassMoves(): void {
    if (wanted.has("rage") && raging()) wanted.delete("rage");
    if (useAbility("rage")) {
      gs.combat.raging = true;
      events.push("You fly into a rage: your blows land harder and theirs hurt half as much.");
    }
    if (useAbility("reckless")) {
      reckless = true;
      events.push("You attack recklessly: advantage for you, and for them.");
    }
    if (useAbility("vanish")) {
      vanished = true;
      events.push("You melt into the shadows: attacks against you have disadvantage this turn.");
    }
  }

  let fought = false;
  function fight(): void {
    fought = true;
    rollInitiative();
    const startedRage = wanted.has("rage") && !raging();
    readyClassMoves();
    const surge = useAbility("action_surge");
    if (surge) events.push("Action Surge! You strike twice as fast.");

    // The original one-round exchange, told in its original order.
    if (!multiRound) {
      const atStart = living();
      const traits = combatTraits(ch);
      heroAttacks(traits.attacksPerRound * (surge ? 2 : 1), (l) => events.push(l));
      // Acting first means anything you just dropped never swings; otherwise
      // everything standing at the start of the round gets its attack in.
      const attackers = gs.combat.playerFirst ? living() : atStart;
      if (gs.combat.playerFirst && attackers.length === 0) {
        events.push("You struck first and cleared the room before anything could swing back.");
      }
      monstersAttack(attackers, "normal", (l) => events.push(l));
      return;
    }

    // Drinking takes up a round's worth of time.
    const rounds = Math.max(1, rules.roundsPerTurn - (drankPotion ? 1 : 0));
    for (let round = 1; round <= rounds; round++) {
      const lines: string[] = [];
      const say = (l: string) => lines.push(l);
      const traits = combatTraits(ch);
      let count = traits.attacksPerRound;
      if (round === 1 && surge) count *= 2;
      if (round === 1 && startedRage && raging() && traits.frenzy) count += 1;
      const yourSide = () => {
        if (ch.currentHp <= 0) return;
        heroAttacks(count, say, round);
        alliesAttack(say, round);
      };
      if (!gs.combat.playerFirst) monstersAttack(living(), "normal", say, round);
      yourSide();
      if (gs.combat.playerFirst) monstersAttack(living(), "normal", say, round);
      events.push(`Round ${round}: ${lines.join(" ")}`);

      if (ch.currentHp <= 0) return;
      if (living().length === 0) {
        events.push("The fight is over.");
        return;
      }
      if (round < rounds && ch.currentHp <= ch.maxHp * PAUSE_AT) {
        events.push("You're badly hurt, so you break off for a moment: what now?");
        return;
      }
    }
  }

  // --- Talking ------------------------------------------------------------------
  let topicsLeft = MAX_TOPICS_PER_TURN;
  const toRaise = [...new Set(input.talk ?? [])];
  let chat = input.talkTo ?? null;
  let parleying = false;
  let parleyFailed = false;

  /** Raise whatever the player asked for with whoever is in this room. */
  function talk(): void {
    const node = here();
    const people = peopleHere(node, gs);
    let talkedTo = false;
    for (const key of [...toRaise]) {
      const npc = people.find((n) => key.startsWith(`${n.id}.`));
      if (!npc) continue;
      toRaise.splice(toRaise.indexOf(key), 1);
      if (living().length > 0 && !npc.parley) {
        events.push(`There's no talking to ${npc.name} while enemies are on you.`);
        continue;
      }
      const open = openTopics(node, gs, ch).find((t) => t.key === key);
      if (!open || topicsLeft <= 0) continue;
      const { topic } = open;
      if (living().length > 0) parleying = true;
      talkedTo = true;
      if (topic.cost && ch.gold < topic.cost) {
        events.push(`${npc.name} wants ${topic.cost} gold for that, and you have ${ch.gold}.`);
        continue;
      }
      topicsLeft -= 1;
      if (topic.cost) {
        ch.gold -= topic.cost;
        events.push(`You pay ${npc.name} ${topic.cost} gold (${ch.gold} left).`);
      }
      if (topic.gives) {
        ch.inventory = ch.inventory.filter((i) => i !== topic.gives);
        events.push(`You hand over: ${topic.gives}.`);
      }
      if (!topic.repeat) gs.settledTopics.push(key);
      if (!topic.check) {
        grant(topic.success);
        continue;
      }
      const { skill, dc } = topic.check;
      const roll = playerD20(`Your ${skill}`, "social", characterBonuses(ch).social[skill]);
      const won = roll.total >= dc;
      lastRoll().outcome = `vs DC ${dc} — ${won ? "success" : "fail"}`;
      events.push(`${skill}: ${roll.total} vs DC ${dc} — ${won ? "it works." : "it falls flat."}`);
      grant(won ? topic.success : (topic.fail ?? {}));
      if (!won && living().length > 0) parleyFailed = true;
    }
    const other = chat && people.find((n) => n.id === chat);
    if (other) {
      chat = null;
      if (living().length > 0 && !other.parley) {
        events.push(`There's no talking to ${other.name} while enemies are on you.`);
      } else if (!talkedTo) {
        if (living().length > 0) parleying = true;
        scenes.push(other.smalltalk);
      }
    }
  }

  // --- Searching (Perception vs. a flat DC) --------------------------------------
  function search(): void {
    const node = here();
    if (gs.searchedNodes.includes(gs.currentNode)) {
      events.push("You search again, but find nothing new.");
      return;
    }
    const loot = node.loot ?? [];
    const dc = rules.searchDc;
    const perception = playerD20(
      "Your perception (search)",
      "perception",
      characterBonuses(ch).perception,
    );
    const found = perception.total >= dc;
    lastRoll().outcome = `vs DC ${dc} — ${found ? "success" : "fail"}`;
    if (found || !rules.retrySearch) gs.searchedNodes.push(gs.currentNode);
    const versus = `(Perception ${perception.total} vs DC ${dc})`;
    if (!found) {
      events.push(
        `You search but don't find anything ${versus}.${rules.retrySearch ? " You could look again." : ""}`,
      );
    } else if (loot.length > 0 || node.treasure) {
      for (const item of loot) ch.inventory = addItem(ch.inventory, item);
      events.push(
        loot.length > 0
          ? `You search and find: ${loot.join(", ")} ${versus}.`
          : `Your search turns something up ${versus}.`,
      );
      if (node.treasure) grant(node.treasure);
    } else {
      events.push(`You search carefully but find nothing of value ${versus}.`);
    }
  }

  // --- Resting ------------------------------------------------------------------
  function rest(): void {
    if (living().length > 0) {
      events.push("You can't rest with enemies in the room.");
      return;
    }
    const spent = heroAbilities(ch).some((a) => !a.fullRestOnly && a.left < a.max);
    if (here().safe) {
      ch.currentHp = ch.maxHp;
      ch.abilitiesUsed = {};
      ch.shortRests = SHORT_RESTS;
      events.push(
        `You rest at ${here().title} until you feel whole again (HP ${ch.currentHp}/${ch.maxHp}, all moves ready).`,
      );
    } else if (ch.currentHp >= ch.maxHp && !spent) {
      events.push("You're fresh already, so you don't stop to rest.");
    } else if (ch.shortRests <= 0) {
      events.push("You're too worn for a breather to help: you need a full rest at a camp.");
    } else {
      ch.shortRests -= 1;
      const before = ch.currentHp;
      ch.currentHp = Math.min(ch.maxHp, before + Math.ceil(ch.maxHp / 2));
      for (const a of heroAbilities(ch)) if (!a.fullRestOnly) delete ch.abilitiesUsed[a.id];
      events.push(
        `You bar the way and catch your breath, recovering ${ch.currentHp - before} HP (now ${ch.currentHp}/${ch.maxHp}); your quicker moves are ready again. Short rests left: ${ch.shortRests}.`,
      );
    }
  }

  // --- Going down ---------------------------------------------------------------
  /** Wake at the last camp: healed, but poorer, and with the enemy partly recovered. */
  function setback(): void {
    gs.setbacks += 1;
    for (const m of living()) {
      const hp = monsterHp[m.id] ?? m.hp;
      monsterHp[m.id] = hp + Math.floor((m.hp - hp) / 4);
    }
    const lostGold = Math.ceil(ch.gold / 2);
    const potion = ch.inventory.findIndex((i) => /potion/i.test(i));
    let loss = "with nothing lost but time";
    if (lostGold > 0) {
      ch.gold -= lostGold;
      loss = `${lostGold} gold lighter`;
    } else if (potion >= 0) {
      loss = "one potion short";
      ch.inventory = consumePotion(ch.inventory, potion);
    }
    const camp = gs.camp ?? campaign.startNode;
    events.push(
      `Everything goes dark. You wake at ${campaign.nodes[camp].title}, dragged clear and patched up, ${loss}. Whatever felled you has had time to lick its wounds.`,
    );
    enterRoom(gs, campaign, camp);
    ch.currentHp = ch.maxHp;
    ch.abilitiesUsed = {};
    ch.shortRests = SHORT_RESTS;
  }

  /** Whether the hero is out of it for this turn. */
  function felled(): boolean {
    if (ch.currentHp > 0) return false;
    if (rules.onDefeat === "setback") {
      setback();
    } else {
      gs.status = "dead";
      events.push("You have fallen. The campaign ends here.");
    }
    return true;
  }

  // ===== The turn itself =====================================================
  if (input.equip) {
    const gear = ch.gear.find((g) => g.id === input.equip);
    if (gear) {
      ch.equipped[gear.slot] = gear.id;
      refreshCharacter(ch);
      events.push(`You put on the ${gear.name}.`);
    }
  }

  talk();

  const startedAmong = living();
  let action = input.action;
  const exits = exitDirections(here());
  let exit = (input.exit ?? "").trim().toLowerCase() || null;
  let travelTo = input.travelTo && campaign.nodes[input.travelTo] ? input.travelTo : null;
  if (travelTo === gs.currentNode) travelTo = null;

  // "Go back to camp" with enemies about means running for it, whether or not
  // they said "flee". Pushing on into the unknown still needs saying outright.
  if (multiRound && action === "none" && startedAmong.length > 0 && (!parleying || parleyFailed)) {
    const known = explorePaths(campaign, gs);
    const next = Object.entries(here().exits).find(([k]) => k.toLowerCase() === exit)?.[1];
    if (travelTo && known.has(travelTo)) {
      action = "flee";
      exit = null;
    } else if (!travelTo && exit && next && known.get(next)?.length === 1) {
      action = "flee";
    }
  }

  // Leaving a fight for an explored room starts with the first step towards it.
  if (travelTo && !exit && startedAmong.length > 0 && (action === "flee" || action === "sneak")) {
    exit = explorePaths(campaign, gs).get(travelTo)?.[0] ?? null;
  }

  // Combat actions need something to fight; with the room clear, sneaking or
  // fleeing is just walking. (An attack can still find its enemy next door.)
  const attackAhead = action === "attack" && startedAmong.length === 0 && Boolean(exit || travelTo);
  if (startedAmong.length === 0) {
    if (action === "attack" && !attackAhead) events.push("There's nothing left to fight here.");
    action = "none";
  }

  if (exit && !travelTo && !exits.includes(exit)) {
    events.push(`There is no "${exit}" exit from here.`);
    exit = null;
  }
  if (action === "flee" && !exit) {
    const open = exits.filter((d) => !lockOn(here(), d, gs));
    // With a camp to run to, run that way.
    const homeward = gs.camp ? explorePaths(campaign, gs).get(gs.camp)?.[0] : undefined;
    if (open.length === 1) {
      exit = open[0];
    } else if (homeward) {
      exit = homeward;
    } else {
      events.push(
        "You look for a way out, but didn't say which exit to run for — name one next time.",
      );
      action = "none";
    }
  }

  if (startedAmong.length > 0 && action !== "attack" && given.initiative != null) {
    rollInitiative();
  }
  secondWind();
  if (multiRound && input.drinkPotion) drinkPotion();

  let sneakSuccess = false;
  if (action === "sneak") {
    const dc = Math.max(...startedAmong.map(monsterPassivePerception));
    const stealth = playerD20("Your stealth", "stealth", characterBonuses(ch).stealth);
    sneakSuccess = stealth.total >= dc;
    lastRoll().outcome = `vs passive Perception ${dc} — ${sneakSuccess ? "unseen" : "spotted"}`;
    if (sneakSuccess) {
      events.push(`You move unseen (Stealth ${stealth.total} vs passive Perception ${dc}).`);
    } else {
      events.push(`You are spotted! (Stealth ${stealth.total} vs passive Perception ${dc})`);
      monstersAttack(startedAmong, "normal", (l) => events.push(l));
    }
  } else if (action === "flee") {
    if (wanted.has("vanish")) readyClassMoves();
    events.push("You turn to run — and they lash out as you go.");
    monstersAttack(startedAmong, "normal", (l) => events.push(l)); // leaving melee provokes
  } else if (action === "dodge") {
    events.push("You take the Dodge action — attacks against you have disadvantage.");
    monstersAttack(startedAmong, "disadvantage", (l) => events.push(l));
  } else if (action === "attack") {
    fight();
  } else if (startedAmong.length > 0 && !(parleying && !parleyFailed)) {
    // Busy with something else — anything still here attacks (unless you're talking).
    monstersAttack(living(), "normal", (l) => events.push(l));
  }

  if (!multiRound && input.drinkPotion) drinkPotion();

  // --- Search, then the way out ----------------------------------------------
  const down = multiRound && felled();
  let searchLater = false;
  if (input.search && !down) {
    // "Go north and search" from a room already searched means the next one.
    if (multiRound && (exit || travelTo) && gs.searchedNodes.includes(gs.currentNode)) {
      searchLater = true;
    } else if (multiRound && living().length > 0) {
      events.push("No time to search with enemies on you.");
    } else {
      search();
    }
  }
  if (!multiRound) felled();

  // "Rest, then go south" rests first; "go back to camp and rest" rests there.
  let restLater = input.rest === true;
  if (restLater && !down && living().length === 0) {
    const bound = travelTo && !exit ? travelTo : exit && !travelTo ? here().exits[exit] : null;
    if (!bound || !campaign.nodes[bound]?.safe) {
      rest();
      restLater = false;
    }
  }

  let moved = false;
  if (gs.status === "active" && !down && (exit || travelTo)) {
    const blocked = living().length > 0 && !sneakSuccess && action !== "flee";
    if (blocked) {
      if (action !== "sneak") {
        events.push("Enemies still block the way — clear the room, or sneak past or flee.");
      }
    } else {
      const verb = sneakSuccess ? "You slip" : action === "flee" ? "You flee" : "You go";
      const step = (direction: string, how: string): boolean => {
        const node = here();
        const dest = Object.entries(node.exits).find(([k]) => k.toLowerCase() === direction)?.[1];
        if (!dest) {
          events.push(`There is no "${direction}" exit from here.`);
          return false;
        }
        const lock = lockOn(node, direction, gs);
        if (lock) {
          events.push(lock.text);
          return false;
        }
        chapter = enterRoom(gs, campaign, dest) ?? chapter;
        events.push(`${how} ${direction} to ${campaign.nodes[dest].title}.`);
        moved = true;
        return true;
      };

      // Out of a fight, the first step is a step; the rest is a walk.
      const escaping = sneakSuccess || action === "flee";
      if (travelTo && escaping && exit) {
        if (step(exit, verb)) exit = null;
      }
      if (travelTo && gs.currentNode !== travelTo && living().length === 0) {
        if (explorePaths(campaign, gs).has(travelTo)) {
          enterRoom(gs, campaign, travelTo);
          events.push(`You make your way back to ${here().title}.`);
          moved = true;
        } else {
          events.push(`You can't find a clear way back to ${campaign.nodes[travelTo].title}.`);
          exit = null;
        }
      }
      if (exit && living().length === 0) step(exit, travelTo ? "From there you go" : verb);
      else if (exit && !travelTo) step(exit, verb);
    }
  }

  // --- What can still be done where you've arrived -----------------------------
  if (gs.status === "active" && !down && moved && multiRound) {
    let felledThere = false;
    if (attackAhead && !fought && living().length > 0) {
      fight();
      felledThere = felled();
    }
    if (!felledThere) {
      talk();
      if (searchLater && living().length === 0) search();
    }
  }
  if (restLater && !down && gs.status === "active") rest();
  if (living().length === 0) gs.combat.raging = false;
  if (events.length + scenes.length === 0 && wanted.size > 0) {
    events.push("There's no fight here, so you save your strength.");
  }

  // --- Victory ---------------------------------------------------------------------
  const cur = here();
  if (gs.status === "active") {
    const ending = endingReached(campaign, gs);
    if (ending) {
      gs.status = "won";
      events.push(`${ending.title}.`);
    } else if (!campaign.endings && cur.isGoal && living().length === 0) {
      gs.status = "won";
      events.push(`You have cleared ${cur.title}. Victory!`);
    }
  }

  // --- Bookkeeping -----------------------------------------------------------
  gs.turnCount += 1;
  const turnLog = [
    ...state.turnLog,
    {
      turn: gs.turnCount,
      read: input.summary ?? "",
      result: [...events, ...scenes].join(" ") || "No effect.",
    },
  ];

  return {
    state: { character: ch, gameState: gs, turnLog },
    events,
    rolls,
    scenes,
    ...(chapter ? { chapter } : {}),
  };
}

/** Build a fresh hero from a (possibly partial) character sheet and (re)start
 *  the campaign at the first room. Gaps are filled by the dice: no class →
 *  one at random; each missing ability score → 4d6, drop the lowest. */
export function applyCharacterSheet(
  campaign: DndCampaignDefinition,
  sheet: DndCharacterSheetInput,
  dice: Dice,
): DndEngineResult {
  const rolls: DndRollRecord[] = [];
  const notes: string[] = [];

  const classGiven = Boolean((sheet.class ?? "").trim());
  const classId = classGiven
    ? normalizeClass(sheet.class)
    : CLASS_IDS[dice.die(CLASS_IDS.length) - 1];
  if (!classGiven)
    notes.push(`The dice chose your class: ${classId.charAt(0).toUpperCase()}${classId.slice(1)}.`);

  let scores: Partial<Record<DndAbility, number>> = {};
  const rolled: string[] = [];
  for (const ability of ABILITIES) {
    const value = sheet.scores?.[ability];
    if (typeof value === "number" && Number.isFinite(value)) {
      scores[ability] = value;
      continue;
    }
    const r = roll4d6DropLowest(dice);
    scores[ability] = r.total;
    rolled.push(ABILITY_ABBREVIATIONS[ability]);
    rolls.push({
      label: ABILITY_ABBREVIATIONS[ability],
      by: "dice",
      expr: "4d6, drop lowest",
      dice: r.dice,
      total: r.total,
    });
  }
  if (rolled.length === ABILITIES.length) {
    // Nothing was the player's own choice, so play to the class's strengths.
    scores = arrangeScores(classId, Object.values(scores));
    rolls.forEach((r, i) => (r.label = `Ability roll ${i + 1}`));
    notes.push(
      "Rolled all six ability scores (4d6, drop the lowest) and put the best where your class needs them.",
    );
  } else if (rolled.length > 0) {
    notes.push(`Rolled ${rolled.join(", ")} (4d6, drop the lowest).`);
  }

  const character = deriveCharacter({ name: sheet.name, class: classId, scores });
  const gameState = newGameState(campaign, "active");
  const chapter = campaign.chapters?.find(
    (c) => c.id === campaign.nodes[gameState.currentNode].chapter,
  );

  const intro = `${character.name} the ${character.class} (HP ${character.maxHp}, AC ${character.ac}) enters ${campaign.campaignName}.`;
  const events = [intro, ...notes];

  const turnLog = [
    {
      turn: 0,
      read: `New hero: ${character.name} the ${character.class}.`,
      result: events.join(" "),
    },
  ];

  return {
    state: { character, gameState, turnLog },
    events,
    rolls,
    scenes: [],
    ...(chapter ? { chapter } : {}),
  };
}
