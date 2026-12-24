import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "@/context/AuthContext";
import { CardDetailView } from "@/components/card/CardDetailView";
import { setStoredToken } from "@/lib/graphql-client";

const mockGraphqlRequest = vi.fn();

vi.mock("@/lib/graphql-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/graphql-client")>();
  return {
    ...actual,
    graphqlRequest: (...args: unknown[]) => mockGraphqlRequest(...args),
  };
});

const SAMPLE_CARD = {
  cardId: "101",
  scryfallId: "uuid-101",
  cardName: "Sol Ring",
  cardRarity: "uncommon",
  cardType: "Artifact",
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
};

const SAMPLE_EXTRAS = {
  cardPrintings: [
    SAMPLE_CARD,
    {
      ...SAMPLE_CARD,
      cardId: "102",
      cardSet: "lea",
      cardSetName: "Limited Edition Alpha",
    },
  ],
  publicDecksContainingCard: [
    {
      deckId: "50",
      deckName: "Artifact Storm EDH",
      format: "COMMANDER",
      visibility: "PUBLIC",
      username: "urza_fan",
      createdAt: "2026-12-23T18:00:00Z",
      updatedAt: "2026-12-23T18:00:00Z",
      cards: [],
    },
  ],
};

describe("CardDetailView", () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockGraphqlRequest.mockReset();
  });

  it("renders card details, legalities, printings picker, and recent public decks for guests", async () => {
    mockGraphqlRequest
      .mockResolvedValueOnce({ cardByCardId: SAMPLE_CARD })
      .mockResolvedValueOnce(SAMPLE_EXTRAS);

    render(
      <AuthProvider>
        <CardDetailView cardId="101" />
      </AuthProvider>
    );

    expect(
      await screen.findByRole("heading", { name: "Sol Ring" })
    ).toBeInTheDocument();
    expect(screen.getByText("{T}: Add {C}{C}.")).toBeInTheDocument();
    expect(screen.getByText("restricted")).toBeInTheDocument();

    // Printings picker links to alternate printing
    const printingsRegion = screen.getByRole("region", {
      name: "Available printings",
    });
    expect(printingsRegion).toHaveTextContent("Printings (2)");
    expect(screen.getByRole("link", { name: /lea/i })).toHaveAttribute(
      "href",
      "/cards/102"
    );

    // Recent public decks featuring card
    expect(await screen.findByText("Artifact Storm EDH")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /artifact storm edh/i })
    ).toHaveAttribute("href", "/decks/50");
  });

  it("allows authenticated users to add to collection (foil) and add to a deck", async () => {
    const user = userEvent.setup();
    setStoredToken("valid-jwt");

    mockGraphqlRequest.mockImplementation(async (doc: string) => {
      if (doc.includes("query Me")) {
        return {
          me: {
            id: "1",
            username: "urza_fan",
            email: "urza@example.com",
            role: "ROLE_USER",
          },
        };
      }
      if (doc.includes("query CardById")) {
        return { cardByCardId: SAMPLE_CARD };
      }
      if (doc.includes("query CardPrintingsAndDecks")) {
        return SAMPLE_EXTRAS;
      }
      if (doc.includes("query MyDeckSummaries")) {
        return {
          myDecks: [
            { deckId: "50", deckName: "Artifact Storm EDH", format: "COMMANDER" },
          ],
        };
      }
      if (doc.includes("mutation AddCardToInventory")) {
        return {
          addCardToInventory: {
            userId: "1",
            cardId: "101",
            quantity: 1,
            isFoil: true,
          },
        };
      }
      if (doc.includes("mutation AddCardToDeck")) {
        return { addCardToDeck: { deckId: "50" } };
      }
      return {};
    });

    render(
      <AuthProvider>
        <CardDetailView cardId="101" />
      </AuthProvider>
    );

    expect(
      await screen.findByRole("button", { name: "+ Add to Collection" })
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Non-foil" }));
    await user.click(
      screen.getByRole("button", { name: "+ Add to Collection" })
    );

    await waitFor(() => {
      expect(mockGraphqlRequest).toHaveBeenCalledWith(
        expect.stringContaining("mutation AddCardToInventory"),
        { cardId: "101", quantity: 1, isFoil: true }
      );
    });

    await user.click(screen.getByRole("button", { name: "+ Add to Deck" }));
    await waitFor(() => {
      expect(mockGraphqlRequest).toHaveBeenCalledWith(
        expect.stringContaining("mutation AddCardToDeck"),
        { deckId: "50", cardId: "101", quantity: 1, zone: "MAINBOARD" }
      );
    });
  });

  it("shows 404 state when cardByCardId returns null", async () => {
    mockGraphqlRequest.mockResolvedValueOnce({ cardByCardId: null });

    render(
      <AuthProvider>
        <CardDetailView cardId="999999" />
      </AuthProvider>
    );

    expect(
      await screen.findByText(/we couldn't find that card printing/i)
    ).toBeInTheDocument();
  });
});
