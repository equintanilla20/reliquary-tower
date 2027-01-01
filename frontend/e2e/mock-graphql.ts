import type { BrowserContext, Page, Route } from "@playwright/test";
import type {
  Card,
  Deck,
  DeckCard,
  DeckFormat,
  DeckVisibility,
  DeckZone,
  User,
  UserInventory,
} from "../src/lib/api-types";

interface StoredUser extends User {
  password: string;
}

const CATALOG: Card[] = [
  {
    cardId: "101",
    scryfallId: "uuid-giada",
    cardName: "Giada, Font of Hope",
    cardRarity: "rare",
    cardType: "Legendary Creature — Angel",
    manaCost: "{1}{W}",
    cmc: 2,
    cardColors: "W",
    cardColorIdentity: "W",
    cardSet: "snc",
    cardSetName: "Streets of New Capenna",
    cardKeywords: "Flying,Vigilance",
    cardText: "Flying, vigilance\nEach other Angel you control enters with an additional +1/+1 counter on it.",
    legalities: [
      { format: "commander", status: "legal" },
      { format: "standard", status: "not_legal" },
      { format: "pioneer", status: "legal" },
      { format: "modern", status: "legal" },
    ],
    artist: "Scott M. Fischer",
    imageUriSmall: null,
    imageUriNormal: null,
    imageUriLarge: null,
    imageUriPng: null,
    artCropUri: "https://cards.scryfall.io/art_crop/front/giada-snc.jpg",
    borderCropUri: null,
  },
  {
    cardId: "102",
    scryfallId: "uuid-lyra",
    cardName: "Lyra Dawnbringer",
    cardRarity: "mythic",
    cardType: "Legendary Creature — Angel",
    manaCost: "{3}{W}{W}",
    cmc: 5,
    cardColors: "W",
    cardColorIdentity: "W",
    cardSet: "dom",
    cardSetName: "Dominaria",
    cardKeywords: "Flying,First strike,Lifelink",
    cardText: "Flying, first strike, lifelink\nOther Angels you control get +1/+1 and have lifelink.",
    legalities: [
      { format: "commander", status: "legal" },
      { format: "standard", status: "not_legal" },
      { format: "modern", status: "legal" },
    ],
    artist: "Chris Rahn",
    imageUriSmall: null,
    imageUriNormal: null,
    imageUriLarge: null,
    imageUriPng: null,
    artCropUri: "https://cards.scryfall.io/art_crop/front/lyra-dom.jpg",
    borderCropUri: null,
  },
  {
    cardId: "103",
    scryfallId: "uuid-sol-cmd",
    cardName: "Sol Ring",
    cardRarity: "uncommon",
    cardType: "Artifact",
    manaCost: "{1}",
    cmc: 1,
    cardColors: null,
    cardColorIdentity: null,
    cardSet: "cmd",
    cardSetName: "Commander",
    cardKeywords: null,
    cardText: "{T}: Add {C}{C}.",
    legalities: [
      { format: "commander", status: "legal" },
      { format: "standard", status: "not_legal" },
      { format: "vintage", status: "restricted" },
    ],
    artist: "Mike Bierek",
    imageUriSmall: null,
    imageUriNormal: null,
    imageUriLarge: null,
    imageUriPng: null,
    artCropUri: null,
    borderCropUri: null,
  },
  {
    cardId: "104",
    scryfallId: "uuid-sol-lea",
    cardName: "Sol Ring",
    cardRarity: "uncommon",
    cardType: "Artifact",
    manaCost: "{1}",
    cmc: 1,
    cardColors: null,
    cardColorIdentity: null,
    cardSet: "lea",
    cardSetName: "Limited Edition Alpha",
    cardKeywords: null,
    cardText: "{T}: Add {C}{C}.",
    legalities: [
      { format: "commander", status: "legal" },
      { format: "standard", status: "not_legal" },
      { format: "vintage", status: "restricted" },
    ],
    artist: "Mark Tedin",
    imageUriSmall: null,
    imageUriNormal: null,
    imageUriLarge: null,
    imageUriPng: null,
    artCropUri: null,
    borderCropUri: null,
  },
  {
    cardId: "105",
    scryfallId: "uuid-plains",
    cardName: "Plains",
    cardRarity: "common",
    cardType: "Basic Land — Plains",
    manaCost: null,
    cmc: 0,
    cardColors: null,
    cardColorIdentity: "W",
    cardSet: "fdn",
    cardSetName: "Foundations",
    cardKeywords: null,
    cardText: "({T}: Add {W}.)",
    legalities: [
      { format: "commander", status: "legal" },
      { format: "standard", status: "legal" },
    ],
    artist: "Alayna Danner",
    imageUriSmall: null,
    imageUriNormal: null,
    imageUriLarge: null,
    imageUriPng: null,
    artCropUri: null,
    borderCropUri: null,
  },
  {
    cardId: "106",
    scryfallId: "uuid-crash-through",
    cardName: "Crash Through",
    cardRarity: "common",
    cardType: "Sorcery",
    manaCost: "{R}",
    cmc: 1,
    cardColors: "R",
    cardColorIdentity: "R",
    cardSet: "m21",
    cardSetName: "Core Set 2021",
    cardKeywords: null,
    cardText:
      "Creatures you control gain trample until end of turn.\nDraw a card.",
    legalities: [
      { format: "commander", status: "legal" },
      { format: "standard", status: "not_legal" },
    ],
    artist: "Tomasz Jedruszek",
    imageUriSmall: null,
    imageUriNormal: null,
    imageUriLarge: null,
    imageUriPng: null,
    artCropUri: null,
    borderCropUri: null,
  },
];

