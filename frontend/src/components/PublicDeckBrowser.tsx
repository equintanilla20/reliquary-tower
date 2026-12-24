"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import type { DeckFormat } from "@/lib/api-types";
import {
  PUBLIC_DECKS_QUERY,
  type BrowserDeck,
} from "@/lib/discovery-queries";
import { ApiError, graphqlRequest } from "@/lib/graphql-client";
import { DeckCardTile } from "@/components/DeckCardTile";

const PAGE_SIZE = 12;

type FormatFilterOption = "ALL" | DeckFormat;

const FORMAT_FILTERS: Array<{ value: FormatFilterOption; label: string }> = [
  { value: "ALL", label: "All Formats" },
  { value: "COMMANDER", label: "Commander" },
  { value: "STANDARD", label: "Standard" },
  { value: "CASUAL", label: "Casual" },
];

export function PublicDeckBrowser() {
  const { isAuthenticated, openAuthModal } = useAuth();
  const [selectedFormat, setSelectedFormat] =
    useState<FormatFilterOption>("ALL");
  const [decks, setDecks] = useState<BrowserDeck[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchDecks = useCallback(
    async (targetPage: number, format: FormatFilterOption, append: boolean) => {
      if (append) {
        setIsLoadingMore(true);
      } else {
        setIsLoading(true);
      }
      setError(null);

      try {
        const data = await graphqlRequest<{ publicDecks: BrowserDeck[] }>(
          PUBLIC_DECKS_QUERY,
          {
            format: format === "ALL" ? null : format,
            page: targetPage,
            size: PAGE_SIZE,
          },
          { token: null, skipUnauthorizedHandler: true }
        );

        const nextBatch = data.publicDecks;
        setDecks((prev) => (append ? [...prev, ...nextBatch] : nextBatch));
        setPage(targetPage);
        setHasMore(nextBatch.length === PAGE_SIZE);
      } catch (err) {
        setError(
          err instanceof ApiError
            ? err.message
            : "Could not load public decks. Check that the backend server is running."
        );
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
      }
    },
    []
  );

  useEffect(() => {
    fetchDecks(0, selectedFormat, false);
  }, [selectedFormat, fetchDecks]);

  return (
    <section aria-label="Public decks" className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-mono text-xs font-semibold tracking-[0.2em] text-cyber-cyan uppercase">
            Recent Public Decks
          </h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Sorted by date created, newest first
          </p>
        </div>

        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filter decks by format"
        >
          {FORMAT_FILTERS.map((option) => {
            const active = selectedFormat === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedFormat(option.value)}
                className={`cursor-pointer rounded-md border px-3 py-1 font-mono text-xs transition-all ${
                  active
                    ? "border-cyber-cyan/70 bg-cyber-cyan/15 text-cyber-cyan"
                    : "border-cyber-indigo/80 bg-surface/70 text-ink-muted hover:border-cyber-blue hover:text-ink"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="cyber-panel flex flex-col items-center justify-between gap-4 rounded-xl border-cyber-orange/60 px-6 py-8 text-center sm:flex-row sm:text-left"
        >
          <div>
            <p className="text-sm font-medium text-cyber-orange">
              Failed to load public decks
            </p>
            <p className="mt-1 text-xs text-ink-muted">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => fetchDecks(0, selectedFormat, false)}
            className="shrink-0 cursor-pointer rounded-lg border border-cyber-cyan/70 bg-cyber-cyan/10 px-4 py-2 font-mono text-xs font-medium text-cyber-cyan transition-colors hover:bg-cyber-cyan/20"
          >
            Retry
          </button>
        </div>
      ) : isLoading ? (
        <div
          className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
          aria-label="Loading public decks"
        >
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="cyber-panel overflow-hidden rounded-xl"
            >
              <div className="aspect-[16/9] animate-pulse bg-surface" />
              <div className="space-y-2.5 p-4">
                <div className="h-4 w-2/3 animate-pulse rounded bg-cyber-indigo/50" />
                <div className="h-3 w-1/3 animate-pulse rounded bg-cyber-indigo/40" />
              </div>
            </div>
          ))}
        </div>
      ) : decks.length === 0 ? (
        <div className="cyber-panel rounded-xl px-6 py-14 text-center">
          <p className="font-mono text-xs tracking-[0.2em] text-cyber-blue uppercase">
            No Decks Found
          </p>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
            {selectedFormat === "ALL"
              ? "No public decks have been shared yet. Create the first brew to kick off the archive."
              : `No public ${selectedFormat.toLowerCase()} decks yet.`}
          </p>
          <div className="mt-5 flex justify-center gap-3">
            {selectedFormat !== "ALL" && (
              <button
                type="button"
                onClick={() => setSelectedFormat("ALL")}
                className="cursor-pointer rounded-lg border border-cyber-indigo bg-surface px-4 py-2 text-xs font-medium text-ink transition-colors hover:border-cyber-cyan hover:text-cyber-cyan"
              >
                Show all formats
              </button>
            )}
            {isAuthenticated ? (
              <Link
                href="/collection"
                className="cyber-glow-orange rounded-lg bg-cyber-orange px-4 py-2 text-xs font-semibold text-void transition-all hover:brightness-110"
              >
                Go to Collection
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal("register")}
                className="cyber-glow-orange cursor-pointer rounded-lg bg-cyber-orange px-4 py-2 text-xs font-semibold text-void transition-all hover:brightness-110"
              >
                Sign up to build a deck
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {decks.map((deck) => (
              <DeckCardTile key={deck.deckId} deck={deck} />
            ))}
          </div>

          {hasMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={isLoadingMore}
                onClick={() => fetchDecks(page + 1, selectedFormat, true)}
                className="cursor-pointer rounded-lg border border-cyber-indigo bg-surface px-5 py-2.5 font-mono text-xs font-medium text-ink transition-all hover:border-cyber-cyan hover:text-cyber-cyan disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isLoadingMore ? "Loading..." : "Load more decks"}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
