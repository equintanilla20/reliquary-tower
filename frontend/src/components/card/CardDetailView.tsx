"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Card } from "@/lib/api-types";
import {
  CARD_BY_ID_QUERY,
  CARD_PRINTINGS_AND_DECKS_QUERY,
  type CardDetailExtrasResponse,
} from "@/lib/card-queries";
import type { BrowserDeck } from "@/lib/discovery-queries";
import { parseColorCodes } from "@/lib/deck-helpers";
import { ApiError, graphqlRequest } from "@/lib/graphql-client";
import { DeckCardTile } from "@/components/DeckCardTile";
import { ManaCost } from "@/components/ManaCost";
import { ManaPips } from "@/components/ManaPips";
import { CardQuickActions } from "@/components/card/CardQuickActions";

const FEATURED_LEGALITY_FORMATS = [
  "standard",
  "commander",
  "pioneer",
  "modern",
  "legacy",
  "vintage",
  "pauper",
  "brawl",
] as const;

const RARITY_STYLES: Record<string, string> = {
  mythic: "border-cyber-orange/70 bg-cyber-orange/15 text-cyber-orange",
  rare: "border-cyber-yellow/70 bg-cyber-yellow/15 text-cyber-yellow",
  uncommon: "border-cyber-cyan/70 bg-cyber-cyan/15 text-cyber-cyan",
  common: "border-cyber-indigo bg-surface text-ink-muted",
};

const LEGALITY_STYLES: Record<string, string> = {
  legal: "border-cyber-cyan/60 bg-cyber-cyan/15 text-cyber-cyan",
  banned: "border-cyber-orange/70 bg-cyber-orange/15 text-cyber-orange",
  restricted: "border-cyber-yellow/70 bg-cyber-yellow/15 text-cyber-yellow",
  not_legal: "border-cyber-indigo/70 bg-void/70 text-ink-muted",
};

interface CardDetailViewProps {
  cardId: string;
}

