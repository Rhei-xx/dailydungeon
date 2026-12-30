import { seededDice } from "./dice";
import {
  applyCharacterSheet,
  applyTurn,
  explorePaths,
  exitDirections,
  livingMonsters,
  lockOn,
  openTopics,
} from "./engine";
import { heroAbilities } from "./rules";
import type { DndCampaignDefinition, DndClassId, DndPlayState, DndTurnInput } from "./types";

/**
 * A plain, sensible player for checking an adventure can be finished and how
 * hard it is (`pnpm balance`, and a small run in the tests). It never cheats:
 * it only uses what an email shows.
 */

export type PlayStyle =
  /** Talks to everyone, searches everything, sees every room. */
  | "thorough"
  /** Sees and talks to as much, but fights like a busy person: drinks late, forgets
   *  class moves outside a pinch, never retreats, and moves on half-healed. */
  | "casual"
  /** Heads for the way down, ignoring people, loot and side rooms. */
  | "rush";

export interface Playthrough {
  won: boolean;
  days: number;
  setbacks: number;
  level: number;
  /** Day each chapter was reached. */
  chapterDays: Record<string, number>;
  chapterLevels: Record<string, number>;
  chapterSetbacks: Record<string, number>;
  /** Room -> times felled there. */
  felledIn: Record<string, number>;
  /** Days spent on each fight, by room. */
  fightDays: Record<string, number>;
  final: DndPlayState;
}

const potions = (play: DndPlayState) =>
  play.character.inventory
    .filter((i) => /potion/i.test(i))
    .reduce((n, i) => n + Number(/x\s*(\d+)$/i.exec(i)?.[1] ?? 1), 0);

/** The endings close the game, so the bot picks one last. */
const ENDING = "seed.plant";

function chooseMove(
  campaign: DndCampaignDefinition,
  play: DndPlayState,
  style: PlayStyle,
): DndTurnInput {
  const { character: ch, gameState: gs } = play;
  const node = campaign.nodes[gs.currentNode];
  const foes = livingMonsters(node, gs);
  const topics = openTopics(node, gs, ch);
  const ready = heroAbilities(ch).filter((a) => a.left > 0 && a.id !== "reckless");
  const hurt = ch.currentHp / ch.maxHp;
  const casual = style === "casual";
  const looksAround = style !== "rush";

  if (foes.length > 0) {
    const offer = topics.find((t) => !t.topic.cost && (t.topic.gives || t.topic.check));
    const freshFight = foes.every((m) => (gs.monsterHp[m.id] ?? m.hp) === m.hp);
    if (looksAround && offer && freshFight) return { action: "none", talk: [offer.key] };
    if (
      !casual &&
      hurt <= 0.35 &&
      potions(play) === 0 &&
      !ready.some((a) => a.id === "second_wind")
    ) {
      const camp = gs.camp && explorePaths(campaign, gs).has(gs.camp) ? gs.camp : null;
      if (camp) return { action: "flee", travelTo: camp, rest: true };
    }
    const total = foes.reduce((n, m) => n + (gs.monsterHp[m.id] ?? m.hp), 0);
    return {
      action: "attack",
      drinkPotion: hurt <= (casual ? 0.34 : 0.5),
      abilities: ready
        .filter((a) =>
          a.id === "second_wind" ? hurt <= 0.6 : total > 10 && !(casual && hurt > 0.5),
        )
        .map((a) => a.id),
    };
  }

  const move: DndTurnInput = { action: "none" };
  if (looksAround) {
    move.talk = topics
      .filter((t) => !t.topic.cost && !(t.npc.id === "seed" && t.key !== "seed.ask"))
      // Kind words first; threats close doors.
      .filter((t) => t.topic.id !== "threaten" && t.topic.id !== "bluff")
      .slice(0, 4)
      .map((t) => t.key);
    move.search = !gs.searchedNodes.includes(gs.currentNode);
  }
  // Pay a fare when there's no other way on; otherwise stock up on potions, then gear.
  const goods = topics.filter((t) => t.topic.cost && t.topic.cost <= ch.gold);
  const fare = goods.find((t) => t.topic.id === "pay");
  const potion = goods.find((t) => t.topic.id === "potion");
  const kit = goods.find((t) => t.topic.id === "rootsilk");
  if (fare && !move.talk?.length) move.talk = [fare.key];
  else if (kit) move.talk = [...(move.talk ?? []).slice(0, 3), kit.key];
  else if (potion && potions(play) < 4) move.talk = [...(move.talk ?? []).slice(0, 3), potion.key];

  if (node.isGoal) {
    if (!move.talk?.length) move.talk = [ENDING];
    return move;
  }

  // Not fit to go on: rest here, or walk back to camp.
  const spent = Object.values(ch.abilitiesUsed).some((n) => n > 0);
  if (hurt < (casual ? 0.5 : 0.7) || (node.safe && (hurt < 1 || (spent && !casual)))) {
    if (node.safe || ch.shortRests > 0) return { ...move, rest: true };
    if (gs.camp && explorePaths(campaign, gs).has(gs.camp))
      return { ...move, travelTo: gs.camp, rest: true };
  }
  // Finish what's in this room before moving on (a failed search gets another go).
  if (move.search || (move.talk?.length ?? 0) > 0) return move;

  // Onward: the nearest way into an unexplored (or still guarded) room,
  // leaving the way to the next chapter for last unless rushing.
  const paths = new Map([[gs.currentNode, [] as string[]], ...explorePaths(campaign, gs)]);
  const options: { from: string; exit: string; cost: number }[] = [];
  for (const [id, path] of paths) {
    const room = campaign.nodes[id];
    if (livingMonsters(room, gs).length > 0) continue;
    for (const dir of exitDirections(room)) {
      const dest = campaign.nodes[room.exits[dir]];
      const seen = gs.discoveredNodes.includes(room.exits[dir]);
      if ((seen && livingMonsters(dest, gs).length === 0) || lockOn(room, dir, gs)) continue;
      const boss = dest.monsters.some((m) => m.reward?.flags?.some((f) => f.endsWith("_dead")));
      const onward = dest.chapter !== room.chapter;
      const cost =
        style === "rush"
          ? (onward ? -100 : 0) + (boss ? -50 : 0) + path.length - dest.y - dest.x
          : (onward ? 100 : 0) +
            (boss ? 50 : 0) +
            (dest.title.includes("Kingsguard") ? 40 : 0) +
            path.length;
      options.push({ from: id, exit: dir, cost });
    }
  }
  options.sort((a, b) => a.cost - b.cost);
  const next = options[0];
  if (!next) {
    // Locked in: whatever opens the way is something or someone we skipped.
    if (!gs.searchedNodes.includes(gs.currentNode)) return { action: "none", search: true };
    const opensWay = (id: string) =>
      openTopics(campaign.nodes[id], gs, ch).some(
        (t) => t.topic.id === "bell" || (t.topic.id === "pay" && ch.gold >= 40),
      );
    const others = [...paths.keys()].filter((id) => id !== gs.currentNode);
    if (opensWay(gs.currentNode))
      return {
        action: "none",
        talk: topics.filter((t) => t.topic.id === "bell" || t.topic.id === "pay").map((t) => t.key),
      };
    const go = others.find(opensWay) ?? others.find((id) => !gs.searchedNodes.includes(id)) ?? null;
    return { action: "none", travelTo: go };
  }
  return {
    ...move,
    action: "attack",
    travelTo: next.from === gs.currentNode ? null : next.from,
    exit: next.exit,
    abilities: casual ? [] : ready.filter((a) => a.id !== "second_wind").map((a) => a.id),
  };
}

