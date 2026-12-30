export type DndAbility =
  "strength" | "dexterity" | "constitution" | "intelligence" | "wisdom" | "charisma";

export type DndClassId = "fighter" | "rogue" | "barbarian";

/** A level-1 martial character, fully derived from a filled-in creation sheet. */
export interface DndCharacter {
  name: string;
  /** Capitalized display form, e.g. "Fighter" — derived once at creation, not re-derived from classId. */
  class: string;
  level: number;
  maxHp: number;
  currentHp: number;
  ac: number;
  attackAbility: DndAbility;
  weapon: string;
  damageDie: string;
  /** Consumables and keepsakes, as display strings ("Health Potion x2"). */
  inventory: string[];
  modifiers: Record<DndAbility, number>;
  scores: Record<DndAbility, number>;
  skillProficiencies: string[];
  xp: number;
  gold: number;
  /** Magic gear owned; at most one per slot is worn (see `equipped`). */
  gear: DndGear[];
  /** Slot -> id of the gear worn there. */
  equipped: Partial<Record<DndGearSlot, string>>;
  /** Ability id -> uses spent since the last rest. */
  abilitiesUsed: Record<string, number>;
  /** Short rests left before the next full rest at a camp. */
  shortRests: number;
}

export type DndGearSlot = "weapon" | "armor" | "trinket";

/** A piece of magic gear. Its bonuses apply only while worn. */
export interface DndGear {
  id: string;
  /** "{weapon}" becomes the finder's own weapon type, e.g. "Rootsteel Greataxe". */
  name: string;
  slot: DndGearSlot;
  toHit?: number;
  damage?: number;
  ac?: number;
  stealth?: number;
  perception?: number;
  social?: number;
  maxHp?: number;
}

/** Moves a hero can call on by name; the passive class features aren't listed here. */
export type DndAbilityId = "second_wind" | "action_surge" | "vanish" | "rage" | "reckless";

/** What talking to someone, searching a room or felling a boss gives you. */
export interface DndEffect {
  /** What is said or seen — the narrator may dress it up but not change it. */
  text?: string;
  /** Story flags to set; `when` / `unless` / `locks` elsewhere react to them. */
  flags?: string[];
  items?: string[];
  gear?: DndGear[];
  gold?: number;
  xp?: number;
}

/** Present only when every `when` flag is set and no `unless` flag is. */
export interface DndCondition {
  when?: string[];
  unless?: string[];
}

export type DndSocialSkill = "Persuasion" | "Intimidation" | "Deception";

/** One thing you can say to (or do with, or buy from) someone. */
export interface DndTopic extends DndCondition {
  id: string;
  /** Player-facing, after "You could …": "ask about the white tree". */
  label: string;
  /** Regex source for the keyword reader. */
  keywords: string;
  /** Inventory item handed over; the topic only shows while you have it. */
  gives?: string;
  /** Price in gold. */
  cost?: number;
  check?: { skill: DndSocialSkill; dc: number };
  success: DndEffect;
  /** Only with `check`. A failed check closes this approach for good. */
  fail?: DndEffect;
  /** Can be done again and again (shop goods). Otherwise once. */
  repeat?: boolean;
}

export interface DndNpc extends DndCondition {
  id: string;
  name: string;
  /** Regex source: what the player may call them. */
  aka: string;
  /** Shown in the room. */
  look: string;
  /** Voice notes for the narrator. */
  persona: string;
  /** Said when the player just chats, or asks about something with no topic. */
  smalltalk: string;
  topics: DndTopic[];
  /** Will talk while the enemies in the room are still hostile. */
  parley?: boolean;
}

/** Someone who fights beside you once `flag` is set. */
export interface DndAlly {
  flag: string;
  name: string;
  toHit: number;
  damage: string;
  /** Only in these rooms. */
  nodes: string[];
}

export interface DndChapter {
  id: string;
  title: string;
  /** Shown on first entering the chapter. */
  intro: string;
}

export interface DndEnding {
  flag: string;
  title: string;
  text: string;
}

export interface DndMonster extends DndCondition {
  id: string;
  name: string;
  hp: number;
  ac: number;
  /** Display form of the attack, e.g. "+4 to hit, 1d4+2 piercing". */
  attack: string;
  /** The same attack, structured for the engine to roll: d20 + toHit vs AC, then `damage`. */
  toHit: number;
  damage: string;
  dexMod: number;
  passivePerception: number;
  /** A name rather than a kind: no "the" in front. */
  proper?: boolean;
  /** Attacks per round (default 1). */
  attacks?: number;
  xp?: number;
  /** Collected the moment it falls. */
  reward?: DndEffect;
}

export interface DndCampaignNode {
  title: string;
  x: number;
  y: number;
  /** What the room is like, always true: never mention monsters or loot
   *  that can go away (use `encounter` / `cleared` / `lootHint` for those). */
  description: string;
  /** Shown while every monster here is still alive. */
  encounter?: string;
  /** Shown once every monster here is dead. */
  cleared?: string;
  /** Shown once the monsters here have been talked down or moved on. */
  calm?: string;
  /** A hint at this room's `loot`, shown until the room has been searched. */
  lootHint?: string;
  monsters: DndMonster[];
  /** Exit direction (lowercase, e.g. "north"/"down") -> destination node id.
   *  Compass exits must agree with x/y on the map: east is +x, south is +y
   *  (the map is drawn north-up). "down"/"up"/"back" are not compass moves. */
  exits: Record<string, string>;
  loot?: string[];
  /** Found along with `loot` on a successful search. */
  treasure?: DndEffect;
  isGoal?: boolean;
  /** Chapter id; the map only shows the chapter you're in. */
  chapter?: string;
  /** A camp: full rests, and where you wake after a setback. */
  safe?: boolean;
  /** Exit direction -> the story flag that opens it, and why it's shut until then. */
  locks?: Record<string, { flag: string; text: string }>;
  npcs?: DndNpc[];
}

