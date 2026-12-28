import type { MetadataRoute } from "next";
import { fetchPublicSitemapDecks, SITE_URL } from "@/lib/seo";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [
    {
      url: SITE_URL,
      changeFrequency: "daily",
      priority: 1,
    },
  ];

  const publicDecks = await fetchPublicSitemapDecks();
  const seenUsers = new Set<string>();

  for (const deck of publicDecks) {
    const lastModRaw = deck.updatedAt ?? deck.createdAt;
    const lastModified = lastModRaw ? new Date(lastModRaw) : undefined;
    const validLastMod =
      lastModified && !Number.isNaN(lastModified.getTime())
        ? lastModified
        : undefined;

    entries.push({
      url: `${SITE_URL}/decks/${encodeURIComponent(deck.deckId)}`,
      lastModified: validLastMod,
      changeFrequency: "weekly",
      priority: 0.8,
    });

    if (deck.username && !seenUsers.has(deck.username)) {
      seenUsers.add(deck.username);
      entries.push({
        url: `${SITE_URL}/users/${encodeURIComponent(deck.username)}`,
        lastModified: validLastMod,
        changeFrequency: "weekly",
        priority: 0.6,
      });
    }
  }

  return entries;
}
