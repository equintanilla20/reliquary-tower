"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useAuth } from "@/context/AuthContext";
import { UserAvatar } from "@/components/UserAvatar";
import type { AvatarCardSummary, UpdateUserInput, User } from "@/lib/api-types";
import {
  DELETE_ACCOUNT_MUTATION,
  SEARCH_AVATAR_CARDS_QUERY,
  UPDATE_USER_PROFILE_MUTATION,
  type AvatarSearchCard,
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

  // Card-art avatar picker state
  const [avatarQuery, setAvatarQuery] = useState("");
  const [avatarResults, setAvatarResults] = useState<AvatarSearchCard[]>([]);
  const [searchingAvatars, setSearchingAvatars] = useState(false);
  const [selectedAvatar, setSelectedAvatar] = useState<AvatarCardSummary | null>(
    null
  );
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [avatarMessage, setAvatarMessage] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const avatarSearchSeqRef = useRef(0);

  const trimmedAvatarQuery = avatarQuery.trim();

  useEffect(() => {
    if (trimmedAvatarQuery.length < 2) {
      avatarSearchSeqRef.current += 1;
      setAvatarResults([]);
      setSearchingAvatars(false);
      return;
    }

    const seq = ++avatarSearchSeqRef.current;
    setSearchingAvatars(true);
    setAvatarError(null);

    const timer = window.setTimeout(async () => {
      try {
        const data = await graphqlRequest<{
          searchAvatarCards: AvatarSearchCard[];
        }>(
          SEARCH_AVATAR_CARDS_QUERY,
          { query: trimmedAvatarQuery },
          { token: null, skipUnauthorizedHandler: true }
        );
        if (avatarSearchSeqRef.current === seq) {
          setAvatarResults(data.searchAvatarCards);
        }
      } catch (err) {
        if (avatarSearchSeqRef.current === seq) {
          setAvatarResults([]);
          setAvatarError(
            err instanceof ApiError
              ? err.message
              : "Could not search avatar cards."
          );
        }
      } finally {
        if (avatarSearchSeqRef.current === seq) {
          setSearchingAvatars(false);
        }
      }
    }, 250);

    return () => window.clearTimeout(timer);
  }, [trimmedAvatarQuery]);

  if (!user) return null;

  const previewAvatar = selectedAvatar ?? user.avatarCard ?? null;
  const hasUnsavedAvatarSelection =
    selectedAvatar !== null &&
    selectedAvatar.cardId !== (user.avatarCard?.cardId ?? null);

  const handleSaveAvatar = async () => {
    if (!selectedAvatar) return;
    setSavingAvatar(true);
    setAvatarError(null);
    setAvatarMessage(null);
    try {
      await graphqlRequest<{ updateUserProfile: User }>(
        UPDATE_USER_PROFILE_MUTATION,
        { input: { avatarCardId: selectedAvatar.cardId } }
      );
      await refreshUser();
      setSelectedAvatar(null);
      setAvatarQuery("");
      setAvatarResults([]);
      setAvatarMessage("Profile picture updated.");
    } catch (err) {
      setAvatarError(
        err instanceof ApiError ? err.message : "Could not update avatar."
      );
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleClearAvatar = async () => {
    setSavingAvatar(true);
    setAvatarError(null);
    setAvatarMessage(null);
    try {
      await graphqlRequest<{ updateUserProfile: User }>(
        UPDATE_USER_PROFILE_MUTATION,
        { input: { clearAvatar: true } }
      );
      await refreshUser();
      setSelectedAvatar(null);
      setAvatarMessage("Profile picture reset to default.");
    } catch (err) {
      setAvatarError(
        err instanceof ApiError ? err.message : "Could not reset avatar."
      );
    } finally {
      setSavingAvatar(false);
    }
  };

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
      <section className="cyber-panel space-y-4 rounded-xl p-6">
        <div>
          <p className="font-mono text-[11px] tracking-[0.2em] text-cyber-cyan uppercase">
            Profile Picture
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            Pick artwork from any Planeswalker or Legendary Creature printing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <UserAvatar
            username={user.username}
            avatarCard={previewAvatar}
            size="lg"
            rounded="xl"
          />
          <div className="min-w-0 flex-1">
            {previewAvatar ? (
              <>
                <p className="truncate text-sm font-medium text-ink">
                  {previewAvatar.flavorName || previewAvatar.cardName}
                </p>
                <p className="truncate font-mono text-xs text-ink-muted">
                  {[
                    previewAvatar.cardSet?.toUpperCase(),
                    previewAvatar.collectorNumber
                      ? `#${previewAvatar.collectorNumber}`
                      : null,
                    previewAvatar.artist ? `Art by ${previewAvatar.artist}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </>
            ) : (
              <p className="text-sm text-ink-muted">
                No card art selected — showing initials.
              </p>
            )}

            <div className="mt-2 flex flex-wrap items-center gap-2">
              {hasUnsavedAvatarSelection && (
                <>
                  <button
                    type="button"
                    disabled={savingAvatar}
                    onClick={handleSaveAvatar}
                    className="cyber-glow-orange cursor-pointer rounded-lg bg-cyber-orange px-3.5 py-1.5 font-mono text-xs font-semibold text-void hover:brightness-110 disabled:opacity-60"
                  >
                    {savingAvatar ? "Saving..." : "Save avatar"}
                  </button>
                  <button
                    type="button"
                    disabled={savingAvatar}
                    onClick={() => setSelectedAvatar(null)}
                    className="cursor-pointer rounded-lg border border-cyber-indigo px-3 py-1.5 font-mono text-xs text-ink-muted hover:text-ink"
                  >
                    Cancel
                  </button>
                </>
              )}
              {user.avatarCard && !hasUnsavedAvatarSelection && (
                <button
                  type="button"
                  disabled={savingAvatar}
                  onClick={handleClearAvatar}
                  className="cursor-pointer rounded-lg border border-cyber-indigo/80 px-3 py-1.5 font-mono text-xs text-ink-muted transition-colors hover:border-cyber-orange/70 hover:text-cyber-orange disabled:opacity-60"
                >
                  {savingAvatar ? "Removing..." : "Remove avatar"}
                </button>
              )}
            </div>
          </div>
        </div>

        {avatarMessage && (
          <p className="rounded-lg border border-cyber-cyan/50 bg-cyber-cyan/10 px-3 py-2 text-xs text-cyber-cyan">
            {avatarMessage}
          </p>
        )}

        {avatarError && (
          <div
            role="alert"
            className="rounded-lg border border-cyber-orange/60 bg-cyber-orange/10 px-3 py-2 text-xs text-cyber-orange"
          >
            {avatarError}
          </div>
        )}

        <div>
          <label
            htmlFor="avatar-card-search"
            className="mb-1.5 block font-mono text-xs text-ink-muted"
          >
            SEARCH PLANESWALKERS &amp; LEGENDARY CREATURES
          </label>
          <input
            id="avatar-card-search"
            type="search"
            value={avatarQuery}
            onChange={(e) => setAvatarQuery(e.target.value)}
            placeholder="e.g. Jace, Atraxa, Giada, Urza..."
            className="w-full rounded-lg border border-cyber-indigo bg-void/90 px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted/50 focus:border-cyber-cyan focus:outline-none"
          />
        </div>

        {trimmedAvatarQuery.length >= 2 && (
          <div>
            {searchingAvatars ? (
              <p className="font-mono text-xs text-ink-muted">
                Searching artwork...
              </p>
            ) : avatarResults.length === 0 ? (
              <p className="text-xs text-ink-muted">
                No Planeswalker or Legendary Creature printings found for &ldquo;
                {trimmedAvatarQuery}&rdquo;.
              </p>
            ) : (
              <div
                role="list"
                aria-label="Matching avatar card printings"
                className="grid max-h-72 grid-cols-2 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-3"
              >
                {avatarResults.map((card) => {
                  const isSelected =
                    (selectedAvatar?.cardId ?? user.avatarCard?.cardId) ===
                    card.cardId;
                  return (
                    <button
                      key={card.cardId}
                      type="button"
                      onClick={() => {
                        setSelectedAvatar(card);
                        setAvatarMessage(null);
                        setAvatarError(null);
                      }}
                      className={`group cursor-pointer overflow-hidden rounded-lg border text-left transition-all ${
                        isSelected
                          ? "border-cyber-cyan bg-cyber-cyan/10 ring-1 ring-cyber-cyan/60"
                          : "border-cyber-indigo/80 bg-void/70 hover:border-cyber-blue"
                      }`}
                    >
                      <div className="relative aspect-[16/10] w-full overflow-hidden bg-void">
                        {card.artCropUri ? (
                          <Image
                            src={card.artCropUri}
                            alt={card.flavorName || card.cardName}
                            fill
                            sizes="160px"
                            className="object-cover transition-transform duration-200 group-hover:scale-105"
                          />
                        ) : null}
                      </div>
                      <div className="p-2">
                        <p className="truncate text-xs font-medium text-ink">
                          {card.flavorName || card.cardName}
                        </p>
                        <p className="truncate font-mono text-[10px] text-ink-muted">
                          {card.cardSet?.toUpperCase() ?? "MTG"}
                          {card.collectorNumber
                            ? ` #${card.collectorNumber}`
                            : ""}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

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
