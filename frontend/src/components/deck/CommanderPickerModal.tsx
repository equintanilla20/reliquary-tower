"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { DeckCard } from "@/lib/api-types";
import { parseColorCodes } from "@/lib/deck-helpers";
import {
  COMMANDER_SEARCH_QUERY,
  type QuickSearchCard,
} from "@/lib/deck-queries";
import { ApiError, graphqlRequest } from "@/lib/graphql-client";
import { ManaPips } from "@/components/ManaPips";

interface CommanderPickerModalProps {
  open: boolean;
  /** When non-null, selecting a new commander swaps out this existing commander. */
  replacingCommander: DeckCard | null;
  onClose: () => void;
  onSelectCommander: (cardId: string, replacing: DeckCard | null) => Promise<void>;
  onRemoveCommander?: (entry: DeckCard) => Promise<void>;
}

export function CommanderPickerModal({
  open,
  replacingCommander,
  onClose,
  onSelectCommander,
  onRemoveCommander,
}: CommanderPickerModalProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<QuickSearchCard[]>([]);
  const [searching, setSearching] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const seqRef = useRef(0);

  const trimmed = query.trim();

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setResults([]);
    setError(null);
    setSavingId(null);
    setRemoving(false);
    inputRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || trimmed.length < 2) {
      seqRef.current += 1;
      setResults([]);
      setSearching(false);
      return;
    }

    const seq = ++seqRef.current;
    setSearching(true);
    setError(null);

    const timer = window.setTimeout(async () => {
      try {
        const data = await graphqlRequest<{ searchCards: QuickSearchCard[] }>(
          COMMANDER_SEARCH_QUERY,
          {
            filter: {
              cardName: trimmed,
              cardType: "Legendary",
              format: "commander",
              status: "legal",
            },
          },
          { token: null, skipUnauthorizedHandler: true }
        );
        if (seqRef.current === seq) {
          setResults(data.searchCards);
        }
      } catch (err) {
        if (seqRef.current === seq) {
          setResults([]);
          setError(
            err instanceof ApiError ? err.message : "Commander search failed."
          );
        }
      } finally {
        if (seqRef.current === seq) {
          setSearching(false);
        }
      }
    }, 220);

    return () => window.clearTimeout(timer);
  }, [open, trimmed]);

  if (!open) return null;

  const handleChoose = async (card: QuickSearchCard) => {
    setSavingId(card.cardId);
    setError(null);
    try {
      await onSelectCommander(card.cardId, replacingCommander);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not update commander."
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleRemove = async () => {
    if (!replacingCommander || !onRemoveCommander) return;
    setRemoving(true);
    setError(null);
    try {
      await onRemoveCommander(replacingCommander);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not remove commander."
      );
      setRemoving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060711]/80 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={replacingCommander ? "Change commander" : "Add commander"}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cyber-panel flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-xl shadow-2xl">
        <div
          className="h-0.5 w-full bg-gradient-to-r from-cyber-orange via-cyber-yellow to-cyber-cyan"
          aria-hidden="true"
        />

        <div className="flex items-start justify-between gap-4 border-b border-cyber-indigo/70 px-5 py-4">
          <div>
            <p className="font-mono text-[11px] tracking-[0.2em] text-cyber-orange uppercase">
              Command Zone
            </p>
            <h2 className="mt-0.5 text-lg font-semibold text-ink">
              {replacingCommander
                ? `Change Commander (${replacingCommander.card.cardName})`
                : "Add Commander"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md border border-cyber-indigo/70 px-2.5 py-1 font-mono text-xs text-ink-muted hover:text-ink"
          >
            Close
          </button>
        </div>

        <div className="space-y-3 p-5">
          <div className="relative">
            <input
              ref={inputRef}
              type="search"
              aria-label="Search for a commander"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search legendary commander (e.g. Atraxa, Giada)..."
              className="w-full rounded-lg border border-cyber-indigo bg-void/90 px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/55 focus:border-cyber-cyan focus:outline-none focus:ring-1 focus:ring-cyber-cyan/50"
            />
            {searching && (
              <span className="absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 animate-spin rounded-full border-2 border-cyber-indigo border-t-cyber-cyan" />
            )}
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-cyber-orange/60 bg-cyber-orange/10 px-3 py-2 text-xs text-cyber-orange"
            >
              {error}
            </p>
          )}

          <div className="max-h-72 overflow-y-auto">
            {trimmed.length < 2 ? (
              <p className="py-6 text-center text-xs text-ink-muted">
                Type at least 2 characters to search commander-legal legendary
                cards.
              </p>
            ) : results.length === 0 && !searching ? (
              <p className="py-6 text-center text-xs text-ink-muted">
                No commander-legal legendary cards matching &ldquo;{trimmed}&rdquo;.
              </p>
            ) : (
              <ul className="space-y-1">
                {results.map((card) => (
                  <li key={card.cardId}>
                    <button
                      type="button"
                      disabled={savingId !== null || removing}
                      onClick={() => handleChoose(card)}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-transparent px-2.5 py-2 text-left transition-colors hover:border-cyber-orange/50 hover:bg-cyber-indigo/35 disabled:opacity-50"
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
                          ) : null}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-ink">
                            {card.cardName}
                          </p>
                          <p className="truncate text-xs text-ink-muted">
                            {card.cardType ?? "Legendary"}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <ManaPips
                          colors={parseColorCodes(
                            card.cardColorIdentity ?? card.cardColors
                          )}
                        />
                        <span className="rounded border border-cyber-orange/60 bg-cyber-orange/15 px-2 py-0.5 font-mono text-[10px] text-cyber-orange">
                          {savingId === card.cardId ? "Saving..." : "Select"}
                        </span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {replacingCommander && onRemoveCommander && (
            <div className="flex justify-end border-t border-cyber-indigo/60 pt-3">
              <button
                type="button"
                disabled={removing || savingId !== null}
                onClick={handleRemove}
                className="cursor-pointer font-mono text-xs text-ink-muted transition-colors hover:text-cyber-orange disabled:opacity-50"
              >
                {removing ? "Removing..." : "Remove current commander"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
