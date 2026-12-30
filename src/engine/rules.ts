import type {
  DndAbility,
  DndAbilityId,
  DndCharacter,
  DndCharacterSheetInput,
  DndClassId,
  DndGear,
  DndSocialSkill,
} from "./types";

/** Shared 5e-lite rules data: martial class profiles, levels, class moves and
 *  gear, and the derivation from a rolled character sheet to a full character
 *  block. Martial classes only, no spells. */

export const ABILITIES: readonly DndAbility[] = [
  "strength",
  "dexterity",
  "constitution",
  "intelligence",
  "wisdom",
  "charisma",
];

interface DndClassProfile {
  hitDie: number;
  attackAbility: DndAbility;
  weapon: string;
  damageDie: string;
  ac: (mods: Record<DndAbility, number>) => number;
  inventory: string[];
  skills: string[];
  /** Best-to-worst ability order, for scores the dice rolled as a full set. */
  priority: DndAbility[];
}

const CLASS_PROFILES: Record<DndClassId, DndClassProfile> = {
  fighter: {
    hitDie: 10,
    attackAbility: "strength",
    weapon: "Longsword",
    damageDie: "1d8",
    ac: () => 18,
    inventory: ["Longsword", "Shield", "Chain mail", "Explorer's pack", "Health Potion x1"],
    skills: ["Persuasion"],
    priority: ["strength", "constitution", "charisma", "wisdom", "dexterity", "intelligence"],
  },
  rogue: {
    hitDie: 8,
    attackAbility: "dexterity",
    weapon: "Shortsword",
    damageDie: "1d6",
    ac: (m) => 11 + m.dexterity,
    inventory: ["Shortsword", "Shortbow", "Leather armor", "Thieves' tools", "Health Potion x1"],
    skills: ["Stealth", "Deception"],
    priority: ["dexterity", "constitution", "charisma", "wisdom", "intelligence", "strength"],
  },
  barbarian: {
    hitDie: 12,
    attackAbility: "strength",
    weapon: "Greataxe",
    damageDie: "1d12",
    ac: (m) => 10 + m.dexterity + m.constitution,
    inventory: ["Greataxe", "Handaxe x2", "Explorer's pack", "Health Potion x1"],
    skills: ["Intimidation"],
    priority: ["strength", "constitution", "dexterity", "wisdom", "charisma", "intelligence"],
  },
};

const DEFAULT_CLASS = "fighter" as const;

export const CLASS_IDS: readonly DndClassId[] = ["fighter", "rogue", "barbarian"];

/** One-line pitch per class — shown on the character-creation email and given
 *  to the reply parser so it can map "I want to be sneaky" onto a class. */
export const CLASS_SUMMARIES: Record<DndClassId, string> = {
  fighter:
    "d10 HP, chain mail + shield (AC 18), Longsword. Tough and reliable, and can catch a Second Wind.",
  rogue:
    "d8 HP, leather armour (AC 11 + DEX), Shortsword + bow. Expert at sneaking, lying and Sneak Attacks.",
  barbarian: "d12 HP, unarmoured (AC 10 + DEX + CON), Greataxe. Big hits, big health, bigger Rage.",
};

export const ABILITY_ABBREVIATIONS: Record<DndAbility, string> = {
  strength: "STR",
  dexterity: "DEX",
  constitution: "CON",
  intelligence: "INT",
  wisdom: "WIS",
  charisma: "CHA",
};

