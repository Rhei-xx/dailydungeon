import { describe, expect, it } from "vitest";
import { scriptedDice } from "./dice";
import {
  addItem,
  applyCharacterSheet,
  applyTurn,
  explorePaths,
  openTopics,
  upgradePlayState,
} from "./engine";
import { gainGear, gainXp, heroAbilities } from "./rules";
import type { DndCampaignDefinition, DndMonster, DndPlayState, DndTurnInput } from "./types";

const TENS = {
  strength: 10,
  dexterity: 10,
  constitution: 10,
  intelligence: 10,
  wisdom: 10,
  charisma: 10,
};

function ogre(over: Partial<DndMonster> = {}): DndMonster {
  return {
    id: "ogre",
    name: "Ogre",
    hp: 20,
    ac: 10,
    attack: "+4, 1d6",
    toHit: 4,
    damage: "1d6",
    dexMod: 0, // initiative 10
    passivePerception: 10,
    xp: 60,
    reward: { gold: 7, flags: ["ogre_dead"], text: "It mutters something about its mother." },
    ...over,
  };
}

/** camp — den (ogre, will parley) — vault (locked until the ogre's dead) */
function world(monster: Partial<DndMonster> = {}): DndCampaignDefinition {
  return {
    campaignName: "Test",
    schemaVersion: 1,
    grid: { cols: 3, rows: 1 },
    startNode: "camp",
    goalNode: "vault",
    rules: { roundsPerTurn: 3, onDefeat: "setback", searchDc: 10, retrySearch: true },
    allies: [{ flag: "friend", name: "Pip", toHit: 5, damage: "1d4", nodes: ["den"] }],
    nodes: {
      camp: {
        title: "Camp",
        x: 0,
        y: 0,
        safe: true,
        description: "A camp.",
        monsters: [],
        exits: { east: "den" },
        npcs: [
          {
            id: "sal",
            name: "Sal",
            aka: "sal",
            look: "Sal is here.",
            persona: "",
            smalltalk: "Sal hums.",
            topics: [
              {
                id: "potion",
                label: "buy a potion",
                keywords: "buy",
                cost: 20,
                repeat: true,
                success: { items: ["Health Potion x1"] },
              },
              {
                id: "news",
                label: "ask the news",
                keywords: "news",
                success: { text: "None.", xp: 5 },
              },
            ],
          },
        ],
      },
      den: {
        title: "Den",
        x: 1,
        y: 0,
        description: "A den.",
        encounter: "It looks up.",
        cleared: "It is over.",
        calm: "It waves you by.",
        monsters: [ogre({ unless: ["truce"], ...monster })],
        treasure: { gold: 3 },
        exits: { west: "camp", east: "vault" },
        locks: { east: { flag: "ogre_dead", text: "The ogre is sitting on the door." } },
        npcs: [
          {
            id: "og",
            name: "Ogre",
            aka: "ogre",
            look: "It might talk.",
            persona: "",
            smalltalk: "It grunts.",
            parley: true,
            unless: ["ogre_dead"],
            topics: [
              {
                id: "peace",
                label: "make peace",
                keywords: "peace",
                unless: ["truce"],
                check: { skill: "Persuasion", dc: 12 },
                success: { flags: ["truce"], xp: 60 },
                fail: { text: "It is not in the mood." },
              },
            ],
          },
        ],
      },
      vault: {
        title: "Vault",
        x: 2,
        y: 0,
        description: "A vault.",
        monsters: [],
        exits: { west: "den" },
      },
    },
  };
}

function hero(classId = "fighter", campaign = world()): DndPlayState {
  return applyCharacterSheet(
    campaign,
    { name: "Hero", class: classId, scores: TENS },
    scriptedDice([]),
  ).state;
}

function inDen(play = hero()): DndPlayState {
  const next = structuredClone(play);
  next.gameState.currentNode = "den";
  next.gameState.discoveredNodes = ["camp", "den"];
  return next;
}

const play = (
  state: DndPlayState,
  input: Partial<DndTurnInput>,
  faces: number[],
  campaign = world(),
) => {
  const dice = scriptedDice(faces);
  const result = applyTurn(state, campaign, { action: "none", ...input }, dice);
  expect(dice.remaining()).toBe(0);
  return result;
};

