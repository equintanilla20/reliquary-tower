import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "@/context/AuthContext";
import { UserProfileView } from "@/components/profile/UserProfileView";

const mockGraphqlRequest = vi.fn();

vi.mock("@/lib/graphql-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/graphql-client")>();
  return {
    ...actual,
    graphqlRequest: (...args: unknown[]) => mockGraphqlRequest(...args),
  };
});

describe("UserProfileView", () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockGraphqlRequest.mockReset();
  });

  it("displays public decks for a user and supports format filtering", async () => {
    const user = userEvent.setup();
    mockGraphqlRequest.mockResolvedValueOnce({
      publicUserByUsername: {
        id: "4",
        username: "ral_zarek",
        avatarCard: {
          cardId: "88",
          cardName: "Ral Zarek",
          cardType: "Legendary Planeswalker — Ral",
          cardSet: "dgm",
          cardSetName: "Dragon's Maze",
          artist: "Eric Deschamps",
          artCropUri: "https://cards.scryfall.io/art_crop/front/ral.jpg",
        },
      },
      allDecksForUser: [
        {
          deckId: "10",
          deckName: "Izzet Spells",
          format: "STANDARD",
          visibility: "PUBLIC",
          username: "ral_zarek",
          createdAt: "2026-12-20T10:00:00Z",
          updatedAt: "2026-12-20T10:00:00Z",
          cards: [],
        },
        {
          deckId: "11",
          deckName: "Niv-Mizzet EDH",
          format: "COMMANDER",
          visibility: "PUBLIC",
          username: "ral_zarek",
          createdAt: "2026-12-21T10:00:00Z",
          updatedAt: "2026-12-21T10:00:00Z",
          cards: [],
        },
      ],
    });

    render(
      <AuthProvider>
        <UserProfileView username="ral_zarek" />
      </AuthProvider>
    );

    expect(
      await screen.findByRole("heading", { name: "@ral_zarek" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /ral_zarek avatar \(Ral Zarek\)/i })
    ).toHaveAttribute("src", expect.stringContaining("ral.jpg"));
    expect(
      screen.queryByRole("link", { name: "Manage Profile" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Manage Collection" })
    ).not.toBeInTheDocument();
    expect(screen.getByText("Izzet Spells")).toBeInTheDocument();
    expect(screen.getByText("Niv-Mizzet EDH")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Commander" }));
    expect(screen.queryByText("Izzet Spells")).not.toBeInTheDocument();
    expect(screen.getByText("Niv-Mizzet EDH")).toBeInTheDocument();
  });

  it("shows empty public library state when all decks are private or none exist", async () => {
    mockGraphqlRequest.mockResolvedValueOnce({ allDecksForUser: [] });

    render(
      <AuthProvider>
        <UserProfileView username="ghost_builder" />
      </AuthProvider>
    );

    expect(
      await screen.findByText(/@ghost_builder has not shared any public decks yet/i)
    ).toBeInTheDocument();
  });
});
