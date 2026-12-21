import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/AppShell";
import { setStoredToken } from "@/lib/graphql-client";

const mockGraphqlRequest = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
}));

vi.mock("@/lib/graphql-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/graphql-client")>();
  return {
    ...actual,
    graphqlRequest: (...args: unknown[]) => mockGraphqlRequest(...args),
  };
});

describe("TopNav & Auth flow", () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockGraphqlRequest.mockReset();
  });

  it("shows Home, Log in, and Sign up for guests without Collection", async () => {
    render(
      <AppShell>
        <div>Body</div>
      </AppShell>
    );

    expect(screen.getByRole("link", { name: "Home" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Log in" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign up" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Collection" })).not.toBeInTheDocument();
  });

  it("hydrates an authenticated session, reveals Collection, and logs out cleanly", async () => {
    const user = userEvent.setup();
    setStoredToken("valid-jwt");
    mockGraphqlRequest.mockResolvedValueOnce({
      me: {
        id: "7",
        username: "jace_beleren",
        email: "jace@example.com",
        role: "ROLE_USER",
      },
    });

    render(
      <AppShell>
        <div>Body</div>
      </AppShell>
    );

    expect(await screen.findByRole("link", { name: "Collection" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "jace_beleren" })).toHaveAttribute(
      "href",
      "/users/jace_beleren"
    );
    expect(screen.queryByRole("button", { name: "Log in" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Log out" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Log in" })).toBeInTheDocument();
    });
    expect(screen.queryByRole("link", { name: "Collection" })).not.toBeInTheDocument();
  });
});
