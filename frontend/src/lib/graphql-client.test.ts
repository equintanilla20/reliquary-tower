import { ClientError, GraphQLClient } from "graphql-request";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  AUTH_TOKEN_STORAGE_KEY,
  clearStoredToken,
  getGraphQLErrorClassification,
  getStoredToken,
  graphqlRequest,
  onUnauthorized,
  parseValidationMessages,
  setStoredToken,
} from "./graphql-client";

describe("graphql-client helpers", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it("parses Bean Validation messages by stripping method prefixes", () => {
    const parsed = parseValidationMessages(
      "registerUser.input.username: Username must be between 3 and 32 characters; registerUser.input.password: Password must be between 8 and 128 characters"
    );

    expect(parsed).toEqual([
      "Username must be between 3 and 32 characters",
      "Password must be between 8 and 128 characters",
    ]);
  });

  it("preserves plain messages without method prefixes", () => {
    expect(parseValidationMessages("Username already taken")).toEqual([
      "Username already taken",
    ]);
  });

  it("reads, writes, and clears stored JWT tokens", () => {
    expect(getStoredToken()).toBeNull();
    setStoredToken("jwt-abc");
    expect(getStoredToken()).toBe("jwt-abc");
    expect(window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY)).toBe("jwt-abc");

    clearStoredToken();
    expect(getStoredToken()).toBeNull();
  });

  it("extracts error classifications from ApiError instances", () => {
    const err = new ApiError("Not found", "NOT_FOUND", 200);
    expect(getGraphQLErrorClassification(err)).toBe("NOT_FOUND");
    expect(getGraphQLErrorClassification(new Error("boom"))).toBeNull();
  });

  it("clears token and notifies listeners on HTTP 401", async () => {
    setStoredToken("expired-jwt");
    const listener = vi.fn();
    const unsubscribe = onUnauthorized(listener);

    const clientError = new ClientError(
      { status: 401, headers: new Headers() },
      { query: "query { me { id } }" }
    );
    vi.spyOn(GraphQLClient.prototype, "request").mockRejectedValueOnce(
      clientError
    );

    await expect(graphqlRequest("query { me { id } }")).rejects.toMatchObject({
      name: "ApiError",
      classification: "UNAUTHORIZED",
      httpStatus: 401,
    });

    expect(getStoredToken()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it("does not trigger unauthorized handler when skipUnauthorizedHandler is true", async () => {
    setStoredToken("existing-jwt");
    const listener = vi.fn();
    const unsubscribe = onUnauthorized(listener);

    const clientError = new ClientError(
      {
        status: 200,
        headers: new Headers(),
        errors: [
          {
            message: "Invalid username or password",
            extensions: { classification: "UNAUTHORIZED" },
          },
        ],
      },
      { query: "mutation { login { token } }" }
    );
    vi.spyOn(GraphQLClient.prototype, "request").mockRejectedValueOnce(
      clientError
    );

    await expect(
      graphqlRequest(
        "mutation { login { token } }",
        undefined,
        { token: null, skipUnauthorizedHandler: true }
      )
    ).rejects.toMatchObject({
      message: "Invalid username or password",
      classification: "UNAUTHORIZED",
    });

    expect(getStoredToken()).toBe("existing-jwt");
    expect(listener).not.toHaveBeenCalled();
    unsubscribe();
  });

  it("clears stale JWT and retries anonymously when retryAnonymousOn401 is enabled", async () => {
    setStoredToken("stale-jwt");
    const clientError = new ClientError(
      { status: 401, headers: new Headers() },
      { query: "query { deckById(deckId: 1) { deckId } }" }
    );
    const requestSpy = vi
      .spyOn(GraphQLClient.prototype, "request")
      .mockRejectedValueOnce(clientError)
      .mockResolvedValueOnce({ deckById: { deckId: "1" } });

    const data = await graphqlRequest<{ deckById: { deckId: string } }>(
      "query { deckById(deckId: 1) { deckId } }",
      undefined,
      { skipUnauthorizedHandler: true, retryAnonymousOn401: true }
    );

    expect(data).toEqual({ deckById: { deckId: "1" } });
    expect(getStoredToken()).toBeNull();
    expect(requestSpy).toHaveBeenCalledTimes(2);
  });

  it("populates details array for BAD_REQUEST validation failures", async () => {
    const clientError = new ClientError(
      {
        status: 200,
        headers: new Headers(),
        errors: [
          {
            message:
              "registerUser.input.email: Email must be valid; registerUser.input.password: Password too short",
            extensions: { classification: "BAD_REQUEST" },
          },
        ],
      },
      { query: "mutation { registerUser { token } }" }
    );
    vi.spyOn(GraphQLClient.prototype, "request").mockRejectedValueOnce(
      clientError
    );

    try {
      await graphqlRequest("mutation { registerUser { token } }");
      expect.fail("Expected graphqlRequest to throw");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      const apiErr = error as ApiError;
      expect(apiErr.classification).toBe("BAD_REQUEST");
      expect(apiErr.details).toEqual([
        "Email must be valid",
        "Password too short",
      ]);
    }
  });
});
