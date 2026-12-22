import type { DeckFormat, DeckZone } from "./api-types";
import type { BrowserDeck, BrowserDeckCard } from "./discovery-queries";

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
    return "Just now";
  }

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) {
    return `${diffMinutes}m ago`;
  }

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours}h ago`;
  }

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) {
    return `${diffDays}d ago`;
  }

  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function getCommanderSubtitle(deck: Pick<BrowserDeck, "cards">): string | null {
  const commanders = getDeckCommanders(deck.cards);
  if (commanders.length === 0) {
    return null;
  }
  return commanders.map((c) => c.card.cardName).join(" // ");
}
