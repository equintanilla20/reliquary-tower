import type { Metadata } from "next";
import type { DeckFormat, DeckVisibility, DeckZone } from "@/lib/api-types";
import {
  formatDeckFormatLabel,
  getCommanderSubtitle,
  getDeckFeaturedArt,
  getDeckPlayableCardCount,
} from "@/lib/deck-helpers";

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.reliquary-tower.com"
).replace(/\/+$/, "");

export const SITE_NAME = "Reliquary Tower";

export const DEFAULT_DESCRIPTION =
  "Build Magic: The Gathering decks, validate Commander and Standard lists, and track your physical card collection.";

const GRAPHQL_ENDPOINT =
  process.env.NEXT_PUBLIC_GRAPHQL_URL ?? "http://localhost:8080/graphql";

const DEFAULT_TIMEOUT_MS = 3000;

export interface SeoDeckCard {
  quantity: number;
  zone: DeckZone;
  card: {
    cardName: string;
    artCropUri: string | null;
  };
}

export interface SeoDeck {
  deckId: string;
  deckName: string;
  format: DeckFormat;
  visibility: DeckVisibility;
  username: string;
  notes: string | null;
  cards: SeoDeckCard[];
}

export interface SeoCard {
  cardId: string;
  cardName: string;
  flavorName?: string | null;
  collectorNumber?: string | null;
  cardType: string | null;
  cardSet: string | null;
  cardSetName: string | null;
  cardText: string | null;
  artCropUri: string | null;
  imageUriNormal: string | null;
}

export interface SeoPublicUser {
  id: string;
  username: string;
  avatarCard?: {
    cardName: string;
    flavorName?: string | null;
    artCropUri: string | null;
  } | null;
}

export interface SitemapDeckEntry {
  deckId: string;
  username: string;
  createdAt: string | null;
  updatedAt: string | null;
}

const SEO_DECK_QUERY = /* GraphQL */ `
  query SeoDeckById($deckId: ID!) {
    deckById(deckId: $deckId) {
      deckId
      deckName
      format
      visibility
      username
      notes
      cards {
        quantity
        zone
        card {
          cardName
          artCropUri
        }
      }
    }
  }
`;

const SEO_CARD_QUERY = /* GraphQL */ `
  query SeoCardById($cardId: ID!) {
    cardByCardId(cardId: $cardId) {
      cardId
      cardName
      flavorName
      collectorNumber
      cardType
      cardSet
      cardSetName
      cardText
      artCropUri
      imageUriNormal
    }
  }
`;

const SEO_USER_PROFILE_QUERY = /* GraphQL */ `
  query SeoUserProfile($username: String!) {
    publicUserByUsername(username: $username) {
      id
      username
      avatarCard {
        cardName
        flavorName
        artCropUri
      }
    }
    allDecksForUser(username: $username) {
      deckId
    }
  }
`;

const SITEMAP_PUBLIC_DECKS_QUERY = /* GraphQL */ `
  query SitemapPublicDecks($page: Int!, $size: Int!) {
    publicDecks(page: $page, size: $size) {
      deckId
      username
      createdAt
      updatedAt
    }
  }
`;

/**
 * Anonymous server-side GraphQL query helper for SEO metadata & sitemap generation.
 * Never sends credentials, so PRIVATE decks are guaranteed never to leak.
 */
export async function fetchPublicGraphql<T>(
  query: string,
  variables?: Record<string, unknown>,
  revalidateSeconds = 300
): Promise<T | null> {
  try {
    const response = await fetch(GRAPHQL_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
      next: { revalidate: revalidateSeconds },
    });

    if (!response.ok) {
      return null;
    }

    const json = (await response.json()) as {
      data?: T | null;
      errors?: Array<{ message?: string }>;
    };

    if (json.errors && json.errors.length > 0) {
      return null;
    }

    return json.data ?? null;
  } catch {
    return null;
  }
}