/** Play an adventure from a rolled hero to the end (or give up after `maxDays`). */
export function playthrough(
  campaign: DndCampaignDefinition,
  classId: DndClassId,
  style: PlayStyle,
  seed: string,
  maxDays = 400,
): Playthrough {
  let play = applyCharacterSheet(campaign, { name: "Bot", class: classId }, seededDice(seed)).state;
  const run: Playthrough = {
    won: false,
    days: 0,
    setbacks: 0,
    level: 1,
    chapterDays: {},
    chapterLevels: {},
    chapterSetbacks: {},
    felledIn: {},
    fightDays: {},
    final: play,
  };
  while (run.days < maxDays && play.gameState.status === "active") {
    const before = play.gameState;
    const dice = seededDice(`${seed}|${run.days}`);
    const result = applyTurn(play, campaign, chooseMove(campaign, play, style), dice);
    play = result.state;
    run.days += 1;
    if (result.events.some((e) => e.startsWith("Round 1"))) {
      const room =
        play.gameState.setbacks > before.setbacks ||
        play.gameState.camp === play.gameState.currentNode
          ? before.currentNode
          : play.gameState.currentNode;
      run.fightDays[room] = (run.fightDays[room] ?? 0) + 1;
    }
    const chapter = campaign.nodes[play.gameState.currentNode].chapter ?? "";
    run.chapterDays[chapter] ??= run.days;
    run.chapterLevels[chapter] ??= play.character.level;
    if (play.gameState.setbacks > before.setbacks) {
      run.chapterSetbacks[chapter] = (run.chapterSetbacks[chapter] ?? 0) + 1;
      const fell = result.events.some((e) => e.startsWith("You go") || e.startsWith("From there"))
        ? "(on arrival)"
        : before.currentNode;
      run.felledIn[fell] = (run.felledIn[fell] ?? 0) + 1;
    }
  }
  run.won = play.gameState.status === "won";
  run.setbacks = play.gameState.setbacks;
  run.level = play.character.level;
  run.final = play;
  return run;
}
