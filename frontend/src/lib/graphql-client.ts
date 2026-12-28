import { ClientError, GraphQLClient } from "graphql-request";
import type { ErrorClassification } from "./api-types";

export const GRAPHQL_ENDPOINT =
  process.env.NEXT_PUBLIC_GRAPHQL_URL ?? "http://localhost:8080/graphql";

export const AUTH_TOKEN_STORAGE_KEY = "reliquary_tower_jwt";
export const AUTH_RETURN_TO_STORAGE_KEY = "reliquary_tower_return_to";

type UnauthorizedListener = () => void;

const unauthorizedListeners = new Set<UnauthorizedListener>();

export function onUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

function notifyUnauthorized(): void {
  clearStoredToken();
  for (const listener of unauthorizedListeners) {
    listener();
  }
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    return (
      window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY) ??
      window.sessionStorage.getItem(AUTH_TOKEN_STORAGE_KEY)
    );
  } catch {
    return null;
  }
}

export function setStoredToken(token: string, persist: boolean = true): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    if (persist) {
      window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
      window.sessionStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
      window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function clearStoredToken(): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    window.sessionStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function isSafeRelativePath(path: string | null | undefined): path is string {
  return Boolean(path && path.startsWith("/") && !path.startsWith("//"));
}

export function getStoredReturnTo(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const value = window.sessionStorage.getItem(AUTH_RETURN_TO_STORAGE_KEY);
    return isSafeRelativePath(value) ? value : null;
  } catch {
    return null;
  }
}

export function setStoredReturnTo(path: string): void {
  if (typeof window === "undefined" || !isSafeRelativePath(path)) {
    return;
  }
  try {
    window.sessionStorage.setItem(AUTH_RETURN_TO_STORAGE_KEY, path);
  } catch {
    // Ignore storage errors
  }
}

export function clearStoredReturnTo(): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.sessionStorage.removeItem(AUTH_RETURN_TO_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export class ApiError extends Error {
  readonly classification: ErrorClassification | null;
  readonly httpStatus: number | null;
  readonly details: string[];

  constructor(
    message: string,
    classification: ErrorClassification | null = null,
    httpStatus: number | null = null,
    details: string[] = []
  ) {
    super(message);
    this.name = "ApiError";
    this.classification = classification;
    this.httpStatus = httpStatus;
    this.details = details;
  }
}

/**
 * Splits joined Bean Validation messages (e.g.
 * "registerUser.input.password: Password must be between 8 and 128 characters; ...")
 * into clean user-facing bullet strings.
 */
export function parseValidationMessages(rawMessage: string): string[] {
  return rawMessage
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const colonIndex = part.indexOf(": ");
      if (colonIndex > 0 && /^[a-zA-Z0-9_.]+$/.test(part.slice(0, colonIndex))) {
        return part.slice(colonIndex + 2).trim();
      }
      return part;
    });
}

export function getGraphQLErrorClassification(
  error: unknown
): ErrorClassification | null {
  if (error instanceof ApiError) {
    return error.classification;
  }
  if (error instanceof ClientError) {
    const classification = error.response.errors?.[0]?.extensions
      ?.classification as ErrorClassification | undefined;
    return classification ?? null;
  }
  return null;
}

export function createGraphQLClient(token?: string | null): GraphQLClient {
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return new GraphQLClient(GRAPHQL_ENDPOINT, { headers });
}

export interface GraphQLRequestOptions {
  /** Override stored JWT; pass `null` to explicitly omit Authorization header. */
  token?: string | null;
  /** Skip clearing stored token / triggering session-expired flow on UNAUTHORIZED (e.g. login). */
  skipUnauthorizedHandler?: boolean;
  /** For optional-auth queries: if a stale JWT causes HTTP 401, clear it and retry anonymously. */
  retryAnonymousOn401?: boolean;
}

export async function graphqlRequest<
  TData,
  TVariables extends Record<string, unknown> = Record<string, unknown>,
>(
  document: string,
  variables?: TVariables,
  options: GraphQLRequestOptions = {}
): Promise<TData> {
  const token =
    options.token !== undefined ? options.token : getStoredToken();
  const client = createGraphQLClient(token);

  try {
    if (variables) {
      return await client.request<TData>(document, variables);
    }
    return await client.request<TData>(document);
  } catch (error) {
    if (error instanceof ClientError) {
      const status = error.response.status ?? null;
      const firstError = error.response.errors?.[0];
      const classification =
        (firstError?.extensions?.classification as
          | ErrorClassification
          | undefined) ?? null;

      // Per docs/API.md: HTTP 401 indicates an expired/malformed Bearer token
      // rejected by Spring Security before GraphQL executes.
      if (status === 401) {
        if (token && options.retryAnonymousOn401) {
          clearStoredToken();
          return graphqlRequest<TData, TVariables>(document, variables, {
            ...options,
            token: null,
            retryAnonymousOn401: false,
          });
        }
        if (!options.skipUnauthorizedHandler) {
          notifyUnauthorized();
        }
        throw new ApiError(
          "Your session has expired. Please log in again.",
          "UNAUTHORIZED",
          401
        );
      }

      if (classification === "UNAUTHORIZED" && !options.skipUnauthorizedHandler) {
        notifyUnauthorized();
      }

      const rawMessage =
        firstError?.message ?? "An unexpected error occurred. Please try again.";
      const details =
        classification === "BAD_REQUEST"
          ? parseValidationMessages(rawMessage)
          : [];

      throw new ApiError(
        details.length > 0 ? details[0] : rawMessage,
        classification,
        status,
        details
      );
    }

    if (error instanceof Error) {
      throw new ApiError(
        "Unable to reach the Reliquary Tower server. Check that the backend is running.",
        "INTERNAL_ERROR",
        null
      );
    }

    throw new ApiError("An unexpected error occurred.", "INTERNAL_ERROR", null);
  }
}