export function abilityMod(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function proficiencyBonus(level: number): number {
  return 2 + Math.max(0, Math.floor((level - 1) / 4));
}

export function normalizeClass(name: string | null | undefined): DndClassId {
  const key = (name ?? "").trim().toLowerCase();
  return key in CLASS_PROFILES ? (key as DndClassId) : DEFAULT_CLASS;
}

/** The roll bonuses the player adds to a d20 (or, for damage, to the weapon
 *  die) — what the email's character block lists and what the engine adds
 *  when it rolls on the player's behalf. */
export interface CharacterBonuses {
  toHit: number;
  damage: number;
  stealth: number;
  perception: number;
  initiative: number;
  social: Record<DndSocialSkill, number>;
}

function wornGear(ch: DndCharacter): DndGear[] {
  const worn = Object.values(ch.equipped);
  return ch.gear.filter((g) => worn.includes(g.id));
}

type GearBonus = "toHit" | "damage" | "ac" | "stealth" | "perception" | "social" | "maxHp";

function gearBonus(ch: DndCharacter, key: GearBonus): number {
  return wornGear(ch).reduce((sum, g) => sum + (g[key] ?? 0), 0);
}

export function characterBonuses(ch: DndCharacter): CharacterBonuses {
  const prof = proficiencyBonus(ch.level);
  const attackMod = ch.modifiers[ch.attackAbility];
  const duelling = classIdOf(ch) === "fighter" && ch.level >= 2 ? 2 : 0;
  const trained = (skill: string) => (ch.skillProficiencies.includes(skill) ? prof : 0);
  const social = (skill: DndSocialSkill, mod: number) =>
    mod + trained(skill) + gearBonus(ch, "social");
  return {
    toHit: attackMod + prof + gearBonus(ch, "toHit"),
    damage: attackMod + duelling + gearBonus(ch, "damage"),
    stealth: ch.modifiers.dexterity + trained("Stealth") + gearBonus(ch, "stealth"),
    perception: ch.modifiers.wisdom + trained("Perception") + gearBonus(ch, "perception"),
    initiative: ch.modifiers.dexterity,
    social: {
      Persuasion: social("Persuasion", ch.modifiers.charisma),
      // Muscle talks too.
      Intimidation: social("Intimidation", Math.max(ch.modifiers.charisma, ch.modifiers.strength)),
      Deception: social("Deception", ch.modifiers.charisma),
    },
  };
}

function classIdOf(ch: DndCharacter): DndClassId {
  return normalizeClass(ch.class);
}

// --- Levels --------------------------------------------------------------

/** Total XP needed for level 2, 3, 4 … — paced for the built-in adventures. */
export const LEVEL_XP: readonly number[] = [60, 180, 400, 750, 1250, 1950, 2900];
export const MAX_LEVEL = LEVEL_XP.length + 1;

export function levelForXp(xp: number): number {
  return 1 + LEVEL_XP.filter((needed) => xp >= needed).length;
}

/** XP at which the next level comes, or null at the cap. */
export function nextLevelXp(level: number): number | null {
  return LEVEL_XP[level - 1] ?? null;
}

/** What each level brings, beyond hit points: shown when you reach it. */
const LEVEL_FEATURES: Record<DndClassId, Record<number, string>> = {
  fighter: {
    2: "Action Surge (once per rest, attack twice as often for a round) and Duelling (+2 damage)",
    3: "Improved Critical: you now crit on 19 or 20",
    4: "+2 Strength",
    5: "Extra Attack: two attacks every round",
    6: "+2 Constitution",
    7: "a second use of Second Wind per rest",
    8: "+2 Strength",
  },
  rogue: {
    2: "Vanish: once per rest, enemies attack you at disadvantage for a whole turn's fighting",
    3: "Sneak Attack grows to 2d6",
    4: "+2 Dexterity",
    5: "Uncanny Dodge: the first hit on you each round does half damage; Sneak Attack grows to 3d6",
    6: "+2 Constitution",
    7: "a second use of Vanish per rest; Sneak Attack grows to 4d6",
    8: "+2 Dexterity",
  },
  barbarian: {
    2: "Reckless Attack: attack at advantage, but so do your enemies",
    3: "Frenzy: an extra attack in the round you start to rage",
    4: "+2 Strength",
    5: "Extra Attack: two attacks every round",
    6: "+2 Constitution",
    7: "a third Rage per full rest",
    8: "+2 Strength",
  },
};

export function levelFeature(ch: DndCharacter): string | undefined {
  return LEVEL_FEATURES[classIdOf(ch)][ch.level];
}

/** Recompute everything that follows from scores, level and worn gear. */
export function refreshCharacter(ch: DndCharacter): void {
  const profile = CLASS_PROFILES[classIdOf(ch)];
  for (const a of ABILITIES) ch.modifiers[a] = abilityMod(ch.scores[a]);
  const con = ch.modifiers.constitution;
  const perLevel = Math.max(1, profile.hitDie / 2 + 1 + con);
  const hadMax = ch.maxHp;
  ch.maxHp = Math.max(1, profile.hitDie + con) + (ch.level - 1) * perLevel + gearBonus(ch, "maxHp");
  // Growing tougher fills in the new hit points; losing some just caps you.
  ch.currentHp = Math.min(ch.maxHp, ch.currentHp + Math.max(0, ch.maxHp - hadMax));
  ch.ac = profile.ac(ch.modifiers) + gearBonus(ch, "ac");
  const weapon = ch.gear.find((g) => g.id === ch.equipped.weapon);
  ch.weapon = weapon?.name ?? profile.weapon;
}

/** Add XP, applying every level it earns. Returns a line per level gained. */
export function gainXp(ch: DndCharacter, amount: number): string[] {
  ch.xp += amount;
  const lines: string[] = [];
  while (ch.level < levelForXp(ch.xp)) {
    const before = ch.maxHp;
    ch.level += 1;
    if (ch.level === 4 || ch.level === 8) {
      ch.scores[ch.attackAbility] = Math.min(20, ch.scores[ch.attackAbility] + 2);
    }
    if (ch.level === 6) ch.scores.constitution = Math.min(20, ch.scores.constitution + 2);
    refreshCharacter(ch);
    const feature = levelFeature(ch);
    lines.push(
      `Level up! You are now level ${ch.level}: +${ch.maxHp - before} HP${feature ? `, and ${feature}` : ""}.`,
    );
  }
  return lines;
}

// --- Class moves -----------------------------------------------------------

export interface AbilityInfo {
  id: DndAbilityId;
  name: string;
  /** What it does, in a few words. */
  blurb: string;
  /** Uses per rest; Infinity = at will. */
  max: number;
  /** Only a full rest at a camp brings it back. */
  fullRestOnly?: boolean;
  left: number;
}

/** Barbarian rage's bonus to damage. */
export const RAGE_DAMAGE = 2;

/** The moves this hero can call on by name, with uses left. */
export function heroAbilities(ch: DndCharacter): AbilityInfo[] {
  const list: Omit<AbilityInfo, "left">[] = [];
  const lvl = ch.level;
  switch (classIdOf(ch)) {
    case "fighter":
      list.push({
        id: "second_wind",
        name: "Second Wind",
        blurb: `heal 1d10+${lvl} without losing your attack`,
        max: lvl >= 7 ? 2 : 1,
      });
      if (lvl >= 2)
        list.push({
          id: "action_surge",
          name: "Action Surge",
          blurb: "double your attacks for the first round",
          max: 1,
        });
      break;
    case "rogue":
      if (lvl >= 2)
        list.push({
          id: "vanish",
          name: "Vanish",
          blurb: "enemies attack you at disadvantage this turn",
          max: lvl >= 7 ? 2 : 1,
        });
      break;
    case "barbarian":
      list.push({
        id: "rage",
        name: "Rage",
        blurb: `+${RAGE_DAMAGE} damage and take half damage for the whole fight`,
        max: lvl >= 7 ? 3 : 2,
        fullRestOnly: true,
      });
      if (lvl >= 2)
        list.push({
          id: "reckless",
          name: "Reckless Attack",
          blurb: "attack at advantage, but so do your enemies",
          max: Infinity,
        });
      break;
  }
  return list.map((a) => ({ ...a, left: Math.max(0, a.max - (ch.abilitiesUsed[a.id] ?? 0)) }));
}

/** Always-on class features the engine applies in a fight. */
export interface CombatTraits {
  attacksPerRound: number;
  /** Lowest natural roll that crits. */
  critOn: number;
  /** Extra damage dice on the first hit each round, e.g. "2d6". */
  sneakAttack: string | null;
  /** The first hit taken each round does half damage. */
  uncannyDodge: boolean;
  /** An extra attack in the round a rage starts. */
  frenzy: boolean;
}

export function combatTraits(ch: DndCharacter): CombatTraits {
  const id = classIdOf(ch);
  const lvl = ch.level;
  return {
    attacksPerRound: id !== "rogue" && lvl >= 5 ? 2 : 1,
    critOn: id === "fighter" && lvl >= 3 ? 19 : 20,
    sneakAttack: id === "rogue" ? `${Math.ceil(lvl / 2)}d6` : null,
    uncannyDodge: id === "rogue" && lvl >= 5,
    frenzy: id === "barbarian" && lvl >= 3,
  };
}

// --- Gear --------------------------------------------------------------------

function gearWorth(g: DndGear): number {
  return (
    (g.toHit ?? 0) * 2 +
    (g.damage ?? 0) +
    (g.ac ?? 0) * 3 +
    (g.maxHp ?? 0) / 3 +
    ((g.stealth ?? 0) + (g.perception ?? 0) + (g.social ?? 0)) / 2
  );
}

/** "+1 to hit, +2 damage" */
export function describeGear(g: DndGear): string {
  const bits: [number | undefined, string][] = [
    [g.toHit, "to hit"],
    [g.damage, "damage"],
    [g.ac, "AC"],
    [g.maxHp, "max HP"],
    [g.stealth, "stealth"],
    [g.perception, "perception"],
    [g.social, "persuasion, intimidation and deception"],
  ];
  return bits
    .filter(([n]) => n)
    .map(([n, what]) => `+${n} ${what}`)
    .join(", ");
}

/** Take a piece of gear, putting it on if it beats what's in that slot. */
export function gainGear(ch: DndCharacter, item: DndGear): string {
  const base = CLASS_PROFILES[classIdOf(ch)].weapon;
  const gear = { ...item, name: item.name.replace("{weapon}", base) };
  if (ch.gear.some((g) => g.id === gear.id)) return `You already have the ${gear.name}.`;
  const current = ch.gear.find((g) => g.id === ch.equipped[gear.slot]);
  ch.gear.push(gear);
  if (current && gearWorth(current) >= gearWorth(gear)) {
    return `You gain the ${gear.name} (${describeGear(gear)}) and stow it: say "equip" to swap.`;
  }
  ch.equipped[gear.slot] = gear.id;
  refreshCharacter(ch);
  return `You gain the ${gear.name} (${describeGear(gear)}) and put it to use.`;
}

/** Arrange a full set of rolled scores the way this class would want them. */
export function arrangeScores(classId: DndClassId, rolled: number[]): Record<DndAbility, number> {
  const sorted = [...rolled].sort((a, b) => b - a);
  const scores = {} as Record<DndAbility, number>;
  CLASS_PROFILES[classId].priority.forEach((ability, i) => (scores[ability] = sorted[i]));
  return scores;
}

/** Short rests between full ones. */
export const SHORT_RESTS = 2;

/** Turn a rolled sheet (name, class, six ability scores) into a full level-1
 *  character block. Missing/garbled scores default to 10. */
export function deriveCharacter(sheet: DndCharacterSheetInput): DndCharacter {
  const classId = normalizeClass(sheet.class);
  const profile = CLASS_PROFILES[classId];

  const scores = {} as Record<DndAbility, number>;
  for (const ability of ABILITIES) {
    const raw = sheet.scores?.[ability];
    const value = typeof raw === "number" && Number.isFinite(raw) ? Math.trunc(raw) : 10;
    scores[ability] = Math.max(1, Math.min(20, value));
  }

  const modifiers = {} as Record<DndAbility, number>;
  for (const ability of ABILITIES) {
    modifiers[ability] = abilityMod(scores[ability]);
  }

  const maxHp = Math.max(1, profile.hitDie + modifiers.constitution);
  const name = (sheet.name ?? "").trim() || "Hero";

  return {
    name,
    class: classId.charAt(0).toUpperCase() + classId.slice(1),
    level: 1,
    maxHp,
    currentHp: maxHp,
    ac: profile.ac(modifiers),
    attackAbility: profile.attackAbility,
    weapon: profile.weapon,
    damageDie: profile.damageDie,
    inventory: [...profile.inventory],
    modifiers,
    scores,
    skillProficiencies: [...profile.skills],
    xp: 0,
    gold: 0,
    gear: [],
    equipped: {},
    abilitiesUsed: {},
    shortRests: SHORT_RESTS,
  };
}
