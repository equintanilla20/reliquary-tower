"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useAuth, type AuthModalMode } from "@/context/AuthContext";
import { ApiError } from "@/lib/graphql-client";
import {
  checkPasswordRules,
  PASSWORD_COMPLEXITY_ERROR,
  PASSWORD_REUSE_REMINDER,
} from "@/lib/password-rules";

export function AuthModal() {
  const {
    authModalOpen,
    authModalMode,
    authNotice,
    closeAuthModal,
    setAuthModalMode,
    login,
    register,
  } = useAuth();

  const [usernameOrEmail, setUsernameOrEmail] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const firstInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!authModalOpen) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    firstInputRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeAuthModal();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [authModalOpen, closeAuthModal]);

  useEffect(() => {
    setErrors([]);
  }, [authModalMode, authModalOpen]);

  if (!authModalOpen) {
    return null;
  }

  const switchMode = (nextMode: AuthModalMode) => {
    setAuthModalMode(nextMode);
    setErrors([]);
    setPassword("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrors([]);

    if (authModalMode === "login") {
      const trimmedIdentifier = usernameOrEmail.trim();
      if (!trimmedIdentifier || !password) {
        setErrors(["Enter your username or email and password."]);
        return;
      }

      setSubmitting(true);
      try {
        await login({
          usernameOrEmail: trimmedIdentifier,
          password,
          rememberMe,
        });
        setUsernameOrEmail("");
        setPassword("");
        setRememberMe(false);
      } catch (err) {
        if (err instanceof ApiError) {
          setErrors(err.details.length > 0 ? err.details : [err.message]);
        } else {
          setErrors(["Unable to log in. Please try again."]);
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Registration client-side guard matching docs/API.md constraints
    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim();
    const validationErrors: string[] = [];

    if (trimmedUsername.length < 3 || trimmedUsername.length > 32) {
      validationErrors.push("Username must be between 3 and 32 characters.");
    }
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      validationErrors.push("Please enter a valid email address.");
    }
    if (!checkPasswordRules(password).isValid) {
      validationErrors.push(PASSWORD_COMPLEXITY_ERROR);
    }

    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }

    setSubmitting(true);
    try {
      await register({
        username: trimmedUsername,
        email: trimmedEmail,
        password,
      });
      setUsername("");
      setEmail("");
      setPassword("");
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.details.length > 0 ? err.details : [err.message]);
      } else {
        setErrors(["Unable to create account. Please try again."]);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060711]/80 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          closeAuthModal();
        }
      }}
    >
      <div className="cyber-panel relative w-full max-w-md overflow-hidden rounded-xl shadow-2xl">
        {/* Top neon hairline accent */}
        <div
          className="h-0.5 w-full bg-gradient-to-r from-cyber-cyan via-cyber-blue to-cyber-orange"
          aria-hidden="true"
        />

        <div className="p-6 sm:p-7">
          <div className="mb-6 flex items-start justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] tracking-[0.22em] text-cyber-cyan uppercase">
                Access Terminal
              </p>
              <h2
                id="auth-modal-title"
                className="mt-1 text-xl font-semibold tracking-tight text-ink"
              >
                {authModalMode === "login"
                  ? "Welcome back"
                  : "Create your account"}
              </h2>
            </div>

            <button
              type="button"
              onClick={closeAuthModal}
              aria-label="Close modal"
              className="cursor-pointer rounded-md border border-transparent p-1.5 text-ink-muted transition-colors hover:border-cyber-indigo hover:bg-surface hover:text-ink"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                aria-hidden="true"
              >
                <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
              </svg>
            </button>
          </div>

          {/* Mode Tabs */}
          <div
            className="mb-5 grid grid-cols-2 rounded-lg border border-cyber-indigo/80 bg-void/70 p-1"
            role="tablist"
            aria-label="Authentication mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={authModalMode === "login"}
              onClick={() => switchMode("login")}
              className={`cursor-pointer rounded-md py-1.5 text-sm font-medium transition-all ${
                authModalMode === "login"
                  ? "bg-elevated text-cyber-cyan shadow-sm ring-1 ring-cyber-cyan/40"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              Log in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authModalMode === "register"}
              onClick={() => switchMode("register")}
              className={`cursor-pointer rounded-md py-1.5 text-sm font-medium transition-all ${
                authModalMode === "register"
                  ? "bg-elevated text-cyber-cyan shadow-sm ring-1 ring-cyber-cyan/40"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              Sign up
            </button>
          </div>

          {authNotice && (
            <div className="mb-4 rounded-lg border border-cyber-yellow/50 bg-cyber-yellow/10 px-3.5 py-2.5 text-xs text-cyber-yellow">
              {authNotice}
            </div>
          )}

          {errors.length > 0 && (
            <div
              role="alert"
              className="mb-4 rounded-lg border border-cyber-orange/60 bg-cyber-orange/10 px-3.5 py-2.5 text-xs text-[#ffb089]"
            >
              {errors.length === 1 ? (
                <p>{errors[0]}</p>
              ) : (
                <ul className="list-disc space-y-1 pl-4">
                  {errors.map((message) => (
                    <li key={message}>{message}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {authModalMode === "login" ? (
              <div>
                <label
                  htmlFor="auth-identifier"
                  className="mb-1.5 block font-mono text-xs text-ink-muted"
                >
                  USERNAME OR EMAIL
                </label>
                <input
                  ref={firstInputRef}
                  id="auth-identifier"
                  type="text"
                  autoComplete="username"
                  value={usernameOrEmail}
                  onChange={(e) => setUsernameOrEmail(e.target.value)}
                  placeholder="jace_beleren"
                  className="w-full rounded-lg border border-cyber-indigo bg-void/90 px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/50 focus:border-cyber-cyan focus:outline-none focus:ring-1 focus:ring-cyber-cyan/50"
                />
              </div>
            ) : (
              <>
                <div>
                  <label
                    htmlFor="auth-username"
                    className="mb-1.5 block font-mono text-xs text-ink-muted"
                  >
                    USERNAME
                  </label>
                  <input
                    ref={firstInputRef}
                    id="auth-username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="3-32 characters"
                    className="w-full rounded-lg border border-cyber-indigo bg-void/90 px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/50 focus:border-cyber-cyan focus:outline-none focus:ring-1 focus:ring-cyber-cyan/50"
                  />
                </div>

                <div>
                  <label
                    htmlFor="auth-email"
                    className="mb-1.5 block font-mono text-xs text-ink-muted"
                  >
                    EMAIL
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-lg border border-cyber-indigo bg-void/90 px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/50 focus:border-cyber-cyan focus:outline-none focus:ring-1 focus:ring-cyber-cyan/50"
                  />
                </div>
              </>
            )}

            <div>
              <label
                htmlFor="auth-password"
                className="mb-1.5 block font-mono text-xs text-ink-muted"
              >
                PASSWORD
              </label>
              <input
                id="auth-password"
                type="password"
                autoComplete={
                  authModalMode === "login"
                    ? "current-password"
                    : "new-password"
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  authModalMode === "register"
                    ? "8+ chars, letter, number & symbol"
                    : "••••••••"
                }
                className="w-full rounded-lg border border-cyber-indigo bg-void/90 px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/50 focus:border-cyber-cyan focus:outline-none focus:ring-1 focus:ring-cyber-cyan/50"
              />

              {authModalMode === "register" && (
                <div className="mt-2 space-y-2">
                  {(() => {
                    const rules = checkPasswordRules(password);
                    const items = [
                      { label: "8+ chars", met: rules.minLength && rules.maxLength },
                      { label: "Letter", met: rules.hasLetter },
                      { label: "Number", met: rules.hasDigit },
                      { label: "Symbol", met: rules.hasSymbol },
                    ];
                    return (
                      <ul
                        aria-label="Password requirements"
                        className="flex flex-wrap gap-1.5 font-mono text-[10px]"
                      >
                        {items.map((item) => (
                          <li
                            key={item.label}
                            className={`rounded border px-1.5 py-0.5 transition-colors ${
                              item.met
                                ? "border-cyber-cyan/60 bg-cyber-cyan/15 text-cyber-cyan"
                                : "border-cyber-indigo/70 bg-void/60 text-ink-muted"
                            }`}
                          >
                            {item.met ? "✓ " : "· "}
                            {item.label}
                          </li>
                        ))}
                      </ul>
                    );
                  })()}
                  <p className="text-[11px] text-cyber-yellow/85">
                    {PASSWORD_REUSE_REMINDER}
                  </p>
                </div>
              )}
            </div>

            {authModalMode === "login" && (
              <label className="flex cursor-pointer items-center gap-2.5 text-xs text-ink-muted select-none hover:text-ink">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 cursor-pointer rounded border-cyber-indigo bg-void accent-cyber-cyan"
                />
                <span>Remember me (stay signed in for 30 days)</span>
              </label>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="cyber-glow-orange mt-2 w-full cursor-pointer rounded-lg bg-cyber-orange px-4 py-2.5 text-sm font-semibold text-void transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting
                ? authModalMode === "login"
                  ? "Signing in..."
                  : "Creating account..."
                : authModalMode === "login"
                  ? "Log in"
                  : "Create account"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
