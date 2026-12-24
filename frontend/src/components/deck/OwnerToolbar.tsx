"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { DeckZone } from "@/lib/api-types";
import {
  QUICK_CARD_SEARCH_QUERY,
  type QuickSearchCard,
} from "@/lib/deck-queries";
import { ApiError, graphqlRequest } from "@/lib/graphql-client";

interface OwnerToolbarProps {
  onAddCard: (cardId: string, quantity: number, zone: DeckZone) => Promise<void>;
}

const ZONE_CHOICES: Array<{ value: DeckZone; label: string }> = [
  { value: "MAINBOARD", label: "Mainboard" },
  { value: "COMMANDER", label: "Commander" },
  { value: "SIDEBOARD", label: "Sideboard" },
  { value: "MAYBEBOARD", label: "Maybeboard" },
];

export function OwnerToolbar({ onAddCard }: OwnerToolbarProps) {
  const [query, setQuery] = useState("");
  const [zone, setZone] = useState<DeckZone>("MAINBOARD");
  const [quantity, setQuantity] = useState(1);
  const [results, setResults] = useState<QuickSearchCard[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [addingCardId, setAddingCardId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const seqRef = useRef(0);

  const trimmed = query.trim();

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  useEffect(() => {
    if (trimmed.length < 2) {
      seqRef.current += 1;
      setResults([]);
      setIsSearching(false);
      setError(null);
      return;
    }

    const seq = ++seqRef.current;
    setIsSearching(true);
    setError(null);

    const timer = window.setTimeout(async () => {
      try {
        const data = await graphqlRequest<{ searchCards: QuickSearchCard[] }>(
          QUICK_CARD_SEARCH_QUERY,
          { filter: { cardName: trimmed } },
          { token: null, skipUnauthorizedHandler: true }
        );
        if (seqRef.current === seq) {
          setResults(data.searchCards);
          setIsOpen(true);
        }
      } catch (err) {
        if (seqRef.current === seq) {
          setError(
            err instanceof ApiError ? err.message : "Card search failed."
          );
          setResults([]);
          setIsOpen(true);
        }
      } finally {
        if (seqRef.current === seq) {
          setIsSearching(false);
        }
      }
    }, 250);

    return () => window.clearTimeout(timer);
  }, [trimmed]);

  const handleSelectCard = async (card: QuickSearchCard) => {
    const submittedQuery = query;
    setAddingCardId(card.cardId);
    setError(null);
    try {
      await onAddCard(card.cardId, quantity, zone);
      setQuery((current) => (current === submittedQuery ? "" : current));
      setResults((current) => (query === submittedQuery ? [] : current));
      setIsOpen(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not add card.");
    } finally {
      setAddingCardId(null);
    }
  };

  return (
    <div
      ref={containerRef}
      className="cyber-panel relative rounded-xl p-3.5 sm:p-4"
    >
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <input
            type="search"
            aria-label="Add card to deck"
            value={query}
            onFocus={() => {
              if (trimmed.length >= 2) setIsOpen(true);
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setIsOpen(e.target.value.trim().length >= 2);
            }}
            placeholder="Quick add card by name..."
            className="w-full rounded-lg border border-cyber-indigo bg-void/85 px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted/60 focus:border-cyber-cyan focus:outline-none focus:ring-1 focus:ring-cyber-cyan/40"
          />
          {isSearching && (
            <span className="absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 animate-spin rounded-full border-2 border-cyber-indigo border-t-cyber-cyan" />
          )}
        </div>

        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 font-mono text-xs text-ink-muted">
            <span>Qty</span>
            <input
              type="number"
              min={1}
              max={99}
              aria-label="Quantity to add"
              value={quantity}
              onChange={(e) =>
                setQuantity(Math.max(1, Math.min(99, Number(e.target.value) || 1)))
              }
              className="w-16 rounded-lg border border-cyber-indigo bg-void/85 px-2 py-2 text-center font-mono text-xs text-ink focus:border-cyber-cyan focus:outline-none"
            />
          </label>

          <select
            aria-label="Target zone"
            value={zone}
            onChange={(e) => setZone(e.target.value as DeckZone)}
            className="cursor-pointer rounded-lg border border-cyber-indigo bg-void/85 px-3 py-2 font-mono text-xs text-ink focus:border-cyber-cyan focus:outline-none"
          >
            {ZONE_CHOICES.map((opt) => (
              <option key={opt.value} value={opt.value} className="bg-surface">
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {isOpen && trimmed.length >= 2 && (
        <div className="cyber-panel cyber-glow-cyan absolute right-0 left-0 z-30 mt-2 max-h-72 overflow-y-auto rounded-xl p-1.5 shadow-2xl">
          {error ? (
            <p className="px-3 py-3 text-xs text-cyber-orange">{error}</p>
          ) : results.length === 0 && !isSearching ? (
            <p className="px-3 py-3 text-xs text-ink-muted">
              No cards matching &ldquo;{trimmed}&rdquo;.
            </p>
          ) : (
            <ul className="space-y-0.5">
              {results.map((card) => (
                <li key={card.cardId}>
                  <button
                    type="button"
                    disabled={addingCardId === card.cardId}
                    onClick={() => handleSelectCard(card)}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-cyber-indigo/40 disabled:opacity-50"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="relative h-9 w-7 shrink-0 overflow-hidden rounded border border-cyber-indigo/80 bg-void">
                        {card.imageUriSmall ? (
                          <Image
                            src={card.imageUriSmall}
                            alt={card.cardName}
                            fill
                            sizes="28px"
                            className="object-cover"
                          />
                        ) : null}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">
                          {card.cardName}
                        </p>
                        <p className="truncate text-xs text-ink-muted">
                          {card.cardType ?? "Card"}
                          {card.cardSet ? ` · ${card.cardSet.toUpperCase()}` : ""}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded border border-cyber-cyan/50 bg-cyber-cyan/10 px-2 py-0.5 font-mono text-[11px] text-cyber-cyan">
                      {addingCardId === card.cardId
                        ? "Adding..."
                        : `+${quantity} ${zone.toLowerCase()}`}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