describe("fights of several rounds", () => {
  it("plays up to three rounds, using the player's own dice for the first swing only", () => {
    // initiative 15; round 1: own 18/6, ogre misses; then hit for 3, miss; miss, miss.
    const { state, events, rolls } = play(
      inDen(),
      { action: "attack", rolls: { toHit: 18, damage: 6 } },
      [15, 2, 12, 3, 2, 2, 2],
    );
    expect(state.gameState.monsterHp.ogre).toBe(20 - 6 - 3);
    expect(events.filter((e) => e.startsWith("Round"))).toHaveLength(3);
    expect(rolls.filter((r) => r.by === "you").map((r) => [r.round, r.total])).toEqual([
      [1, 18],
      [1, 6],
    ]);
  });

  it("stops when the enemy falls, paying out XP, gold and its last words", () => {
    const { state, events, scenes } = play(
      inDen(),
      { action: "attack", rolls: { toHit: 18, damage: 20 } },
      [15],
    );
    expect(state.character).toMatchObject({ xp: 60, level: 2, gold: 7 });
    expect(state.gameState.flags).toContain("ogre_dead");
    expect(scenes).toEqual(["It mutters something about its mother."]);
    expect(events.at(-1)).toBe("The fight is over.");
  });

  it("pauses for the player once they're badly hurt", () => {
    const hurt = inDen();
    hurt.character.currentHp = 5;
    // initiative 15; you miss; ogre 18+4 hits AC 18 for 3 → 2/10
    const { state, events } = play(hurt, { action: "attack" }, [15, 2, 18, 3]);
    expect(state.character.currentHp).toBe(2);
    expect(events.at(-1)).toContain("break off");
  });

  it("brings allies, and goes for the enemy the player named", () => {
    const campaign = world();
    campaign.nodes.den.monsters.push(
      ogre({ id: "imp", name: "Imp", hp: 1, reward: undefined, xp: 0 }),
    );
    const state = inDen(hero("fighter", campaign));
    state.gameState.flags = ["friend"];
    // initiative 15; you drop the imp; Pip hits the ogre (15+5) for 4... until it's down at 20 HP
    const { state: next, events } = play(
      state,
      { action: "attack", target: "imp", rolls: { toHit: 18, damage: 5 } },
      [15, 15, 4, 1, 2, 15, 4, 1, 2, 15, 4, 1],
      campaign,
    );
    expect(next.gameState.defeatedMonsters).toEqual(["imp"]);
    expect(next.gameState.monsterHp.ogre).toBe(20 - 12);
    expect(events[1]).toContain("Pip hits the Ogre for 4.");
  });

  it("lets an attack carry on into the next room", () => {
    const { state } = play(
      hero(),
      { action: "attack", exit: "east", rolls: { toHit: 18, damage: 20 } },
      [15],
    );
    expect(state.gameState.currentNode).toBe("den");
    expect(state.gameState.defeatedMonsters).toEqual(["ogre"]);
  });
});

describe("a setback instead of death", () => {
  it("wakes the hero at camp, whole but poorer, with the enemy only partly recovered", () => {
    const state = inDen();
    state.character.currentHp = 1;
    state.character.gold = 31;
    state.gameState.camp = "camp";
    state.gameState.monsterHp.ogre = 8;
    // initiative 2 (they act first); ogre hits for 4
    const { state: next, events } = play(state, { action: "attack" }, [2, 18, 4]);
    expect(next.gameState).toMatchObject({ status: "active", currentNode: "camp", setbacks: 1 });
    expect(next.gameState.monsterHp.ogre).toBe(11);
    expect(next.character).toMatchObject({ currentHp: 10, gold: 15 });
    expect(events.at(-1)).toContain("You wake at Camp");
  });

  it("costs a potion when there's no gold, and never the campaign", () => {
    const state = inDen();
    state.character.currentHp = 1;
    const { state: next } = play(state, { action: "none" }, [18, 4]);
    expect(next.character.inventory.join()).not.toContain("Potion");
    expect(next.gameState.status).toBe("active");
  });
});

