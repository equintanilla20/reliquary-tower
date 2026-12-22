import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "@/context/AuthContext";
import { DeckDetailView } from "@/components/deck/DeckDetailView";
import type { DeckDetailBundleResponse } from "@/lib/deck-queries";
import { ApiError, setStoredToken } from "@/lib/graphql-client";

const mockGraphqlRequest = vi.fn();
const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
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
            ],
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

    // Open settings and toggle PRIVATE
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
