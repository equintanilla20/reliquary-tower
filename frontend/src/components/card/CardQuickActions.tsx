"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import type { DeckZone } from "@/lib/api-types";
import {
  MY_DECK_SUMMARIES_QUERY,
  type MyDeckSummary,
} from "@/lib/card-queries";
import { ADD_CARD_TO_INVENTORY_MUTATION } from "@/lib/collection-queries";
import { ADD_CARD_TO_DECK_MUTATION } from "@/lib/deck-queries";
import { ApiError, graphqlRequest } from "@/lib/graphql-client";

interface CardQuickActionsProps {
  cardId: string;
  cardName: string;
}

const ZONE_OPTIONS: Array<{ value: DeckZone; label: string }> = [
  { value: "MAINBOARD", label: "Mainboard" },
  { value: "COMMANDER", label: "Commander" },
  { value: "SIDEBOARD", label: "Sideboard" },
  { value: "MAYBEBOARD", label: "Maybeboard" },
];

export function CardQuickActions({ cardId, cardName }: CardQuickActionsProps) {
  const { isAuthenticated, openAuthModal } = useAuth();

  const [invQty, setInvQty] = useState(1);
  const [invFoil, setInvFoil] = useState(false);
  const [addingInv, setAddingInv] = useState(false);

  const [decks, setDecks] = useState<MyDeckSummary[]>([]);
  const [selectedDeckId, setSelectedDeckId] = useState("");
  const [deckZone, setDeckZone] = useState<DeckZone>("MAINBOARD");
  const [deckQty, setDeckQty] = useState(1);
  const [addingDeck, setAddingDeck] = useState(false);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      setDecks([]);
      setSelectedDeckId("");
      return;
    }

    let active = true;
    graphqlRequest<{ myDecks: MyDeckSummary[] }>(MY_DECK_SUMMARIES_QUERY)
      .then((data) => {
        if (!active) return;
        setDecks(data.myDecks);
        if (data.myDecks.length > 0) {
          setSelectedDeckId((prev) => prev || data.myDecks[0].deckId);
        }
      })
      .catch(() => {
        if (active) setDecks([]);
      });

    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    return (
      <div className="cyber-panel flex flex-col items-start justify-between gap-3 rounded-xl p-4 sm:flex-row sm:items-center">
        <div>
          <p className="font-mono text-[11px] tracking-[0.18em] text-cyber-cyan uppercase">
            Quick Actions
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            Log in to add this printing to your collection or one of your decks.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openAuthModal("login")}
          className="cyber-glow-orange shrink-0 cursor-pointer rounded-lg bg-cyber-orange px-4 py-2 text-xs font-semibold text-void hover:brightness-110"
        >
          Log in
        </button>
      </div>
    );
  }

  const handleAddToCollection = async () => {
    setAddingInv(true);
    setError(null);
    setFeedback(null);
    try {
      await graphqlRequest(ADD_CARD_TO_INVENTORY_MUTATION, {
        cardId,
        quantity: invQty,
        isFoil: invFoil,
      });
      setFeedback(
        `Added ${invQty}x ${cardName}${invFoil ? " (Foil)" : ""} to your collection.`
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not add card to collection."
      );
    } finally {
      setAddingInv(false);
    }
  };

  const handleAddToDeck = async () => {
    if (!selectedDeckId) return;
    setAddingDeck(true);
    setError(null);
    setFeedback(null);
    try {
      await graphqlRequest(ADD_CARD_TO_DECK_MUTATION, {
        deckId: selectedDeckId,
        cardId,
        quantity: deckQty,
        zone: deckZone,
      });
      const deckName =
        decks.find((d) => d.deckId === selectedDeckId)?.deckName ?? "deck";
      setFeedback(
        `Added ${deckQty}x ${cardName} to "${deckName}" (${deckZone.toLowerCase()}).`
      );
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not add card to deck."
      );
    } finally {
      setAddingDeck(false);
    }
  };

  return (
    <div className="cyber-panel space-y-4 rounded-xl p-4 sm:p-5">
      <p className="font-mono text-[11px] tracking-[0.18em] text-cyber-cyan uppercase">
        Quick Actions
      </p>

      {feedback && (
        <p className="rounded-lg border border-cyber-cyan/50 bg-cyber-cyan/10 px-3 py-2 text-xs text-cyber-cyan">
          {feedback}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-cyber-orange/60 bg-cyber-orange/10 px-3 py-2 text-xs text-cyber-orange"
        >
          {error}
        </p>
      )}

      {/* Add to Collection */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="number"
          min={1}
          max={999}
          aria-label="Collection quantity"
          value={invQty}
          onChange={(e) =>
            setInvQty(Math.max(1, Math.min(999, Number(e.target.value) || 1)))
          }
          className="w-16 rounded-lg border border-cyber-indigo bg-void/90 px-2 py-2 text-center font-mono text-xs text-ink focus:border-cyber-cyan focus:outline-none"
        />
        <button
          type="button"
          aria-pressed={invFoil}
          onClick={() => setInvFoil((prev) => !prev)}
          className={`cursor-pointer rounded-lg border px-3 py-2 font-mono text-xs transition-all ${
            invFoil
              ? "border-cyber-yellow/80 bg-cyber-yellow/20 text-cyber-yellow"
              : "border-cyber-indigo bg-void/90 text-ink-muted hover:text-ink"
          }`}
        >
          {invFoil ? "★ Foil" : "Non-foil"}
        </button>
        <button
          type="button"
          disabled={addingInv}
          onClick={handleAddToCollection}
          className="cursor-pointer rounded-lg border border-cyber-cyan/70 bg-cyber-cyan/15 px-3.5 py-2 font-mono text-xs font-semibold text-cyber-cyan transition-colors hover:bg-cyber-cyan/25 disabled:opacity-50"
        >
          {addingInv ? "Adding..." : "+ Add to Collection"}
        </button>
      </div>

      {/* Add to Deck */}
      <div className="border-t border-cyber-indigo/60 pt-4">
        {decks.length === 0 ? (
          <p className="text-xs text-ink-muted">
            No decks yet.{" "}
            <Link
              href="/collection"
              className="text-cyber-cyan hover:underline"
            >
              Create a deck in your Collection
            </Link>{" "}
            to add this card.
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select deck"
              value={selectedDeckId}
              onChange={(e) => setSelectedDeckId(e.target.value)}
              className="min-w-[10rem] flex-1 cursor-pointer rounded-lg border border-cyber-indigo bg-void/90 px-3 py-2 text-xs text-ink focus:border-cyber-cyan focus:outline-none"
            >
              {decks.map((d) => (
                <option key={d.deckId} value={d.deckId} className="bg-surface">
                  {d.deckName}
                </option>
              ))}
            </select>

            <select
              aria-label="Select deck zone"
              value={deckZone}
              onChange={(e) => setDeckZone(e.target.value as DeckZone)}
              className="cursor-pointer rounded-lg border border-cyber-indigo bg-void/90 px-2.5 py-2 font-mono text-xs text-ink focus:border-cyber-cyan focus:outline-none"
            >
              {ZONE_OPTIONS.map((opt) => (
                <option
                  key={opt.value}
                  value={opt.value}
                  className="bg-surface"
                >
                  {opt.label}
                </option>
              ))}
            </select>

            <input
              type="number"
              min={1}
              max={99}
              aria-label="Deck quantity"
              value={deckQty}
              onChange={(e) =>
                setDeckQty(Math.max(1, Math.min(99, Number(e.target.value) || 1)))
              }
              className="w-16 rounded-lg border border-cyber-indigo bg-void/90 px-2 py-2 text-center font-mono text-xs text-ink focus:border-cyber-cyan focus:outline-none"
            />

            <button
              type="button"
              disabled={addingDeck || !selectedDeckId}
              onClick={handleAddToDeck}
              className="cyber-glow-orange cursor-pointer rounded-lg bg-cyber-orange px-3.5 py-2 font-mono text-xs font-semibold text-void hover:brightness-110 disabled:opacity-50"
            >
              {addingDeck ? "Adding..." : "+ Add to Deck"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
