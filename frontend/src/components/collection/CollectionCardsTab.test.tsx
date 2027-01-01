import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CollectionCardsTab } from "@/components/collection/CollectionCardsTab";
import type { UserInventory } from "@/lib/api-types";

function makeInventory(count: number): UserInventory[] {
  return Array.from({ length: count }, (_, idx) => {
    const num = String(idx + 1).padStart(2, "0");
    return {
      userId: "5",
      cardId: `card-${num}`,
      quantity: 1,
      isFoil: idx % 5 === 0,
      card: {
        cardId: `card-${num}`,
        scryfallId: `scry-${num}`,
        cardName: `Test Card ${num}`,
        cardType: "Creature",
        cardRarity: "rare",
        cardSet: "neo",
        cardSetName: "Kamigawa: Neon Dynasty",
        cmc: 2,
        cardColors: "U",
        cardColorIdentity: "U",
        cardKeywords: null,
        cardText: null,
        legalities: [],
        artist: null,
        imageUriSmall: `https://cards.scryfall.io/small/card-${num}.jpg`,
        imageUriNormal: `https://cards.scryfall.io/normal/card-${num}.jpg`,
        imageUriLarge: null,
        imageUriPng: null,
        artCropUri: null,
        borderCropUri: null,
      },
    };
  });
}

describe("CollectionCardsTab grid/list views and pagination", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("defaults to a paginated 20-per-page card art grid and supports switching page size and to detail list view", async () => {
    const user = userEvent.setup();
    const inventory = makeInventory(30);

    render(
      <CollectionCardsTab
        inventory={inventory}
        busyKey={null}
        onAddCard={vi.fn(async () => {})}
        onUpdateQuantity={vi.fn(async () => {})}
        onRemoveEntry={vi.fn(async () => {})}
      />
    );

    // Defaults to Grid view at 20 cards per page
    expect(screen.getByRole("button", { name: "Grid" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    const grid = screen.getByRole("list", { name: "Owned cards grid" });
    expect(within(grid).getAllByRole("listitem")).toHaveLength(20);
    expect(screen.getByText("Test Card 01")).toBeInTheDocument();
    expect(screen.queryByText("Test Card 21")).not.toBeInTheDocument();

    const pageSizeSelect = screen.getByRole("combobox", {
      name: "Cards per page",
    });
    expect(pageSizeSelect).toHaveValue("20");

    // Navigate to Page 2
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(within(grid).getAllByRole("listitem")).toHaveLength(10);
    expect(screen.getByText("Test Card 21")).toBeInTheDocument();
    expect(screen.getByText("Test Card 30")).toBeInTheDocument();
    expect(screen.queryByText("Test Card 01")).not.toBeInTheDocument();

    // Filtering resets back to Page 1
    await user.type(
      screen.getByRole("searchbox", { name: "Filter owned cards" }),
      "Test Card 05"
    );
    expect(within(grid).getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText("Test Card 05")).toBeInTheDocument();
    await user.clear(
      screen.getByRole("searchbox", { name: "Filter owned cards" })
    );

    // Increasing Grid page size to 40 shows all 30 entries on 1 page
    await user.selectOptions(pageSizeSelect, "40");
    expect(within(grid).getAllByRole("listitem")).toHaveLength(30);
    expect(
      screen.queryByRole("navigation", { name: "Collection pagination" })
    ).not.toBeInTheDocument();

    // Switching to List view defaults to 25 per page and paginates the 30 entries
    await user.click(screen.getByRole("button", { name: "List" }));
    expect(screen.getByRole("button", { name: "List" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    const list = screen.getByRole("list", { name: "Owned cards list" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(25);
    expect(pageSizeSelect).toHaveValue("25");

    // Navigate to page 2 in List view
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(within(list).getAllByRole("listitem")).toHaveLength(5);
    expect(screen.getByText("Test Card 26")).toBeInTheDocument();

    // Switching List page size to 50 shows all 30 entries
    await user.selectOptions(pageSizeSelect, "50");
    expect(within(list).getAllByRole("listitem")).toHaveLength(30);

    // Switching back to Grid restores the user's chosen Grid page size (40)
    await user.click(screen.getByRole("button", { name: "Grid" }));
    expect(pageSizeSelect).toHaveValue("40");
  });
});
