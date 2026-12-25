import { describe, expect, it } from "vitest";
import type { BrowserDeckCard } from "./discovery-queries";
import {
  formatColorIdentityLabel,
  formatDeckFormatLabel,
  formatRelativeDate,
  getCommanderAllowedColorIdentity,
  getCommanderSubtitle,
  getDeckColorIdentity,
  getDeckFeaturedArt,
  getDeckPlayableCardCount,
  getDisallowedColorIdentity,
  isBasicLandCard,
  parseColorCodes,
  resolveCommanderMaxCopies,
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

  it("formats relative dates in Title Case and deck format labels cleanly", () => {
    const now = new Date("2026-12-20T12:00:00Z");
    expect(formatRelativeDate("2026-12-20T11:59:30Z", now)).toBe("Just Now");
    expect(formatRelativeDate("2026-12-20T11:45:00Z", now)).toBe("15m Ago");
    expect(formatRelativeDate("2026-12-20T09:00:00Z", now)).toBe("3h Ago");
    expect(formatRelativeDate("2026-12-15T12:00:00Z", now)).toBe("5d Ago");
    expect(formatRelativeDate(null, now)).toBe("Recently");

    expect(formatDeckFormatLabel("COMMANDER")).toBe("Commander");
    expect(formatDeckFormatLabel("STANDARD")).toBe("Standard");
    expect(formatDeckFormatLabel("CASUAL")).toBe("Casual");
  });

  it("resolves Commander copy limits for normal cards, basic lands, and relentless cards", () => {
    expect(
      isBasicLandCard({ cardType: "Basic Land — Plains" })
    ).toBe(true);
    expect(
      isBasicLandCard({ cardType: "Basic Snow Land — Island" })
    ).toBe(true);
    expect(isBasicLandCard({ cardType: "Land" })).toBe(false);

    // Normal card -> 1 copy
    expect(
      resolveCommanderMaxCopies({
        cardType: "Artifact",
        cardText: "{T}: Add {C}{C}.",
      })
    ).toBe(1);

    // Basic land -> unlimited (null)
    expect(
      resolveCommanderMaxCopies({
        cardType: "Basic Land — Plains",
        cardText: "({T}: Add {W}.)",
      })
    ).toBeNull();

    // Hare Apparent / Relentless Rats -> unlimited (null)
    expect(
      resolveCommanderMaxCopies({
        cardType: "Creature — Rabbit Noble",
        cardText:
          "When this creature enters, create a number of 1/1 white Rabbit creature tokens.\nA deck can have any number of cards named Hare Apparent.",
      })
    ).toBeNull();

    // Seven Dwarves / Nazgul -> custom numeric limit
    expect(
      resolveCommanderMaxCopies({
        cardType: "Creature — Dwarf",
        cardText:
          "A deck can have up to seven cards named Seven Dwarves.",
      })
    ).toBe(7);
    expect(
      resolveCommanderMaxCopies({
        cardType: "Creature — Wraith Knight",
        cardText: "A deck can have up to nine cards named Nazgul.",
      })
    ).toBe(9);
  });

  it("detects cards outside a commander's combined color identity", () => {
    // Atraxa, Grand Unifier (W, U, B, G)
    const atraxaAllowed = getCommanderAllowedColorIdentity([
      { card: { cardColorIdentity: "W,U,B,G" } },
    ]);
    expect(atraxaAllowed).not.toBeNull();
    expect(formatColorIdentityLabel(atraxaAllowed!)).toBe("W, U, B, G");

    // Crash Through (R) violates Atraxa
    expect(getDisallowedColorIdentity("R", atraxaAllowed)).toEqual(["R"]);
    // Sol Ring (colorless) is allowed
    expect(getDisallowedColorIdentity(null, atraxaAllowed)).toEqual([]);
    // White/Blue card is allowed
    expect(getDisallowedColorIdentity("W,U", atraxaAllowed)).toEqual([]);

    // Colorless commander (e.g., Kozilek) disallows colored cards
    const colorlessAllowed = getCommanderAllowedColorIdentity([
      { card: { cardColorIdentity: null } },
    ]);
    expect(formatColorIdentityLabel(colorlessAllowed!)).toBe("Colorless");
    expect(getDisallowedColorIdentity("R", colorlessAllowed)).toEqual(["R"]);
    expect(getDisallowedColorIdentity(null, colorlessAllowed)).toEqual([]);

    // No commander yet -> no color identity constraint
    expect(getCommanderAllowedColorIdentity([])).toBeNull();
    expect(getDisallowedColorIdentity("R", null)).toEqual([]);
  });
});
