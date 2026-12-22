import { describe, expect, it } from "vitest";
import type { BrowserDeckCard } from "./discovery-queries";
import {
  formatDeckFormatLabel,
  formatRelativeDate,
  getCommanderSubtitle,
  getDeckColorIdentity,
  getDeckFeaturedArt,
  getDeckPlayableCardCount,
  parseColorCodes,
} from "./deck-helpers";

function makeCard(overrides: Partial<BrowserDeckCard> = {}): BrowserDeckCard {
  return {
    cardId: "1",
    quantity: 1,
    zone: "MAINBOARD",
    card: {
      cardId: "1",
      cardName: "Sol Ring",
      cardColors: null,
      cardColorIdentity: null,
      artCropUri: "https://cards.scryfall.io/art_crop/front/sol-ring.jpg",
      imageUriSmall: null,
      imageUriNormal: null,
    },
    ...overrides,
  };
}

describe("deck-helpers", () => {
  it("parses color codes in canonical WUBRG order", () => {
    expect(parseColorCodes("G,W,U")).toEqual(["W", "U", "G"]);
    expect(parseColorCodes(null)).toEqual([]);
    expect(parseColorCodes("C")).toEqual(["C"]);
  });

  it("counts playable cards excluding maybeboard", () => {
    const cards = [
      makeCard({ quantity: 1, zone: "COMMANDER" }),
      makeCard({ quantity: 99, zone: "MAINBOARD" }),
      makeCard({ quantity: 8, zone: "MAYBEBOARD" }),
    ];
    expect(getDeckPlayableCardCount(cards)).toBe(100);
  });

  it("prefers commander art over mainboard art", () => {
    const cards = [
      makeCard({
        zone: "MAINBOARD",
        card: {
          cardId: "1",
          cardName: "Plains",
          cardColors: null,
          cardColorIdentity: "W",
          artCropUri: "https://cards.scryfall.io/art_crop/plains.jpg",
          imageUriSmall: null,
          imageUriNormal: null,
        },
      }),
      makeCard({
        zone: "COMMANDER",
        card: {
          cardId: "2",
          cardName: "Giada, Font of Hope",
          cardColors: "W",
          cardColorIdentity: "W",
          artCropUri: "https://cards.scryfall.io/art_crop/giada.jpg",
          imageUriSmall: null,
          imageUriNormal: null,
        },
      }),
    ];

    expect(getDeckFeaturedArt(cards)).toBe(
      "https://cards.scryfall.io/art_crop/giada.jpg"
    );
    expect(getCommanderSubtitle({ cards })).toBe("Giada, Font of Hope");
  });

  it("derives color identity from commanders when present and colorless otherwise", () => {
    const commanderCards = [
      makeCard({
        zone: "COMMANDER",
        card: {
          cardId: "10",
          cardName: "Atraxa, Praetors' Voice",
          cardColors: "W,U,B,G",
          cardColorIdentity: "G,W,B,U",
          artCropUri: null,
          imageUriSmall: null,
          imageUriNormal: null,
        },
      }),
    ];
    expect(getDeckColorIdentity(commanderCards)).toEqual(["W", "U", "B", "G"]);

    const colorlessDeck = [makeCard({ zone: "MAINBOARD" })];
    expect(getDeckColorIdentity(colorlessDeck)).toEqual(["C"]);
    expect(getDeckColorIdentity([])).toEqual([]);
  });

  it("formats relative dates and deck format labels cleanly", () => {
    const now = new Date("2026-12-20T12:00:00Z");
    expect(formatRelativeDate("2026-12-20T11:59:30Z", now)).toBe("Just now");
    expect(formatRelativeDate("2026-12-20T11:45:00Z", now)).toBe("15m ago");
    expect(formatRelativeDate("2026-12-20T09:00:00Z", now)).toBe("3h ago");
    expect(formatRelativeDate("2026-12-15T12:00:00Z", now)).toBe("5d ago");
    expect(formatRelativeDate(null, now)).toBe("Recently");

    expect(formatDeckFormatLabel("COMMANDER")).toBe("Commander");
    expect(formatDeckFormatLabel("STANDARD")).toBe("Standard");
    expect(formatDeckFormatLabel("CASUAL")).toBe("Casual");
  });
});
