"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import type { DeckFormat, PublicUser } from "@/lib/api-types";
import {
  USER_PUBLIC_DECKS_QUERY,
  type UserProfileBundleResponse,
} from "@/lib/collection-queries";
import type { BrowserDeck } from "@/lib/discovery-queries";
import { ApiError, graphqlRequest } from "@/lib/graphql-client";
import { DeckCardTile } from "@/components/DeckCardTile";
import { UserAvatar } from "@/components/UserAvatar";

type FormatFilter = "ALL" | DeckFormat;

interface UserProfileViewProps {
  username: string;
}

export function UserProfileView({ username }: UserProfileViewProps) {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const [profileUser, setProfileUser] = useState<PublicUser | null>(null);
  const [decks, setDecks] = useState<BrowserDeck[]>([]);
  const [selectedFormat, setSelectedFormat] = useState<FormatFilter>("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isOwnProfile = Boolean(
    isAuthenticated && user && user.username === username
  );
  const displayedAvatarCard = isOwnProfile
    ? (user?.avatarCard ?? profileUser?.avatarCard ?? null)
    : (profileUser?.avatarCard ?? null);

  const loadDecks = useCallback(async () => {
    setError(null);
    try {
      const data = await graphqlRequest<UserProfileBundleResponse>(
        USER_PUBLIC_DECKS_QUERY,
        { username },
        { skipUnauthorizedHandler: true, retryAnonymousOn401: true }
      );
      setProfileUser(data.publicUserByUsername ?? null);
      setDecks(data.allDecksForUser);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not load user decks."
      );
    } finally {
      setLoading(false);
    }
  }, [username]);

  useEffect(() => {
    if (authLoading) return;
    setLoading(true);
    loadDecks();
  }, [authLoading, isAuthenticated, loadDecks]);

  const visibleDecks = useMemo(() => {
    const filtered =
      selectedFormat === "ALL"
        ? decks
        : decks.filter((d) => d.format === selectedFormat);

    return [...filtered].sort((a, b) => {
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      if (timeA !== timeB) return timeB - timeA;
      return Number(b.deckId) - Number(a.deckId);
    });
  }, [decks, selectedFormat]);

  return (
    <div className="space-y-6">
      <header className="cyber-panel rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <UserAvatar
              username={username}
              avatarCard={displayedAvatarCard}
              size="md"
              rounded="xl"
            />
            <div>
              <p className="font-mono text-[11px] tracking-[0.2em] text-cyber-cyan uppercase">
                Builder Profile
              </p>
              <h1 className="mt-0.5 font-mono text-2xl font-semibold text-ink">
                @{username}
              </h1>
              <p className="mt-0.5 font-mono text-xs text-ink-muted">
                {decks.length}{" "}
                {isOwnProfile
                  ? decks.length === 1
                    ? "deck"
                    : "decks"
                  : decks.length === 1
                    ? "public deck"
                    : "public decks"}
              </p>
            </div>
          </div>

          {isOwnProfile && (
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <Link
                href="/collection?tab=account"
                className="rounded-lg border border-cyber-indigo/80 bg-surface px-3.5 py-2 font-mono text-xs text-ink transition-colors hover:border-cyber-cyan/70 hover:text-cyber-cyan"
              >
                Manage Profile
              </Link>
              <Link
                href="/collection"
                className="cyber-glow-orange rounded-lg bg-cyber-orange px-4 py-2 text-xs font-semibold text-void hover:brightness-110"
              >
                Manage Collection
              </Link>
            </div>
          )}
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-mono text-xs font-semibold tracking-[0.2em] text-cyber-cyan uppercase">
          {isOwnProfile ? "Your Decks" : "Public Decks"}
        </h2>

        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filter user decks by format"
        >
          {(
            [
              { value: "ALL", label: "All Formats" },
              { value: "COMMANDER", label: "Commander" },
              { value: "STANDARD", label: "Standard" },
              { value: "CASUAL", label: "Casual" },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={selectedFormat === option.value}
              onClick={() => setSelectedFormat(option.value)}
              className={`cursor-pointer rounded-md border px-3 py-1 font-mono text-xs transition-all ${
                selectedFormat === option.value
                  ? "border-cyber-cyan/70 bg-cyber-cyan/15 text-cyber-cyan"
                  : "border-cyber-indigo/80 bg-surface/70 text-ink-muted hover:border-cyber-blue hover:text-ink"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="cyber-panel flex items-center justify-between gap-4 rounded-xl border-cyber-orange/60 px-6 py-6"
        >
          <p className="text-sm text-cyber-orange">{error}</p>
          <button
            type="button"
            onClick={() => loadDecks()}
            className="cursor-pointer rounded-lg border border-cyber-cyan/70 bg-cyber-cyan/10 px-4 py-2 font-mono text-xs text-cyber-cyan"
          >
            Retry
          </button>
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="cyber-panel h-56 animate-pulse rounded-xl"
            />
          ))}
        </div>
      ) : visibleDecks.length === 0 ? (
        <div className="cyber-panel rounded-xl px-6 py-14 text-center">
          <p className="font-mono text-xs tracking-[0.2em] text-cyber-blue uppercase">
            No Public Decks
          </p>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
            {decks.length === 0
              ? `@${username} has not shared any public decks yet.`
              : `No ${selectedFormat.toLowerCase()} decks found for @${username}.`}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visibleDecks.map((deck) => (
            <DeckCardTile key={deck.deckId} deck={deck} />
          ))}
        </div>
      )}
    </div>
  );
}
