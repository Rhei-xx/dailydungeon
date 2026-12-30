import { describe, expect, it } from "vitest";
import { ADVENTURES, DEFAULT_LEGEND, withLegend } from "./adventures";
import { playthrough } from "./autoplay";
import { seededDice } from "./dice";
import { applyTurn } from "./engine";
import { CLASS_IDS } from "./rules";
import type { DndCampaignDefinition, DndCondition, DndEffect } from "./types";

const campaign = withLegend(ADVENTURES.roots_below);
const nodes = Object.entries(campaign.nodes);

const COMPASS: Record<string, [number, number]> = {
  north: [0, -1],
  south: [0, 1],
  east: [1, 0],
  west: [-1, 0],
};
const OPPOSITE: Record<string, string> = {
  north: "south",
  south: "north",
  east: "west",
  west: "east",
  up: "down",
  down: "up",
};

function effectsOf(c: DndCampaignDefinition): DndEffect[] {
  return Object.values(c.nodes).flatMap((n) => [
    ...(n.treasure ? [n.treasure] : []),
    ...n.monsters.flatMap((m) => (m.reward ? [m.reward] : [])),
    ...(n.npcs ?? []).flatMap((p) =>
      p.topics.flatMap((t) => [t.success, ...(t.fail ? [t.fail] : [])]),
    ),
  ]);
}

describe("The Roots Below: data", () => {
  it("has compass exits that match each chapter's map, and every way in is a way back", () => {
    for (const [id, node] of nodes) {
      for (const [dir, destId] of Object.entries(node.exits)) {
        const dest = campaign.nodes[destId];
        expect(dest, `${id} → ${dir}`).toBeDefined();
        expect(dest.exits[OPPOSITE[dir]], `${destId} back to ${id}`).toBe(id);
        if (COMPASS[dir]) {
          expect(dest.chapter).toBe(node.chapter);
          expect([dest.x - node.x, dest.y - node.y], `${id} → ${dir}`).toEqual(COMPASS[dir]);
        } else {
          expect(dest.chapter).not.toBe(node.chapter);
        }
      }
    }
  });

  it("gives every room its own square within its chapter, and every chapter a camp", () => {
    const squares = nodes.map(([, n]) => `${n.chapter}:${n.x},${n.y}`);
    expect(new Set(squares).size).toBe(squares.length);
    for (const c of campaign.chapters!) {
      expect(nodes.some(([, n]) => n.chapter === c.id && n.safe)).toBe(true);
    }
  });

  it("never puts a fight in a camp", () => {
    for (const [id, n] of nodes) if (n.safe) expect(n.monsters, id).toEqual([]);
  });

  it("keeps monsters and people out of permanent descriptions", () => {
    for (const [id, node] of nodes) {
      const text = node.description.toLowerCase();
      if (node.monsters.length > 0) {
        expect(node.encounter, id).toBeTruthy();
        expect(node.cleared, id).toBeTruthy();
      }
      for (const m of node.monsters) {
        expect(text, `${id} names ${m.name}`).not.toMatch(
          new RegExp(`\\b${m.name.split(" ").at(-1)!.toLowerCase()}s?\\b`),
        );
      }
      for (const p of node.npcs ?? []) {
        if (p.id === "seed") continue; // it never leaves its room
        expect(text, `${id} names ${p.name}`).not.toContain(p.name.toLowerCase());
      }
    }
  });

  it("only waits on story flags that something sets, and items that something gives", () => {
    const effects = effectsOf(campaign);
    const set = new Set(effects.flatMap((e) => e.flags ?? []));
    const obtainable = new Set([
      ...effects.flatMap((e) => e.items ?? []),
      ...nodes.flatMap(([, n]) => n.loot ?? []),
    ]);
    const conditions: DndCondition[] = [
      ...nodes.flatMap(([, n]) => [
        ...n.monsters,
        ...(n.npcs ?? []),
        ...(n.npcs ?? []).flatMap((p) => p.topics),
      ]),
      ...campaign.epilogues!,
    ];
    const needed = [
      ...conditions.flatMap((c) => [...(c.when ?? []), ...(c.unless ?? [])]),
      ...nodes.flatMap(([, n]) => Object.values(n.locks ?? {}).map((l) => l.flag)),
      ...campaign.allies!.map((a) => a.flag),
      ...campaign.endings!.map((e) => e.flag),
    ];
    for (const flag of needed) expect(set, flag).toContain(flag);
    for (const [, n] of nodes)
      for (const p of n.npcs ?? [])
        for (const t of p.topics) if (t.gives) expect(obtainable, t.id).toContain(t.gives);
  });

  it("has unique monster and people ids, valid keywords, and topics that fit their check", () => {
    const monsters = nodes.flatMap(([, n]) => n.monsters.map((m) => m.id));
    expect(new Set(monsters).size).toBe(monsters.length);
    const people = nodes.flatMap(([, n]) => n.npcs ?? []);
    expect(new Set(people.map((p) => p.id)).size).toBe(people.length);
    for (const p of people) {
      expect(() => new RegExp(p.aka)).not.toThrow();
      for (const t of p.topics) {
        expect(() => new RegExp(t.keywords)).not.toThrow();
        expect(Boolean(t.fail), `${p.id}.${t.id}`).toBe(Boolean(t.check));
      }
    }
  });
});

