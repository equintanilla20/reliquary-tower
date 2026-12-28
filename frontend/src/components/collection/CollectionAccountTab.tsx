"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useAuth } from "@/context/AuthContext";
import type { UpdateUserInput, User } from "@/lib/api-types";
import {
  DELETE_ACCOUNT_MUTATION,
  UPDATE_USER_PROFILE_MUTATION,
} from "@/lib/collection-queries";
import { ApiError, graphqlRequest } from "@/lib/graphql-client";
import {
  checkPasswordRules,
  PASSWORD_COMPLEXITY_ERROR,
  PASSWORD_REUSE_REMINDER,
} from "@/lib/password-rules";

export function CollectionAccountTab() {
  const router = useRouter();
  const { user, refreshUser, logout } = useAuth();

  const [username, setUsername] = useState(user?.username ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (!user) return null;

  const handleUpdateProfile = async (event: FormEvent) => {
    event.preventDefault();
    setErrors([]);
    setStatusMessage(null);

    const input: UpdateUserInput = {};
    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim();

    if (trimmedUsername && trimmedUsername !== user.username) {
      input.username = trimmedUsername;
    }
    if (trimmedEmail && trimmedEmail !== user.email) {
      input.email = trimmedEmail;
    }
    if (password.length > 0) {
      if (!checkPasswordRules(password).isValid) {
        setErrors([PASSWORD_COMPLEXITY_ERROR]);
        return;
      }
      input.password = password;
    }

    if (!input.username && !input.email && !input.password) {
      setStatusMessage("No changes to save.");
      return;
    }

    setSaving(true);
    try {
      await graphqlRequest<{ updateUserProfile: User }>(
        UPDATE_USER_PROFILE_MUTATION,
        { input }
      );
      await refreshUser();
      setPassword("");
      setStatusMessage("Profile updated.");
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.details.length > 0 ? err.details : [err.message]);
      } else {
        setErrors(["Could not update profile."]);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    setErrors([]);
    try {
      await graphqlRequest<{ deleteAccount: boolean }>(DELETE_ACCOUNT_MUTATION);
      logout();
      router.push("/");
    } catch (err) {
      setErrors([
        err instanceof ApiError ? err.message : "Could not delete account.",
      ]);
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-xl space-y-6">
      <form
        onSubmit={handleUpdateProfile}
        className="cyber-panel space-y-4 rounded-xl p-6"
      >
        <div>
          <p className="font-mono text-[11px] tracking-[0.2em] text-cyber-cyan uppercase">
            Profile Credentials
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            Update your public username, email address, or password.
          </p>
        </div>

        {statusMessage && (
          <p className="rounded-lg border border-cyber-cyan/50 bg-cyber-cyan/10 px-3 py-2 text-xs text-cyber-cyan">
            {statusMessage}
          </p>
        )}

        {errors.length > 0 && (
          <div
            role="alert"
            className="rounded-lg border border-cyber-orange/60 bg-cyber-orange/10 px-3 py-2 text-xs text-cyber-orange"
          >
            {errors.map((msg) => (
              <p key={msg}>{msg}</p>
            ))}
          </div>
        )}

        <div>
          <label
            htmlFor="account-username"
            className="mb-1.5 block font-mono text-xs text-ink-muted"
          >
            USERNAME
          </label>
          <input
            id="account-username"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full rounded-lg border border-cyber-indigo bg-void/90 px-3.5 py-2 text-sm text-ink focus:border-cyber-cyan focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="account-email"
            className="mb-1.5 block font-mono text-xs text-ink-muted"
          >
            EMAIL
          </label>
          <input
            id="account-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-cyber-indigo bg-void/90 px-3.5 py-2 text-sm text-ink focus:border-cyber-cyan focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="account-password"
            className="mb-1.5 block font-mono text-xs text-ink-muted"
          >
            NEW PASSWORD (OPTIONAL)
          </label>
          <input
            id="account-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Leave blank to keep current password"
            className="w-full rounded-lg border border-cyber-indigo bg-void/90 px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted/50 focus:border-cyber-cyan focus:outline-none"
          />
          {password.length > 0 && (
            <ul
              aria-label="Password requirements"
              className="mt-2 flex flex-wrap gap-1.5 font-mono text-[10px]"
            >
              {(() => {
                const rules = checkPasswordRules(password);
                return [
                  { label: "8+ chars", met: rules.minLength && rules.maxLength },
                  { label: "Letter", met: rules.hasLetter },
                  { label: "Number", met: rules.hasDigit },
                  { label: "Symbol", met: rules.hasSymbol },
                ].map((item) => (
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
                ));
              })()}
            </ul>
          )}
          <p className="mt-1.5 text-[11px] text-cyber-yellow/85">
            {PASSWORD_REUSE_REMINDER}
          </p>
        </div>

        <div className="pt-1">
          <button
            type="submit"
            disabled={saving}
            className="cyber-glow-orange cursor-pointer rounded-lg bg-cyber-orange px-4 py-2 text-sm font-semibold text-void hover:brightness-110 disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save profile"}
          </button>
        </div>
      </form>

      <section className="cyber-panel rounded-xl border-cyber-orange/40 p-6">
        <p className="font-mono text-[11px] tracking-[0.2em] text-cyber-orange uppercase">
          Danger Zone
        </p>
        <p className="mt-1 text-xs text-ink-muted">
          Permanently delete your account, decks, and inventory. This cannot be
          undone.
        </p>

        <div className="mt-4">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="cursor-pointer rounded-lg border border-cyber-orange/70 px-3.5 py-2 font-mono text-xs text-cyber-orange hover:bg-cyber-orange/15"
            >
              Delete account
            </button>
          ) : (
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteAccount}
                className="cursor-pointer rounded-lg bg-cyber-orange px-3.5 py-2 font-mono text-xs font-semibold text-void hover:brightness-110 disabled:opacity-60"
              >
                {deleting ? "Deleting..." : "Confirm permanent deletion"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="cursor-pointer font-mono text-xs text-ink-muted hover:text-ink"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
