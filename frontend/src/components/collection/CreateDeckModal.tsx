"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { DeckFormat, DeckVisibility } from "@/lib/api-types";
import { parseColorCodes } from "@/lib/deck-helpers";
import {
  COMMANDER_SEARCH_QUERY,
  type QuickSearchCard,
} from "@/lib/deck-queries";
import { ApiError, graphqlRequest } from "@/lib/graphql-client";
import { ManaPips } from "@/components/ManaPips";

interface CreateDeckModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (input: {
    deckName: string;
    format: DeckFormat;
    visibility: DeckVisibility;
    commanderCardId?: string;
  }) => Promise<void>;
}

export function CreateDeckModal({
  open,
  onClose,
  onCreate,
}: CreateDeckModalProps) {
  const [deckName, setDeckName] = useState("");
  const [format, setFormat] = useState<DeckFormat>("COMMANDER");
  const [visibility, setVisibility] = useState<DeckVisibility>("PUBLIC");
  const [commanderQuery, setCommanderQuery] = useState("");
  const [commanderResults, setCommanderResults] = useState<QuickSearchCard[]>(
    []
  );
  const [searchingCommander, setSearchingCommander] = useState(false);
  const [selectedCommander, setSelectedCommander] =
    useState<QuickSearchCard | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const seqRef = useRef(0);

  const trimmedCommanderQuery = commanderQuery.trim();

  useEffect(() => {
    if (!open) return;
    setDeckName("");
    setFormat("COMMANDER");
    setVisibility("PUBLIC");
    setCommanderQuery("");
    setCommanderResults([]);
    setSelectedCommander(null);
    setSubmitting(false);
    setError(null);
    inputRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (format !== "COMMANDER") {
      setSelectedCommander(null);
      setCommanderQuery("");
      setCommanderResults([]);
      return;
    }
    if (selectedCommander || trimmedCommanderQuery.length < 2) {
      seqRef.current += 1;
      setCommanderResults([]);
      setSearchingCommander(false);
      return;
    }

    const seq = ++seqRef.current;
    setSearchingCommander(true);

    const timer = window.setTimeout(async () => {
      try {
        const data = await graphqlRequest<{ searchCards: QuickSearchCard[] }>(
          COMMANDER_SEARCH_QUERY,
          {
            filter: {
              cardName: trimmedCommanderQuery,
              cardType: "Legendary",
              format: "commander",
              status: "legal",
            },
          },
          { token: null, skipUnauthorizedHandler: true }
        );
        if (seqRef.current === seq) {
          setCommanderResults(data.searchCards);
        }
      } catch {
        if (seqRef.current === seq) {
          setCommanderResults([]);
        }
      } finally {
        if (seqRef.current === seq) {
          setSearchingCommander(false);
        }
      }
    }, 220);

    return () => window.clearTimeout(timer);
  }, [format, selectedCommander, trimmedCommanderQuery]);

  if (!open) return null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = deckName.trim();
    if (!trimmed) {
      setError("Enter a name for your deck.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onCreate({
        deckName: trimmed,
        format,
        visibility,
        commanderCardId:
          format === "COMMANDER" && selectedCommander
            ? selectedCommander.cardId
            : undefined,
      });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not create deck."
      );
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060711]/80 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-deck-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cyber-panel max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl shadow-2xl">
        <div
          className="h-0.5 w-full bg-gradient-to-r from-cyber-orange via-cyber-cyan to-cyber-blue"
          aria-hidden="true"
        />

        <div className="p-6">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] tracking-[0.2em] text-cyber-cyan uppercase">
                New Build
              </p>
              <h2
                id="create-deck-title"
                className="mt-1 text-xl font-semibold text-ink"
              >
                Create a deck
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

          {error && (
            <p
              role="alert"
              className="mb-4 rounded-lg border border-cyber-orange/60 bg-cyber-orange/10 px-3 py-2 text-xs text-cyber-orange"
            >
              {error}
            </p>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="new-deck-name"
                className="mb-1.5 block font-mono text-xs text-ink-muted"
              >
                DECK NAME
              </label>
              <input
                ref={inputRef}
                id="new-deck-name"
                type="text"
                maxLength={100}
                value={deckName}
                onChange={(e) => setDeckName(e.target.value)}
                placeholder="e.g. Atraxa Superfriends"
                className="w-full rounded-lg border border-cyber-indigo bg-void/90 px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/50 focus:border-cyber-cyan focus:outline-none focus:ring-1 focus:ring-cyber-cyan/50"
              />
            </div>

            <div>
              <label
                htmlFor="new-deck-format"
                className="mb-1.5 block font-mono text-xs text-ink-muted"
              >
                FORMAT
              </label>
              <select
                id="new-deck-format"
                value={format}
                onChange={(e) => setFormat(e.target.value as DeckFormat)}
                className="w-full cursor-pointer rounded-lg border border-cyber-indigo bg-void/90 px-3 py-2.5 text-sm text-ink focus:border-cyber-cyan focus:outline-none"
              >
                <option value="COMMANDER" className="bg-surface">
                  Commander
                </option>
                <option value="STANDARD" className="bg-surface">
                  Standard
                </option>
                <option value="CASUAL" className="bg-surface">
                  Casual
                </option>
              </select>
            </div>

            {/* Optional Commander Selector (Commander format only) */}
            {format === "COMMANDER" && (
              <div>
                <label
                  htmlFor="new-deck-commander"
                  className="mb-1.5 block font-mono text-xs text-ink-muted"
                >
                  COMMANDER (OPTIONAL)
                </label>

                {selectedCommander ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-cyber-orange/70 bg-cyber-orange/10 px-3 py-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="truncate text-sm font-medium text-ink">
                        {selectedCommander.cardName}
                      </span>
                      <ManaPips
                        colors={parseColorCodes(
                          selectedCommander.cardColorIdentity ??
                            selectedCommander.cardColors
                        )}
                      />
                    </div>
                    <button
                      type="button"
                      aria-label="Clear selected commander"
                      onClick={() => {
                        setSelectedCommander(null);
                        setCommanderQuery("");
                      }}
                      className="cursor-pointer rounded px-1.5 py-0.5 font-mono text-xs text-cyber-orange hover:bg-cyber-orange/20"
                    >
                      &times;
                    </button>
                  </div>
                ) : (
                  <div className="relative">
                    <input
                      id="new-deck-commander"
                      type="search"
                      value={commanderQuery}
                      onChange={(e) => setCommanderQuery(e.target.value)}
                      placeholder="Search legendary commander or leave blank..."
                      className="w-full rounded-lg border border-cyber-indigo bg-void/90 px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/50 focus:border-cyber-cyan focus:outline-none focus:ring-1 focus:ring-cyber-cyan/50"
                    />
                    {searchingCommander && (
                      <span className="absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 animate-spin rounded-full border-2 border-cyber-indigo border-t-cyber-cyan" />
                    )}

                    {trimmedCommanderQuery.length >= 2 &&
                      (commanderResults.length > 0 || !searchingCommander) && (
                        <div className="cyber-panel mt-1.5 max-h-48 overflow-y-auto rounded-lg p-1">
                          {commanderResults.length === 0 ? (
                            <p className="px-2.5 py-2 text-xs text-ink-muted">
                              No matching commander-legal legendary cards.
                            </p>
                          ) : (
                            <ul className="space-y-0.5">
                              {commanderResults.map((card) => (
                                <li key={card.cardId}>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedCommander(card);
                                      setCommanderQuery("");
                                      setCommanderResults([]);
                                    }}
                                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-cyber-indigo/40"
                                  >
                                    <div className="flex min-w-0 items-center gap-2">
                                      <div className="relative h-8 w-6 shrink-0 overflow-hidden rounded border border-cyber-indigo/80 bg-void">
                                        {card.imageUriSmall ? (
                                          <Image
                                            src={card.imageUriSmall}
                                            alt={card.cardName}
                                            fill
                                            sizes="24px"
                                            className="object-cover"
                                          />
                                        ) : null}
                                      </div>
                                      <div className="min-w-0">
                                        <p className="truncate text-xs font-medium text-ink">
                                          {card.cardName}
                                        </p>
                                        <p className="truncate text-[11px] text-ink-muted">
                                          {card.cardType ?? "Legendary"}
                                        </p>
                                      </div>
                                    </div>
                                    <ManaPips
                                      colors={parseColorCodes(
                                        card.cardColorIdentity ?? card.cardColors
                                      )}
                                    />
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}
                  </div>
                )}
              </div>
            )}

            <div>
              <span className="mb-1.5 block font-mono text-xs text-ink-muted">
                VISIBILITY
              </span>
              <div className="grid grid-cols-2 rounded-lg border border-cyber-indigo bg-void/90 p-1">
                {(["PUBLIC", "PRIVATE"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={visibility === option}
                    onClick={() => setVisibility(option)}
                    className={`cursor-pointer rounded py-1.5 font-mono text-xs transition-all ${
                      visibility === option
                        ? option === "PUBLIC"
                          ? "bg-cyber-cyan/20 text-cyber-cyan"
                          : "bg-cyber-yellow/20 text-cyber-yellow"
                        : "text-ink-muted hover:text-ink"
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] text-ink-muted">
                {visibility === "PUBLIC"
                  ? "Anyone can browse and inspect this deck."
                  : "Only you can see this deck."}
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="cyber-glow-orange mt-2 w-full cursor-pointer rounded-lg bg-cyber-orange px-4 py-2.5 text-sm font-semibold text-void transition-all hover:brightness-110 disabled:opacity-60"
            >
              {submitting ? "Creating..." : "Create deck"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
