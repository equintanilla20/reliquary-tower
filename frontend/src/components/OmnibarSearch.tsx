"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  formatDeckFormatLabel,
  getDeckFeaturedArt,
  parseColorCodes,
} from "@/lib/deck-helpers";
import {
  OMNIBAR_SEARCH_QUERY,
  type OmnibarSearchResponse,
} from "@/lib/discovery-queries";
import { ApiError, graphqlRequest } from "@/lib/graphql-client";
import { ManaPips } from "@/components/ManaPips";
import { UserAvatar } from "@/components/UserAvatar";

const MIN_QUERY_LENGTH = 2;
const DEBOUNCE_MS = 250;

export function OmnibarSearch() {
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<OmnibarSearchResponse | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const requestSeqRef = useRef(0);

  const trimmedQuery = query.trim();

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (trimmedQuery.length < MIN_QUERY_LENGTH) {
      requestSeqRef.current += 1;
      setResults(null);
      setError(null);
      setIsSearching(false);
      return;
    }

    const seq = ++requestSeqRef.current;
    setIsSearching(true);
    setError(null);

    const timer = window.setTimeout(async () => {
      try {
        const data = await graphqlRequest<OmnibarSearchResponse>(
          OMNIBAR_SEARCH_QUERY,
          {
            query: trimmedQuery,
            cardFilter: { cardName: trimmedQuery },
          },
          { token: null, skipUnauthorizedHandler: true }
        );
        if (requestSeqRef.current === seq) {
          setResults(data);
          setIsOpen(true);
        }
      } catch (err) {
        if (requestSeqRef.current === seq) {
          setResults(null);
          setError(
            err instanceof ApiError
              ? err.message
              : "Search failed. Please try again."
          );
          setIsOpen(true);
        }
      } finally {
        if (requestSeqRef.current === seq) {
          setIsSearching(false);
        }
      }
    }, DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, [trimmedQuery]);

  const totalMatches = results
    ? results.decks.length + results.users.length + results.cards.length
    : 0;

  const showDropdown =
    isOpen && trimmedQuery.length >= MIN_QUERY_LENGTH && (isSearching || results !== null || error !== null);

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative">
        <span
          className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-cyber-cyan/80"
          aria-hidden="true"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20L16.2 16.2" strokeLinecap="round" />
          </svg>
        </span>

        <input
          type="search"
          role="combobox"
          aria-expanded={showDropdown}
          aria-controls="omnibar-results"
          aria-autocomplete="list"
          aria-label="Search decks, users, or cards"
          value={query}
          onFocus={() => {
            if (trimmedQuery.length >= MIN_QUERY_LENGTH) {
              setIsOpen(true);
            }
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (e.target.value.trim().length >= MIN_QUERY_LENGTH) {
              setIsOpen(true);
            } else {
              setIsOpen(false);
            }
          }}
          placeholder="Search decks, users, or cards..."
          className="w-full rounded-xl border border-cyber-indigo bg-surface/90 py-3.5 pr-12 pl-12 text-sm text-ink placeholder:text-ink-muted/65 transition-all focus:border-cyber-cyan focus:bg-elevated focus:outline-none focus:ring-2 focus:ring-cyber-cyan/25"
        />

        <div className="absolute inset-y-0 right-3 flex items-center gap-2">
          {isSearching && (
            <span
              aria-label="Searching"
              className="h-4 w-4 animate-spin rounded-full border-2 border-cyber-indigo border-t-cyber-cyan"
            />
          )}
          {query.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setResults(null);
                setError(null);
                setIsOpen(false);
              }}
              aria-label="Clear search"
              className="cursor-pointer rounded-md p-1 text-ink-muted transition-colors hover:bg-void/60 hover:text-ink"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                aria-hidden="true"
              >
                <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {showDropdown && (
        <div
          id="omnibar-results"
          role="listbox"
          aria-label="Search results"
          className="cyber-panel cyber-glow-cyan absolute right-0 left-0 z-40 mt-2 max-h-[28rem] overflow-y-auto rounded-xl shadow-2xl"
        >
          {error ? (
            <div className="px-4 py-5 text-center text-xs text-cyber-orange">
              {error}
            </div>
          ) : isSearching && !results ? (
            <div className="px-4 py-6 text-center font-mono text-xs text-ink-muted">
              Scanning archive for &ldquo;{trimmedQuery}&rdquo;...
            </div>
          ) : totalMatches === 0 ? (
            <div className="px-4 py-6 text-center text-sm text-ink-muted">
              No matching decks, users, or cards for{" "}
              <span className="font-mono text-ink">&ldquo;{trimmedQuery}&rdquo;</span>.
            </div>
          ) : (
            <div className="divide-y divide-cyber-indigo/60">
              {results && results.decks.length > 0 && (
                <section aria-label="Matching decks" className="p-2">
                  <h3 className="px-2.5 py-1.5 font-mono text-[11px] font-semibold tracking-[0.18em] text-cyber-orange uppercase">
                    Decks ({results.decks.length})
                  </h3>
                  <ul className="space-y-0.5">
                    {results.decks.map((deck) => {
                      const art = getDeckFeaturedArt(deck.cards);
                      return (
                        <li key={deck.deckId}>
                          <Link
                            href={`/decks/${deck.deckId}`}
                            onClick={() => setIsOpen(false)}
                            className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 transition-colors hover:bg-cyber-indigo/40"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <div className="relative h-9 w-12 shrink-0 overflow-hidden rounded border border-cyber-indigo/80 bg-void">
                                {art ? (
                                  <Image
                                    src={art}
                                    alt={deck.deckName}
                                    fill
                                    sizes="48px"
                                    className="object-cover"
                                  />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center font-mono text-[10px] text-ink-muted">
                                    DECK
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-ink">
                                  {deck.deckName}
                                </p>
                                <p className="truncate font-mono text-xs text-ink-muted">
                                  by @{deck.username}
                                </p>
                              </div>
                            </div>
                            <span className="shrink-0 rounded border border-cyber-indigo bg-void/70 px-2 py-0.5 font-mono text-[10px] tracking-wider text-cyber-cyan uppercase">
                              {formatDeckFormatLabel(deck.format)}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}

              {results && results.users.length > 0 && (
                <section aria-label="Matching users" className="p-2">
                  <h3 className="px-2.5 py-1.5 font-mono text-[11px] font-semibold tracking-[0.18em] text-cyber-cyan uppercase">
                    Users ({results.users.length})
                  </h3>
                  <ul className="space-y-0.5">
                    {results.users.map((user) => (
                      <li key={user.id}>
                        <Link
                          href={`/users/${encodeURIComponent(user.username)}`}
                          onClick={() => setIsOpen(false)}
                          className="flex items-center gap-3 rounded-lg px-2.5 py-2 transition-colors hover:bg-cyber-indigo/40"
                        >
                          <UserAvatar
                            username={user.username}
                            avatarCard={user.avatarCard}
                            size="sm"
                            rounded="full"
                            decorative
                          />
                          <div className="min-w-0">
                            <p className="truncate font-mono text-sm text-ink">
                              @{user.username}
                            </p>
                            <p className="text-xs text-ink-muted">
                              View public decks
                            </p>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {results && results.cards.length > 0 && (
                <section aria-label="Matching cards" className="p-2">
                  <h3 className="px-2.5 py-1.5 font-mono text-[11px] font-semibold tracking-[0.18em] text-cyber-blue uppercase">
                    Cards ({results.cards.length})
                  </h3>
                  <ul className="space-y-0.5">
                    {results.cards.map((card) => (
                      <li key={card.cardId}>
                        <Link
                          href={`/cards/${card.cardId}`}
                          onClick={() => setIsOpen(false)}
                          className="flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 transition-colors hover:bg-cyber-indigo/40"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="relative h-10 w-8 shrink-0 overflow-hidden rounded border border-cyber-indigo/80 bg-void">
                              {card.imageUriSmall ? (
                                <Image
                                  src={card.imageUriSmall}
                                  alt={card.cardName}
                                  fill
                                  sizes="32px"
                                  className="object-cover"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center font-mono text-[9px] text-ink-muted">
                                  MTG
                                </div>
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-ink">
                                {card.flavorName ? (
                                  <>
                                    {card.flavorName}{" "}
                                    <span className="font-normal text-ink-muted">
                                      ({card.cardName})
                                    </span>
                                  </>
                                ) : (
                                  card.cardName
                                )}
                              </p>
                              <p className="truncate text-xs text-ink-muted">
                                {card.cardType ?? "Card"}
                                {card.cardSet ? ` · ${card.cardSet.toUpperCase()}` : ""}
                              </p>
                            </div>
                          </div>
                          <div className="shrink-0">
                            <ManaPips colors={parseColorCodes(card.cardColors)} />
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
