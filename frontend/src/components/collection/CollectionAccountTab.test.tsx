import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "@/context/AuthContext";
import { CollectionAccountTab } from "@/components/collection/CollectionAccountTab";
import { setStoredToken } from "@/lib/graphql-client";

const mockGraphqlRequest = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/lib/graphql-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/graphql-client")>();
  return {
    ...actual,
    graphqlRequest: (...args: unknown[]) => mockGraphqlRequest(...args),
  };
});

const JACE_WWK = {
  cardId: "50",
  cardName: "Jace, the Mind Sculptor",
  flavorName: null,
  cardType: "Legendary Planeswalker — Jace",
  cardSet: "wwk",
  cardSetName: "Worldwake",
  collectorNumber: "31",
  artist: "Jason Chan",
  artCropUri: "https://cards.scryfall.io/art_crop/front/jace-wwk.jpg",
};

const JACE_2XM = {
  cardId: "51",
  cardName: "Jace, the Mind Sculptor",
  flavorName: null,
  cardType: "Legendary Planeswalker — Jace",
  cardSet: "2xm",
  cardSetName: "Double Masters",
  collectorNumber: "334",
  artist: "Chris Rallis",
  artCropUri: "https://cards.scryfall.io/art_crop/front/jace-2xm.jpg",
};

describe("CollectionAccountTab avatar picker", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    mockGraphqlRequest.mockReset();
  });

  it("searches Planeswalker/Legendary Creature printings, saves chosen printing, and clears avatar", async () => {
    const user = userEvent.setup();
    setStoredToken("valid-jwt");

    mockGraphqlRequest
      // 1. Initial ME_QUERY
      .mockResolvedValueOnce({
        me: {
          id: "7",
          username: "jace_fan",
          email: "jace@example.com",
          role: "ROLE_USER",
          avatarCard: null,
        },
      })
      // 2. SEARCH_AVATAR_CARDS_QUERY
      .mockResolvedValueOnce({
        searchAvatarCards: [JACE_WWK, JACE_2XM],
      })
      // 3. UPDATE_USER_PROFILE_MUTATION (set avatarCardId: "51")
      .mockResolvedValueOnce({
        updateUserProfile: {
          id: "7",
          username: "jace_fan",
          email: "jace@example.com",
          role: "ROLE_USER",
          avatarCard: JACE_2XM,
        },
      })
      // 4. refreshUser() -> ME_QUERY
      .mockResolvedValueOnce({
        me: {
          id: "7",
          username: "jace_fan",
          email: "jace@example.com",
          role: "ROLE_USER",
          avatarCard: JACE_2XM,
        },
      })
      // 5. UPDATE_USER_PROFILE_MUTATION (clearAvatar: true)
      .mockResolvedValueOnce({
        updateUserProfile: {
          id: "7",
          username: "jace_fan",
          email: "jace@example.com",
          role: "ROLE_USER",
          avatarCard: null,
        },
      })
      // 6. refreshUser() -> ME_QUERY
      .mockResolvedValueOnce({
        me: {
          id: "7",
          username: "jace_fan",
          email: "jace@example.com",
          role: "ROLE_USER",
          avatarCard: null,
        },
      });

    render(
      <AuthProvider>
        <CollectionAccountTab />
      </AuthProvider>
    );

    const searchInput = await screen.findByLabelText(
      /search planeswalkers & legendary creatures/i
    );
    await user.type(searchInput, "jace");

    const altPrintingButton = await screen.findByRole("button", {
      name: /jace, the mind sculptor.*2xm #334/i,
    });
    await user.click(altPrintingButton);

    await user.click(screen.getByRole("button", { name: "Save avatar" }));

    await waitFor(() => {
      expect(mockGraphqlRequest).toHaveBeenCalledWith(
        expect.stringContaining("mutation UpdateUserProfile"),
        { input: { avatarCardId: "51" } }
      );
    });

    expect(
      await screen.findByText("Profile picture updated.")
    ).toBeInTheDocument();

    // Now clear the avatar back to initials
    await user.click(screen.getByRole("button", { name: "Remove avatar" }));

    await waitFor(() => {
      expect(mockGraphqlRequest).toHaveBeenCalledWith(
        expect.stringContaining("mutation UpdateUserProfile"),
        { input: { clearAvatar: true } }
      );
    });

    expect(
      await screen.findByText("Profile picture reset to default.")
    ).toBeInTheDocument();
  });
});
