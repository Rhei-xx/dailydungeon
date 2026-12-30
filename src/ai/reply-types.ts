import {
  exitDirections,
  explorePaths,
  livingMonsters,
  lockOn,
  openTopics,
  peopleHere,
  type OpenTopic,
} from "../engine/engine";
import { CLASS_SUMMARIES, heroAbilities } from "../engine/rules";
import type {
  DndAbilityId,
  DndCampaignDefinition,
  DndCharacterSheetInput,
  DndClassId,
  DndGameStatus,
  DndPlayState,
  DndTurnInput,
} from "../engine/types";

export type ReplyIntent = "character" | "move" | "restart" | "unclear";

/** A player's reply, interpreted — what the engine will be asked to do. */
export interface ParsedReply {
  intent: ReplyIntent;
  /** Present when intent === "move". */
  move?: DndTurnInput;
  /** Present when intent === "character". */
  character?: DndCharacterSheetInput;
  /** What was understood, in a line — echoed back as "Your move, as I read it". */
  summary: string;
  /** When intent === "unclear": what to tell the player. */
  clarification?: string;
  /** Which parser produced this — the Gemini read or the keyword fallback. */
  source: "gemini" | "heuristic";
  /** Why the keyword fallback was used: no key configured, Gemini down for
   *  now (overload/timeout — worth trying again later), or another error. */
  fallbackReason?: "no_key" | "ai_unavailable" | "ai_error";
}

/** Something the player can raise with someone, here or in a room they can walk to. */
export interface ContextTopic {
  /** "npc.topic" */
  key: string;
  who: string;
  label: string;
  keywords: string;
  /** Room id when it isn't here. */
  room?: string;
  /** Ends the campaign: never acted on unless it's the only one chosen. */
  final?: boolean;
}

/** What the parser needs to know about the game to read a reply sensibly. */
export interface ParseContext {
  status: DndGameStatus;
  roomTitle: string;
  /** Names of monsters still standing in the room. */
  monsters: string[];
  /** Exit directions out of the room, lowercase. */
  exits: string[];
  /** Exits that are shut for now. */
  lockedExits: string[];
  hasPotion: boolean;
  people: { id: string; name: string; aka: string }[];
  topics: ContextTopic[];
  /** Class moves with uses left. */
  abilities: { id: DndAbilityId; name: string; blurb: string }[];
  /** Magic gear owned but not worn. */
  spareGear: { id: string; name: string }[];
  /** Explored rooms there's a clear way back to. */
  rooms: { id: string; title: string; camp: boolean }[];
  classes: Record<DndClassId, string>;
}

export function buildParseContext(
  play: DndPlayState,
  campaign: DndCampaignDefinition,
): ParseContext {
  const gs = play.gameState;
  const ch = play.character;
  const node = campaign.nodes[gs.currentNode];
  const finals = (campaign.endings ?? []).map((e) => e.flag);
  const describe = (t: OpenTopic, room?: string): ContextTopic => ({
    key: t.key,
    who: t.npc.name,
    label: t.topic.label,
    keywords: t.topic.keywords,
    ...(room ? { room } : {}),
    ...(t.topic.success.flags?.some((f) => finals.includes(f)) ? { final: true } : {}),
  });
  const reachable = [...explorePaths(campaign, gs).keys()];
  return {
    status: play.gameState.status,
    roomTitle: node.title,
    monsters: livingMonsters(node, gs).map((m) => m.name),
    exits: exitDirections(node),
    lockedExits: exitDirections(node).filter((d) => lockOn(node, d, gs)),
    people: peopleHere(node, gs).map(({ id, name, aka }) => ({ id, name, aka })),
    topics: [
      ...openTopics(node, gs, ch).map((t) => describe(t)),
      ...reachable.flatMap((id) =>
        openTopics(campaign.nodes[id], gs, ch).map((t) => describe(t, id)),
      ),
    ],
    abilities: heroAbilities(ch)
      .filter((a) => a.left > 0)
      .map(({ id, name, blurb }) => ({ id, name, blurb })),
    spareGear: ch.gear
      .filter((g) => ch.equipped[g.slot] !== g.id)
      .map(({ id, name }) => ({ id, name })),
    rooms: reachable.map((id) => ({
      id,
      title: campaign.nodes[id].title,
      camp: campaign.nodes[id].safe === true,
    })),
    hasPotion: play.character.inventory.some((i) => i.toLowerCase().includes("potion")),
    classes: CLASS_SUMMARIES,
  };
}

/** "restart" is only honoured when the player plainly asked for it — a
 *  misread must never throw away a campaign. */
export function explicitlyAsksToRestart(text: string): boolean {
  return /\brestart\b|\bnew character\b|\bstart over\b/i.test(text);
}

/** Whether replies right now should create a character rather than move one. */
export function expectsCharacter(status: DndGameStatus): boolean {
  return status !== "active";
}

/** Whether a move asks for anything at all. */
export function isAMove(m: DndTurnInput): boolean {
  return Boolean(
    m.action !== "none" ||
    m.exit ||
    m.travelTo ||
    m.drinkPotion ||
    m.search ||
    m.rest ||
    m.equip ||
    m.talkTo ||
    m.talk?.length ||
    m.abilities?.length,
  );
}

/** Tidy the talking part of a move: never pick an ending by accident, and walk
 *  over to someone who isn't in the room. */
export function settleTalk(move: DndTurnInput, ctx: ParseContext): void {
  const chosen = ctx.topics.filter((t) => move.talk?.includes(t.key));
  if (chosen.filter((t) => t.final).length > 1) {
    move.talk = move.talk?.filter((key) => !chosen.some((t) => t.final && t.key === key));
  }
  const away = ctx.topics.find((t) => t.room && move.talk?.includes(t.key));
  if (away?.room && !move.travelTo && !move.exit && move.action === "none") {
    move.travelTo = away.room;
  }
}
