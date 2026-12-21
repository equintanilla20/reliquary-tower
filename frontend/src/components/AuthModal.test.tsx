import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/AppShell";
import { ApiError } from "@/lib/graphql-client";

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

describe("AuthModal", () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockGraphqlRequest.mockReset();
  });

  it("opens over the foreground when Log in is clicked and closes on Escape", async () => {
    const user = userEvent.setup();
    render(
      <AppShell>
        <div>Main content</div>
      </AppShell>
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(await screen.findByRole("button", { name: "Log in" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Welcome back" })).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("validates registration inputs client-side before calling the API", async () => {
    const user = userEvent.setup();
    render(
      <AppShell>
        <div>Main content</div>
      </AppShell>
    );

    await user.click(await screen.findByRole("button", { name: "Sign up" }));
    await user.type(screen.getByLabelText("USERNAME"), "ab");
    await user.type(screen.getByLabelText("EMAIL"), "invalid-email");
    await user.type(screen.getByLabelText("PASSWORD"), "short");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Username must be between 3 and 32 characters.");
    expect(alert).toHaveTextContent("Please enter a valid email address.");
    expect(alert).toHaveTextContent("Password must be between 8 and 128 characters.");
    expect(mockGraphqlRequest).not.toHaveBeenCalled();
  });

  it("renders backend authentication errors inline and unlocks Collection after valid login", async () => {
    const user = userEvent.setup();
    mockGraphqlRequest
      .mockRejectedValueOnce(
        new ApiError("Invalid username or password", "UNAUTHORIZED", 200)
      )
      .mockResolvedValueOnce({
        login: {
          token: "fresh-jwt-token",
          tokenType: "Bearer",
          expiresIn: 86400,
          user: {
            id: "12",
            username: "chandra_nalaar",
            email: "chandra@example.com",
            role: "ROLE_USER",
          },
        },
      });

    render(
      <AppShell>
        <div>Main content</div>
      </AppShell>
    );

    await user.click(await screen.findByRole("button", { name: "Log in" }));
    await user.type(screen.getByLabelText("USERNAME OR EMAIL"), "chandra_nalaar");
    await user.type(screen.getByLabelText("PASSWORD"), "wrongpass");
    await user.click(
      screen.getByRole("dialog").querySelector('button[type="submit"]')!
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid username or password"
    );

    await user.clear(screen.getByLabelText("PASSWORD"));
    await user.type(screen.getByLabelText("PASSWORD"), "planeswalker123");
    await user.click(
      screen.getByRole("dialog").querySelector('button[type="submit"]')!
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(screen.getByRole("link", { name: "Collection" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "chandra_nalaar" })).toBeInTheDocument();
  });
});
