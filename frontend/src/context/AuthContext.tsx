"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type {
  AuthPayload,
  LoginInput,
  RegisterUserInput,
  User,
} from "@/lib/api-types";
import {
  LOGIN_MUTATION,
  ME_QUERY,
  REGISTER_USER_MUTATION,
} from "@/lib/auth-queries";
import {
  clearStoredReturnTo,
  clearStoredToken,
  getStoredReturnTo,
  getStoredToken,
  graphqlRequest,
  isSafeRelativePath,
  onUnauthorized,
  setStoredReturnTo,
  setStoredToken,
} from "@/lib/graphql-client";

export type AuthModalMode = "login" | "register";

interface AuthContextValue {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  authModalOpen: boolean;
  authModalMode: AuthModalMode;
  authNotice: string | null;
  openAuthModal: (
    mode?: AuthModalMode,
    notice?: string | null,
    returnTo?: string | null
  ) => void;
  closeAuthModal: () => void;
  setAuthModalMode: (mode: AuthModalMode) => void;
  login: (input: LoginInput) => Promise<User>;
  register: (input: RegisterUserInput) => Promise<User>;
  logout: () => void;
  refreshUser: () => Promise<User | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>("login");
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const openAuthModal = useCallback(
    (
      mode: AuthModalMode = "login",
      notice: string | null = null,
      returnTo?: string | null
    ) => {
      const target =
        returnTo !== undefined
          ? returnTo
          : typeof window !== "undefined"
            ? `${window.location.pathname}${window.location.search}`
            : null;
      if (isSafeRelativePath(target)) {
        setStoredReturnTo(target);
      }
      setAuthModalMode(mode);
      setAuthNotice(notice);
      setAuthModalOpen(true);
    },
    []
  );

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    setAuthNotice(null);
  }, []);

  const logout = useCallback(() => {
    clearStoredToken();
    clearStoredReturnTo();
    setToken(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async (): Promise<User | null> => {
    const stored = getStoredToken();
    if (!stored) {
      setToken(null);
      setUser(null);
      return null;
    }

    try {
      const data = await graphqlRequest<{ me: User }>(ME_QUERY, undefined, {
        token: stored,
      });
      setToken(stored);
      setUser(data.me);
      return data.me;
    } catch {
      clearStoredToken();
      setToken(null);
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function hydrateSession() {
      const stored = getStoredToken();
      if (!stored) {
        if (active) {
          setIsLoading(false);
        }
        return;
      }

      try {
        const data = await graphqlRequest<{ me: User }>(ME_QUERY, undefined, {
          token: stored,
          skipUnauthorizedHandler: true,
        });
        if (active) {
          setToken(stored);
          setUser(data.me);
        }
      } catch {
        clearStoredToken();
        if (active) {
          setToken(null);
          setUser(null);
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    hydrateSession();

    const unsubscribe = onUnauthorized(() => {
      setToken(null);
      setUser(null);
      setAuthModalMode("login");
      setAuthNotice("Your session expired. Please log in to continue.");
      setAuthModalOpen(true);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const restoreReturnDestination = useCallback(() => {
    const target = getStoredReturnTo();
    clearStoredReturnTo();
    if (!target || typeof window === "undefined") {
      return;
    }
    const current = `${window.location.pathname}${window.location.search}`;
    if (target !== current) {
      window.location.assign(target);
    }
  }, []);

  const login = useCallback(
    async (input: LoginInput): Promise<User> => {
      const data = await graphqlRequest<
        { login: AuthPayload },
        { input: LoginInput }
      >(
        LOGIN_MUTATION,
        { input },
        { token: null, skipUnauthorizedHandler: true }
      );
      setStoredToken(data.login.token, Boolean(input.rememberMe));
      setToken(data.login.token);
      setUser(data.login.user);
      setAuthModalOpen(false);
      setAuthNotice(null);
      restoreReturnDestination();
      return data.login.user;
    },
    [restoreReturnDestination]
  );

  const register = useCallback(
    async (input: RegisterUserInput): Promise<User> => {
      const data = await graphqlRequest<
        { registerUser: AuthPayload },
        { input: RegisterUserInput }
      >(
        REGISTER_USER_MUTATION,
        { input },
        { token: null, skipUnauthorizedHandler: true }
      );
      setStoredToken(data.registerUser.token, false);
      setToken(data.registerUser.token);
      setUser(data.registerUser.user);
      setAuthModalOpen(false);
      setAuthNotice(null);
      restoreReturnDestination();
      return data.registerUser.user;
    },
    [restoreReturnDestination]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isLoading,
      isAuthenticated: Boolean(user && token),
      authModalOpen,
      authModalMode,
      authNotice,
      openAuthModal,
      closeAuthModal,
      setAuthModalMode,
      login,
      register,
      logout,
      refreshUser,
    }),
    [
      user,
      token,
      isLoading,
      authModalOpen,
      authModalMode,
      authNotice,
      openAuthModal,
      closeAuthModal,
      login,
      register,
      logout,
      refreshUser,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