function truncateText(text: string, maxLength: number): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }
  return `${normalized.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

export function buildDeckMetadata(
  deckId: string,
  deck: SeoDeck | null
): Metadata {
  if (!deck || deck.visibility !== "PUBLIC") {
    return {
      title: "Deck Not Found",
      description: "This deck does not exist or is private.",
      robots: { index: false, follow: false },
    };
  }

  const formatLabel = formatDeckFormatLabel(deck.format);
  const title = `${deck.deckName} — ${formatLabel} Deck by @${deck.username}`;
  const commanderSubtitle = getCommanderSubtitle(deck);
  const cardCount = getDeckPlayableCardCount(deck.cards);
  const parts: string[] = [
    `${formatLabel} deck by @${deck.username} (${cardCount} ${cardCount === 1 ? "card" : "cards"})`,
  ];
  if (commanderSubtitle) {
    parts.push(commanderSubtitle);
  }
  if (deck.notes && deck.notes.trim().length > 0) {
    parts.push(truncateText(deck.notes, 110));
  }
  const description = truncateText(parts.join(" · "), 160);

  const featuredArt = getDeckFeaturedArt(deck.cards);
  const canonicalPath = `/decks/${encodeURIComponent(deckId)}`;
  const images = featuredArt
    ? [{ url: featuredArt, alt: `${deck.deckName} featured card artwork` }]
    : undefined;

  return {
    title,
    description,
    alternates: { canonical: canonicalPath },
    openGraph: {
      type: "article",
      title,
      description,
      url: canonicalPath,
      siteName: SITE_NAME,
      ...(images ? { images } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      ...(images ? { images: images.map((img) => img.url) } : {}),
    },
  };
}

export function buildCardMetadata(
  cardId: string,
  card: SeoCard | null
): Metadata {
  if (!card) {
    return {
      title: "Card Not Found",
      description: "This Magic: The Gathering card printing could not be found.",
      robots: { index: false, follow: false },
    };
  }

  const displayName = card.flavorName
    ? `${card.flavorName} (${card.cardName})`
    : card.cardName;
  const setLabel = card.cardSetName
    ? `${card.cardSetName}${card.cardSet ? ` (${card.cardSet.toUpperCase()})` : ""}`
    : card.cardSet?.toUpperCase() ?? null;

  const parts = [
    card.cardType,
    setLabel,
    card.cardText ? truncateText(card.cardText, 100) : null,
  ].filter(Boolean) as string[];
  const description =
    parts.length > 0
      ? truncateText(parts.join(" · "), 160)
      : `View details, printings, and public decks featuring ${displayName} on ${SITE_NAME}.`;

  const previewImage = card.artCropUri || card.imageUriNormal;
  const canonicalPath = `/cards/${encodeURIComponent(cardId)}`;
  const images = previewImage
    ? [{ url: previewImage, alt: displayName }]
    : undefined;

  return {
    title: displayName,
    description,
    alternates: { canonical: canonicalPath },
    openGraph: {
      type: "article",
      title: displayName,
      description,
      url: canonicalPath,
      siteName: SITE_NAME,
      ...(images ? { images } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: displayName,
      description,
      ...(images ? { images: images.map((img) => img.url) } : {}),
    },
  };
}

export function buildUserProfileMetadata(
  username: string,
  profile: SeoPublicUser | null,
  publicDeckCount: number
): Metadata {
  if (!profile) {
    return {
      title: `@${username}`,
      description: `Browse public Magic: The Gathering decks by @${username} on ${SITE_NAME}.`,
      robots: { index: false, follow: false },
    };
  }

  const title = `@${profile.username}`;
  const deckPhrase =
    publicDeckCount === 1 ? "1 public deck" : `${publicDeckCount} public decks`;
  const description = `Explore ${deckPhrase} built by @${profile.username} on ${SITE_NAME}.`;

  const avatarArt = profile.avatarCard?.artCropUri?.trim() || null;
  const canonicalPath = `/users/${encodeURIComponent(profile.username)}`;
  const images = avatarArt
    ? [{ url: avatarArt, alt: `@${profile.username} avatar` }]
    : undefined;

  return {
    title,
    description,
    alternates: { canonical: canonicalPath },
    openGraph: {
      type: "profile",
      title: `${title} | ${SITE_NAME}`,
      description,
      url: canonicalPath,
      siteName: SITE_NAME,
      ...(images ? { images } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} | ${SITE_NAME}`,
      description,
      ...(images ? { images: images.map((img) => img.url) } : {}),
    },
  };
}

export async function getDeckMetadata(deckId: string): Promise<Metadata> {
  const data = await fetchPublicGraphql<{ deckById: SeoDeck | null }>(
    SEO_DECK_QUERY,
    { deckId }
  );
  return buildDeckMetadata(deckId, data?.deckById ?? null);
}

export async function getCardMetadata(cardId: string): Promise<Metadata> {
  const data = await fetchPublicGraphql<{ cardByCardId: SeoCard | null }>(
    SEO_CARD_QUERY,
    { cardId }
  );
  return buildCardMetadata(cardId, data?.cardByCardId ?? null);
}

export async function getUserProfileMetadata(
  username: string
): Promise<Metadata> {
  const data = await fetchPublicGraphql<{
    publicUserByUsername: SeoPublicUser | null;
    allDecksForUser: Array<{ deckId: string }>;
  }>(SEO_USER_PROFILE_QUERY, { username });

  return buildUserProfileMetadata(
    username,
    data?.publicUserByUsername ?? null,
    data?.allDecksForUser?.length ?? 0
  );
}

export async function fetchPublicSitemapDecks(
  maxPages = 5,
  pageSize = 100
): Promise<SitemapDeckEntry[]> {
  const allDecks: SitemapDeckEntry[] = [];

  for (let page = 0; page < maxPages; page += 1) {
    const data = await fetchPublicGraphql<{
      publicDecks: SitemapDeckEntry[];
    }>(SITEMAP_PUBLIC_DECKS_QUERY, { page, size: pageSize }, 3600);

    const batch = data?.publicDecks ?? [];
    allDecks.push(...batch);
    if (batch.length < pageSize) {
      break;
    }
  }

  return allDecks;
}