function findCard(cardId: string): Card {
  const found = CATALOG.find((c) => c.cardId === String(cardId));
  if (!found) {
    throw new Error(`Card ${cardId} not found`);
  }
  return found;
}

export class MockReliquaryBackend {
  private nextUserId = 10;
  private nextDeckId = 20;
  private users: StoredUser[] = [
    {
      id: "1",
      username: "sol_architect",
      email: "sol@example.com",
      role: "ROLE_USER",
      password: "password123",
    },
    {
      id: "2",
      username: "chandra_burn",
      email: "chandra@example.com",
      role: "ROLE_USER",
      password: "password123",
    },
  ];

  private decks: Deck[] = [
    {
      deckId: "1",
      deckName: "Mono Red Standard",
      format: "STANDARD",
      visibility: "PUBLIC",
      username: "chandra_burn",
      createdAt: "2026-12-20T10:00:00Z",
      updatedAt: "2026-12-20T10:00:00Z",
      notes: "Fast red aggro",
      cards: [{ cardId: "105", quantity: 4, zone: "MAINBOARD", card: findCard("105") }],
    },
    {
      deckId: "2",
      deckName: "Sol Ring Ramp",
      format: "COMMANDER",
      visibility: "PUBLIC",
      username: "sol_architect",
      createdAt: "2026-12-22T12:00:00Z",
      updatedAt: "2026-12-22T12:00:00Z",
      notes: "Big mana artifacts",
      cards: [
        { cardId: "101", quantity: 1, zone: "COMMANDER", card: findCard("101") },
        { cardId: "103", quantity: 1, zone: "MAINBOARD", card: findCard("103") },
        { cardId: "105", quantity: 35, zone: "MAINBOARD", card: findCard("105") },
      ],
    },
  ];

  private inventory: UserInventory[] = [];

  private resolveUser(authHeader: string | undefined): StoredUser | null | "EXPIRED" {
    if (!authHeader) return null;
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (token === "expired-stale-token") {
      return "EXPIRED";
    }
    const match = token.match(/^mock-jwt-user-(\d+)$/);
    if (!match) return "EXPIRED";
    return this.users.find((u) => u.id === match[1]) ?? "EXPIRED";
  }

  private canViewDeck(deck: Deck, viewer: StoredUser | null): boolean {
    if (deck.visibility === "PUBLIC") return true;
    return Boolean(viewer && viewer.username === deck.username);
  }