describe("withLegend", () => {
  it("puts the hero who cleared the Vault into the story, whatever their name", () => {
    const named = withLegend(ADVENTURES.roots_below, { name: 'D."$&" (K)', class: "Rogue" });
    const text = JSON.stringify(named);
    expect(text).not.toContain("{legend");
    expect(named.intro).toContain('D."$&" (K) the Rogue');
    const legend = named.nodes.amber_cells.npcs![0];
    expect(legend.name).toBe('D."$&" (K)');
    expect(new RegExp(legend.aka).test('D."$&" (K)')).toBe(true);
  });

  it("falls back to a stand-in", () => {
    expect(campaign.intro).toContain(`${DEFAULT_LEGEND.name} the ${DEFAULT_LEGEND.class}`);
  });
});

describe("The Roots Below: playing it", () => {
  for (const classId of CLASS_IDS) {
    it(`is forgiving to a ${classId} who looks around but fights carelessly`, () => {
      const runs = Array.from({ length: 24 }, (_, i) =>
        playthrough(campaign, classId, "casual", `casual|${i}`),
      );
      expect(runs.every((r) => r.won)).toBe(true);
      expect(runs.reduce((n, r) => n + r.setbacks, 0) / runs.length).toBeLessThan(4);
    });

    it(`can be finished by a ${classId} who looks around, without constant setbacks`, () => {
      const runs = Array.from({ length: 12 }, (_, i) =>
        playthrough(campaign, classId, "thorough", `test|${i}`),
      );
      expect(runs.every((r) => r.won)).toBe(true);
      const mean = (f: (r: (typeof runs)[0]) => number) =>
        runs.reduce((n, r) => n + f(r), 0) / runs.length;
      expect(mean((r) => r.setbacks)).toBeLessThan(5);
      expect(mean((r) => r.days)).toBeGreaterThan(80);
      expect(mean((r) => r.days)).toBeLessThan(180);
    });

    it(`can be finished by a ${classId} who ignores everyone`, () => {
      for (let i = 0; i < 4; i++) {
        expect(playthrough(campaign, classId, "rush", `rush|${i}`, 1500).won).toBe(true);
      }
    });
  }

  it("ends the way the player chooses", () => {
    const { final } = playthrough(campaign, "fighter", "thorough", "endings");
    const undecided = structuredClone(final);
    undecided.gameState.status = "active";
    undecided.gameState.flags = undecided.gameState.flags.filter((f) => !f.startsWith("ending_"));
    undecided.gameState.settledTopics = [];
    for (const how of ["burn", "plant", "crown"]) {
      const { state, events } = applyTurn(
        undecided,
        campaign,
        { action: "none", talk: [`seed.${how}`] },
        seededDice("x"),
      );
      expect(state.gameState.status).toBe("won");
      expect(events.at(-1)).toBe(
        `${campaign.endings!.find((e) => e.flag === `ending_${how}`)!.title}.`,
      );
    }
  });
});