export interface DndRules {
  /** Combat rounds one "attack" email plays through. */
  roundsPerTurn: number;
  /** At 0 HP: the run ends, or you wake at the last camp having lost something. */
  onDefeat: "end" | "setback";
  /** Perception total needed to find what a room hides. */
  searchDc: number;
  /** Whether a failed search can be tried again. */
  retrySearch: boolean;
}

export interface DndCampaignDefinition {
  campaignName: string;
  schemaVersion: number;
  grid: { cols: number; rows: number };
  startNode: string;
  goalNode: string;
  nodes: Record<string, DndCampaignNode>;
  /** Defaults to the original rules: one round a turn, death is final. */
  rules?: DndRules;
  /** The opening paragraph on the welcome email (default: the first room's description). */
  intro?: string;
  chapters?: DndChapter[];
  allies?: DndAlly[];
  /** When present, the campaign is won by reaching one of these, not by clearing the goal room. */
  endings?: DndEnding[];
  /** Closing lines on the victory email, for the flags that were set. */
  epilogues?: ({ text: string } & DndCondition)[];
}

export interface DndCombatTracker {
  node: string | null;
  playerFirst: boolean | null;
  /** A barbarian's rage lasts until the fight is over. */
  raging?: boolean;
}

export type DndGameStatus = "awaiting_character" | "active" | "dead" | "won";

export interface DndGameState {
  currentNode: string;
  discoveredNodes: string[];
  defeatedMonsters: string[];
  /** Monster id -> remaining HP. Absent entries default to the monster's full HP. */
  monsterHp: Record<string, number>;
  searchedNodes: string[];
  combat: DndCombatTracker;
  status: DndGameStatus;
  turnCount: number;
  /** Story flags set so far. */
  flags: string[];
  /** Topics already settled, as "npc.topic". */
  settledTopics: string[];
  /** The last camp reached — where a setback wakes you. */
  camp: string | null;
  setbacks: number;
}

export interface DndTurnLogEntry {
  turn: number;
  /** The move as the parser understood it, e.g. "Attack the rat, then head east." */
  read: string;
  result: string;
}

/** Everything the email needs to render + the engine needs to update, absent
 *  the campaign definition itself (which is fixed/shared, not per-player). */
export interface DndPlayState {
  character: DndCharacter;
  gameState: DndGameState;
  turnLog: DndTurnLogEntry[];
}

export type DndAction = "attack" | "sneak" | "flee" | "dodge" | "none";

/** Totals the player rolled themselves and typed into their reply (modifiers
 *  already added). Anything absent/null is rolled by the engine instead. */
export interface DndPlayerRolls {
  initiative?: number | null;
  toHit?: number | null;
  damage?: number | null;
  stealth?: number | null;
  perception?: number | null;
  heal?: number | null;
  /** Persuasion, intimidation or deception — whichever the conversation calls for. */
  social?: number | null;
}

/** One interpreted move, as parsed from the player's email reply. At most one
 *  primary `action` resolves per turn; potion, search and moving through an
 *  exit can ride along with it. */
export interface DndTurnInput {
  action: DndAction;
  /** Exit direction to take this turn (lowercase, e.g. "north"/"down"). */
  exit?: string | null;
  drinkPotion?: boolean;
  search?: boolean;
  /** Name of the enemy to go for first. */
  target?: string | null;
  abilities?: DndAbilityId[];
  /** Topics to raise, as "npc.topic", in order. */
  talk?: string[];
  /** Someone to chat to without a listed topic (npc id). */
  talkTo?: string | null;
  /** Gear id to put on. */
  equip?: string | null;
  rest?: boolean;
  /** An explored room to walk back to; `exit` is then taken from there. */
  travelTo?: string | null;
  rolls?: DndPlayerRolls;
  /** One-line restatement of the move, echoed back in the next email and kept in the turn log. */
  summary?: string;
}

/** A filled-in character sheet, as parsed from a reply. Anything missing is
 *  filled by the dice: class picked at random, ability scores 4d6-drop-lowest. */
export interface DndCharacterSheetInput {
  name?: string | null;
  class?: string | null;
  scores?: Partial<Record<DndAbility, number | null>>;
}

/** One die roll (or player-supplied total) the engine resolved this turn —
 *  listed in the email so every number behind the story is checkable. */
export interface DndRollRecord {
  label: string;
  /** "you" = a total the player typed in; "dice" = rolled by the engine. */
  by: "you" | "dice";
  /** What was rolled, e.g. "1d20+5"; absent for player-supplied totals. */
  expr?: string;
  /** Raw faces; absent for player-supplied totals. */
  dice?: number[];
  total: number;
  /** Verdict shown next to the roll, e.g. "vs AC 15 — hit". */
  outcome?: string;
  /** Combat round, in campaigns where one email plays several. */
  round?: number;
}

export interface DndEngineResult {
  state: DndPlayState;
  /** What happened, mechanically: a line each. */
  events: string[];
  rolls: DndRollRecord[];
  /** Written story passages (speech, discoveries), shown word for word. */
  scenes: string[];
  /** Set when this turn opened a new chapter. */
  chapter?: DndChapter;
}
