import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "@/context/AuthContext";
import { PublicDeckBrowser } from "@/components/PublicDeckBrowser";
import type { BrowserDeck } from "@/lib/discovery-queries";
import { ApiError } from "@/lib/graphql-client";

const mockGraphqlRequest = vi.fn();

vi.mock("@/lib/graphql-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/graphql-client")>();
  return {
    ...actual,
    graphqlRequest: (...args: unknown[]) => mockGraphqlRequest(...args),
  };
});

function makeDeck(id: string, name: string, format: BrowserDeck["format"] = "COMMANDER"): BrowserDeck {
  return {
    deckId: id,
    deckName: name,
    format,
    visibility: "PUBLIC",
    username: "neon_mage",
    createdAt: "2026-12-20T10:00:00Z",
    updatedAt: "2026-12-20T10:00:00Z",
    cards: [
      {
        cardId: "100",
        quantity: 1,
        zone: "COMMANDER",
        card: {
          cardId: "100",
          cardName: "Giada, Font of Hope",
          cardColors: "W",
          cardColorIdentity: "W",
          artCropUri: null,
          imageUriSmall: null,
          imageUriNormal: null,
        },
      },
      {
        cardId: "101",
        quantity: 99,
        zone: "MAINBOARD",
        card: {
          cardId: "101",
          cardName: "Plains",
          cardColors: null,
          cardColorIdentity: "W",
          artCropUri: null,
          imageUriSmall: null,
          imageUriNormal: null,
        },
      },
    ],
  };
}

describe("PublicDeckBrowser", () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockGraphqlRequest.mockReset();
  });

  it("renders public decks newest-first and filters by format pill", async () => {
    const user = userEvent.setup();
    mockGraphqlRequest
      .mockResolvedValueOnce({
        publicDecks: [
          makeDeck("2", "Angels Ascendant", "COMMANDER"),
          makeDeck("1", "Mono Red Burn", "STANDARD"),
        ],
      })
      .mockResolvedValueOnce({
        publicDecks: [makeDeck("1", "Mono Red Burn", "STANDARD")],
      });

    render(
      <AuthProvider>
        <PublicDeckBrowser />
      </AuthProvider>
    );

    expect(await screen.findByText("Angels Ascendant")).toBeInTheDocument();
    expect(screen.getByText("Mono Red Burn")).toBeInTheDocument();
    expect(screen.getAllByText("100 cards").length).toBe(2);
    expect(screen.getAllByRole("link", { name: "@neon_mage" })[0]).toHaveAttribute(
      "href",
      "/users/neon_mage"
    );

    await user.click(screen.getByRole("button", { name: "Standard" }));

    await waitFor(() => {
      expect(screen.queryByText("Angels Ascendant")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Mono Red Burn")).toBeInTheDocument();
    expect(mockGraphqlRequest).toHaveBeenLastCalledWith(
      expect.any(String),
      { format: "STANDARD", page: 0, size: 12 },
      { token: null, skipUnauthorizedHandler: true }
    );
  });

  it("paginates with Load more decks when a full page of 12 decks is returned", async () => {
    const user = userEvent.setup();
    const firstPage = Array.from({ length: 12 }, (_, idx) =>
      makeDeck(String(20 - idx), `Deck #${20 - idx}`)
    );
    const secondPage = [makeDeck("1", "Oldest Public Deck")];

    mockGraphqlRequest
      .mockResolvedValueOnce({ publicDecks: firstPage })
      .mockResolvedValueOnce({ publicDecks: secondPage });

    render(
      <AuthProvider>
        <PublicDeckBrowser />
      </AuthProvider>
    );

    expect(await screen.findByText("Deck #20")).toBeInTheDocument();
    const loadMoreBtn = screen.getByRole("button", { name: "Load more decks" });
    await user.click(loadMoreBtn);

    expect(await screen.findByText("Oldest Public Deck")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load more decks" })).not.toBeInTheDocument();
  });

  it("displays retryable error banner when backend fails", async () => {
    const user = userEvent.setup();
    mockGraphqlRequest
      .mockRejectedValueOnce(new ApiError("Server offline", "INTERNAL_ERROR", null))
      .mockResolvedValueOnce({
        publicDecks: [makeDeck("5", "Recovered Deck")],
      });

    render(
      <AuthProvider>
        <PublicDeckBrowser />
      </AuthProvider>
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("Server offline");
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Recovered Deck")).toBeInTheDocument();
  });
});
