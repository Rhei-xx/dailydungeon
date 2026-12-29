import type { DndCampaignDefinition, DndEffect, DndGear, DndMonster } from "./types";

/**
 * "The Roots Below" — the sequel to the Sunken Vault, in three chapters.
 *
 * `{legend}` and `{legendClass}` stand for the last hero who cleared the Vault
 * (see `withLegend`), who went on down ahead of you.
 *
 * Writing rules (checked by campaign.test.ts): compass exits must match x/y
 * within a chapter, and `description` never names monsters, people or loot that
 * can go away. Balance is checked by `pnpm balance`, which plays it many times.
 */

type FoeStats = {
  hp: number;
  ac: number;
  hit: number;
  dmg: string;
  xp: number;
  dex?: number;
  sight?: number;
};
type FoeExtras = Pick<DndMonster, "when" | "unless" | "reward" | "attacks" | "proper">;

function foe(id: string, name: string, s: FoeStats, extra: FoeExtras = {}): DndMonster {
  return {
    id,
    name,
    hp: s.hp,
    ac: s.ac,
    attack: `+${s.hit} to hit, ${s.dmg}`,
    toHit: s.hit,
    damage: s.dmg,
    dexMod: s.dex ?? 1,
    passivePerception: s.sight ?? 10,
    xp: s.xp,
    ...extra,
  };
}

const gold = (n: number): { reward: DndEffect } => ({ reward: { gold: n } });

// --- Stat blocks -------------------------------------------------------------
const CAVE_RAT: FoeStats = { hp: 5, ac: 12, hit: 3, dmg: "1d4+1", xp: 10, dex: 2 };
const TWIG_BLIGHT: FoeStats = { hp: 6, ac: 12, hit: 3, dmg: "1d4+1", xp: 12, sight: 8 };
const VINE: FoeStats = { hp: 14, ac: 11, hit: 4, dmg: "1d6+1", xp: 25, dex: 0, sight: 8 };
const GRUB: FoeStats = { hp: 20, ac: 12, hit: 4, dmg: "1d6+2", xp: 30, dex: 0, sight: 9 };
const GOBLIN: FoeStats = { hp: 8, ac: 13, hit: 4, dmg: "1d6+1", xp: 15, dex: 2, sight: 9 };
const SENTINEL: FoeStats = { hp: 24, ac: 15, hit: 4, dmg: "1d8+1", xp: 40, dex: -1, sight: 8 };
const NOKKA: FoeStats = { hp: 18, ac: 14, hit: 5, dmg: "1d8+2", xp: 50, dex: 2, sight: 11 };
const SPORELING: FoeStats = { hp: 7, ac: 10, hit: 4, dmg: "1d4+2", xp: 15, dex: -1 };
const MOLD_MOTHER: FoeStats = { hp: 46, ac: 13, hit: 5, dmg: "1d10+2", xp: 120, dex: 0 };

const DROWNED: FoeStats = { hp: 15, ac: 12, hit: 5, dmg: "1d6+3", xp: 25, dex: 0, sight: 9 };
const MIMIC: FoeStats = { hp: 50, ac: 13, hit: 6, dmg: "2d6+3", xp: 110, dex: 0, sight: 12 };
const GRAFTED: FoeStats = { hp: 26, ac: 13, hit: 5, dmg: "1d8+3", xp: 40, dex: 1 };
const GARGOYLE: FoeStats = { hp: 32, ac: 15, hit: 5, dmg: "1d8+3", xp: 50, dex: 0, sight: 11 };
const SERPENT: FoeStats = { hp: 68, ac: 14, hit: 6, dmg: "2d6+4", xp: 130, dex: 3, sight: 11 };
const GRAFTED_KNIGHT: FoeStats = { hp: 36, ac: 16, hit: 6, dmg: "1d10+3", xp: 60, dex: 0 };
const ABBOT: FoeStats = { hp: 105, ac: 15, hit: 7, dmg: "1d10+4", xp: 250, dex: 1, sight: 13 };

const BARK_WIGHT: FoeStats = { hp: 44, ac: 15, hit: 7, dmg: "1d10+4", xp: 90, dex: 1, sight: 12 };
const THORN_HOUND: FoeStats = { hp: 28, ac: 14, hit: 7, dmg: "1d8+3", xp: 60, dex: 3, sight: 14 };
const GAOLER: FoeStats = { hp: 95, ac: 15, hit: 8, dmg: "3d8+4", xp: 200, dex: 0, sight: 12 };
const MEMORY: FoeStats = { hp: 46, ac: 16, hit: 7, dmg: "1d10+4", xp: 100, dex: 1, sight: 12 };
const ELDER: FoeStats = { hp: 110, ac: 15, hit: 9, dmg: "3d8+4", xp: 220, dex: -1, sight: 10 };
const SAPLING: FoeStats = { hp: 18, ac: 13, hit: 6, dmg: "1d6+3", xp: 40, dex: 2 };
const KINGSGUARD: FoeStats = { hp: 58, ac: 17, hit: 9, dmg: "2d8+5", xp: 130, dex: 1, sight: 13 };
const KING: FoeStats = { hp: 185, ac: 17, hit: 10, dmg: "2d8+7", xp: 500, dex: 2, sight: 15 };

// --- Gear ----------------------------------------------------------------------
const GEAR = {
  citadelWeapon: {
    id: "citadel_weapon",
    name: "Citadel {weapon}",
    slot: "weapon",
    toHit: 1,
    damage: 1,
  },
  grubCloak: { id: "grub_cloak", name: "Grubhide Cloak", slot: "trinket", stealth: 3, maxHp: 3 },
  rootsilk: { id: "rootsilk", name: "Rootsilk Lining", slot: "armor", ac: 1 },
  wardenPlate: { id: "warden_plate", name: "Drowned Warden's Harness", slot: "armor", ac: 2 },
  tidePearl: { id: "tide_pearl", name: "Tide Pearl", slot: "trinket", maxHp: 10 },
  moonsteel: {
    id: "moonsteel_weapon",
    name: "Moonsteel {weapon}",
    slot: "weapon",
    toHit: 2,
    damage: 2,
  },
  silverTongue: {
    id: "silver_tongue",
    name: "Silver Tongue Charm",
    slot: "trinket",
    social: 3,
    perception: 2,
  },
  stormstruck: {
    id: "stormstruck_weapon",
    name: "Stormstruck {weapon}",
    slot: "weapon",
    toHit: 3,
    damage: 4,
  },
  queensFavour: {
    id: "queens_favour",
    name: "Queen's Favour",
    slot: "trinket",
    maxHp: 14,
    ac: 1,
  },
} satisfies Record<string, DndGear>;

const RIBBON = "Tamsin's blue ribbon";
const TOKEN = "Skiv's notched earring";
const BELL = "The ferryman's bell";
const RING = "A queen's ring";

/** Wick's shelf, which grows as you go deeper. */
const potionTopic = {
  id: "potion",
  label: "buy a healing potion (20 gold)",
  keywords: "^(?!.*greater).*(buy|get|purchase).*\\bpotion",
  cost: 20,
  repeat: true,
  success: {
    text: "Wick polishes a red bottle on a sleeve and hands it over.",
    items: ["Health Potion x1"],
  },
};
const greaterPotionTopic = {
  id: "greater",
  label: "buy a greater healing potion (45 gold)",
  keywords: "(buy|get|purchase).*\\bgreater",
  cost: 45,
  repeat: true,
  success: {
    text: "Wick unlocks a second box for this one. The bottle is warm to the touch.",
    items: ["Greater Healing Potion x1"],
  },
};
const WICK_PERSONA =
  "Wick, an elderly halfling pedlar: dry, unhurried, fond of understatement, hides real worry behind prices.";
