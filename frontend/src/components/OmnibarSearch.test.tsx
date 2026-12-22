import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OmnibarSearch } from "@/components/OmnibarSearch";

const mockGraphqlRequest = vi.fn();

vi.mock("@/lib/graphql-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/graphql-client")>();
  return {
    ...actual,
    graphqlRequest: (...args: unknown[]) => mockGraphqlRequest(...args),
  };
});

describe("OmnibarSearch", () => {
  beforeEach(() => {
    mockGraphqlRequest.mockReset();
  });

  it("does not query until at least 2 characters are entered", async () => {
    const user = userEvent.setup();
    render(<OmnibarSearch />);

    const input = screen.getByRole("combobox", {
      name: /search decks, users, or cards/i,
    });
    await user.type(input, "a");

    await new Promise((resolve) => setTimeout(resolve, 320));
    expect(mockGraphqlRequest).not.toHaveBeenCalled();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("renders grouped Decks, Users, and Cards dropdown results with links", async () => {
    const user = userEvent.setup();
    mockGraphqlRequest.mockResolvedValueOnce({
      decks: [
        {
          deckId: "10",
          deckName: "Sol Ring Ramp",
          format: "COMMANDER",
          username: "jace_beleren",
          cards: [],
        },
      ],
      users: [{ id: "7", username: "sol_builder" }],
      cards: [
        {
          cardId: "55",
          cardName: "Sol Ring",
          cardType: "Artifact",
          cardSet: "cmd",
          cardColors: null,
          cmc: 1,
          imageUriSmall: null,
          artCropUri: null,
        },
      ],
    });

    render(<OmnibarSearch />);

    const input = screen.getByRole("combobox", {
      name: /search decks, users, or cards/i,
    });
    await user.type(input, "sol");

    expect(await screen.findByText("Decks (1)")).toBeInTheDocument();
    expect(screen.getByText("Users (1)")).toBeInTheDocument();
    expect(screen.getByText("Cards (1)")).toBeInTheDocument();

    expect(screen.getByRole("link", { name: /sol ring ramp/i })).toHaveAttribute(
      "href",
      "/decks/10"
    );
    expect(screen.getByRole("link", { name: /@sol_builder/i })).toHaveAttribute(
      "href",
      "/users/sol_builder"
    );
    expect(screen.getByRole("link", { name: /sol ring.*artifact/i })).toHaveAttribute(
      "href",
      "/cards/55"
    );

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("shows empty state when no matches are returned and resets on clear", async () => {
    const user = userEvent.setup();
    mockGraphqlRequest.mockResolvedValueOnce({
      decks: [],
      users: [],
      cards: [],
    });

    render(<OmnibarSearch />);

    const input = screen.getByRole("combobox", {
      name: /search decks, users, or cards/i,
    });
    await user.type(input, "zzzzz");

    expect(
      await screen.findByText(/no matching decks, users, or cards/i)
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Clear search" }));
    await waitFor(() => {
      expect(input).toHaveValue("");
      expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    });
  });
});