describe("talking", () => {
  it("buys as often as you like while the gold lasts", () => {
    const state = hero();
    state.character.gold = 25;
    const first = play(state, { talk: ["sal.potion"] }, []);
    expect(first.state.character).toMatchObject({ gold: 5 });
    expect(first.state.character.inventory).toContain("Health Potion x2");
    const second = play(first.state, { talk: ["sal.potion"] }, []);
    expect(second.events).toEqual(["Sal wants 20 gold for that, and you have 5."]);
  });

  it("settles a topic once, and chats when there's nothing listed", () => {
    const first = play(hero(), { talk: ["sal.news"] }, []);
    expect(first.scenes).toEqual(["None."]);
    expect(
      openTopics(world().nodes.camp, first.state.gameState, first.state.character),
    ).toHaveLength(1);
    expect(play(first.state, { talkTo: "sal" }, []).scenes).toEqual(["Sal hums."]);
  });

  it("can end a fight before it starts", () => {
    const { state, events } = play(inDen(), { talk: ["og.peace"], rolls: { social: 12 } }, []);
    expect(state.gameState.flags).toEqual(["truce"]);
    expect(state.character.xp).toBe(60);
    expect(events.some((e) => e.includes("attacks"))).toBe(false);
  });

  it("starts the fight when it goes badly, and closes that approach", () => {
    // Persuasion 5+0 (+2 trained) vs 12; ogre misses
    const { state, events, scenes } = play(inDen(), { talk: ["og.peace"] }, [5, 2]);
    expect(scenes).toEqual(["It is not in the mood."]);
    expect(events).toContain("Ogre attacks and misses.");
    expect(state.gameState.settledTopics).toEqual(["og.peace"]);
  });

  it("walks over, talks, and rests, all in one turn", () => {
    const state = inDen();
    state.gameState.monsterHp.ogre = 0;
    state.character.currentHp = 3;
    const { state: next, scenes } = play(
      state,
      { travelTo: "camp", talk: ["sal.news"], rest: true },
      [],
    );
    expect(scenes).toEqual(["None."]);
    expect(next.gameState.currentNode).toBe("camp");
    expect(next.character.currentHp).toBe(next.character.maxHp);
  });
});

describe("getting around", () => {
  it("won't open a locked way, even when fleeing or sneaking", () => {
    const sneak = play(inDen(), { action: "sneak", exit: "east", rolls: { stealth: 20 } }, []);
    expect(sneak.state.gameState.currentNode).toBe("den");
    expect(sneak.events).toContain("The ogre is sitting on the door.");
  });

  it("flees toward camp when no exit is named", () => {
    const state = inDen();
    state.gameState.camp = "camp";
    const { state: next } = play(state, { action: "flee" }, [2]);
    expect(next.gameState.currentNode).toBe("camp");
  });

  it("runs for it when told to go back somewhere mid-fight, without the word flee", () => {
    const toCamp = play(inDen(), { travelTo: "camp", rest: true }, [18, 4]);
    expect(toCamp.state.gameState.currentNode).toBe("camp");
    expect(toCamp.state.character.currentHp).toBe(toCamp.state.character.maxHp);
    expect(toCamp.events[0]).toContain("You turn to run");
    const west = play(inDen(), { exit: "west" }, [2]);
    expect(west.state.gameState.currentNode).toBe("camp");
  });

  it("still won't stroll past enemies into the unknown", () => {
    const campaign = world();
    delete campaign.nodes.den.locks;
    const { state, events } = play(
      inDen(hero("fighter", campaign)),
      { exit: "east" },
      [2],
      campaign,
    );
    expect(state.gameState.currentNode).toBe("den");
    expect(events.some((e) => e.includes("Enemies still block the way"))).toBe(true);
  });

  it("only finds ways back through explored, cleared rooms", () => {
    const state = inDen();
    state.gameState.currentNode = "camp";
    state.gameState.discoveredNodes = ["camp", "den", "vault"];
    state.gameState.flags = ["ogre_dead"];
    expect([...explorePaths(world(), state.gameState).keys()]).toEqual(["den"]);
    state.gameState.monsterHp.ogre = 0;
    expect(explorePaths(world(), state.gameState).get("vault")).toEqual(["east", "east"]);
  });

  it("lets a failed search be tried again", () => {
    const state = inDen();
    state.gameState.monsterHp.ogre = 0;
    const first = play(state, { search: true }, [3]);
    expect(first.state.gameState.searchedNodes).toEqual([]);
    const second = play(first.state, { search: true }, [15]);
    expect(second.state.character.gold).toBe(3);
  });
});