export function CardDetailView({ cardId }: CardDetailViewProps) {
  const [card, setCard] = useState<Card | null>(null);
  const [printings, setPrintings] = useState<Card[]>([]);
  const [recentDecks, setRecentDecks] = useState<BrowserDeck[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCard = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);

    try {
      const cardData = await graphqlRequest<{ cardByCardId: Card | null }>(
        CARD_BY_ID_QUERY,
        { cardId },
        { token: null, skipUnauthorizedHandler: true }
      );

      if (!cardData.cardByCardId) {
        setCard(null);
        setNotFound(true);
        return;
      }

      const loadedCard = cardData.cardByCardId;
      setCard(loadedCard);

      const extras = await graphqlRequest<CardDetailExtrasResponse>(
        CARD_PRINTINGS_AND_DECKS_QUERY,
        { cardName: loadedCard.cardName },
        { token: null, skipUnauthorizedHandler: true }
      );
      setPrintings(extras.cardPrintings);
      setRecentDecks(extras.publicDecksContainingCard);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not load card details."
      );
    } finally {
      setLoading(false);
    }
  }, [cardId]);

  useEffect(() => {
    loadCard();
  }, [loadCard]);

  const displayedLegalities = useMemo(() => {
    if (!card) return [];
    const byFormat = new Map(
      card.legalities.map((entry) => [entry.format.toLowerCase(), entry.status])
    );

    const featured = FEATURED_LEGALITY_FORMATS.filter((fmt) =>
      byFormat.has(fmt)
    ).map((fmt) => ({
      format: fmt,
      status: byFormat.get(fmt) ?? "not_legal",
    }));

    if (featured.length > 0) {
      return featured;
    }
    return card.legalities.slice(0, 8);
  }, [card]);

  if (loading) {
    return (
      <div className="space-y-8" aria-label="Loading card">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="cyber-panel aspect-[488/680] animate-pulse rounded-2xl lg:col-span-4" />
          <div className="cyber-panel h-96 animate-pulse rounded-2xl lg:col-span-8" />
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="cyber-panel rounded-2xl px-6 py-16 text-center">
        <p className="font-mono text-xs tracking-[0.2em] text-cyber-orange uppercase">
          404 · Card Not Found
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-ink">
          We couldn&apos;t find that card printing
        </h1>
        <div className="mt-6">
          <Link
            href="/"
            className="rounded-lg border border-cyber-cyan/70 bg-cyber-cyan/10 px-4 py-2 font-mono text-xs text-cyber-cyan hover:bg-cyber-cyan/20"
          >
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  if (error || !card) {
    return (
      <div
        role="alert"
        className="cyber-panel rounded-2xl border-cyber-orange/60 px-6 py-12 text-center"
      >
        <p className="text-sm font-medium text-cyber-orange">
          {error ?? "Unable to display card."}
        </p>
        <button
          type="button"
          onClick={() => loadCard()}
          className="mt-4 cursor-pointer rounded-lg border border-cyber-cyan/70 bg-cyber-cyan/10 px-4 py-2 font-mono text-xs text-cyber-cyan"
        >
          Retry
        </button>
      </div>
    );
  }

  const imageSrc =
    card.imageUriLarge ??
    card.imageUriPng ??
    card.imageUriNormal ??
    card.imageUriSmall;
  const rarityKey = (card.cardRarity ?? "common").toLowerCase();
  const rarityClass = RARITY_STYLES[rarityKey] ?? RARITY_STYLES.common;
  const identity = parseColorCodes(card.cardColorIdentity ?? card.cardColors);
  const keywords = card.cardKeywords
    ? card.cardKeywords
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean)
    : [];

  return (
    <div className="space-y-8">
      {/* Main Card Spotlight */}
      <section className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <div className="cyber-panel overflow-hidden rounded-2xl p-3">
            <div className="relative aspect-[488/680] w-full overflow-hidden rounded-xl border border-cyber-cyan/35 bg-void shadow-2xl">
              {imageSrc ? (
                <Image
                  src={imageSrc}
                  alt={card.cardName}
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 360px"
                  className="object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center p-6 text-center font-mono text-sm text-ink-muted">
                  {card.cardName}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-5 lg:col-span-8">
          <div className="cyber-panel rounded-2xl p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {card.cardSet && (
                    <span className="rounded border border-cyber-indigo bg-void/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-cyber-cyan uppercase">
                      {card.cardSet}
                      {card.collectorNumber ? ` #${card.collectorNumber}` : ""}
                    </span>
                  )}
                  {card.cardRarity && (
                    <span
                      className={`rounded border px-2 py-0.5 font-mono text-[11px] font-semibold uppercase ${rarityClass}`}
                    >
                      {card.cardRarity}
                    </span>
                  )}
                  {card.cmc !== null && (
                    <span className="rounded border border-cyber-indigo bg-void/80 px-2 py-0.5 font-mono text-[11px] text-ink-muted">
                      MV {card.cmc}
                    </span>
                  )}
                </div>

                <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
                  {card.flavorName ?? card.cardName}
                </h1>
                {card.flavorName && (
                  <p className="mt-0.5 font-mono text-xs text-cyber-cyan/85">
                    Oracle name: {card.cardName}
                  </p>
                )}
                {card.cardType && (
                  <p className="mt-1 text-sm text-ink-muted">{card.cardType}</p>
                )}
              </div>

              {card.manaCost ? (
                <ManaCost manaCost={card.manaCost} size="md" />
              ) : (
                <ManaPips colors={identity} size="md" />
              )}
            </div>

            {card.cardText && (
              <div className="mt-5 rounded-xl border border-cyber-indigo/70 bg-void/70 p-4">
                <p className="whitespace-pre-line text-sm leading-relaxed text-ink/95">
                  {card.cardText}
                </p>
              </div>
            )}

            {keywords.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {keywords.map((kw) => (
                  <span
                    key={kw}
                    className="rounded-md border border-cyber-blue/50 bg-cyber-blue/10 px-2 py-0.5 font-mono text-[11px] text-[#a9beff]"
                  >
                    {kw}
                  </span>
                ))}
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-cyber-indigo/60 pt-4 font-mono text-xs text-ink-muted">
              {card.cardSetName && <span>Set: {card.cardSetName}</span>}
              {card.artist && <span>Artist: {card.artist}</span>}
            </div>
          </div>

          {/* Format Legalities */}
          {displayedLegalities.length > 0 && (
            <div className="cyber-panel rounded-xl p-4 sm:p-5">
              <p className="mb-3 font-mono text-[11px] tracking-[0.18em] text-cyber-cyan uppercase">
                Format Legalities
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {displayedLegalities.map((entry) => {
                  const statusClass =
                    LEGALITY_STYLES[entry.status.toLowerCase()] ??
                    LEGALITY_STYLES.not_legal;
                  return (
                    <div
                      key={entry.format}
                      className="flex items-center justify-between gap-2 rounded-lg border border-cyber-indigo/60 bg-void/60 px-2.5 py-2"
                    >
                      <span className="truncate font-mono text-[11px] text-ink capitalize">
                        {entry.format}
                      </span>
                      <span
                        className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase ${statusClass}`}
                      >
                        {entry.status.replace("_", " ")}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quick Collection & Deck Actions */}
          <CardQuickActions cardId={card.cardId} cardName={card.cardName} />
        </div>
      </section>

      {/* Printings Picker */}
      {printings.length > 1 && (
        <section aria-label="Available printings" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-mono text-xs font-semibold tracking-[0.2em] text-cyber-yellow uppercase">
              Printings ({printings.length})
            </h2>
            <p className="font-mono text-[11px] text-ink-muted">
              Select a set to inspect or save that printing
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6">
            {printings.map((printing) => {
              const active = printing.cardId === card.cardId;
              const thumb = printing.imageUriSmall ?? printing.imageUriNormal;
              return (
                <Link
                  key={printing.cardId}
                  href={`/cards/${printing.cardId}`}
                  className={`cyber-panel flex flex-col overflow-hidden rounded-xl p-2 transition-all ${
                    active
                      ? "border-cyber-cyan ring-1 ring-cyber-cyan/50"
                      : "hover:border-cyber-yellow/70"
                  }`}
                >
                  <div className="relative aspect-[488/680] w-full overflow-hidden rounded-lg bg-void">
                    {thumb ? (
                      <Image
                        src={thumb}
                        alt={`${printing.cardName} (${printing.cardSet ?? ""})`}
                        fill
                        sizes="160px"
                        className="object-cover"
                      />
                    ) : null}
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-1 font-mono text-[11px]">
                    <span className="truncate font-semibold text-ink uppercase">
                      {printing.cardSet ?? "SET"}
                    </span>
                    {active && <span className="text-cyber-cyan">Viewing</span>}
                  </div>
                  {printing.cardSetName && (
                    <p className="truncate text-[10px] text-ink-muted">
                      {printing.cardSetName}
                    </p>
                  )}
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Most Recent Public Decks Featuring This Card */}
      <section aria-label="Recent public decks featuring this card" className="space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-mono text-xs font-semibold tracking-[0.2em] text-cyber-orange uppercase">
              Recent Public Decks Featuring {card.cardName}
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Matches any printing, sorted by most recently created
            </p>
          </div>
          {recentDecks.length > 0 && (
            <span className="font-mono text-[11px] text-ink-muted">
              Showing latest {recentDecks.length}{" "}
              {recentDecks.length === 1 ? "deck" : "decks"}
            </span>
          )}
        </div>

        {recentDecks.length === 0 ? (
          <div className="cyber-panel rounded-xl px-6 py-10 text-center">
            <p className="text-sm text-ink-muted">
              No public decks include {card.cardName} yet.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {recentDecks.map((deck) => (
              <DeckCardTile key={deck.deckId} deck={deck} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
