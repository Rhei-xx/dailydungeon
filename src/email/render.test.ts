import { describe, expect, it } from "vitest";
import { ADVENTURES, withLegend } from "../engine/adventures";
import { SUNKEN_VAULT_CAMPAIGN } from "../engine/campaign";
import { scriptedDice, seededDice } from "../engine/dice";
import { applyCharacterSheet, applyTurn, awaitingCharacterState } from "../engine/engine";
import type { DndPlayState } from "../engine/types";
import { REPLY_MARKER } from "../mail/reply-text";
import { renderMapText } from "./map";
import { renderEmail, type EmailView } from "./render";

const DATE = new Date("2026-10-11T11:05:00Z");
const ALL_TENS = {
  strength: 16,
  dexterity: 12,
  constitution: 14,
  intelligence: 8,
  wisdom: 10,
  charisma: 10,
};

function hero(): DndPlayState {
  return applyCharacterSheet(
    SUNKEN_VAULT_CAMPAIGN,
    { name: "Brakka", class: "barbarian", scores: ALL_TENS },
    scriptedDice([]),
  ).state;
}

/** Brakka has climbed down into the Tower Entry, where two rats wait. */
function inTowerEntry() {
  return applyTurn(
    hero(),
    SUNKEN_VAULT_CAMPAIGN,
    { action: "none", exit: "down", summary: "Climb down the rope." },
    scriptedDice([]),
  );
}

function view(overrides: Partial<EmailView>): EmailView {
  return {
    kind: "turn",
    campaign: SUNKEN_VAULT_CAMPAIGN,
    play: hero(),
    date: DATE,
    timeZone: "America/Toronto",
    deliveryTime: "07:00",
    ...overrides,
  };
}

describe("renderEmail", () => {
  it("renders the welcome email with the class choice and no hero yet", () => {
    const email = renderEmail(
      view({ kind: "welcome", play: awaitingCharacterState(SUNKEN_VAULT_CAMPAIGN) }),
    );
    expect(email.subject).toBe("Daily Dungeon · Create your hero");
    expect(email.text).toMatchSnapshot();
    expect(email.html).toContain("Brakka, barbarian");
    expect(email.html).not.toContain("Your hero");
  });

  it("renders a turn: what was read, the story, every roll, the room, map and hero", () => {
    const { state, events, rolls } = inTowerEntry();
    const email = renderEmail(
      view({
        play: state,
        readAs: "Climb down the rope.",
        narration: "You lower yourself hand over hand into the dark. Something squeaks below.",
        events,
        rolls,
      }),
    );
    expect(email.subject).toBe("Daily Dungeon · Turn 2 — The Tower Entry");
    expect(email.text).toMatchSnapshot();
    expect(email.html).toContain("Giant Rat — HP 7/7 · AC 12");
    expect(email.html).toContain("Attack the giant rat.");
  });

  it("lists rolls by who made them", () => {
    const { state } = inTowerEntry();
    const fight = applyTurn(
      state,
      SUNKEN_VAULT_CAMPAIGN,
      { action: "attack", rolls: { toHit: 17 } },
      // initiative 12+1 vs 12 (you first); greataxe 9+3 drops rat A; rat B rolls 3+4 vs AC 13, a miss
      scriptedDice([12, 9, 3]),
    );
    const email = renderEmail(
      view({ play: fight.state, events: fight.events, rolls: fight.rolls }),
    );
    expect(email.text).toContain(
      "- Your attack on the Giant Rat: your own roll = 17 (vs AC 12 — hit)",
    );
    expect(email.text).toContain("- Your damage to the Giant Rat: 1d12+3 [9] = 12");
    expect(email.text).toContain("- Giant Rat's attack on you: 1d20+4 [3] = 7");
    expect(email.html).toContain("1d20+4 [3]");
  });

  it("moves you the way the email says: south is down the map, and a cleared room stops showing its monsters", () => {
    const { state } = inTowerEntry();
    // Kill both rats, then take the exit the email names as "south".
    state.gameState.monsterHp = { rat_a: 0, rat_b: 0 };
    state.gameState.defeatedMonsters = ["rat_a", "rat_b"];
    const moved = applyTurn(
      state,
      SUNKEN_VAULT_CAMPAIGN,
      { action: "none", exit: "south" },
      scriptedDice([]),
    );
    expect(moved.state.gameState.currentNode).toBe("dry_fountain");
    const south = renderEmail(view({ play: moved.state, events: moved.events }));
    expect(south.text).toContain("Exits: south, north (The Tower Entry).");
    // [@] is the bottom room: the fountain is below the tower on a north-up map.
    expect(south.text).toContain(
      "      [ ]\n       |\n[?]---[ ]---[?]\n       |\n      [@]\n       |\n      [?]",
    );

    // Back in the tower later: no rats startling from the nest.
    const back = applyTurn(
      moved.state,
      SUNKEN_VAULT_CAMPAIGN,
      { action: "none", exit: "north" },
      scriptedDice([]),
    );
    const tower = renderEmail(view({ play: back.state, events: back.events }));
    expect(tower.text).toContain("The rats' nest in the debris lies empty and still.");
    expect(tower.text).not.toContain("startle");
    expect(tower.text).toContain("The room is clear.");
  });

  it("shows the dice you gave, and teaches rolling your own with your real bonuses", () => {
    const { state } = inTowerEntry();
    const email = renderEmail(
      view({ play: state, readAs: "Attack the giant rat.", yourRolls: { toHit: 15 } }),
    );
    expect(email.text).toContain("Your dice: 15 to hit. Anything else was rolled for you.");
    // Examples are moves only; the numbers live in a clearly-labelled dice guide.
    expect(email.text).toContain("- Attack the giant rat.\n");
    expect(email.text).toContain("“Attack the giant rat. 15 to hit, 6 damage.”");
    expect(email.text).toContain("Your rolls: to hit d20+5 · damage 1d12+3 · stealth d20+1");
    expect(email.text).not.toContain("backup reader");
  });

  it("renders an unclear reply without pretending anything happened", () => {
    const { state } = inTowerEntry();
    const email = renderEmail(
      view({ kind: "unclear", play: state, clarification: "Which way did you want to go?" }),
    );
    expect(email.subject).toBe("Daily Dungeon · Turn 2 — I didn't catch that");
    expect(email.text).toContain("Which way did you want to go?");
    expect(email.text).toContain("Nothing happened");
  });

  it("renders a reminder, including before any hero exists", () => {
    const { state } = inTowerEntry();
    expect(renderEmail(view({ kind: "reminder", play: state })).subject).toBe(
      "Daily Dungeon · Your adventure awaits — The Tower Entry",
    );
    const early = renderEmail(
      view({ kind: "reminder", play: awaitingCharacterState(SUNKEN_VAULT_CAMPAIGN) }),
    );
    expect(early.text).toContain("CHOOSE A CLASS");
    expect(early.text).not.toContain("YOUR HERO");
  });

  it("renders death and victory with a run summary and a way to play again", () => {
    const dead = hero();
    dead.gameState.status = "dead";
    dead.character.currentHp = 0;
    const run = {
      campaignId: "abc",
      characterName: "Brakka",
      characterClass: "Barbarian",
      outcome: "dead" as const,
      turns: 6,
      endedAt: DATE.toISOString(),
    };
    const death = renderEmail(
      view({ kind: "death", play: dead, events: ["You have fallen."], finishedRun: run }),
    );
    expect(death.subject).toBe("Daily Dungeon · Brakka has fallen");
    expect(death.text).toMatchSnapshot();

    const won = hero();
    won.gameState.status = "won";
    const victory = renderEmail(
      view({ kind: "victory", play: won, finishedRun: { ...run, outcome: "won" } }),
    );
    expect(victory.subject).toBe("Daily Dungeon · Victory! Brakka cleared The Sunken Vault");
    expect(victory.text).toContain("Brakka the Barbarian won the day after 6 turns.");
  });

  it("is Gmail-safe: marker first, escaped, no images, SVG or scripts", () => {
    const state = hero();
    state.character.name = "<b>Evil</b> & Co";
    const email = renderEmail(
      view({ kind: "hero", play: state, narration: "A <script>tale</script>." }),
    );
    expect(email.text.startsWith(REPLY_MARKER)).toBe(true);
    expect(email.html).toContain(REPLY_MARKER);
    expect(email.html).toContain("&lt;b&gt;Evil&lt;/b&gt; &amp; Co");
    expect(email.html).not.toMatch(/<(img|svg|script)\b/i);
    expect(email.html).toContain("max-width:600px");
  });
});

