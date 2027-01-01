import { expect, test } from "@playwright/test";
import { MockReliquaryBackend } from "./mock-graphql";

test.describe("Reliquary Tower E2E Flows", () => {
  test("guest browses public decks even with stale JWT, searches omnibar, inspects card printings & recent decks", async ({
    page,
  }) => {
    const backend = new MockReliquaryBackend();
    await backend.attach(page);

    // Pre-seed an expired JWT to verify public browsing is never blocked by stale tokens
    await page.addInitScript(() => {
      window.localStorage.setItem("reliquary_tower_jwt", "expired-stale-token");
    });

    await page.goto("/");

    // Public decks load sorted newest-first without signing in
    await expect(page.getByText("Sol Ring Ramp")).toBeVisible();
    await expect(page.getByText("Mono Red Standard")).toBeVisible();
    await expect(page.getByRole("link", { name: "Collection" })).toHaveCount(0);
    await expect(page.getByText(/© 2026 Ezekiel Quintanilla/i)).toBeVisible();

    // Format filter works
    await page.getByRole("button", { name: "Standard" }).click();
    await expect(page.getByText("Mono Red Standard")).toBeVisible();
    await expect(page.getByText("Sol Ring Ramp")).toHaveCount(0);

    // Unified omnibar shows Decks, Users, and Cards
    const omnibar = page.getByRole("combobox", {
      name: /search decks, users, or cards/i,
    });
    await omnibar.fill("sol");

    await expect(page.getByText("Decks (1)")).toBeVisible();
    await expect(page.getByText("Users (1)")).toBeVisible();
    await expect(page.getByText("Cards (1)")).toBeVisible();

    // Click card -> Card Detail -> Printings Picker -> Recent Public Deck
    await page.getByRole("link", { name: /sol ring.*artifact/i }).click();
    await expect(page).toHaveURL(/\/cards\/103$/);
    await expect(
      page.getByRole("heading", { name: "Sol Ring", exact: true })
    ).toBeVisible();
    await expect(page.getByText("Printings (2)")).toBeVisible();

    // Switch to Alpha printing
    await page.getByRole("link", { name: /lea/i }).click();
    await expect(page).toHaveURL(/\/cards\/104$/);

    // Recent Public Decks section shows Sol Ring Ramp regardless of printing
    const recentDecks = page.getByRole("region", {
      name: "Recent public decks featuring this card",
    });
    await expect(recentDecks.getByText("Sol Ring Ramp")).toBeVisible();
    await recentDecks.getByRole("link", { name: /sol ring ramp/i }).click();
    await expect(page).toHaveURL(/\/decks\/2$/);
    await expect(
      page.getByRole("region", { name: "Commander showcase" })
    ).toContainText("Giada, Font of Hope");
  });

  test("user signs up via foreground modal, persists session across reload, and manages foil inventory", async ({
    page,
  }) => {
    const backend = new MockReliquaryBackend();
    await backend.attach(page);

    await page.goto("/");

    // Open foreground Sign up modal
    await page.getByRole("button", { name: "Sign up" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    await dialog.getByLabel("USERNAME").fill("cyber_mage");
    await dialog.getByLabel("EMAIL").fill("cyber@example.com");
    await dialog.getByLabel("PASSWORD", { exact: true }).fill("Planeswalker1!");
    await expect(
      dialog.getByText(/never reuse passwords from other websites/i)
    ).toBeVisible();
    await dialog.getByRole("button", { name: "Create account" }).click();

    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Collection" })).toBeVisible();

    // Reload and verify session persists
    await page.reload();
    await expect(page.getByRole("link", { name: "Collection" })).toBeVisible();
    await expect(page.getByRole("link", { name: "cyber_mage" })).toBeVisible();

    // Navigate to Collection -> Cards tab -> add 2x Foil Sol Ring -> increment to 3
    await page.getByRole("link", { name: "Collection" }).click();
    await expect(page).toHaveURL(/\/collection$/);

    await page.getByRole("tab", { name: "Cards" }).click();
    await page.getByLabel("Inventory quantity to add").fill("2");
    await page.getByRole("button", { name: "Non-foil" }).first().click();
    await page.getByLabel("Search cards to add to inventory").fill("sol");
    await page.getByRole("button", { name: /sol ring.*cmd/i }).click();

    const inventoryGrid = page.getByRole("list", { name: "Owned cards grid" });
    await expect(inventoryGrid).toBeVisible();
    await expect(page.getByRole("button", { name: "Grid" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    await expect(
      page.getByRole("combobox", { name: "Cards per page" })
    ).toHaveValue("20");

    const inventoryRow = inventoryGrid
      .getByRole("listitem")
      .filter({ hasText: "Sol Ring" });
    await expect(inventoryRow.getByText("Foil", { exact: true })).toBeVisible();
    await expect(inventoryRow.getByText("2", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Increase Sol Ring quantity" }).click();
    await expect(inventoryRow.getByText("3", { exact: true })).toBeVisible();

    // Switch to Detail List view (defaults to 25 / page) and verify entry persists
    await page.getByRole("button", { name: "List" }).click();
    const inventoryList = page.getByRole("list", { name: "Owned cards list" });
    await expect(inventoryList).toBeVisible();
    await expect(
      page.getByRole("combobox", { name: "Cards per page" })
    ).toHaveValue("25");
    await expect(
      inventoryList.getByRole("listitem").filter({ hasText: "Sol Ring" })
    ).toContainText("3");

    // Switch back to Grid view
    await page.getByRole("button", { name: "Grid" }).click();
    await expect(inventoryGrid).toBeVisible();

    // Click top-right user badge -> routes directly to /collection?tab=account with Account tab active
    await page.getByRole("link", { name: "cyber_mage" }).click();
    await expect(page).toHaveURL(/\/collection\?tab=account$/);
    await expect(
      page.getByRole("tab", { name: "Account" })
    ).toHaveAttribute("aria-selected", "true");

    await page
      .getByLabel(/search planeswalkers & legendary creatures/i)
      .fill("giada");
    await page.getByRole("button", { name: /giada, font of hope/i }).click();
    await page.getByRole("button", { name: "Save avatar" }).click();
    await expect(page.getByText("Profile picture updated.")).toBeVisible();

    // Public profile page displays the saved avatar
    await page.goto("/users/cyber_mage");
    await expect(
      page.getByRole("img", { name: /cyber_mage avatar \(Giada, Font of Hope\)/i })
    ).toBeVisible();

    // Viewing another user's profile never exposes Manage Profile
    await page.goto("/users/sol_architect");
    await expect(
      page.getByRole("heading", { name: "@sol_architect" })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Manage Profile" })
    ).toHaveCount(0);
  });

  test("owner builds private commander deck, verifies hidden from another user, then publishes", async ({
    browser,
  }) => {
    const backend = new MockReliquaryBackend();

    const ownerContext = await browser.newContext();
    const viewerContext = await browser.newContext();
    await backend.attach(ownerContext);
    await backend.attach(viewerContext);

    const ownerPage = await ownerContext.newPage();
    const viewerPage = await viewerContext.newPage();

    // Owner logs in via foreground modal directly from a bookmarked /collection?tab=cards URL
    await ownerPage.goto("/collection?tab=cards");
    await expect(
      ownerPage.getByText("Log in to manage your decks and cards")
    ).toBeVisible();
    await ownerPage
      .getByRole("main")
      .getByRole("button", { name: "Log in" })
      .click();
    const dialog = ownerPage.getByRole("dialog");
    await dialog.getByLabel("USERNAME OR EMAIL").fill("sol_architect");
    await dialog.getByLabel("PASSWORD", { exact: true }).fill("password123");
    await expect(
      dialog.getByRole("checkbox", { name: /remember me/i })
    ).not.toBeChecked();
    await dialog.getByRole("checkbox", { name: /remember me/i }).check();
    await dialog.locator('button[type="submit"]').click();
    await expect(dialog).toHaveCount(0);

    // Lands straight on bookmarked /collection?tab=cards with Cards tab active!
    await expect(ownerPage).toHaveURL(/\/collection\?tab=cards$/);
    await expect(
      ownerPage.getByRole("tab", { name: "Cards" })
    ).toHaveAttribute("aria-selected", "true");

    // Switch to Decks tab and create a PRIVATE Commander deck
    await ownerPage.getByRole("tab", { name: "Decks" }).click();
    await ownerPage.getByRole("button", { name: "+ New Deck" }).click();
    const createDialog = ownerPage.getByRole("dialog");
    await createDialog.getByLabel("DECK NAME").fill("Secret Angels");
    await createDialog.getByRole("button", { name: "PRIVATE" }).click();
    await createDialog.getByRole("button", { name: "Create deck" }).click();

    await expect(ownerPage).toHaveURL(/\/decks\/\d+$/);
    const deckUrl = ownerPage.url();

    // Add Giada via "+ Add Commander" modal, Sol Ring via quick-add, and 5 Plains via Basic Lands strip
    await ownerPage.getByRole("button", { name: "+ Add Commander" }).click();
    const cmdDialog = ownerPage.getByRole("dialog", { name: "Add commander" });
    await cmdDialog.getByLabel("Search for a commander").fill("giada");
    await cmdDialog.getByRole("button", { name: /giada, font of hope/i }).click();
    await expect(
      ownerPage.getByRole("region", { name: "Commander showcase" })
    ).toContainText("Giada, Font of Hope");
    await expect(
      ownerPage.getByRole("button", { name: "Change Commander" })
    ).toBeVisible();

    await ownerPage.getByLabel("Add card to deck").fill("sol");
    await ownerPage.getByRole("button", { name: /sol ring/i }).click();
    await expect(
      ownerPage.getByRole("heading", { name: "Artifacts" })
    ).toBeVisible();
    await expect(ownerPage.getByLabel("Mana cost {1}").first()).toBeVisible();

    // Quick add 5 Plains via Basic Lands strip
    await ownerPage.getByRole("button", { name: "x5" }).click();
    await ownerPage.getByRole("button", { name: "Add 5 Plains" }).click();
    await expect(ownerPage.getByRole("heading", { name: "Lands" })).toBeVisible();

    // Add missing deck cards to personal collection straight from sidebar Ownership panel
    await ownerPage.getByRole("button", { name: "+ Add to collection" }).click();
    await ownerPage
      .getByRole("button", { name: /missing only \(\+7\)/i })
      .click();
    await expect(
      ownerPage.getByText("Added 7 cards to your collection.")
    ).toBeVisible();
    await expect(ownerPage.getByText("100%")).toBeVisible();

    // Click card name to expand inline owner actions; "+" is disabled for Commander singleton Sol Ring
    await ownerPage.getByRole("button", { name: "Sol Ring" }).click();
    await expect(
      ownerPage.getByRole("button", { name: "Add one Sol Ring" })
    ).toBeDisabled();
    await expect(
      ownerPage.getByRole("link", { name: /view card/i })
    ).toBeVisible();

    // Attempting to add an off-identity red card (Crash Through) under mono-white Giada warns the user
    await ownerPage.getByLabel("Add card to deck").fill("crash");
    await ownerPage.getByRole("button", { name: /crash through/i }).click();
    await expect(
      ownerPage
        .getByRole("alert")
        .filter({ hasText: "Color Identity Warning" })
    ).toBeVisible();
    await ownerPage.getByRole("button", { name: "Cancel" }).click();
    await expect(ownerPage.getByText("Color Identity Warning")).toHaveCount(0);

    // Another user cannot view the PRIVATE deck directly
    await viewerPage.goto(deckUrl);
    await expect(
      viewerPage.getByText("This deck does not exist or is private")
    ).toBeVisible();

    // Owner publishes deck to PUBLIC via Settings
    await ownerPage.getByRole("button", { name: "Settings" }).click();
    const settingsDialog = ownerPage.getByRole("dialog", { name: "Deck settings" });
    await settingsDialog.getByRole("button", { name: "PUBLIC" }).click();
    await settingsDialog.getByRole("button", { name: "Save changes" }).click();
    await expect(settingsDialog).toHaveCount(0);

    // Viewer reloads and now sees the deck and its Commander showcase
    await viewerPage.reload();
    await expect(
      viewerPage.getByRole("heading", { name: "Secret Angels" })
    ).toBeVisible();
    await expect(
      viewerPage.getByRole("region", { name: "Commander showcase" })
    ).toContainText("Giada, Font of Hope");

    await ownerContext.close();
    await viewerContext.close();
  });

  test("user lifecycle: signs up, updates avatar and password, verifies new login, then deletes account", async ({
    page,
  }) => {
    const backend = new MockReliquaryBackend();
    await backend.attach(page);

    await page.goto("/");

    // 1. Create a new user account
    await page.getByRole("button", { name: "Sign up" }).click();
    const signupDialog = page.getByRole("dialog");
    await signupDialog.getByLabel("USERNAME").fill("urza_artificer");
    await signupDialog.getByLabel("EMAIL").fill("urza@example.com");
    await signupDialog.getByLabel("PASSWORD", { exact: true }).fill("Artifact1!");
    await signupDialog.getByRole("button", { name: "Create account" }).click();
    await expect(signupDialog).toHaveCount(0);
    await expect(page.getByRole("link", { name: "urza_artificer" })).toBeVisible();

    // 2. Click top-right user badge -> lands directly on /collection?tab=account -> update card-art avatar
    await page.getByRole("link", { name: "urza_artificer" }).click();
    await expect(page).toHaveURL(/\/collection\?tab=account$/);
    await expect(page.getByRole("tab", { name: "Account" })).toHaveAttribute(
      "aria-selected",
      "true"
    );

    await page
      .getByLabel(/search planeswalkers & legendary creatures/i)
      .fill("lyra");
    await page.getByRole("button", { name: /lyra dawnbringer/i }).click();
    await page.getByRole("button", { name: "Save avatar" }).click();
    await expect(page.getByText("Profile picture updated.")).toBeVisible();

    // Verify avatar renders on public profile page and Manage Profile routes back to Account tab
    await page.goto("/users/urza_artificer");
    await expect(
      page.getByRole("img", {
        name: /urza_artificer avatar \(Lyra Dawnbringer\)/i,
      })
    ).toBeVisible();

    // 3. Return via Manage Profile and update password
    await page.getByRole("link", { name: "Manage Profile" }).click();
    await expect(page).toHaveURL(/\/collection\?tab=account$/);
    await page.getByLabel("NEW PASSWORD (OPTIONAL)").fill("KarnLiberated9$");
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(page.getByText("Profile updated.")).toBeVisible();

    // Log out and verify old password fails while new password succeeds
    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page.getByRole("button", { name: "Log in" }).first()).toBeVisible();

    await page.getByRole("banner").getByRole("button", { name: "Log in" }).click();
    const loginDialog = page.getByRole("dialog");
    await loginDialog.getByLabel("USERNAME OR EMAIL").fill("urza_artificer");
    await loginDialog.getByLabel("PASSWORD", { exact: true }).fill("Artifact1!");
    await loginDialog.locator('button[type="submit"]').click();
    await expect(
      loginDialog.getByRole("alert").filter({ hasText: "Invalid username or password" })
    ).toBeVisible();

    await loginDialog
      .getByLabel("PASSWORD", { exact: true })
      .fill("KarnLiberated9$");
    await loginDialog.locator('button[type="submit"]').click();
    await expect(loginDialog).toHaveCount(0);
    await expect(page).toHaveURL(/\/collection\?tab=account$/);
    await expect(page.getByRole("tab", { name: "Account" })).toHaveAttribute(
      "aria-selected",
      "true"
    );

    // 4. Delete the account permanently and verify login is rejected afterward
    await page.getByRole("button", { name: "Delete account" }).click();
    await page.getByRole("button", { name: "Confirm permanent deletion" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("link", { name: "Collection" })).toHaveCount(0);

    await page.getByRole("button", { name: "Log in" }).click();
    const deletedLoginDialog = page.getByRole("dialog");
    await deletedLoginDialog
      .getByLabel("USERNAME OR EMAIL")
      .fill("urza_artificer");
    await deletedLoginDialog
      .getByLabel("PASSWORD", { exact: true })
      .fill("KarnLiberated9$");
    await deletedLoginDialog.locator('button[type="submit"]').click();
    await expect(
      deletedLoginDialog
        .getByRole("alert")
        .filter({ hasText: "Invalid username or password" })
    ).toBeVisible();
  });
});
