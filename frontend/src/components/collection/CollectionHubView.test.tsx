import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/AppShell";
import { CollectionHubView } from "@/components/collection/CollectionHubView";
import { setStoredToken } from "@/lib/graphql-client";

const mockGraphqlRequest = vi.fn();
const mockPush = vi.fn();
const mockReplace = vi.fn();
let mockSearchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  usePathname: () => "/collection",
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  useSearchParams: () => mockSearchParams,
}));

vi.mock("@/lib/graphql-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/graphql-client")>();
  return {
    ...actual,
    graphqlRequest: (...args: unknown[]) => mockGraphqlRequest(...args),
  };
});

describe("CollectionHubView", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    mockGraphqlRequest.mockReset();
    mockPush.mockReset();
    mockReplace.mockReset();
    mockSearchParams = new URLSearchParams();
  });

  it("guards /collection for unauthenticated visitors and opens the AuthModal", async () => {
    const user = userEvent.setup();
    render(
      <AppShell>
        <CollectionHubView />
      </AppShell>
    );

    expect(
      await screen.findByRole("heading", {
        name: /log in to manage your decks and cards/i,
      })
    ).toBeInTheDocument();

    const gateButtons = screen.getAllByRole("button", { name: "Log in" });
    await user.click(gateButtons[gateButtons.length - 1]);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("renders Decks, Cards, and Account tabs and supports deck creation + inventory steppers", async () => {
    const user = userEvent.setup();
    setStoredToken("valid-jwt");

    mockGraphqlRequest.mockImplementation(async (doc: string) => {
      if (doc.includes("query Me")) {
        return {
          me: {
            id: "5",
            username: "jace_beleren",
            email: "jace@example.com",
            role: "ROLE_USER",
          },
        };
      }
      if (doc.includes("query CollectionBundle")) {
        return {
          myDecks: [
            {
              deckId: "1",
              deckName: "Public Control",
              format: "STANDARD",
              visibility: "PUBLIC",
              username: "jace_beleren",
              createdAt: "2026-12-20T10:00:00Z",
              updatedAt: "2026-12-20T10:00:00Z",
              cards: [],
            },
            {
              deckId: "2",
              deckName: "Secret Brew",
              format: "COMMANDER",
              visibility: "PRIVATE",
              username: "jace_beleren",
              createdAt: "2026-12-21T10:00:00Z",
              updatedAt: "2026-12-21T10:00:00Z",
              cards: [],
            },
          ],
          myInventory: [
            {
              userId: "5",
              cardId: "101",
              quantity: 2,
              isFoil: true,
              card: {
                cardId: "101",
                cardName: "Sol Ring",
                cardType: "Artifact",
                cardRarity: "uncommon",
                cardSet: "cmd",
                cardSetName: "Commander",
                cmc: 1,
                cardColors: null,
                imageUriSmall: null,
                imageUriNormal: null,
              },
            },
          ],
        };
      }
      if (doc.includes("mutation CreateDeck")) {
        return {
          createDeck: {
            deckId: "99",
            deckName: "Neon Esper",
            format: "COMMANDER",
            visibility: "PRIVATE",
            username: "jace_beleren",
            createdAt: "2026-12-24T01:00:00Z",
          },
        };
      }
      if (doc.includes("mutation UpdateInventoryQuantity")) {
        return {
          updateInventoryQuantity: {
            userId: "5",
            cardId: "101",
            quantity: 3,
            isFoil: true,
          },
        };
      }
      if (doc.includes("query CommanderSearch")) {
        return {
          searchCards: [
            {
              cardId: "201",
              cardName: "Giada, Font of Hope",
              cardType: "Legendary Creature — Angel",
              cmc: 2,
              cardColors: "W",
              cardColorIdentity: "W",
              cardSet: "snc",
              imageUriSmall: null,
              imageUriNormal: null,
            },
          ],
        };
      }
      if (doc.includes("mutation AddCardToDeck")) {
        return { addCardToDeck: { deckId: "99" } };
      }
      return {};
    });

    render(
      <AppShell>
        <CollectionHubView />
      </AppShell>
    );

    expect(await screen.findByText("Public Control")).toBeInTheDocument();
    expect(screen.getByText("Secret Brew")).toBeInTheDocument();

    // Filter to Private decks only
    await user.click(screen.getByRole("button", { name: "Private (1)" }));
    expect(screen.queryByText("Public Control")).not.toBeInTheDocument();
    expect(screen.getByText("Secret Brew")).toBeInTheDocument();

    // Switch to Cards tab and increment foil Sol Ring
    await user.click(screen.getByRole("tab", { name: "Cards" }));
    expect(await screen.findByText("Sol Ring")).toBeInTheDocument();
    expect(screen.getByText("Foil", { selector: "span" })).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Increase Sol Ring quantity" })
    );
    await waitFor(() => {
      expect(mockGraphqlRequest).toHaveBeenCalledWith(
        expect.stringContaining("mutation UpdateInventoryQuantity"),
        { cardId: "101", quantity: 3, isFoil: true }
      );
    });

    // Switch back to Decks tab and create a new Commander deck with optional commander
    await user.click(screen.getByRole("tab", { name: "Decks" }));
    await user.click(screen.getByRole("button", { name: "+ New Deck" }));
    await user.type(screen.getByLabelText("DECK NAME"), "Neon Esper");
    await user.type(screen.getByLabelText("COMMANDER (OPTIONAL)"), "giada");
    await user.click(
      await screen.findByRole("button", { name: /giada, font of hope/i })
    );
    await user.click(screen.getByRole("button", { name: "PRIVATE" }));
    await user.click(screen.getByRole("button", { name: "Create deck" }));

    await waitFor(() => {
      expect(mockGraphqlRequest).toHaveBeenCalledWith(
        expect.stringContaining("mutation CreateDeck"),
        {
          deckName: "Neon Esper",
          format: "COMMANDER",
          visibility: "PRIVATE",
        }
      );
      expect(mockGraphqlRequest).toHaveBeenCalledWith(
        expect.stringContaining("mutation AddCardToDeck"),
        {
          deckId: "99",
          cardId: "201",
          quantity: 1,
          zone: "COMMANDER",
        }
      );
      expect(mockPush).toHaveBeenCalledWith("/decks/99");
    });
  });

  it("opens directly to the Account tab with Profile Picture picker when ?tab=account is in searchParams", async () => {
    mockSearchParams = new URLSearchParams("tab=account");
    setStoredToken("valid-jwt");

    mockGraphqlRequest.mockImplementation(async (doc: string) => {
      if (doc.includes("query Me")) {
        return {
          me: {
            id: "5",
            username: "jace_beleren",
            email: "jace@example.com",
            role: "ROLE_USER",
            avatarCard: null,
          },
        };
      }
      if (doc.includes("query CollectionBundle")) {
        return { myDecks: [], myInventory: [] };
      }
      return {};
    });

    render(
      <AppShell>
        <CollectionHubView />
      </AppShell>
    );

    expect(
      await screen.findByLabelText(/search planeswalkers & legendary creatures/i)
    ).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Account" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
  });
});
