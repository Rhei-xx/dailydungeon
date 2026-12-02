import { describe, expect, it } from "vitest";
import { SUNKEN_VAULT_CAMPAIGN as campaign } from "./campaign";
import { roomScene } from "./engine";
import type { DndCampaignNode } from "./types";

/** Where a compass move lands on the (north-up) map. "down"/"up"/"back" aren't compass moves. */
const COMPASS: Record<string, [number, number]> = {
  north: [0, -1],
  south: [0, 1],
  east: [1, 0],
  west: [-1, 0],
};

describe("the Sunken Vault data", () => {
  it("has compass exits that agree with the map (north is up)", () => {
    for (const [id, node] of Object.entries(campaign.nodes)) {
      for (const [direction, destId] of Object.entries(node.exits)) {
        const offset = COMPASS[direction];
        if (!offset) continue;
        const dest = campaign.nodes[destId];
        expect(
          [dest.x - node.x, dest.y - node.y],
          `${id} → ${direction} → ${destId} should move ${offset} on the map`,
        ).toEqual(offset);
      }
    }
  });

  it("has every exit lead to a real room", () => {
    for (const node of Object.values(campaign.nodes)) {
      for (const destId of Object.values(node.exits)) expect(campaign.nodes[destId]).toBeDefined();
    }
  });

  it("keeps monsters out of the permanent description, with an encounter and aftermath instead", () => {
    for (const [id, node] of Object.entries(campaign.nodes)) {
      if (node.monsters.length === 0) continue;
      expect(node.encounter, `${id} needs an encounter line`).toBeTruthy();
      expect(node.cleared, `${id} needs a cleared line`).toBeTruthy();
      for (const m of node.monsters) {
        const word = m.name.split(" ").at(-1)!.toLowerCase();
        expect(node.description.toLowerCase(), `${id} description names a ${word}`).not.toMatch(
          new RegExp(`\\b${word}s?\\b`),
        );
      }
    }
  });
});

describe("roomScene", () => {
  const tower = campaign.nodes.tower_entry;
  const warren = campaign.nodes.rat_warren;
  const fresh = { monsterHp: {}, searchedNodes: [] as string[] };

  it("describes the encounter while every monster is alive", () => {
    expect(roomScene(tower, fresh, "tower_entry")).toContain("Two giant rats startle");
  });

  it("describes the aftermath, not the fight, once they're all dead", () => {
    const scene = roomScene(tower, { ...fresh, monsterHp: { rat_a: 0, rat_b: 0 } }, "tower_entry");
    expect(scene).toContain("nest in the debris lies empty");
    expect(scene).not.toContain("startle");
    expect(scene.toLowerCase()).not.toMatch(/two giant rats/);
  });

  it("says nothing about the encounter mid-fight, when the enemy list shows who's left", () => {
    const scene = roomScene(tower, { ...fresh, monsterHp: { rat_a: 0, rat_b: 3 } }, "tower_entry");
    expect(scene).toBe(tower.description);
  });

  it("hints at loot until the room is searched, without repeating the encounter's hint", () => {
    const alive = roomScene(warren, fresh, "rat_warren");
    expect(alive).toContain("guards a glint of metal");
    expect(alive).not.toContain("still shows");

    const dead = { monsterHp: { rat_c: 0 }, searchedNodes: [] as string[] };
    expect(roomScene(warren, dead, "rat_warren")).toContain("A glint of metal still shows");

    const looted = { monsterHp: { rat_c: 0 }, searchedNodes: ["rat_warren"] };
    expect(roomScene(warren, looted, "rat_warren")).not.toMatch(/glint/);
  });

  it("is just the description for a room with nothing to change", () => {
    const fountain: DndCampaignNode = campaign.nodes.dry_fountain;
    expect(roomScene(fountain, fresh, "dry_fountain")).toBe(fountain.description);
  });
});