const ORIEL_PERSONA =
  "Sister Oriel, a lamp-keeper priest: tired, exact, kind in deeds rather than words.";

export const ROOTS_BELOW_CAMPAIGN: DndCampaignDefinition = {
  campaignName: "The Roots Below",
  schemaVersion: 1,
  grid: { cols: 5, rows: 7 },
  startNode: "root_stair",
  goalNode: "seed_chamber",
  rules: { roundsPerTurn: 3, onDefeat: "setback", searchDc: 10, retrySearch: true },
  intro:
    "The Sunken Vault is quiet now. {legend} the {legendClass} saw to that, and then found a stair under the white tree and went down it. That was the last anyone saw of them.\n\nSince then the tree has begun to bloom. In Harrowmere, the village above, people lie down to sleep and wake with bark on their hands, or do not wake at all. Someone has to follow the roots to wherever they go. You have a rope, a lamp and a weapon. It will have to do.",
  chapters: [
    {
      id: "undergrove",
      title: "Chapter One: The Undergrove",
      intro:
        "Below the tree the earth is hollow and growing. Something down here is feeding the roots, and it has stopped being careful about what it feeds them.",
    },
    {
      id: "drowned",
      title: "Chapter Two: The Drowned Quarter",
      intro:
        "The stair ends at black water and rooftops: a whole district of the old citadel, sunk with its lamps still lit. The people here did not all drown. Some of them made an arrangement.",
    },
    {
      id: "heartwood",
      title: "Chapter Three: The Heartwood",
      intro:
        "The walls are no longer stone. You are inside the tree, or under its thoughts, and it has noticed you. Somewhere below, a king has been sitting very still for three hundred years.",
    },
  ],
  allies: [
    {
      flag: "skiv_ally",
      name: "Skiv",
      toHit: 4,
      damage: "1d6+2",
      nodes: ["midden", "old_armory", "mother_spore"],
    },
    {
      flag: "legend_free",
      name: "{legend}",
      toHit: 7,
      damage: "1d8+4",
      nodes: ["memory_court", "lightning_scar", "kingsguard_stair", "hollow_throne"],
    },
  ],
  endings: [
    {
      flag: "ending_burn",
      title: "The seed burns",
      text: "You hold the lamp to it until it catches. It burns white, without smoke, and the voice does not cry out; it only gets quieter. Far above, in Harrowmere, bark flakes from sleeping hands. By spring the white tree is a dead tree, and children dare each other to touch it. Nobody dreams of the king again.",
    },
    {
      flag: "ending_plant",
      title: "The seed goes up into the light",
      text: "You carry it up through every room you bled in, wrapped in your cloak, and plant it on the hill above Harrowmere where there is wind and rain and nobody to grieve at it. It comes up green. The old tree lets go of its sleepers one by one, like someone setting down heavy bags. In summer there is shade on that hill, and people say it is a good place to think.",
    },
    {
      flag: "ending_crown",
      title: "The throne is not empty for long",
      text: "The crown fits. That is the first surprise. The second is how much you can feel: every root, every sleeper, every small light in Harrowmere. You let them go, all of them, because you can. Then you sit down, only for a moment. The village wakes. The tree blooms on. Now and then someone climbs down to thank you, and you are always, very politely, at home.",
    },
  ],
  epilogues: [
    {
      when: ["tamsin_free", "corin_turned"],
      text: "Tamsin and Corin open their mother's bakery again, and argue in it every day.",
    },
    {
      when: ["tamsin_free"],
      unless: ["corin_turned"],
      text: "Tamsin sets two places at the table all winter. In spring she sets one.",
    },
    {
      when: ["nokka_truce"],
      text: "Nokka's goblins hold the root stair now, and charge a fair toll. The nearest thing Harrowmere has to an army is very short.",
    },
    {
      when: ["skiv_ally"],
      text: "Skiv tells everyone about the Mold Mother. In Skiv's version, you helped.",
    },
    {
      when: ["hesk_free"],
      text: "On still nights a bell rings once on the black water, and is content.",
    },
    {
      when: ["legend_free"],
      text: "{legend} walks out under their own power, squints at the sun, and asks what year it is.",
    },
    {
      unless: ["legend_free"],
      text: "Nobody finds {legend}. There is a place in the amber cells where the light looks like someone sleeping.",
    },
    {
      when: ["true_name"],
      text: "Someone has carved two names side by side at the foot of the stair: Aldren and Ysolde.",
    },
  ],
  nodes: {
    // ===================== Chapter One: The Undergrove =====================
    root_stair: {
      title: "The Root Stair",
      chapter: "undergrove",
      x: 2,
      y: 0,
      description:
        "Living roots have grown into a spiral stair under the white tree. They are warm, and they give a little underfoot. {legend}'s initials are cut into the last step, neat and recent. Lamplight shows to the south.",
      monsters: [],
      exits: { south: "lantern_camp" },
    },
    lantern_camp: {
      title: "Lantern Camp",
      chapter: "undergrove",
      x: 2,
      y: 1,
      safe: true,
      description:
        "Someone has hung a dozen lanterns from the roots and made a camp of the dry ground between them: bedrolls, a kettle, a handcart with too many drawers. Nothing that lives down here seems to like the light.",
      monsters: [],
      npcs: [
        {
          id: "wick",
          name: "Wick",
          aka: "wick|pedlar|peddler|halfling|merchant|trader|shopkeeper",
          look: "Wick, an old halfling pedlar, sits on the cart's tailboard mending a lantern.",
          persona: WICK_PERSONA,
          smalltalk:
            "Wick listens with one eye on the lantern. \"Mm. Well. Rest here as long as you like, it's the only thing I don't charge for.\"",
          topics: [
            {
              id: "legend",
              label: "ask about {legend}",
              keywords: "{legend}|other hero|came before|went down",
              success: {
                text: '"Came through a while back. Bought every lamp I had, paid double, and said if they weren\'t up in a week I should stop waiting." Wick bites off a thread. "I\'m bad at being told what to do."',
                xp: 5,
              },
            },
            {
              id: "tree",
              label: "ask what is wrong with the tree",
              keywords: "tree|bloom|sleep|bark|root|wrong",
              success: {
                text: '"The roots go down through goblin country to a thing called the Mold Mother. She rots what falls, the tree drinks it. Used to be leaves. Now it\'s people." Wick points south with the needle. "Goblins hate her more than you do. Worth knowing before you start swinging."',
                xp: 5,
                flags: ["knows_mother"],
              },
            },
            potionTopic,
            {
              id: "rootsilk",
              label: "buy a Rootsilk Lining for your armour, +1 AC (45 gold)",
              keywords: "(buy|get|purchase).*(rootsilk|lining|armou?r)",
              cost: 45,
              success: {
                text: "Wick measures you by eye, sighs, and starts stitching.",
                gear: [GEAR.rootsilk],
              },
            },
          ],
        },
        {
          id: "tamsin_camp",
          name: "Tamsin",
          aka: "tamsin|villager",
          look: "Tamsin is asleep by the kettle, bark still peeling from her wrists.",
          persona: "Tamsin, a baker's daughter from Harrowmere: blunt, shaken, brave about it.",
          smalltalk: 'Tamsin wakes long enough to say, "Find Corin. Please," and is gone again.',
          when: ["tamsin_free"],
          topics: [],
        },
      ],
      exits: { north: "root_stair", south: "fungal_gallery", east: "drip_tunnel" },
    },
    drip_tunnel: {
      title: "The Drip Tunnel",
      chapter: "undergrove",
      x: 3,
      y: 1,
      description:
        "Water ticks from the ceiling into a long shallow pool. Old crates have been stacked to make a walkway, not very well.",
      encounter: "Two cave rats the size of terriers look up from something they were sharing.",
      cleared: "The rats float in the shallow pool.",
      lootHint: "One of the crates still has its lid nailed down.",
      monsters: [foe("drip_rat_a", "Cave Rat", CAVE_RAT), foe("drip_rat_b", "Cave Rat", CAVE_RAT)],
      loot: ["Health Potion x1"],
      treasure: { gold: 12 },
      exits: { west: "lantern_camp", south: "weeping_wall" },
    },
    weeping_wall: {
      title: "The Weeping Wall",
      chapter: "undergrove",
      x: 3,
      y: 2,
      description:
        "A wall of woven roots sweats clear sap. Pods the size of coffins hang in it. Most of them are empty.",
      encounter: "One pod is not, and the strangling vine that guards it uncoils from the wall.",
      cleared: "The vine lies in slack loops on the floor.",
      monsters: [foe("vine", "Strangling Vine", VINE)],
      npcs: [
        {
          id: "tamsin",
          name: "Tamsin",
          aka: "tamsin|woman|villager|prisoner|pod",
          look: 'A young woman is sealed in the nearest pod to the chin, bark climbing her throat. Her eyes are open. "Tamsin," she whispers. "From the bakery."',
          persona: "Tamsin, a baker's daughter from Harrowmere: blunt, shaken, brave about it.",
          smalltalk: '"Less talking," Tamsin whispers. "More cutting."',
          unless: ["tamsin_free"],
          topics: [
            {
              id: "free",
              label: "cut Tamsin free",
              keywords: "free|cut|release|rescue|save|help (her|tamsin)|open the pod",
              success: {
                text: 'The pod opens like wet bread and Tamsin falls out swearing. "My brother Corin went down there on purpose. He thinks it\'s holy." She pulls a blue ribbon from her hair and pushes it into your hand. "Show him this. Tell him I\'m angry." She limps off north toward the lanterns.',
                flags: ["tamsin_free"],
                items: [RIBBON],
                xp: 30,
              },
            },
          ],
        },
      ],
      exits: { north: "drip_tunnel", west: "fungal_gallery" },
    },
    fungal_gallery: {
      title: "The Fungal Gallery",
      chapter: "undergrove",
      x: 2,
      y: 2,
      description:
        "Shelves of pale fungus climb out of sight, glowing faintly. Paths lead off every way, and small feet have worn all of them.",
      encounter: "Two twig blights unfold from among the stalks, clicking to each other.",
      cleared: "What is left of the twig blights would make decent kindling.",
      lootHint: "Something glints under the lowest shelf.",
      monsters: [
        foe("gallery_blight_a", "Twig Blight", TWIG_BLIGHT),
        foe("gallery_blight_b", "Twig Blight", TWIG_BLIGHT),
      ],
      treasure: { gold: 15 },
      exits: {
        north: "lantern_camp",
        east: "weeping_wall",
        west: "skivs_hollow",
        south: "goblin_gate",
      },
    },
    skivs_hollow: {
      title: "A Very Small Hideout",
      chapter: "undergrove",
      x: 1,
      y: 2,
      description:
        "A hollow behind a curtain of moss, just big enough for one person to be miserable in. There is a blanket, a stolen saucepan, and a row of tally marks scratched on the wall.",
      monsters: [],
      npcs: [
        {
          id: "skiv",
          name: "Skiv",
          aka: "skiv|goblin|deserter",
          look: 'A skinny goblin holds the saucepan at you like a sword. "Skiv\'s not here," says Skiv.',
          persona:
            "Skiv, a goblin deserter who speaks of themself in the third person: jumpy, vain, loyal once fed.",
          smalltalk: '"Skiv has no opinion," says Skiv, who clearly does.',
          unless: ["skiv_gone", "skiv_ally"],
          topics: [
            {
              id: "why",
              label: "ask why Skiv is hiding",
              keywords: "why|hiding|hide|what happened|who are you",
              success: {
                text: '"Chief Nokka says: Skiv, feed the Mold Mother. Skiv says: feed her what? Nokka says: guess." The saucepan droops. "Skiv ran. Nokka is not bad. Nokka is scared. Scared is worse."',
                flags: ["knows_nokka"],
                xp: 10,
              },
            },
            {
              id: "recruit",
              label: "persuade Skiv to come and fight the Mold Mother with you",
              keywords: "join|come with|help (me|us)|fight with|recruit|together",
              check: { skill: "Persuasion", dc: 10 },
              success: {
                text: "Skiv considers the hollow, the blanket, and you. \"Skiv will come. Skiv will stand slightly behind.\" An earring is pressed into your hand. \"For Nokka. Says Skiv is sorry. Password at the gate is 'mushroom'. It is always 'mushroom'.\"",
                flags: ["skiv_ally", "goblin_password"],
                items: [TOKEN],
                xp: 25,
              },
              fail: {
                text: '"No. Skiv has done brave before. Did not care for it." But a small hand pushes an earring at you anyway. "Give Nokka this. Password is \'mushroom\'. Now go away, you are loud."',
                flags: ["goblin_password"],
                items: [TOKEN],
                xp: 10,
              },
            },
            {
              id: "threaten",
              label: "scare the gate password out of Skiv",
              keywords: "threat|scare|intimidat|frighten|or else",
              unless: ["goblin_password"],
              check: { skill: "Intimidation", dc: 9 },
              success: {
                text: "\"'Mushroom'! It's 'mushroom'!\" The curtain of moss swings, and there is nobody behind it any more, only a saucepan and six gold pieces.",
                flags: ["goblin_password", "skiv_gone"],
                gold: 6,
                xp: 15,
              },
              fail: {
                text: "Skiv throws the saucepan, hits you with it, and is gone through a gap you could not fit an arm in.",
                flags: ["skiv_gone"],
              },
            },
          ],
        },
      ],
      exits: { east: "fungal_gallery", south: "midden" },
    },
    midden: {
      title: "The Midden",
      chapter: "undergrove",
      x: 1,
      y: 3,
      description:
        "Generations of goblin rubbish, deep enough to have weather. Bones, boots, half a door.",
      encounter: "The heap shrugs, and a midden grub as long as a rowing boat slides out of it.",
      cleared: "The grub has deflated across the heap. Its hide looks tougher than most leather.",
      lootHint:
        "With patience, a cloak could be made of that hide, and people do throw away the oddest things.",
      monsters: [foe("grub", "Midden Grub", GRUB)],
      treasure: { gear: [GEAR.grubCloak], gold: 14 },
      exits: { north: "skivs_hollow", east: "goblin_gate" },
    },
    goblin_gate: {
      title: "The Goblin Gate",
      chapter: "undergrove",
      x: 2,
      y: 3,
      description:
        "A gate made of other people's doors, lashed together and hung with bells. A painted board reads KEEP OUT in four languages, three of them misspelled.",
      encounter: "Two goblin sentries scramble up from a dice game and level their spears.",
      cleared: "The dice game is over. The sentries lie where they fell beside it.",
      calm: '"Mushroom," you say. The guards look at each other, shrug, and go back to their dice. The gate stands open.',
      monsters: [
        foe("gate_a", "Goblin Sentry", GOBLIN, { unless: ["goblin_password"], ...gold(4) }),
        foe("gate_b", "Goblin Sentry", GOBLIN, { unless: ["goblin_password"], ...gold(4) }),
      ],
      exits: {
        north: "fungal_gallery",
        west: "midden",
        east: "old_armory",
        south: "feast_hall",
      },
    },
    old_armory: {
      title: "The Old Armoury",
      chapter: "undergrove",
      x: 3,
      y: 3,
      description:
        "Citadel stonework, older than the goblins. Racks stand empty along both walls, and a scratched line on the floor marks where the goblins stop.",
      encounter:
        "At the far end a suit of armour stands guard over a sealed case. It turns its empty helm to face you.",
      cleared: "The rusted sentinel lies in pieces, each piece still at attention.",
      lootHint: "The sealed case is still on its stand.",
      monsters: [foe("sentinel", "Rusted Sentinel", SENTINEL)],
      treasure: { gear: [GEAR.citadelWeapon], gold: 10 },
      exits: { west: "goblin_gate" },
    },
    feast_hall: {
      title: "The Feast Hall",
      chapter: "undergrove",
      x: 2,
      y: 4,
      description:
        "A long low hall with a long low table, laid for forty and used by far fewer. The air from the south passage smells sweet and wrong.",
      encounter:
        'Chief Nokka stands on the table with an axe in each hand and two bodyguards below. "Talk fast," says Nokka, "or don\'t."',
      cleared: "Nobody is left at the table. Nokka's axes lie crossed on the boards.",
      calm: "Goblins drift back to the table, giving you room and the occasional nod.",
      monsters: [
        foe("nokka", "Nokka", NOKKA, {
          proper: true,
          unless: ["nokka_truce"],
          reward: { gold: 25, flags: ["nokka_dead"] },
        }),
        foe("hall_a", "Goblin Bodyguard", GOBLIN, { unless: ["nokka_truce"] }),
        foe("hall_b", "Goblin Bodyguard", GOBLIN, { unless: ["nokka_truce"] }),
      ],
      npcs: [
        {
          id: "nokka",
          name: "Nokka",
          aka: "nokka|chief|goblin",
          look: "Chief Nokka watches you the way a cook watches a pot.",
          persona:
            "Chief Nokka, goblin leader: short sentences, no patience, frightened for the clan and furious about it.",
          smalltalk: '"Did not ask," says Nokka.',
          unless: ["nokka_dead"],
          parley: true,
          topics: [
            {
              id: "token",
              label: "give Nokka Skiv's earring",
              keywords: "earring|token|skiv",
              gives: TOKEN,
              unless: ["nokka_truce"],
              success: {
                text: 'Nokka turns the earring over for a long time. "Skiv said no to me. Nobody says no to me." The axes go down. "Skiv was right. Sit. Eat something. Then go kill her."',
                flags: ["nokka_truce"],
                xp: 80,
              },
            },
            {
              id: "enemy",
              label: "persuade Nokka that the Mold Mother is the real enemy",
              keywords:
                "enemy|truce|peace|mold mother|mother|persuade|reason|ally|alliance|negotiate|parley",
              unless: ["nokka_truce"],
              check: { skill: "Persuasion", dc: 12 },
              success: {
                text: '"She took eleven of mine," says Nokka at last. "I counted. I count every night." The axes go down. "You go south. We do not stop you. That is the whole deal."',
                flags: ["nokka_truce"],
                xp: 80,
              },
              fail: {
                text: '"Pretty," says Nokka. "Eleven of mine heard pretty things too." And jumps.',
              },
            },
            {
              id: "cow",
              label: "stare Nokka down",
              keywords: "stare|threat|intimidat|scare|back down|surrender|yield",
              unless: ["nokka_truce"],
              check: { skill: "Intimidation", dc: 14 },
              success: {
                text: 'It is very quiet. One bodyguard puts a spear down, then the other. Nokka looks at them, and at you, and spits. "Fine. South. Go be frightening at her."',
                flags: ["nokka_truce"],
                xp: 80,
              },
              fail: {
                text: "Nokka laughs so hard the table shakes, and is still laughing when the first axe comes round.",
              },
            },
            {
              id: "fire",
              label: "ask Nokka for help against the Mold Mother",
              keywords: "help|fire|oil|support|warriors",
              when: ["nokka_truce"],
              success: {
                text: '"Not warriors. No more of mine go in there." Nokka kicks a barrel. "Lamp oil. We burn her little ones out from the side tunnels when you go in. She will be alone. First time in years."',
                flags: ["goblin_fire"],
                xp: 10,
              },
            },
          ],
        },
      ],
      exits: { north: "goblin_gate", west: "moon_pool", south: "mother_spore" },
    },
    moon_pool: {
      title: "The Moon Pool",
      chapter: "undergrove",
      x: 1,
      y: 4,
      safe: true,
      description:
        "A crack in the rock lets down one thread of real moonlight, a very long way, into a pool as clear as glass. The rot has not reached here. You could sleep.",
      lootHint: "Coins shine on the bottom of the pool, wishes nobody collected.",
      monsters: [],
      loot: ["Health Potion x1"],
      treasure: { gold: 18 },
      exits: { east: "feast_hall" },
    },
    mother_spore: {
      title: "The Rotting Cradle",
      chapter: "undergrove",
      x: 2,
      y: 5,
      description:
        "The great root comes down through the ceiling here and spreads into a basin of black mulch, and drinks. The walls breathe. A stair, very old and very wet, drops away beneath the basin's lip.",
      encounter:
        "The Mold Mother fills the basin, soft and vast and patient, and a hundred little mouths say hello with your own voice.",
      cleared: "The basin holds only mulch now, and the great root hangs over it, dry.",
      monsters: [
        foe("mold_mother", "Mold Mother", MOLD_MOTHER, {
          reward: {
            flags: ["mold_mother_dead"],
            gold: 30,
            items: ["Health Potion x1"],
            text: "She comes apart without a sound. The great root shudders, all the way up, and lets go of the basin. Below, something that had been held shut is not shut any more.",
          },
        }),
        foe("sporeling_a", "Sporeling", SPORELING, { unless: ["goblin_fire"] }),
        foe("sporeling_b", "Sporeling", SPORELING, { unless: ["goblin_fire"] }),
      ],
      exits: { north: "feast_hall", down: "broken_quay" },
      locks: {
        down: {
          flag: "mold_mother_dead",
          text: "The stair down is under the Mold Mother. There is no way to it while she lives.",
        },
      },
    },

    // ================= Chapter Two: The Drowned Quarter =================
    broken_quay: {
      title: "The Broken Quay",
      chapter: "drowned",
      x: 0,
      y: 1,
      description:
        "The stair comes out on a stone quay beside water without a ripple. Rooftops stand out of it in rows, and in some of the windows, below the surface, there are lamps.",
      encounter:
        "One of the drowned hauls itself up the quay steps, streaming, to see who has come.",
      cleared: "The drowned thing has slid back to the lowest step, and stayed there.",
      monsters: [foe("quay_drowned", "Drowned Lodger", DROWNED)],
      exits: { up: "mother_spore", east: "shrine_of_lamps" },
    },
    shrine_of_lamps: {
      title: "The Shrine of Lamps",
      chapter: "drowned",
      x: 1,
      y: 1,
      safe: true,
      description:
        "A round chapel on the only dry hill in the district. Every surface holds a lamp, and every lamp is lit. The pews have been pushed together into beds.",
      monsters: [],
      npcs: [
        {
          id: "oriel",
          name: "Sister Oriel",
          aka: "oriel|sister|priest|nun|keeper",
          look: "Sister Oriel goes from lamp to lamp with a jug of oil and does not spill any.",
          persona: ORIEL_PERSONA,
          smalltalk:
            '"Sit, if you\'re going to talk," says Oriel. "You\'re dripping on Saint Emmet."',
          topics: [
            {
              id: "grafted",
              label: "ask who the Grafted are",
              keywords: "graft|cult|who are they|arrangement|abbey",
              success: {
                text: '"My congregation, once. Abbot Vell found that if you let the root in, you don\'t drown, and you don\'t grieve. He left out that you don\'t do anything else either." She fills a lamp. "The abbey is across the water. The way down is under his altar. It would be."',
                xp: 15,
              },
            },
            {
              id: "ferry",
              label: "ask how to cross to the abbey",
              keywords: "cross|ferry|water|boat|island|get to",
              success: {
                text: "\"Hesk's ferry, east past the canal. He died at the oar and hasn't noticed, or hasn't minded. He'll want forty gold, or his bell back. The gargoyles took it to the tower, south-west of the canal. They like shiny things and they do not like you.\"",
                xp: 15,
              },
            },
            {
              id: "legend",
              label: "ask about {legend}",
              keywords: "{legend}|other hero|came before",
              success: {
                text: "\"They lit a lamp for somebody and wouldn't say who. Then they went down past the altar with the Abbot's knights behind them.\" Oriel nods at a small lamp near the door. \"It's still burning. I don't fill that one.\"",
                xp: 15,
              },
            },
          ],
        },
        {
          id: "wick2",
          name: "Wick",
          aka: "wick|pedlar|peddler|halfling|merchant|trader|shopkeeper",
          look: "Wick has got the whole handcart down here somehow, and declines to discuss it.",
          persona: WICK_PERSONA,
          smalltalk:
            '"Followed the smell of custom," says Wick. "Mind the third step. It isn\'t there."',
          topics: [
            potionTopic,
            greaterPotionTopic,
            {
              id: "tongue",
              label:
                "buy a Silver Tongue Charm, +3 persuasion, intimidation and deception (50 gold)",
              keywords: "(buy|get|purchase).*(tongue|charm)",
              cost: 50,
              success: {
                text: '"Belonged to a lawyer," says Wick, holding it at arm\'s length.',
                gear: [GEAR.silverTongue],
              },
            },
          ],
        },
      ],
      exits: {
        west: "broken_quay",
        north: "flooded_market",
        east: "canal_street",
        south: "bell_tower",
      },
    },
    flooded_market: {
      title: "The Flooded Market",
      chapter: "drowned",
      x: 1,
      y: 0,
      description:
        "Knee-deep water between rows of stalls, their awnings gone to lace. The scales on one counter are still perfectly balanced.",
      encounter: "Three drowned lodgers are shopping. They put down their baskets.",
      cleared: "The last of the lodgers lie under the water, baskets beside them.",
      lootHint: "There must be a cash box behind one of these counters.",
      monsters: [
        foe("market_a", "Drowned Lodger", DROWNED),
        foe("market_b", "Drowned Lodger", DROWNED),
        foe("market_c", "Drowned Lodger", DROWNED),
      ],
      loot: ["Health Potion x1"],
      treasure: { gold: 40 },
      exits: { south: "shrine_of_lamps", east: "counting_house" },
    },
    counting_house: {
      title: "The Counting House",
      chapter: "drowned",
      x: 2,
      y: 0,
      description:
        "A banker's hall with a marble floor and a gallery of ledgers. The great vault door stands wide open, which in a bank is never a good sign.",
      encounter:
        "In the middle of the vault sits a single iron strongbox. It has shifted slightly closer since you came in.",
      cleared: "The mimic lies split along its lid, and it has not digested everything.",
      lootHint: "There is something bulky at the back of the vault, under a sheet.",
      monsters: [foe("mimic", "Strongbox Mimic", MIMIC, gold(45))],
      treasure: { gear: [GEAR.wardenPlate], gold: 20 },
      exits: { west: "flooded_market", south: "canal_street" },
    },
    canal_street: {
      title: "Canal Street",
      chapter: "drowned",
      x: 2,
      y: 1,
      description:
        "Tall narrow houses lean together over a black canal. White rootlets run along the walls at hand height, like banisters.",
      encounter:
        "Two of the Grafted come along the street trailing their fingers on the rootlets. Bark covers half of each face. The other half smiles.",
      cleared: "The two Grafted lie by the canal. Without the root, they look like anybody.",
      monsters: [
        foe("canal_a", "Grafted Pilgrim", GRAFTED, gold(8)),
        foe("canal_b", "Grafted Pilgrim", GRAFTED, gold(8)),
      ],
      exits: {
        west: "shrine_of_lamps",
        north: "counting_house",
        east: "ferry_landing",
        south: "scriptorium",
      },
    },
    bell_tower: {
      title: "The Bell Tower",
      chapter: "drowned",
      x: 1,
      y: 2,
      description:
        "The top of a tower whose bottom is a long way under water. The bell frame is empty, and the ledges are heaped with buckles, spoons and spectacles.",
      encounter:
        "Two of the ledges have gargoyles on them. Both of the gargoyles have just blinked.",
      cleared: "The gargoyles are rubble, which is at least a natural state for them.",
      lootHint: "Somewhere in that hoard there is something bell-shaped.",
      monsters: [foe("garg_a", "Gargoyle", GARGOYLE), foe("garg_b", "Gargoyle", GARGOYLE)],
      loot: [BELL],
      treasure: { gold: 25 },
      exits: { north: "shrine_of_lamps", east: "scriptorium" },
    },
    scriptorium: {
      title: "The Scriptorium",
      chapter: "drowned",
      x: 2,
      y: 2,
      description:
        "Rows of writing desks, and at every desk a book, and in every book the same sentence, over and over, in different hands: I AM NOT SAD.",
      encounter: "Two Grafted scribes rise from their desks, pens held like knives.",
      cleared: "The scribes are slumped at their desks. The ink has run.",
      monsters: [
        foe("scribe_a", "Grafted Scribe", GRAFTED),
        foe("scribe_b", "Grafted Scribe", GRAFTED),
      ],
      npcs: [
        {
          id: "corin",
          name: "Corin",
          aka: "corin|brother|boy|young man|novice",
          look: "A young man in a novice's robe has backed into the corner with a book held to his chest. He has Tamsin's chin, and only a little bark, behind one ear.",
          persona:
            "Corin, a grieving young novice from Harrowmere: gentle, stubborn, repeating things he half believes.",
          smalltalk: '"I\'m not sad," Corin says. "I used to be so sad."',
          unless: ["corin_settled"],
          topics: [
            {
              id: "ribbon",
              label: "show Corin his sister's ribbon",
              keywords: "ribbon|tamsin|sister",
              gives: RIBBON,
              success: {
                text: 'He holds it a long time. "Is she angry?" Very. He laughs, and then he is crying, properly, with his whole face, and the bark behind his ear cracks and drops off. "The acolytes will listen to me. I\'ll get them out of the abbey before you go in. Tell Tamsin I\'m coming home."',
                flags: ["corin_settled", "corin_turned"],
                xp: 60,
              },
            },
            {
              id: "persuade",
              label: "persuade Corin to leave the Grafted",
              keywords: "persuade|leave|come home|convince|join|abbot|grief|sad",
              check: { skill: "Persuasion", dc: 13 },
              success: {
                text: 'You talk about grief for a while, badly, the way anyone does. Somewhere in the middle he puts the book down. "It\'s supposed to hurt, isn\'t it," says Corin. "The acolytes should hear that. I\'ll get them out of the abbey before you come."',
                flags: ["corin_settled", "corin_turned"],
                xp: 60,
              },
              fail: {
                text: '"You sound sad," Corin says kindly, and slips out by a door you had not noticed, toward the abbey.',
                flags: ["corin_settled"],
              },
            },
          ],
        },
      ],
      exits: { north: "canal_street", west: "bell_tower", south: "cistern" },
    },
    cistern: {
      title: "The Great Cistern",
      chapter: "drowned",
      x: 2,
      y: 3,
      description:
        "A forest of pillars standing in deep water, with a walkway one stone wide. Your lamp shows the nearest pillars. The echo suggests a great many more.",
      encounter:
        "A ripple comes toward you between the pillars, with a blackwater serpent under it.",
      cleared: "The serpent hangs in the water between two pillars, slowly turning.",
      lootHint: "Something pale gleams at the foot of the walkway, in the thing's nest.",
      monsters: [foe("serpent", "Blackwater Serpent", SERPENT)],
      treasure: { gear: [GEAR.moonsteel, GEAR.tidePearl], gold: 30 },
      exits: { north: "scriptorium" },
    },
    ferry_landing: {
      title: "The Ferry Landing",
      chapter: "drowned",
      x: 3,
      y: 1,
      description:
        "A jetty, a bollard worn to a waist, and a flat black boat. Across the water to the east stands an abbey with one lit window.",
      monsters: [],
      npcs: [
        {
          id: "hesk",
          name: "Hesk",
          aka: "hesk|ferryman|boatman|ghost",
          look: "The ferryman, Hesk, leans on his pole. You can see the abbey through him.",
          persona:
            "Hesk, a ghostly ferryman: slow, formal, professional pride intact, has not noticed how long it has been.",
          smalltalk: '"Fare first," says Hesk. "Then weather. Then, if you like, opinions."',
          unless: ["hesk_free"],
          topics: [
            {
              id: "bell",
              label: "give Hesk his bell",
              keywords: "bell",
              gives: BELL,
              success: {
                text: 'He hangs it on its hook and rings it, once. The sound goes out over the water and does not come back, and he listens until it is quite gone. "Ah," says Hesk. "That\'s the last crossing, then. In you get." When you step out on the far side there is nobody in the boat, and it is yours.',
                flags: ["ferry_paid", "hesk_free"],
                xp: 50,
              },
            },
            {
              id: "pay",
              label: "pay the fare (40 gold)",
              keywords: "pay|fare|gold|coin",
              cost: 40,
              unless: ["ferry_paid"],
              success: {
                text: 'He bites every coin. "Return\'s included," says Hesk. "Not that they generally do."',
                flags: ["ferry_paid"],
                xp: 20,
              },
            },
            {
              id: "bluff",
              label: "convince Hesk you already paid",
              keywords: "already paid|lie|bluff|trick|deceive|convince",
              unless: ["ferry_paid"],
              check: { skill: "Deception", dc: 14 },
              success: {
                text: 'Hesk thinks back over a very great many crossings. "Must have done," he decides. "In you get."',
                flags: ["ferry_paid"],
                xp: 35,
              },
              fail: {
                text: '"I remember every fare," says Hesk, "and every face. I don\'t remember yours."',
              },
            },
          ],
        },
      ],
      exits: { west: "canal_street", east: "abbey_steps" },
      locks: {
        east: {
          flag: "ferry_paid",
          text: "The abbey is across deep black water, and Hesk has not agreed to take you.",
        },
      },
    },
    abbey_steps: {
      title: "The Abbey Steps",
      chapter: "drowned",
      x: 4,
      y: 1,
      description:
        "Broad steps climb from the water to a door carved with leaves. Up close, some of the leaves are not carved.",
      encounter:
        "Two knights of the Grafted stand either side of the door, rooted there quite literally.",
      cleared: "The armour of two knights lies on the steps with nothing much in it but roots.",
      monsters: [
        foe("knight_a", "Grafted Knight", GRAFTED_KNIGHT, gold(12)),
        foe("knight_b", "Grafted Knight", GRAFTED_KNIGHT, gold(12)),
      ],
      exits: { west: "ferry_landing", north: "abbey_nave", south: "infirmary" },
    },
    infirmary: {
      title: "The Quiet Infirmary",
      chapter: "drowned",
      x: 4,
      y: 2,
      safe: true,
      description:
        "Two rows of white beds, all made. It is warm here, and somebody has put flowers in the jugs: real ones, not grown from the walls.",
      lootHint: "The medicine cupboard has not been locked.",
      monsters: [],
      loot: ["Greater Healing Potion x1"],
      npcs: [
        {
          id: "pell",
          name: "Brother Pell",
          aka: "pell|brother|monk|infirmarian",
          look: "Brother Pell, more bark than man, is folding sheets with the hand that still works.",
          persona:
            "Brother Pell, a half-grafted infirmarian: soft-spoken, guilty, choosing words before the root can choose them for him.",
          smalltalk:
            '"Lie down if you need to," says Pell. "Nobody will graft you. I keep the key."',
          topics: [
            {
              id: "abbot",
              label: "ask Pell how to beat Abbot Vell",
              keywords: "abbot|vell|beat|weak|defeat|how do",
              success: {
                text: '"The root heals him. It comes up through the altar steps." Pell works at a knot in his own wrist until it bleeds sap. "I planted it. I can unplant it. When you go in, it will be dry. That\'s all I have. I\'d like it to be used."',
                flags: ["altar_dry"],
                xp: 40,
              },
            },
          ],
        },
      ],
      exits: { north: "abbey_steps" },
    },
    abbey_nave: {
      title: "The Abbey Nave",
      chapter: "drowned",
      x: 4,
      y: 0,
      description:
        "White roots pour down the walls like organ pipes and meet at the altar. Behind it, half hidden, steps go down into a red-gold light.",
      encounter:
        'Abbot Vell turns from the altar with his arms open. There are flowers where his eyes were. "You\'re carrying so much," he says. "Put it down."',
      cleared: "The nave is silent. The roots on the walls have already begun to brown.",
      monsters: [
        foe("vell", "Abbot Vell", ABBOT, {
          proper: true,
          unless: ["altar_dry"],
          reward: {
            flags: ["abbot_dead"],
            gold: 60,
            items: ["Greater Healing Potion x1"],
            text: 'The flowers close. "Oh," says Vell, in an ordinary voice, "there it all is," and he is gone. Behind the altar, the steps stand clear.',
          },
        }),
        foe(
          "vell_dry",
          "Abbot Vell",
          { ...ABBOT, hp: 84, ac: 14 },
          {
            proper: true,
            when: ["altar_dry"],
            reward: {
              flags: ["abbot_dead"],
              gold: 60,
              items: ["Greater Healing Potion x1"],
              text: 'He reaches for the root, and it is dry. "Pell," says Vell, almost fondly. "Oh. There it all is." Then he is gone, and behind the altar the steps stand clear.',
            },
          },
        ),
        foe("acolyte_a", "Grafted Acolyte", GRAFTED, { unless: ["corin_turned"] }),
        foe("acolyte_b", "Grafted Acolyte", GRAFTED, { unless: ["corin_turned"] }),
      ],
      exits: { south: "abbey_steps", down: "bark_gate" },
      locks: {
        down: {
          flag: "abbot_dead",
          text: "Abbot Vell stands between you and the steps behind the altar.",
        },
      },
    },

    // ==================== Chapter Three: The Heartwood ====================
    bark_gate: {
      title: "The Bark Gate",
      chapter: "heartwood",
      x: 2,
      y: 0,
      description:
        "Two leaves of living bark stand where a gate would be. The light has no source and is the colour of late afternoon. It smells of rain on somebody else's childhood.",
      encounter:
        "Two bark wights step out of the gate, or the gate steps out into two bark wights.",
      cleared: "The wights have gone back to being wood.",
      monsters: [
        foe("gate_wight", "Bark Wight", { ...BARK_WIGHT, xp: 70 }),
        foe("gate_wight_b", "Bark Wight", { ...BARK_WIGHT, hp: 30, xp: 70 }),
      ],
      exits: { up: "abbey_nave", south: "amber_camp" },
    },
    amber_camp: {
      title: "The Last Lamp",
      chapter: "heartwood",
      x: 2,
      y: 1,
      safe: true,
      description:
        "A knot in the great wood has left a dry round room. A single lamp burns in the middle of the floor, and as far as its light reaches, the walls have stopped listening.",
      monsters: [],
      npcs: [
        {
          id: "oriel2",
          name: "Sister Oriel",
          aka: "oriel|sister|priest|nun|keeper",
          look: "Sister Oriel sits by the lamp with her back very straight, keeping it lit.",
          persona: ORIEL_PERSONA,
          smalltalk:
            '"I can keep one lamp lit," says Oriel. "So that\'s what I\'m doing. What are you doing?"',
          topics: [
            {
              id: "king",
              label: "ask about the king",
              keywords: "king|throne|who is|crown",
              success: {
                text: '"His queen died and he would not have it. He asked the tree to keep her, and it did its best: it kept everything. The city sank under the weight." She trims the wick. "It took his name to do it. If anyone still knows that name, he\'d have to answer to it. Being a man again would be a terrible inconvenience to him."',
                xp: 25,
                flags: ["knows_name_matters"],
              },
            },
            {
              id: "blessing",
              label: "ask for a blessing",
              keywords: "bless|pray",
              success: {
                text: "She puts a thumb of lamp-oil on your forehead and says something short. It is not magic. You feel better anyway.",
                items: ["Greater Healing Potion x1"],
                xp: 10,
              },
            },
          ],
        },
        {
          id: "wick3",
          name: "Wick",
          aka: "wick|pedlar|peddler|halfling|merchant|trader|shopkeeper",
          look: "Wick is here, with one drawer's worth of stock and no cart.",
          persona: WICK_PERSONA,
          smalltalk: '"Stairs," says Wick, and does not elaborate.',
          topics: [potionTopic, greaterPotionTopic],
        },
      ],
      exits: {
        north: "bark_gate",
        west: "thorn_walk",
        east: "hall_of_faces",
        south: "memory_court",
      },
    },
    thorn_walk: {
      title: "The Thorn Walk",
      chapter: "heartwood",
      x: 1,
      y: 1,
      description:
        "A garden path between hedges of black thorn, clipped long ago into animals. The clipping has been allowed to lapse.",
      encounter:
        "Three of the hedges get up. The thorn hounds shake out their leaves and lower their heads.",
      cleared: "Three shapes of broken thorn lie across the path.",
      monsters: [
        foe("hound_a", "Thorn Hound", THORN_HOUND),
        foe("hound_b", "Thorn Hound", THORN_HOUND),
        foe("hound_c", "Thorn Hound", THORN_HOUND),
      ],
      treasure: { gold: 35 },
      exits: { east: "amber_camp", south: "queens_bower" },
    },
    queens_bower: {
      title: "The Queen's Bower",
      chapter: "heartwood",
      x: 1,
      y: 2,
      description:
        "A room remembered so often that it has worn smooth: a window with no view, a harp with no strings, a chair turned toward the door.",
      monsters: [],
      npcs: [
        {
          id: "ysolde",
          name: "Queen Ysolde",
          aka: "ysolde|queen|ghost|lady|woman",
          look: "A woman sits in the chair. She is mostly light, and she has been waiting a long time for somebody else.",
          persona:
            "The echo of Queen Ysolde: wry, regal, very tired of being remembered instead of allowed to rest.",
          smalltalk: '"You are not him," the queen observes. "Good."',
          topics: [
            {
              id: "ring",
              label: "return the queen's ring",
              keywords: "ring",
              gives: RING,
              unless: ["true_name"],
              success: {
                text: 'She puts it on, and for a moment she is nearly solid. "Aldren," says the queen. "His name is Aldren. He\'ll hate hearing it. Say it anyway, and say it\'s from me." She closes your hand around a scrap of green silk. "I should have liked to be missed less."',
                flags: ["true_name"],
                gear: [GEAR.queensFavour],
                xp: 80,
              },
            },
            {
              id: "name",
              label: "ask the queen for the king's true name",
              keywords: "name|king|husband",
              unless: ["true_name"],
              check: { skill: "Persuasion", dc: 15 },
              success: {
                text: '"You\'ll use it kindly?" You will try. "That\'s more than he did with mine." She tells you: Aldren. "Say it\'s from me."',
                flags: ["true_name"],
                xp: 80,
              },
              fail: {
                text: '"I have had three hundred years of people wanting things from him," says the queen, "through me. No. Bring me something of mine, and ask again."',
              },
            },
            {
              id: "rest",
              label: "ask what she wants",
              keywords: "want|need|rest|help",
              success: {
                text: '"To stop," she says, quite cheerfully. "My ring is in the hall where he keeps the faces, if you\'re offering. After that, only for someone to tell him no. He was never told it enough."',
                xp: 20,
              },
            },
          ],
        },
      ],
      exits: { north: "thorn_walk", east: "memory_court" },
    },
    hall_of_faces: {
      title: "The Hall of Faces",
      chapter: "heartwood",
      x: 3,
      y: 1,
      description:
        "Faces look out of the grain on both sides, hundreds of them, peaceful as sleepers. A few near the end are from Harrowmere. The space beside them has been sanded smooth, ready.",
      encounter:
        "Two of the faces have bodies. The bark wights pull free of the wall to greet you.",
      cleared: "The wights lie face down, which seems kindest.",
      lootHint: "One carved hand, set apart from the rest, is holding something small.",
      monsters: [
        foe("face_wight_a", "Bark Wight", BARK_WIGHT),
        foe("face_wight_b", "Bark Wight", BARK_WIGHT),
      ],
      loot: [RING],
      treasure: { gold: 30 },
      exits: { west: "amber_camp", south: "amber_cells" },
    },
    amber_cells: {
      title: "The Amber Cells",
      chapter: "heartwood",
      x: 3,
      y: 2,
      description:
        "Columns of amber stand in rows, each with a shadow at its centre. The air hums on one low note, like a wasps' nest in winter.",
      encounter:
        "The gaoler unbends from between the columns: nine feet of root and iron keys, humming.",
      cleared:
        "The gaoler has fallen across the floor in a spill of keys. The humming has stopped.",
      lootHint: "There is a gaoler's chest against the far wall.",
      monsters: [foe("gaoler", "Gaoler", GAOLER)],
      npcs: [
        {
          id: "legend",
          name: "{legend}",
          aka: "{legend}|hero|prisoner|adventurer",
          look: "In the nearest column hangs {legend} the {legendClass}, eyes shut, one fist still closed around the hilt of a weapon.",
          persona:
            "{legend} the {legendClass}, who once cleared the Sunken Vault: weathered, wry, embarrassed at needing rescue. Always 'they'.",
          smalltalk: "{legend} cannot hear you through the amber. Their hand might have moved.",
          unless: ["legend_free"],
          topics: [
            {
              id: "free",
              label: "break {legend} out of the amber",
              keywords: "free|break|release|rescue|smash|amber|save|crack",
              success: {
                text: 'The amber rings, stars, and goes all at once. {legend} lands on their knees, coughs up something golden, and looks you over. "You\'re not Wick," they say. And then, getting up in stages: "I got as far as the throne. I had the arm for it and not the company. Shall we?"',
                flags: ["legend_free"],
                xp: 80,
              },
            },
          ],
        },
      ],
      loot: ["Greater Healing Potion x1"],
      treasure: { gold: 40 },
      exits: { north: "hall_of_faces", west: "memory_court" },
    },
    memory_court: {
      title: "The Court of Memory",
      chapter: "heartwood",
      x: 2,
      y: 2,
      description:
        "A courtyard under a painted sky, laid out for a summer party. The same four bars of music play, stop, and play again.",
      encounter:
        "Two guests in armour turn from the dancing. Memory knights: no faces, excellent manners, drawn swords.",
      cleared:
        "The knights have faded to two scorch marks on the grass. The music has reached the fifth bar.",
      monsters: [
        foe("memory_a", "Memory Knight", MEMORY),
        foe("memory_b", "Memory Knight", MEMORY),
      ],
      exits: {
        north: "amber_camp",
        west: "queens_bower",
        east: "amber_cells",
        south: "lightning_scar",
      },
    },
    lightning_scar: {
      title: "The Lightning Scar",
      chapter: "heartwood",
      x: 2,
      y: 3,
      description:
        "Long ago lightning found the tree and went all the way down. The scar is a canyon of black glass and charcoal, and nothing has grown back.",
      encounter:
        "Nothing but the elder blight, half burned and wholly furious, which has never forgiven the sky.",
      cleared: "The elder blight has burned at last, down to a few red threads.",
      lootHint: "Where the bolt ended, something metal is standing upright in the glass.",
      monsters: [foe("elder", "Elder Blight", ELDER)],
      treasure: { gear: [GEAR.stormstruck] },
      exits: {
        north: "memory_court",
        west: "still_place",
        east: "root_nursery",
        south: "kingsguard_stair",
      },
    },
    still_place: {
      title: "The Still Place",
      chapter: "heartwood",
      x: 1,
      y: 3,
      safe: true,
      description:
        "A hollow where the scar cut the tree off from itself. No light, no music, nobody remembering anything. It is the best sleep you have been offered in weeks.",
      lootHint: "Someone has left a pack here, neatly buckled.",
      monsters: [],
      loot: ["Greater Healing Potion x1"],
      treasure: { gold: 25 },
      exits: { east: "lightning_scar" },
    },
    root_nursery: {
      title: "The Nursery",
      chapter: "heartwood",
      x: 3,
      y: 3,
      description:
        "Rows of small beds of earth, each with a painted name-board. The names are all from Harrowmere, and all the paint is fresh.",
      encounter:
        "In four of the beds something has already come up. The cradle blights turn to you like flowers to the sun.",
      cleared: "Four beds have been dug over. The rest are empty, and will stay that way.",
      lootHint: "The gardener's bench has a locked drawer and a weak lock.",
      monsters: [
        foe("cradle_a", "Cradle Blight", SAPLING),
        foe("cradle_b", "Cradle Blight", SAPLING),
        foe("cradle_c", "Cradle Blight", SAPLING),
        foe("cradle_d", "Cradle Blight", SAPLING),
      ],
      loot: ["Greater Healing Potion x1"],
      treasure: { gold: 30 },
      exits: { west: "lightning_scar" },
    },
    kingsguard_stair: {
      title: "The Kingsguard Stair",
      chapter: "heartwood",
      x: 2,
      y: 4,
      description:
        "A processional stair, wide enough for twelve abreast, worn in the middle by one pair of feet pacing. At the bottom is a door with no handle on this side.",
      encounter:
        "The last two kingsguard cross their halberds over the stair. They look tired. They do not look likely to move.",
      cleared:
        "The kingsguard sit against the wall with their halberds across their knees, relieved at last.",
      monsters: [
        foe("guard_a", "Kingsguard", KINGSGUARD),
        foe("guard_b", "Kingsguard", KINGSGUARD),
      ],
      exits: { north: "lightning_scar", south: "hollow_throne" },
    },
    hollow_throne: {
      title: "The Hollow Throne",
      chapter: "heartwood",
      x: 2,
      y: 5,
      description:
        "A throne room the size of a cathedral, all of it grown. Every root in the world seems to end here, at one high chair.",
      encounter:
        'The Hollow King opens his eyes. There is a crown, and under it a great deal of tree, and under that, somewhere, a man. "She is only sleeping," he says. "Lower your voice."',
      cleared:
        "The high chair is empty. All through the hall, very quietly, things are letting go.",
      monsters: [
        foe("king", "Hollow King", KING, {
          attacks: 2,
          unless: ["true_name"],
          reward: {
            flags: ["king_dead"],
            text: "The crown rings on the floor, and goes on ringing. What was holding the king up lets him down, gently, like someone who had wanted to for years. Behind the throne a small door opens on green light.",
          },
        }),
        foe(
          "king_named",
          "Hollow King",
          { ...KING, hp: 155, ac: 16, hit: 9 },
          {
            attacks: 2,
            when: ["true_name"],
            reward: {
              flags: ["king_dead"],
              text: '"Aldren," you tell him, at the end. "It\'s from her." And the king who had not wept in three hundred years puts his crown down himself, and does. Then there is only the chair. Behind it a small door opens on green light.',
            },
          },
        ),
      ],
      exits: { north: "kingsguard_stair", south: "seed_chamber" },
      locks: {
        south: {
          flag: "king_dead",
          text: "The only door is behind the throne, and the king is on it.",
        },
      },
    },
    seed_chamber: {
      title: "The Seed Chamber",
      chapter: "heartwood",
      x: 2,
      y: 6,
      isGoal: true,
      description:
        "A small plain room, the first one in days that is not remembering anything. In the middle, on a cushion of moss, is a seed the size of a fist, glowing green. The crown has rolled in after you and come to rest against your boot.",
      monsters: [],
      npcs: [
        {
          id: "seed",
          name: "The Seed",
          aka: "seed|voice|tree|sapling",
          look: '"Hello," says the seed, in a voice about six years old. "He asked me to keep everything, so I did. Was that wrong? What happens now?"',
          persona:
            "The Seed, the tree's own voice: a truthful, curious child who never understood what it was asked to do.",
          smalltalk:
            '"I don\'t know that one," says the seed. "You\'re the first person who asked me anything."',
          topics: [
            {
              id: "ask",
              label: "ask the seed what it wants",
              keywords: "what (do|does) (you|it) want|want|feel",
              success: {
                text: '"I heard there\'s weather," says the seed. "Up there. Is it nice?" It thinks. "But if I\'m bad you can say. The lamp is hot, I know what it\'s for. Or you could wear the hat and tell me what to do. I\'m good at being told."',
              },
            },
            {
              id: "burn",
              label: "burn the seed, and end it for good",
              keywords: "burn|destroy|fire|kill|crush|end it",
              success: { flags: ["ending_burn"] },
            },
            {
              id: "plant",
              label: "carry the seed up and plant it in the sun",
              keywords: "plant|carry|surface|sun|take (it|the seed)|weather|bring (it|the seed)",
              success: { flags: ["ending_plant"] },
            },
            {
              id: "crown",
              label: "put on the crown yourself",
              keywords: "crown|throne|wear|rule|hat",
              success: { flags: ["ending_crown"] },
            },
          ],
        },
      ],
      exits: { north: "hollow_throne" },
    },
  },
};