describe("renderMapText", () => {
  it("draws visited rooms, plus an outline for known-but-unvisited ones", () => {
    const { state } = inTowerEntry();
    state.gameState.discoveredNodes.push("goblin_guardpost", "rat_warren");
    expect(renderMapText(SUNKEN_VAULT_CAMPAIGN, state.gameState)).toBe(
      ["      [ ]", "       |", "[ ]---[@]---[ ]", "       |", "      [?]"].join("\n"),
    );
  });
});

describe("renderEmail — The Roots Below", () => {
  const campaign = withLegend(ADVENTURES.roots_below);
  const start = applyCharacterSheet(
    campaign,
    { name: "Vex", class: "rogue", scores: ALL_TENS },
    scriptedDice([]),
  ).state;

  it("shows who's in the room, what you could say, and what the hero can do", () => {
    const camp = applyTurn(start, campaign, { action: "none", exit: "south" }, scriptedDice([]));
    const email = renderEmail(view({ campaign, play: camp.state, ...camp }));
    expect(email.text).toMatchSnapshot();
    expect(email.html).toContain("Wick, an old halfling pedlar");
  });

  it("suggests running back to camp only when a fight is going badly", () => {
    const campaign = ADVENTURES.roots_below;
    let play = applyCharacterSheet(
      campaign,
      { name: "Brakka", class: "barbarian", scores: ALL_TENS },
      scriptedDice([]),
    ).state;
    for (let i = 0; i < 2; i++) {
      play = applyTurn(play, campaign, { action: "none", exit: "south" }, scriptedDice([])).state;
    }
    const hint = "Run back to camp and rest.";
    expect(renderEmail(view({ campaign, play })).text).not.toContain(hint);
    play.character.currentHp = 4;
    expect(renderEmail(view({ campaign, play })).text).toContain(hint);
  });

  it("folds each swing of a long fight into one line", () => {
    const state = structuredClone(start);
    state.gameState.currentNode = "midden";
    const fight = applyTurn(
      state,
      campaign,
      { action: "attack", rolls: { toHit: 15, damage: 4 } },
      seededDice("fold"),
    );
    const text = renderEmail(view({ campaign, play: fight.state, ...fight })).text;
    expect(text).toMatch(
      /- Round 1: Your attack on the Midden Grub: your own roll = 15 \(vs AC 12 — hit, 4 damage \(your own roll\), \d sneak attack/,
    );
    expect(text).not.toContain("Your damage to");
  });

  it("draws only the chapter you're in", () => {
    const gs = structuredClone(start.gameState);
    gs.discoveredNodes = ["root_stair", "lantern_camp", "mother_spore", "broken_quay"];
    gs.currentNode = "broken_quay";
    expect(renderMapText(campaign, gs)).toBe("[@]---[?]");
  });
});
