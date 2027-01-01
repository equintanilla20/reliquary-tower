import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/AppShell";
import { AuthProvider } from "@/context/AuthContext";
import { DeckDetailView } from "@/components/deck/DeckDetailView";
import type { DeckDetailBundleResponse } from "@/lib/deck-queries";
import { ApiError, setStoredToken } from "@/lib/graphql-client";

const mockGraphqlRequest = vi.fn();
const mockPush = vi.fn();
const mockReplace = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/decks/42",
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
}));

vi.mock("@/lib/graphql-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/graphql-client")>();
  return {
    ...actual,
    graphqlRequest: (...args: unknown[]) => mockGraphqlRequest(...args),
  };
});

function makeBundle(): DeckDetailBundleResponse {
  return {
    deckById: {
      deckId: "42",
      deckName: "Angels of New Capenna",
      format: "COMMANDER",
      visibility: "PUBLIC",
      username: "serra_fan",
      createdAt: "2026-12-20T10:00:00Z",
      updatedAt: "2026-12-20T12:00:00Z",
      notes: "Curve out with angels and close with Lyra.",
      cards: [
        {
          cardId: "1",
          quantity: 1,
          zone: "COMMANDER",
          card: {
            cardId: "1",
            scryfallId: null,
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
            cardText: "Flying, vigilance",
            legalities: [],
            artist: "Scott M. Fischer",
            imageUriSmall: null,
            imageUriNormal: null,
            imageUriLarge: null,
            imageUriPng: null,
            artCropUri: null,
            borderCropUri: null,
          },
        },
        {
          cardId: "2",
          quantity: 1,
          zone: "MAINBOARD",
          card: {
            cardId: "2",
            scryfallId: null,
            cardName: "Lyra Dawnbringer",
            cardRarity: "mythic",
            cardType: "Legendary Creature — Angel",
            manaCost: "{3}{W}{W}",
            cmc: 5,
            cardColors: "W",
            cardColorIdentity: "W",
            cardSet: "dom",
            cardSetName: "Dominaria",
            cardKeywords: "Flying",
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
        },
        {
          cardId: "3",
          quantity: 1,
          zone: "MAINBOARD",
          card: {
            cardId: "3",
            scryfallId: null,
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
        },
        {
          cardId: "4",
          quantity: 35,
          zone: "MAINBOARD",
          card: {
            cardId: "4",
            scryfallId: null,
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
        },
      ],
    },
    validateDeck: {
      valid: false,
      format: "COMMANDER",
      mainboardCount: 37,
      sideboardCount: 0,
      commanderCount: 1,
      maybeboardCount: 0,
      violations: [
        {
          code: "DECK_SIZE_TOO_SMALL",
          message: "Commander decks must have exactly 100 cards",
          cardId: null,
          cardName: null,
          zone: "MAINBOARD",
        },
      ],
    },
    deckStats: {
      mainboardCount: 37,
      sideboardCount: 0,
      commanderCount: 1,
      maybeboardCount: 0,
      averageCmc: 2.67,
      manaCurve: [
        { cmc: 1, count: 1 },
        { cmc: 2, count: 1 },
        { cmc: 5, count: 1 },
      ],
      colorDistribution: [
        { color: "W", count: 2 },
        { color: "C", count: 1 },
      ],
      typeBreakdown: [
        { type: "Creature", count: 2 },
        { type: "Artifact", count: 1 },
        { type: "Land", count: 35 },
      ],
    },
  };
}

describe("DeckDetailView", () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockGraphqlRequest.mockReset();
    mockPush.mockReset();
    mockReplace.mockReset();
  });

  it("displays commander prominently and groups mainboard cards by type for guests", async () => {
    const user = userEvent.setup();
    mockGraphqlRequest.mockResolvedValueOnce(makeBundle());

    render(
      <AuthProvider>
        <DeckDetailView deckId="42" />
      </AuthProvider>
    );

    expect(
      await screen.findByRole("heading", { name: "Angels of New Capenna" })
    ).toBeInTheDocument();

    // Commander showcase
    const showcase = screen.getByRole("region", { name: "Commander showcase" });
    expect(showcase).toHaveTextContent("Giada, Font of Hope");

    // Card type groups in mainboard
    expect(screen.getByRole("heading", { name: "Creatures" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Artifacts" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Lands" })).toBeInTheDocument();
    expect(screen.getByText("Lyra Dawnbringer")).toBeInTheDocument();
    expect(screen.getByText("Sol Ring")).toBeInTheDocument();
    expect(screen.getByText("35x")).toBeInTheDocument();

    // Official Scryfall SVG mana pips render instead of bare MV integers
    const lyraMana = screen.getByLabelText("Mana cost {3}{W}{W}");
    const lyraPips = Array.from(lyraMana.querySelectorAll("img")).map((img) =>
      img.getAttribute("src")
    );
    expect(lyraPips).toEqual([
      "https://svgs.scryfall.io/card-symbols/3.svg",
      "https://svgs.scryfall.io/card-symbols/W.svg",
      "https://svgs.scryfall.io/card-symbols/W.svg",
    ]);
    expect(screen.queryByText("MV 2")).not.toBeInTheDocument();

    // Legality violations toggle
    expect(screen.getByText("1 Issue")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Inspect" }));
    expect(
      screen.getByText("Commander decks must have exactly 100 cards")
    ).toBeInTheDocument();

    // Guest should NOT see owner controls
    expect(screen.queryByRole("button", { name: "Settings" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Add card to deck")).not.toBeInTheDocument();
  });

  it("shows ownership progress and owner controls for the deck owner", async () => {
    const user = userEvent.setup();
    setStoredToken("owner-jwt");

    mockGraphqlRequest.mockImplementation(async (doc: string) => {
      if (doc.includes("query Me")) {
        return {
          me: {
            id: "10",
            username: "serra_fan",
            email: "serra@example.com",
            role: "ROLE_USER",
          },
        };
      }
      if (doc.includes("query DeckDetailBundle")) {
        return makeBundle();
      }
      if (doc.includes("query DeckOwnership")) {
        return {
          deckOwnership: {
            totalNeeded: 38,
            totalOwned: 36,
            totalMissing: 2,
            completionPercent: 94.74,
            cards: [
              {
                cardId: "3",
                cardName: "Sol Ring",
                zone: "MAINBOARD",
                needed: 1,
                ownedAnyPrinting: 1,
                ownedExactPrinting: 1,
                missing: 0,
              },
              {
                cardId: "4",
                cardName: "Plains",
                zone: "MAINBOARD",
                needed: 35,
                ownedAnyPrinting: 20,
                ownedExactPrinting: 20,
                missing: 15,
              },
            ],
          },
        };
      }
      if (doc.includes("mutation AddDeckCardsToInventory")) {
        return {
          addDeckCardsToInventory: {
            addedCopies: 2,
            updatedEntries: 2,
          },
        };
      }
      if (doc.includes("mutation UpdateDeck")) {
        return {
          updateDeck: {
            deckId: "42",
            deckName: "Angels of New Capenna",
            format: "COMMANDER",
            notes: "",
            visibility: "PRIVATE",
          },
        };
      }
      return {};
    });

    render(
      <AuthProvider>
        <DeckDetailView deckId="42" />
      </AuthProvider>
    );

    expect(await screen.findByLabelText("Add card to deck")).toBeInTheDocument();
    expect(await screen.findByText("36 / 38 owned")).toBeInTheDocument();

    // Commander showcase shows Change Commander instead of Remove
    expect(
      screen.getByRole("button", { name: "Change Commander" })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Remove" })
    ).not.toBeInTheDocument();

    // Card row options and ownership indicator are hidden until owner clicks the card name
    expect(
      screen.queryByRole("button", { name: "Add one Sol Ring" })
    ).not.toBeInTheDocument();
    expect(screen.queryByText("-15")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Sol Ring" }));
    // Commander singleton rule disables "+" for normal mainboard cards at 1 copy
    expect(
      screen.getByRole("button", { name: "Add one Sol Ring" })
    ).toBeDisabled();
    // Owned indicator (green check) with "1 / 1" tooltip appears inside expanded row
    expect(screen.getByLabelText("Owned (1 / 1)")).toBeInTheDocument();
    expect(screen.getByRole("tooltip")).toHaveTextContent("1 / 1");
    expect(screen.getByRole("link", { name: /view card/i })).toHaveAttribute(
      "href",
      "/cards/3"
    );

    // Basic lands still allow incrementing copies in Commander and show Not owned (20 / 35)
    await user.click(screen.getByRole("button", { name: "Plains" }));
    expect(
      screen.getByRole("button", { name: "Add one Plains" })
    ).toBeEnabled();
    expect(screen.getByLabelText("Not owned (20 / 35)")).toBeInTheDocument();
    expect(screen.getByRole("tooltip")).toHaveTextContent("20 / 35");

    // Open settings and toggle PRIVATE
    await user.click(screen.getByRole("button", { name: "+ Add to collection" }));
    await user.click(screen.getByRole("button", { name: "Missing only (+2)" }));
    await waitFor(() => {
      expect(mockGraphqlRequest).toHaveBeenCalledWith(
        expect.stringContaining("mutation AddDeckCardsToInventory"),
        { deckId: "42", mode: "MISSING_ONLY" }
      );
    });
    expect(
      await screen.findByText("Added 2 cards to your collection.")
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Settings" }));
    expect(screen.getByRole("dialog", { name: "Deck settings" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "PRIVATE" }));
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      expect(mockGraphqlRequest).toHaveBeenCalledWith(
        expect.stringContaining("mutation UpdateDeck"),
        expect.objectContaining({
          deckId: "42",
          visibility: "PRIVATE",
        })
      );
    });
  });

  it("shows Add Commander CTA on blank commander deck, supports basic lands strip, and redirects home on logout from private deck", async () => {
    const user = userEvent.setup();
    setStoredToken("owner-jwt");

    const privateEmptyBundle = makeBundle();
    privateEmptyBundle.deckById!.visibility = "PRIVATE";
    privateEmptyBundle.deckById!.cards = [];

    mockGraphqlRequest.mockImplementation(async (doc: string) => {
      if (doc.includes("query Me")) {
        return {
          me: {
            id: "10",
            username: "serra_fan",
            email: "serra@example.com",
            role: "ROLE_USER",
          },
        };
      }
      if (doc.includes("query DeckDetailBundle")) {
        return privateEmptyBundle;
      }
      if (doc.includes("query DeckOwnership")) {
        return {
          deckOwnership: {
            totalNeeded: 0,
            totalOwned: 0,
            totalMissing: 0,
            completionPercent: 100,
            cards: [],
          },
        };
      }
      if (doc.includes("query QuickCardSearch")) {
        return {
          searchCards: [
            {
              cardId: "4",
              cardName: "Plains",
              cardType: "Basic Land — Plains",
              cmc: 0,
              cardColors: null,
              cardColorIdentity: "W",
              cardSet: "fdn",
              imageUriSmall: null,
              imageUriNormal: null,
            },
          ],
        };
      }
      if (doc.includes("mutation AddCardToDeck")) {
        return { addCardToDeck: { deckId: "42" } };
      }
      return {};
    });

    render(
      <AppShell>
        <DeckDetailView deckId="42" />
      </AppShell>
    );

    expect(
      await screen.findByRole("button", { name: "+ Add Commander" })
    ).toBeInTheDocument();

    // Quick add 5 Plains via Basic Lands strip
    await user.click(screen.getByRole("button", { name: "x5" }));
    await user.click(screen.getByRole("button", { name: "Add 5 Plains" }));
    await waitFor(() => {
      expect(mockGraphqlRequest).toHaveBeenCalledWith(
        expect.stringContaining("mutation AddCardToDeck"),
        { deckId: "42", cardId: "4", quantity: 5, zone: "MAINBOARD" }
      );
    });

    // Logging out while on a PRIVATE deck redirects to Home
    await user.click(screen.getByRole("button", { name: "Log out" }));
    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/");
    });
  });

  it("enforces Commander copy limits (allowing Hare Apparent) and warns on off-color-identity cards", async () => {
    const user = userEvent.setup();
    setStoredToken("owner-jwt");

    const atraxaBundle = makeBundle();
    atraxaBundle.deckById!.cards = [
      {
        cardId: "10",
        quantity: 1,
        zone: "COMMANDER",
        card: {
          ...atraxaBundle.deckById!.cards[0].card,
          cardId: "10",
          cardName: "Atraxa, Grand Unifier",
          cardColors: "W,U,B,G",
          cardColorIdentity: "W,U,B,G",
        },
      },
      {
        cardId: "20",
        quantity: 3,
        zone: "MAINBOARD",
        card: {
          ...atraxaBundle.deckById!.cards[1].card,
          cardId: "20",
          cardName: "Hare Apparent",
          cardType: "Creature — Rabbit Noble",
          cardColors: "W",
          cardColorIdentity: "W",
          cardText:
            "A deck can have any number of cards named Hare Apparent.",
        },
      },
      atraxaBundle.deckById!.cards[2], // Sol Ring (1x)
    ];

    mockGraphqlRequest.mockImplementation(
      async (doc: string, vars?: Record<string, unknown>) => {
        if (doc.includes("query Me")) {
          return {
            me: {
              id: "10",
              username: "serra_fan",
              email: "serra@example.com",
              role: "ROLE_USER",
            },
          };
        }
        if (doc.includes("query DeckDetailBundle")) {
          return atraxaBundle;
        }
        if (doc.includes("query DeckOwnership")) {
          return {
            deckOwnership: {
              totalNeeded: 5,
              totalOwned: 0,
              totalMissing: 5,
              completionPercent: 0,
              cards: [],
            },
          };
        }
        if (doc.includes("query QuickCardSearch")) {
          const filter = (vars?.filter ?? {}) as { cardName?: string };
          if (filter.cardName?.toLowerCase().includes("crash")) {
            return {
              searchCards: [
                {
                  cardId: "99",
                  cardName: "Crash Through",
                  cardType: "Sorcery",
                  cardText: "Creatures you control gain trample until end of turn. Draw a card.",
                  cmc: 1,
                  cardColors: "R",
                  cardColorIdentity: "R",
                  cardSet: "m21",
                  imageUriSmall: null,
                  imageUriNormal: null,
                },
              ],
            };
          }
          if (filter.cardName?.toLowerCase().includes("sol")) {
            return {
              searchCards: [
                {
                  cardId: "3",
                  cardName: "Sol Ring",
                  cardType: "Artifact",
                  cardText: "{T}: Add {C}{C}.",
                  cmc: 1,
                  cardColors: null,
                  cardColorIdentity: null,
                  cardSet: "cmd",
                  imageUriSmall: null,
                  imageUriNormal: null,
                },
              ],
            };
          }
          return { searchCards: [] };
        }
        if (doc.includes("mutation AddCardToDeck")) {
          return { addCardToDeck: { deckId: "42" } };
        }
        return {};
      }
    );

    render(
      <AuthProvider>
        <DeckDetailView deckId="42" />
      </AuthProvider>
    );

    expect(await screen.findByText("Hare Apparent")).toBeInTheDocument();

    // Hare Apparent allows incrementing past 1 in Commander
    await user.click(screen.getByRole("button", { name: "Hare Apparent" }));
    expect(
      screen.getByRole("button", { name: "Add one Hare Apparent" })
    ).toBeEnabled();

    // Quick-add disables adding a 2nd Sol Ring in Commander mainboard
    const quickAdd = screen.getByLabelText("Add card to deck");
    await user.type(quickAdd, "Sol");
    const solResult = await screen.findByRole("button", {
      name: /sol ring.*in deck \(1 max\)/i,
    });
    expect(solResult).toBeDisabled();

    // Searching Crash Through (R) under Atraxa (W,U,B,G) shows Off-ID badge and triggers confirmation warning
    await user.clear(quickAdd);
    await user.type(quickAdd, "Crash");
    const crashResult = await screen.findByRole("button", {
      name: /crash through/i,
    });
    expect(crashResult).toHaveTextContent("Off-ID (R)");
    await user.click(crashResult);

    const warning = await screen.findByRole("alert");
    expect(warning).toHaveTextContent("Color Identity Warning");
    expect(warning).toHaveTextContent("Crash Through");
    expect(warning).toHaveTextContent("W, U, B, G");

    // Clicking Cancel does NOT call AddCardToDeck
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText("Color Identity Warning")).not.toBeInTheDocument();
    expect(mockGraphqlRequest).not.toHaveBeenCalledWith(
      expect.stringContaining("mutation AddCardToDeck"),
      expect.anything()
    );

    // Clicking Crash Through again and confirming "Add Anyway" calls AddCardToDeck
    await user.click(quickAdd);
    const crashResultAgain = await screen.findByRole("button", {
      name: /crash through/i,
    });
    await user.click(crashResultAgain);
    await user.click(await screen.findByRole("button", { name: "Add Anyway" }));

    await waitFor(() => {
      expect(mockGraphqlRequest).toHaveBeenCalledWith(
        expect.stringContaining("mutation AddCardToDeck"),
        { deckId: "42", cardId: "99", quantity: 1, zone: "MAINBOARD" }
      );
    });
  });

  it("renders a clean 404 screen on NOT_FOUND", async () => {
    mockGraphqlRequest.mockRejectedValueOnce(
      new ApiError("Deck with ID 999 not found", "NOT_FOUND", 200)
    );

    render(
      <AuthProvider>
        <DeckDetailView deckId="999" />
      </AuthProvider>
    );

    expect(
      await screen.findByText("This deck does not exist or is private")
    ).toBeInTheDocument();
  });
});
