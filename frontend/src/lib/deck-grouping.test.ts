import { describe, expect, it } from "vitest";
import type { DeckCard } from "./api-types";
import { getPrimaryCardType, groupDeckCardsByType } from "./deck-grouping";

function makeEntry(
  cardId: string,
  cardName: string,
  cardType: string | null,
  cmc: number,
  quantity = 1
): DeckCard {
  return {
    cardId,
    quantity,
    zone: "MAINBOARD",
    card: {
      cardId,
      scryfallId: null,
      cardName,
      cardRarity: "rare",
      cardType,
      cmc,
      cardColors: null,
      cardColorIdentity: null,
      cardSet: "fdn",
      cardSetName: "Foundations",
      cardKeywords: null,
      cardText: null,
      legalities: [],
      artist: null,
      imageUriSmall: null,
      imageUriNormal: null,
      imageUriLarge: null,
      imageUriPng: null,
      artCropUri: null,
      borderCropUri: null,
    },
  };
}

describe("deck-grouping", () => {
  it("classifies front faces into canonical primary card types", () => {
    expect(getPrimaryCardType("Artifact Creature — Construct")).toBe("Creature");
    expect(getPrimaryCardType("Enchantment Land — Urza's Saga")).toBe("Land");
    expect(getPrimaryCardType("Instant // Sorcery")).toBe("Instant");
    expect(getPrimaryCardType("Legendary Planeswalker — Jace")).toBe("Planeswalker");
    expect(getPrimaryCardType("Legendary Enchantment — Background")).toBe("Enchantment");
    expect(getPrimaryCardType("Artifact")).toBe("Artifact");
    expect(getPrimaryCardType("Battle — Siege")).toBe("Battle");
    expect(getPrimaryCardType(null)).toBe("Other");
  });

  it("groups cards by type in canonical order and sorts entries by CMC then name", () => {
    const groups = groupDeckCardsByType([
      makeEntry("1", "Plains", "Basic Land — Plains", 0, 12),
      makeEntry("2", "Sol Ring", "Artifact", 1, 1),
      makeEntry("3", "Serra Angel", "Creature — Angel", 5, 1),
      makeEntry("4", "Giada, Font of Hope", "Legendary Creature — Angel", 2, 1),
      makeEntry("5", "Arcane Signet", "Artifact", 2, 1),
    ]);

    expect(groups.map((g) => g.label)).toEqual([
      "Creatures",
      "Artifacts",
      "Lands",
    ]);
    expect(groups[0].totalQuantity).toBe(2);
    expect(groups[0].entries.map((e) => e.card.cardName)).toEqual([
      "Giada, Font of Hope",
      "Serra Angel",
    ]);
    expect(groups[1].entries.map((e) => e.card.cardName)).toEqual([
      "Sol Ring",
      "Arcane Signet",
    ]);
    expect(groups[2].totalQuantity).toBe(12);
  });
});
