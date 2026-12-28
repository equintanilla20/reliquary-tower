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
    window.sessionStorage.clear();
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
    expect(screen.getByRole("checkbox", { name: /remember me/i })).not.toBeChecked();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("validates registration inputs and password complexity client-side before calling the API", async () => {
    const user = userEvent.setup();
    render(
      <AppShell>
        <div>Main content</div>
      </AppShell>
    );

    await user.click(await screen.findByRole("button", { name: "Sign up" }));
    expect(
      screen.getByText(/never reuse passwords from other websites/i)
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText("USERNAME"), "ab");
    await user.type(screen.getByLabelText("EMAIL"), "invalid-email");
    await user.type(screen.getByLabelText("PASSWORD"), "password123");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Username must be between 3 and 32 characters.");
    expect(alert).toHaveTextContent("Please enter a valid email address.");
    expect(alert).toHaveTextContent(
      "Password must be 8-128 characters and include at least one letter, one digit, and one symbol."
    );
    expect(mockGraphqlRequest).not.toHaveBeenCalled();
  });

  it("uses sessionStorage when Remember me is unchecked and localStorage when checked", async () => {
    const user = userEvent.setup();
    mockGraphqlRequest
      .mockRejectedValueOnce(
        new ApiError("Invalid username or password", "UNAUTHORIZED", 200)
      )
      .mockResolvedValueOnce({
        login: {
          token: "session-jwt-token",
          tokenType: "Bearer",
          expiresIn: 86400,
          user: {
            id: "12",
            username: "chandra_nalaar",
            email: "chandra@example.com",
            role: "ROLE_USER",
          },
        },
      })
      .mockResolvedValueOnce({
        login: {
          token: "persistent-jwt-token",
          tokenType: "Bearer",
          expiresIn: 2592000,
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

    // Login with Remember me unchecked -> sessionStorage only
    await user.clear(screen.getByLabelText("PASSWORD"));
    await user.type(screen.getByLabelText("PASSWORD"), "Planeswalker1!");
    await user.click(
      screen.getByRole("dialog").querySelector('button[type="submit"]')!
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(screen.getByRole("link", { name: "Collection" })).toBeInTheDocument();
    expect(window.sessionStorage.getItem("reliquary_tower_jwt")).toBe(
      "session-jwt-token"
    );
    expect(window.localStorage.getItem("reliquary_tower_jwt")).toBeNull();

    // Log out, log back in with Remember me checked -> localStorage
    await user.click(screen.getByRole("button", { name: "Log out" }));
    await user.click(screen.getByRole("button", { name: "Log in" }));
    await user.type(screen.getByLabelText("USERNAME OR EMAIL"), "chandra_nalaar");
    await user.type(screen.getByLabelText("PASSWORD"), "Planeswalker1!");
    await user.click(screen.getByRole("checkbox", { name: /remember me/i }));
    await user.click(
      screen.getByRole("dialog").querySelector('button[type="submit"]')!
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(window.localStorage.getItem("reliquary_tower_jwt")).toBe(
      "persistent-jwt-token"
    );
    expect(window.sessionStorage.getItem("reliquary_tower_jwt")).toBeNull();
    expect(mockGraphqlRequest).toHaveBeenLastCalledWith(
      expect.stringContaining("mutation Login"),
      {
        input: {
          usernameOrEmail: "chandra_nalaar",
          password: "Planeswalker1!",
          rememberMe: true,
        },
      },
      expect.anything()
    );
  });
});