  private buildStats(deck: Deck) {
    const countZone = (z: DeckZone) =>
      deck.cards.filter((c) => c.zone === z).reduce((s, c) => s + c.quantity, 0);
    const nonLands = deck.cards.filter(
      (c) =>
        (c.zone === "MAINBOARD" || c.zone === "COMMANDER") &&
        !(c.card.cardType ?? "").toLowerCase().includes("land")
    );
    const nonLandTotal = nonLands.reduce((s, c) => s + c.quantity, 0);
    const weighted = nonLands.reduce(
      (s, c) => s + (c.card.cmc ?? 0) * c.quantity,
      0
    );
    return {
      mainboardCount: countZone("MAINBOARD"),
      sideboardCount: countZone("SIDEBOARD"),
      commanderCount: countZone("COMMANDER"),
      maybeboardCount: countZone("MAYBEBOARD"),
      averageCmc: nonLandTotal > 0 ? Number((weighted / nonLandTotal).toFixed(2)) : 0,
      manaCurve: nonLandTotal > 0 ? [{ cmc: 1, count: nonLandTotal }] : [],
      colorDistribution: [{ color: "W", count: nonLandTotal }],
      typeBreakdown: [{ type: "Creature", count: nonLandTotal }],
    };
  }

  async attach(target: Page | BrowserContext): Promise<void> {
    await target.route("**/graphql", (route) => this.handleRoute(route));
    await target.route("https://cards.scryfall.io/**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100"><rect width="160" height="100" fill="#383e65"/></svg>',
      })
    );
    await target.route("https://svgs.scryfall.io/**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><circle cx="10" cy="10" r="9" fill="#73fffe"/></svg>',
      })
    );
  }

  private async handleRoute(route: Route): Promise<void> {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204 });
      return;
    }

    const viewer = this.resolveUser(route.request().headers()["authorization"]);
    if (viewer === "EXPIRED") {
      await route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({ error: "Unauthorized" }),
      });
      return;
    }

    const payload = route.request().postDataJSON() as {
      query: string;
      variables?: Record<string, unknown>;
    };
    const query = payload.query ?? "";
    const vars = payload.variables ?? {};

    const respond = async (data: Record<string, unknown>) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data }),
      });
    };

    const respondError = async (message: string, classification: string) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: null,
          errors: [{ message, extensions: { classification } }],
        }),
      });
    };

    // Auth mutations & me
    if (query.includes("mutation RegisterUser")) {
      const input = vars.input as {
        username: string;
        email: string;
        password: string;
      };
      if (this.users.some((u) => u.username === input.username)) {
        return respondError("Username already taken", "BAD_REQUEST");
      }
      const created: StoredUser = {
        id: String(++this.nextUserId),
        username: input.username,
        email: input.email,
        role: "ROLE_USER",
        password: input.password,
      };
      this.users.push(created);
      return respond({
        registerUser: {
          token: `mock-jwt-user-${created.id}`,
          tokenType: "Bearer",
          expiresIn: 86400,
          user: {
            id: created.id,
            username: created.username,
            email: created.email,
            role: created.role,
            avatarCard: created.avatarCard ?? null,
          },
        },
      });
    }

    if (query.includes("mutation Login")) {
      const input = vars.input as {
        usernameOrEmail: string;
        password: string;
        rememberMe?: boolean;
      };
      const found = this.users.find(
        (u) =>
          (u.username === input.usernameOrEmail ||
            u.email === input.usernameOrEmail) &&
          u.password === input.password
      );
      if (!found) {
        return respondError("Invalid username or password", "UNAUTHORIZED");
      }
      return respond({
        login: {
          token: `mock-jwt-user-${found.id}`,
          tokenType: "Bearer",
          expiresIn: input.rememberMe ? 2592000 : 86400,
          user: {
            id: found.id,
            username: found.username,
            email: found.email,
            role: found.role,
            avatarCard: found.avatarCard ?? null,
          },
        },
      });
    }

    if (query.includes("query Me")) {
      if (!viewer) return respondError("Authentication required", "UNAUTHORIZED");
      return respond({
        me: {
          id: viewer.id,
          username: viewer.username,
          email: viewer.email,
          role: viewer.role,
          avatarCard: viewer.avatarCard ?? null,
        },
      });
    }

    if (query.includes("mutation UpdateUserProfile")) {
      if (!viewer) return respondError("Authentication required", "UNAUTHORIZED");
      const input = vars.input as {
        username?: string | null;
        email?: string | null;
        password?: string | null;
        avatarCardId?: string | null;
        clearAvatar?: boolean | null;
      };
      if (input.username) viewer.username = input.username;
      if (input.email) viewer.email = input.email;
      if (input.password) viewer.password = input.password;
      if (input.clearAvatar) {
        viewer.avatarCard = null;
      } else if (input.avatarCardId) {
        const card = findCard(String(input.avatarCardId));
        viewer.avatarCard = {
          cardId: card.cardId,
          cardName: card.cardName,
          flavorName: card.flavorName ?? null,
          cardType: card.cardType,
          cardSet: card.cardSet,
          cardSetName: card.cardSetName,
          collectorNumber: card.collectorNumber ?? null,
          artist: card.artist,
          artCropUri: card.artCropUri,
        };
      }
      return respond({
        updateUserProfile: {
          id: viewer.id,
          username: viewer.username,
          email: viewer.email,
          role: viewer.role,
          avatarCard: viewer.avatarCard ?? null,
        },
      });
    }

    if (query.includes("mutation DeleteAccount")) {
      if (!viewer) return respondError("Authentication required", "UNAUTHORIZED");
      this.users = this.users.filter((u) => u.id !== viewer.id);
      this.decks = this.decks.filter((d) => d.username !== viewer.username);
      this.inventory = this.inventory.filter((i) => i.userId !== viewer.id);
      return respond({ deleteAccount: true });
    }

    if (query.includes("query SearchAvatarCards")) {
      const q = String(vars.query ?? "").toLowerCase();
      const cards = CATALOG.filter((c) => {
        if (!c.artCropUri) return false;
        const type = (c.cardType ?? "").toLowerCase();
        const eligible =
          type.includes("planeswalker") ||
          (type.includes("legendary") && type.includes("creature"));
        if (!eligible) return false;
        return (
          c.cardName.toLowerCase().includes(q) ||
          (c.flavorName ?? "").toLowerCase().includes(q)
        );
      });
      return respond({ searchAvatarCards: cards });
    }

    // Omnibar
    if (query.includes("query OmnibarSearch")) {
      const q = String(vars.query ?? "").toLowerCase();
      const matchingDecks = this.decks
        .filter(
          (d) =>
            d.visibility === "PUBLIC" && d.deckName.toLowerCase().includes(q)
        )
        .sort((a, b) => Number(b.deckId) - Number(a.deckId));
      const matchingUsers = this.users
        .filter((u) => u.username.toLowerCase().includes(q))
        .map((u) => ({
          id: u.id,
          username: u.username,
          avatarCard: u.avatarCard ?? null,
        }));
      const seenCardNames = new Set<string>();
      const matchingCards = CATALOG.filter((c) => {
        if (!c.cardName.toLowerCase().includes(q)) return false;
        const key = c.cardName.toLowerCase();
        if (seenCardNames.has(key)) return false;
        seenCardNames.add(key);
        return true;
      });
      return respond({
        decks: matchingDecks,
        users: matchingUsers,
        cards: matchingCards,
      });
    }

    // Public decks browser
    if (query.includes("query PublicDecks")) {
      const format = vars.format as DeckFormat | null | undefined;
      const q = String(vars.query ?? "").toLowerCase();
      const filtered = this.decks
        .filter((d) => d.visibility === "PUBLIC")
        .filter((d) => (!format ? true : d.format === format))
        .filter((d) => (!q ? true : d.deckName.toLowerCase().includes(q)))
        .sort((a, b) => Number(b.deckId) - Number(a.deckId));
      return respond({ publicDecks: filtered });
    }

    // Card detail & printings & recent decks
    if (query.includes("query CardById")) {
      const card =
        CATALOG.find((c) => c.cardId === String(vars.cardId)) ?? null;
      return respond({ cardByCardId: card });
    }

    if (query.includes("query CardPrintingsAndDecks")) {
      const name = String(vars.cardName ?? "").toLowerCase();
      const printings = CATALOG.filter(
        (c) => c.cardName.toLowerCase() === name
      );
      const decks = this.decks
        .filter(
          (d) =>
            d.visibility === "PUBLIC" &&
            d.cards.some((dc) => dc.card.cardName.toLowerCase() === name)
        )
        .sort((a, b) => Number(b.deckId) - Number(a.deckId));
      return respond({
        cardPrintings: printings,
        publicDecksContainingCard: decks,
      });
    }

    // Quick card & commander searches
    if (
      query.includes("query QuickCardSearch") ||
      query.includes("query CommanderSearch")
    ) {
      const filter = (vars.filter ?? {}) as {
        cardName?: string;
        cardType?: string;
      };
      const q = (filter.cardName ?? "").toLowerCase();
      const typeFilter = (filter.cardType ?? "").toLowerCase();
      const seen = new Set<string>();
      const cards = CATALOG.filter((c) => {
        if (!c.cardName.toLowerCase().includes(q)) return false;
        if (
          typeFilter &&
          !(c.cardType ?? "").toLowerCase().includes(typeFilter)
        ) {
          return false;
        }
        const key = c.cardName.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      return respond({ searchCards: cards });
    }

    if (query.includes("query InventoryCardSearch")) {
      const q = String(vars.cardName ?? "").toLowerCase();
      const cards = CATALOG.filter((c) =>
        c.cardName.toLowerCase().includes(q)
      );
      return respond({ searchCardsByName: cards });
    }

    // Collection & profile
    if (query.includes("query CollectionBundle")) {
      if (!viewer) return respondError("Authentication required", "UNAUTHORIZED");
      return respond({
        myDecks: this.decks.filter((d) => d.username === viewer.username),
        myInventory: this.inventory.filter((i) => i.userId === viewer.id),
      });
    }

    if (query.includes("query MyDeckSummaries")) {
      if (!viewer) return respondError("Authentication required", "UNAUTHORIZED");
      return respond({
        myDecks: this.decks
          .filter((d) => d.username === viewer.username)
          .map((d) => ({
            deckId: d.deckId,
            deckName: d.deckName,
            format: d.format,
          })),
      });
    }

    if (query.includes("query AllDecksForUser")) {
      const username = String(vars.username ?? "");
      const visible = this.decks.filter(
        (d) => d.username === username && this.canViewDeck(d, viewer)
      );
      const foundUser = this.users.find((u) => u.username === username);
      return respond({
        publicUserByUsername: foundUser
          ? {
              id: foundUser.id,
              username: foundUser.username,
              avatarCard: foundUser.avatarCard ?? null,
            }
          : null,
        allDecksForUser: visible,
      });
    }

    // Deck detail bundle & ownership
    if (query.includes("query DeckDetailBundle")) {
      const deck = this.decks.find((d) => d.deckId === String(vars.deckId));
      if (!deck || !this.canViewDeck(deck, viewer)) {
        return respondError(`Deck with ID ${vars.deckId} not found`, "NOT_FOUND");
      }
      const stats = this.buildStats(deck);
      return respond({
        deckById: deck,
        validateDeck: {
          valid: true,
          format: deck.format,
          mainboardCount: stats.mainboardCount,
          sideboardCount: stats.sideboardCount,
          commanderCount: stats.commanderCount,
          maybeboardCount: stats.maybeboardCount,
          violations: [],
        },
        deckStats: stats,
      });
    }

    if (query.includes("query DeckOwnership")) {
      if (!viewer) return respondError("Authentication required", "UNAUTHORIZED");
      const deck = this.decks.find((d) => d.deckId === String(vars.deckId));
      if (!deck || !this.canViewDeck(deck, viewer)) {
        return respondError("Deck not found", "NOT_FOUND");
      }
      const playable = deck.cards.filter((c) => c.zone !== "MAYBEBOARD");
      const ownedByName = new Map<string, number>();
      const ownedByCardId = new Map<string, number>();
      for (const item of this.inventory) {
        if (item.userId !== viewer.id) continue;
        const nameKey = item.card.cardName.toLowerCase();
        ownedByName.set(nameKey, (ownedByName.get(nameKey) ?? 0) + item.quantity);
        ownedByCardId.set(
          item.cardId,
          (ownedByCardId.get(item.cardId) ?? 0) + item.quantity
        );
      }

      const remainingByName = new Map(ownedByName);
      let totalNeeded = 0;
      let totalOwned = 0;
      const cards = playable.map((c) => {
        const nameKey = c.card.cardName.toLowerCase();
        const remaining = remainingByName.get(nameKey) ?? 0;
        const allocated = Math.min(c.quantity, remaining);
        remainingByName.set(nameKey, remaining - allocated);
        const missing = c.quantity - allocated;
        totalNeeded += c.quantity;
        totalOwned += allocated;
        return {
          cardId: c.cardId,
          cardName: c.card.cardName,
          zone: c.zone,
          needed: c.quantity,
          ownedAnyPrinting: ownedByName.get(nameKey) ?? 0,
          ownedExactPrinting: ownedByCardId.get(c.cardId) ?? 0,
          missing,
        };
      });
      const totalMissing = totalNeeded - totalOwned;
      const completionPercent =
        totalNeeded === 0 ? 100 : Number(((totalOwned / totalNeeded) * 100).toFixed(2));
      return respond({
        deckOwnership: {
          totalNeeded,
          totalOwned,
          totalMissing,
          completionPercent,
          cards,
        },
      });
    }

    if (query.includes("mutation AddDeckCardsToInventory")) {
      if (!viewer) return respondError("Authentication required", "UNAUTHORIZED");
      const deck = this.decks.find((d) => d.deckId === String(vars.deckId));
      if (!deck || !this.canViewDeck(deck, viewer)) {
        return respondError("Deck not found", "NOT_FOUND");
      }
      const mode = String(vars.mode ?? "MISSING_ONLY");
      const playable = deck.cards.filter((c) => c.zone !== "MAYBEBOARD");
      let addedCopies = 0;
      let updatedEntries = 0;
      for (const entry of playable) {
        const existingRow = this.inventory.find(
          (i) =>
            i.userId === viewer.id &&
            i.cardId === entry.cardId &&
            !i.isFoil
        );
        const ownedAny = this.inventory
          .filter(
            (i) =>
              i.userId === viewer.id &&
              i.card.cardName.toLowerCase() === entry.card.cardName.toLowerCase()
          )
          .reduce((s, i) => s + i.quantity, 0);
        const qtyToAdd =
          mode === "ALL_CARDS"
            ? entry.quantity
            : Math.max(0, entry.quantity - ownedAny);
        if (qtyToAdd <= 0) continue;
        if (existingRow) {
          existingRow.quantity += qtyToAdd;
        } else {
          this.inventory.push({
            userId: viewer.id,
            cardId: entry.cardId,
            quantity: qtyToAdd,
            isFoil: false,
            card: entry.card,
          });
        }
        addedCopies += qtyToAdd;
        updatedEntries += 1;
      }
      return respond({
        addDeckCardsToInventory: { addedCopies, updatedEntries },
      });
    }

    // Deck mutations
    if (query.includes("mutation CreateDeck")) {
      if (!viewer) return respondError("Authentication required", "UNAUTHORIZED");
      const created: Deck = {
        deckId: String(++this.nextDeckId),
        deckName: String(vars.deckName),
        format: (vars.format as DeckFormat) ?? "CASUAL",
        visibility: (vars.visibility as DeckVisibility) ?? "PUBLIC",
        username: viewer.username,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        notes: null,
        cards: [],
      };
      this.decks.push(created);
      return respond({ createDeck: created });
    }

    if (query.includes("mutation AddCardToDeck")) {
      if (!viewer) return respondError("Authentication required", "UNAUTHORIZED");
      const deck = this.decks.find((d) => d.deckId === String(vars.deckId));
      if (!deck) return respondError("Deck not found", "NOT_FOUND");
      if (deck.username !== viewer.username) {
        return respondError("Unauthorized access", "FORBIDDEN");
      }
      const card = findCard(String(vars.cardId));
      const zone = (vars.zone as DeckZone) ?? "MAINBOARD";
      const qty = Number(vars.quantity ?? 1);
      const existing = deck.cards.find(
        (c) => c.cardId === card.cardId && c.zone === zone
      );
      if (existing) {
        existing.quantity += qty;
      } else {
        const entry: DeckCard = {
          cardId: card.cardId,
          quantity: qty,
          zone,
          card,
        };
        deck.cards.push(entry);
      }
      return respond({ addCardToDeck: { deckId: deck.deckId } });
    }

    if (query.includes("mutation RemoveCardFromDeck")) {
      if (!viewer) return respondError("Authentication required", "UNAUTHORIZED");
      const deck = this.decks.find((d) => d.deckId === String(vars.deckId));
      if (!deck) return respondError("Deck not found", "NOT_FOUND");
      if (deck.username !== viewer.username) {
        return respondError("Unauthorized access", "FORBIDDEN");
      }
      const zone = (vars.zone as DeckZone) ?? "MAINBOARD";
      const qty = Number(vars.quantity ?? 1);
      const idx = deck.cards.findIndex(
        (c) => c.cardId === String(vars.cardId) && c.zone === zone
      );
      if (idx >= 0) {
        const remaining = deck.cards[idx].quantity - qty;
        if (remaining > 0) {
          deck.cards[idx].quantity = remaining;
        } else {
          deck.cards.splice(idx, 1);
        }
      }
      return respond({ removeCardFromDeck: { deckId: deck.deckId } });
    }

    if (query.includes("mutation UpdateDeck")) {
      if (!viewer) return respondError("Authentication required", "UNAUTHORIZED");
      const deck = this.decks.find((d) => d.deckId === String(vars.deckId));
      if (!deck) return respondError("Deck not found", "NOT_FOUND");
      if (deck.username !== viewer.username) {
        return respondError("Unauthorized access", "FORBIDDEN");
      }
      deck.deckName = String(vars.deckName);
      if (vars.format) deck.format = vars.format as DeckFormat;
      if (vars.visibility) deck.visibility = vars.visibility as DeckVisibility;
      if (vars.notes !== undefined) deck.notes = String(vars.notes ?? "");
      return respond({
        updateDeck: {
          deckId: deck.deckId,
          deckName: deck.deckName,
          format: deck.format,
          notes: deck.notes,
          visibility: deck.visibility,
        },
      });
    }

    // Inventory mutations
    if (query.includes("mutation AddCardToInventory")) {
      if (!viewer) return respondError("Authentication required", "UNAUTHORIZED");
      const card = findCard(String(vars.cardId));
      const qty = Number(vars.quantity ?? 1);
      const isFoil = Boolean(vars.isFoil);
      let row = this.inventory.find(
        (i) =>
          i.userId === viewer.id &&
          i.cardId === card.cardId &&
          i.isFoil === isFoil
      );
      if (row) {
        row.quantity += qty;
      } else {
        row = {
          userId: viewer.id,
          cardId: card.cardId,
          quantity: qty,
          isFoil,
          card,
        };
        this.inventory.push(row);
      }
      return respond({
        addCardToInventory: {
          userId: row.userId,
          cardId: row.cardId,
          quantity: row.quantity,
          isFoil: row.isFoil,
        },
      });
    }

    if (query.includes("mutation UpdateInventoryQuantity")) {
      if (!viewer) return respondError("Authentication required", "UNAUTHORIZED");
      const cardId = String(vars.cardId);
      const qty = Number(vars.quantity ?? 0);
      const isFoil = Boolean(vars.isFoil);
      const idx = this.inventory.findIndex(
        (i) =>
          i.userId === viewer.id &&
          i.cardId === cardId &&
          i.isFoil === isFoil
      );
      if (qty <= 0) {
        if (idx >= 0) this.inventory.splice(idx, 1);
        return respond({ updateInventoryQuantity: null });
      }
      if (idx >= 0) {
        this.inventory[idx].quantity = qty;
        return respond({
          updateInventoryQuantity: {
            userId: viewer.id,
            cardId,
            quantity: qty,
            isFoil,
          },
        });
      }
      return respond({ updateInventoryQuantity: null });
    }

    return respondError(`Unhandled mock GraphQL operation`, "INTERNAL_ERROR");
  }
}
