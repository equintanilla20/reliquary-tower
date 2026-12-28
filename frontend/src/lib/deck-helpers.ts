import type { DeckFormat, DeckZone } from "./api-types";
import type { BrowserDeckCard } from "./discovery-queries";

const WUBRG_ORDER = ["W", "U", "B", "R", "G"] as const;
export type ManaColorCode = (typeof WUBRG_ORDER)[number] | "C";

export function parseColorCodes(raw: string | null | undefined): ManaColorCode[] {
  if (!raw) {
    return [];
  }
  const present = new Set(
    raw
      .split(",")
      .map((part) => part.trim().toUpperCase())
      .filter(Boolean)
  );
  const ordered: ManaColorCode[] = WUBRG_ORDER.filter((c) => present.has(c));
  if (ordered.length === 0 && present.has("C")) {
    return ["C"];
  }
  return ordered;
}

export function getDeckCommanders(
  cards: Array<{ zone: DeckZone; card: { cardName: string; artCropUri?: string | null; imageUriNormal?: string | null; cardColorIdentity?: string | null; cardColors?: string | null } }>
) {
  return cards.filter((entry) => entry.zone === "COMMANDER");
}

export function getDeckPlayableCardCount(
  cards: Array<{ quantity: number; zone: DeckZone }>
): number {
  let playable = 0;
  let total = 0;
  for (const entry of cards) {
    total += entry.quantity;
    if (entry.zone !== "MAYBEBOARD") {
      playable += entry.quantity;
    }
  }
  return playable > 0 ? playable : total;
}

export function getDeckFeaturedArt(
  cards: Array<{
    zone: DeckZone;
    card: {
      artCropUri?: string | null;
      imageUriNormal?: string | null;
    };
  }>
): string | null {
  const commanders = cards.filter((c) => c.zone === "COMMANDER");
  for (const entry of commanders) {
    const art = entry.card.artCropUri ?? entry.card.imageUriNormal;
    if (art) {
      return art;
    }
  }

  for (const entry of cards) {
    if (entry.zone === "MAINBOARD") {
      const art = entry.card.artCropUri ?? entry.card.imageUriNormal;
      if (art) {
        return art;
      }
    }
  }

  for (const entry of cards) {
    const art = entry.card.artCropUri ?? entry.card.imageUriNormal;
    if (art) {
      return art;
    }
  }

  return null;
}

export function getDeckColorIdentity(cards: BrowserDeckCard[]): ManaColorCode[] {
  if (cards.length === 0) {
    return [];
  }

  const commanders = cards.filter((c) => c.zone === "COMMANDER");
  const source =
    commanders.length > 0
      ? commanders
      : cards.filter((c) => c.zone !== "MAYBEBOARD");
  const effectiveSource = source.length > 0 ? source : cards;

  const found = new Set<string>();
  for (const entry of effectiveSource) {
    const raw = entry.card.cardColorIdentity ?? entry.card.cardColors;
    if (!raw) {
      continue;
    }
    for (const token of raw.split(",")) {
      const code = token.trim().toUpperCase();
      if (code) {
        found.add(code);
      }
    }
  }

  const ordered: ManaColorCode[] = WUBRG_ORDER.filter((c) => found.has(c));
  return ordered.length > 0 ? ordered : ["C"];
}

export function formatDeckFormatLabel(format: DeckFormat): string {
  switch (format) {
    case "COMMANDER":
      return "Commander";
    case "STANDARD":
      return "Standard";
    case "CASUAL":
      return "Casual";
  }
}

