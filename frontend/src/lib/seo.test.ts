import { afterEach, describe, expect, it, vi } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import {
  buildCardMetadata,
  buildDeckMetadata,
  buildUserProfileMetadata,
  SITE_URL,
} from "@/lib/seo";

describe("SEO metadata builders, robots, and sitemap", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("builds rich Open Graph and Twitter metadata for a PUBLIC Commander deck", () => {
    const meta = buildDeckMetadata("42", {
      deckId: "42",
      deckName: "Angelic Ramp",
      format: "COMMANDER",
      visibility: "PUBLIC",
      username: "sol_architect",
      notes: "Mono-white angels with fast mana.",
      cards: [
        {
          quantity: 1,
          zone: "COMMANDER",
          card: {
            cardName: "Giada, Font of Hope",
            artCropUri: "https://cards.scryfall.io/art_crop/front/giada.jpg",
          },
        },
        {
          quantity: 99,
          zone: "MAINBOARD",
          card: {
            cardName: "Plains",
            artCropUri: "https://cards.scryfall.io/art_crop/front/plains.jpg",
          },
        },
      ],
    });

    expect(meta.title).toBe("Angelic Ramp — Commander Deck by @sol_architect");
    expect(meta.description).toContain("100 cards");
    expect(meta.description).toContain("Giada, Font of Hope");
    expect(meta.alternates?.canonical).toBe("/decks/42");
    expect(meta.openGraph?.images).toEqual([
      {
        url: "https://cards.scryfall.io/art_crop/front/giada.jpg",
        alt: "Angelic Ramp featured card artwork",
      },
    ]);
    expect(meta.robots).toBeUndefined();
  });

  it("never leaks details for PRIVATE or missing decks and sets noindex", () => {
    const privateMeta = buildDeckMetadata("99", {
      deckId: "99",
      deckName: "Top Secret Tech",
      format: "COMMANDER",
      visibility: "PRIVATE",
      username: "secret_user",
      notes: "Do not leak",
      cards: [],
    });

    expect(privateMeta.title).toBe("Deck Not Found");
    expect(JSON.stringify(privateMeta)).not.toContain("Top Secret Tech");
    expect(privateMeta.robots).toEqual({ index: false, follow: false });

    const missingMeta = buildDeckMetadata("999", null);
    expect(missingMeta.title).toBe("Deck Not Found");
    expect(missingMeta.robots).toEqual({ index: false, follow: false });
  });

  it("builds card metadata including Secret Lair flavorName and art preview", () => {
    const meta = buildCardMetadata("77", {
      cardId: "77",
      cardName: "Endrek Sahr, Master Breeder",
      flavorName: "Mister Sinister, Hubris Unbound",
      collectorNumber: "1744",
      cardType: "Legendary Creature — Human Wizard",
      cardSet: "sld",
      cardSetName: "Secret Lair Drop",
      cardText: "Whenever you cast a creature spell, create X Thrull tokens.",
      artCropUri: "https://cards.scryfall.io/art_crop/front/sinister.jpg",
      imageUriNormal: "https://cards.scryfall.io/normal/front/sinister.jpg",
    });

    expect(meta.title).toBe(
      "Mister Sinister, Hubris Unbound (Endrek Sahr, Master Breeder)"
    );
    expect(meta.description).toContain("Legendary Creature — Human Wizard");
    expect(meta.description).toContain("Secret Lair Drop (SLD)");
    expect(meta.alternates?.canonical).toBe("/cards/77");
    expect(meta.openGraph?.images).toEqual([
      {
        url: "https://cards.scryfall.io/art_crop/front/sinister.jpg",
        alt: "Mister Sinister, Hubris Unbound (Endrek Sahr, Master Breeder)",
      },
    ]);
  });

  it("builds public user profile metadata with card-art avatar when present", () => {
    const meta = buildUserProfileMetadata(
      "jace_beleren",
      {
        id: "7",
        username: "jace_beleren",
        avatarCard: {
          cardName: "Jace, the Mind Sculptor",
          artCropUri: "https://cards.scryfall.io/art_crop/front/jace.jpg",
        },
      },
      3
    );

    expect(meta.title).toBe("@jace_beleren");
    expect(meta.description).toContain("3 public decks");
    expect(meta.alternates?.canonical).toBe("/users/jace_beleren");
    expect(meta.openGraph?.images).toEqual([
      {
        url: "https://cards.scryfall.io/art_crop/front/jace.jpg",
        alt: "@jace_beleren avatar",
      },
    ]);
  });

  it("disallows /collection and advertises sitemap in robots.ts", () => {
    const config = robots();
    expect(config.sitemap).toBe(`${SITE_URL}/sitemap.xml`);
    expect(config.rules).toEqual([
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/collection", "/api/"],
      },
    ]);
  });

  it("generates sitemap entries for homepage, public decks, and deduplicated user profiles", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            publicDecks: [
              {
                deckId: "1",
                username: "sol_architect",
                createdAt: "2026-12-20T10:00:00Z",
                updatedAt: "2026-12-21T10:00:00Z",
              },
              {
                deckId: "2",
                username: "sol_architect",
                createdAt: "2026-12-22T10:00:00Z",
                updatedAt: null,
              },
            ],
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const entries = await sitemap();
    const urls = entries.map((e) => e.url);

    expect(urls).toEqual([
      SITE_URL,
      `${SITE_URL}/decks/1`,
      `${SITE_URL}/users/sol_architect`,
      `${SITE_URL}/decks/2`,
    ]);
  });
});
