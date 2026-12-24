"use client";

import { useMemo, useState } from "react";
import type { DeckVisibility } from "@/lib/api-types";
import type { BrowserDeck } from "@/lib/discovery-queries";
import { DeckCardTile } from "@/components/DeckCardTile";

type VisibilityFilter = "ALL" | DeckVisibility;

interface CollectionDecksTabProps {
  decks: BrowserDeck[];
  onOpenCreateDeck: () => void;
}

export function CollectionDecksTab({
  decks,
  onOpenCreateDeck,
}: CollectionDecksTabProps) {
  const [visibilityFilter, setVisibilityFilter] =
    useState<VisibilityFilter>("ALL");

  const sortedAndFiltered = useMemo(() => {
    const filtered =
      visibilityFilter === "ALL"
        ? decks
        : decks.filter((d) => d.visibility === visibilityFilter);

    return [...filtered].sort((a, b) => {
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      if (timeA !== timeB) return timeB - timeA;
      return Number(b.deckId) - Number(a.deckId);
    });
  }, [decks, visibilityFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filter decks by visibility"
        >
          {(
            [
              { value: "ALL", label: `All (${decks.length})` },
              {
                value: "PUBLIC",
                label: `Public (${decks.filter((d) => d.visibility === "PUBLIC").length})`,
              },
              {
                value: "PRIVATE",
                label: `Private (${decks.filter((d) => d.visibility === "PRIVATE").length})`,
              },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={visibilityFilter === option.value}
              onClick={() => setVisibilityFilter(option.value)}
              className={`cursor-pointer rounded-md border px-3 py-1 font-mono text-xs transition-all ${
                visibilityFilter === option.value
                  ? "border-cyber-cyan/70 bg-cyber-cyan/15 text-cyber-cyan"
                  : "border-cyber-indigo/80 bg-surface/70 text-ink-muted hover:border-cyber-blue hover:text-ink"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onOpenCreateDeck}
          className="cyber-glow-orange cursor-pointer self-start rounded-lg bg-cyber-orange px-4 py-2 text-xs font-semibold text-void transition-all hover:brightness-110 sm:self-auto"
        >
          + New Deck
        </button>
      </div>

      {sortedAndFiltered.length === 0 ? (
        <div className="cyber-panel rounded-xl px-6 py-14 text-center">
          <p className="font-mono text-xs tracking-[0.2em] text-cyber-blue uppercase">
            No Decks Yet
          </p>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
            {decks.length === 0
              ? "Build your first Commander, Standard, or Casual deck."
              : `You don't have any ${visibilityFilter.toLowerCase()} decks yet.`}
          </p>
          {decks.length === 0 && (
            <button
              type="button"
              onClick={onOpenCreateDeck}
              className="cyber-glow-orange mt-5 cursor-pointer rounded-lg bg-cyber-orange px-4 py-2 text-xs font-semibold text-void hover:brightness-110"
            >
              + Create your first deck
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {sortedAndFiltered.map((deck) => (
            <DeckCardTile key={deck.deckId} deck={deck} />
          ))}
        </div>
      )}
    </div>
  );
}