export function formatRelativeDate(
  isoTimestamp: string | null | undefined,
  now: Date = new Date()
): string {
  if (!isoTimestamp) {
    return "Recently";
  }

  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return "Recently";
  }

  const diffSeconds = Math.floor((now.getTime() - parsed.getTime()) / 1000);
  if (diffSeconds < 60) {
    return "Just Now";
  }

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) {
    return `${diffMinutes}m Ago`;
  }

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours}h Ago`;
  }

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) {
    return `${diffDays}d Ago`;
  }

  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function getCommanderSubtitle(deck: {
  cards: Array<{ zone: DeckZone; card: { cardName: string } }>;
}): string | null {
  const commanders = getDeckCommanders(deck.cards);
  if (commanders.length === 0) {
    return null;
  }
  return commanders.map((c) => c.card.cardName).join(" // ");
}

const BASIC_WORD = /\bbasic\b/i;
const LAND_WORD = /\bland\b/i;
const UNLIMITED_COPIES_TEXT = /a deck can have any number of cards named/i;
const CUSTOM_COPY_LIMIT_TEXT = /a deck can have up to ([a-z]+|\d+) cards named/i;

const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
};

export function isBasicLandCard(card: { cardType?: string | null }): boolean {
  if (!card.cardType) {
    return false;
  }
  return BASIC_WORD.test(card.cardType) && LAND_WORD.test(card.cardType);
}

/**
 * Resolves the maximum allowed copies of a card in Commander format,
 * matching backend CardCopyLimitResolver semantics.
 * Returns `null` when unlimited copies are allowed (Basic Lands, Hare Apparent, Relentless Rats, etc.).
 */
export function resolveCommanderMaxCopies(card: {
  cardType?: string | null;
  cardText?: string | null;
}): number | null {
  if (isBasicLandCard(card)) {
    return null;
  }
  const text = card.cardText?.trim();
  if (text) {
    if (UNLIMITED_COPIES_TEXT.test(text)) {
      return null;
    }
    const match = CUSTOM_COPY_LIMIT_TEXT.exec(text);
    if (match) {
      const token = match[1].toLowerCase();
      if (token in WORD_NUMBERS) {
        return WORD_NUMBERS[token];
      }
      const parsed = Number.parseInt(token, 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        return parsed;
      }
    }
  }
  return 1;
}

/**
 * Returns the combined WUBRG color identity of the deck's commander(s).
 * Returns `null` when no commander is designated yet (no identity constraint).
 * Returns an empty Set when the commander(s) have a Colorless identity.
 */
export function getCommanderAllowedColorIdentity(
  commanders: Array<{ card: { cardColorIdentity?: string | null } }>
): Set<ManaColorCode> | null {
  if (commanders.length === 0) {
    return null;
  }
  const allowed = new Set<ManaColorCode>();
  for (const entry of commanders) {
    const raw = entry.card.cardColorIdentity;
    if (!raw) continue;
    for (const token of raw.split(",")) {
      const code = token.trim().toUpperCase();
      if (WUBRG_ORDER.includes(code as (typeof WUBRG_ORDER)[number])) {
        allowed.add(code as ManaColorCode);
      }
    }
  }
  return allowed;
}

/**
 * Returns any WUBRG colors in a card's color identity that are not permitted
 * by the commander(s)' combined color identity.
 */
export function getDisallowedColorIdentity(
  cardColorIdentity: string | null | undefined,
  allowedColors: Set<ManaColorCode> | null
): ManaColorCode[] {
  if (allowedColors === null || !cardColorIdentity) {
    return [];
  }
  const cardWubrg = new Set(
    cardColorIdentity
      .split(",")
      .map((t) => t.trim().toUpperCase())
      .filter((code): code is (typeof WUBRG_ORDER)[number] =>
        WUBRG_ORDER.includes(code as (typeof WUBRG_ORDER)[number])
      )
  );
  return WUBRG_ORDER.filter((c) => cardWubrg.has(c) && !allowedColors.has(c));
}

export function formatColorIdentityLabel(
  colors: Iterable<ManaColorCode>
): string {
  const set = new Set(colors);
  const ordered = WUBRG_ORDER.filter((c) => set.has(c));
  return ordered.length > 0 ? ordered.join(", ") : "Colorless";
}
