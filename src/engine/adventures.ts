import { SUNKEN_VAULT_CAMPAIGN } from "./campaign";
import { ROOTS_BELOW_CAMPAIGN } from "./roots-campaign";
import type { DndCampaignDefinition } from "./types";

/** Every adventure a saved game can be in, by the id kept in the save. */
export const ADVENTURES = {
  sunken_vault: SUNKEN_VAULT_CAMPAIGN,
  roots_below: ROOTS_BELOW_CAMPAIGN,
} satisfies Record<string, DndCampaignDefinition>;

export type AdventureId = keyof typeof ADVENTURES;

/** Where games saved before there was a choice are. */
export const FIRST_ADVENTURE: AdventureId = "sunken_vault";

/** Where every new hero starts. */
export const CURRENT_ADVENTURE: AdventureId = "roots_below";

export function isAdventureId(id: unknown): id is AdventureId {
  return typeof id === "string" && Object.hasOwn(ADVENTURES, id);
}

export interface Legend {
  name: string;
  class: string;
}

/** Stands in when nobody has cleared the Sunken Vault yet. */
export const DEFAULT_LEGEND: Legend = { name: "Maren", class: "Fighter" };

/**
 * An adventure with its story filled in: `{legend}` and `{legendClass}` become
 * the last hero to clear the Vault, so your own winner turns up in the sequel.
 */
export function withLegend(
  campaign: DndCampaignDefinition,
  legend: Legend = DEFAULT_LEGEND,
): DndCampaignDefinition {
  const json = JSON.stringify(campaign);
  if (!json.includes("{legend")) return campaign;
  return JSON.parse(json, (key, value) => {
    if (typeof value !== "string") return value;
    // Keywords and nicknames are regex sources, so a name goes in escaped there.
    const name =
      key === "keywords" || key === "aka"
        ? legend.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
        : legend.name;
    return value.replaceAll("{legendClass}", () => legend.class).replaceAll("{legend}", () => name);
  });
}