describe("resting", () => {
  it("takes a short rest twice between camps, and saves rage for a full one", () => {
    let state = inDen(hero("barbarian"));
    state.gameState.monsterHp.ogre = 0;
    state.character.currentHp = 1;
    state.character.abilitiesUsed = { rage: 2 };
    state = play(state, { rest: true }, []).state;
    expect(state.character).toMatchObject({ currentHp: 7, shortRests: 1 });
    expect(heroAbilities(state.character)[0].left).toBe(0);
    state.character.currentHp = 1;
    state = play(state, { rest: true }, []).state;
    state.character.currentHp = 1;
    const third = play(state, { rest: true }, []);
    expect(third.state.character.currentHp).toBe(1);
    const camp = play(third.state, { exit: "west", rest: true }, []).state;
    expect(camp.character).toMatchObject({ currentHp: 12, shortRests: 2, abilitiesUsed: {} });
  });
});

describe("class moves", () => {
  it("rage adds damage and halves what comes back", () => {
    // initiative 15; hit 15 for 1d12 (5) + 2; ogre crits? no: 18+4 hits AC 10 for 5 → 2
    const state = inDen(hero("barbarian"));
    const { state: next } = play(
      state,
      { action: "attack", abilities: ["rage"] },
      [15, 15, 5, 18, 5, 2, 2, 2, 2],
    );
    expect(next.gameState.monsterHp.ogre).toBe(13);
    expect(next.character.currentHp).toBe(12 - 2);
    expect(next.character.abilitiesUsed).toEqual({ rage: 1 });
    expect(next.gameState.combat.raging).toBe(true);
  });

  it("second wind heals before the fight, and is then spent", () => {
    const state = inDen();
    state.character.currentHp = 4;
    state.gameState.monsterHp.ogre = 1;
    const turn = {
      action: "attack" as const,
      abilities: ["second_wind" as const],
      rolls: { toHit: 18 },
    };
    const { state: next } = play(state, turn, [5, 15, 3], world({ xp: 0 }));
    expect(next.character.currentHp).toBe(10);
    next.character.currentHp = 4;
    expect(play(next, { abilities: ["second_wind"] }, []).events).toEqual([
      "Second Wind is spent until you rest.",
    ]);
  });

  it("a rogue's first hit each round is a Sneak Attack", () => {
    const { state } = play(
      inDen(hero("rogue")),
      { action: "attack", rolls: { toHit: 18, damage: 4 } },
      [15, 6, 2, 2, 2, 2, 2],
    );
    expect(state.gameState.monsterHp.ogre).toBe(20 - 4 - 6);
  });
});

describe("levels and gear", () => {
  it("levels up through several levels at once, with HP, scores and features", () => {
    const ch = hero().character;
    const lines = gainXp(ch, 750);
    expect(ch.level).toBe(5);
    expect(ch.scores.strength).toBe(12);
    expect(ch.maxHp).toBe(10 + 4 * 6);
    expect(ch.currentHp).toBe(ch.maxHp);
    expect(lines).toHaveLength(4);
    expect(lines[0]).toContain("Action Surge");
  });

  it("names a weapon for its finder, wears the better piece, and lets you swap", () => {
    const state = hero("barbarian");
    const sword = { id: "a", name: "Fine {weapon}", slot: "weapon" as const, toHit: 2, damage: 2 };
    gainGear(state.character, sword);
    expect(state.character.weapon).toBe("Fine Greataxe");
    gainGear(state.character, { ...sword, id: "b", name: "Dull {weapon}", toHit: 1 });
    expect(state.character.weapon).toBe("Fine Greataxe");
    expect(play(state, { equip: "b" }, []).state.character.weapon).toBe("Dull Greataxe");
  });

  it("stacks potions", () => {
    expect(addItem(["Rope", "Health Potion x1"], "Health Potion x2")).toEqual([
      "Rope",
      "Health Potion x3",
    ]);
    expect(addItem(["Greater Healing Potion x1"], "Health Potion x1")).toHaveLength(2);
  });
});

describe("upgradePlayState", () => {
  it("fills in what a game saved before levels and story flags lacks", () => {
    const old = JSON.parse(JSON.stringify(hero())) as Record<string, any>;
    for (const k of ["xp", "gold", "gear", "equipped", "abilitiesUsed", "shortRests"])
      delete old.character[k];
    for (const k of ["flags", "settledTopics", "camp", "setbacks"]) delete old.gameState[k];
    old.character.currentHp = 3;
    const next = upgradePlayState(old as unknown as DndPlayState);
    expect(next.character).toMatchObject({ currentHp: 3, xp: 0, gear: [], shortRests: 2 });
    expect(next.gameState).toMatchObject({ flags: [], camp: null, setbacks: 0 });
  });
});
