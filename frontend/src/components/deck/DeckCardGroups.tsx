"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type {
  DeckCard,
  DeckCardOwnership,
  DeckFormat,
  DeckZone,
} from "@/lib/api-types";
import { groupDeckCardsByType } from "@/lib/deck-grouping";
import {
  formatColorIdentityLabel,
  getCommanderAllowedColorIdentity,
  getDisallowedColorIdentity,
  resolveCommanderMaxCopies,
} from "@/lib/deck-helpers";
import { ManaCost } from "@/components/ManaCost";

const ZONE_OPTIONS: Array<{ value: DeckZone; label: string }> = [
  { value: "MAINBOARD", label: "Mainboard" },
  { value: "COMMANDER", label: "Commander" },
  { value: "SIDEBOARD", label: "Sideboard" },
  { value: "MAYBEBOARD", label: "Maybeboard" },
];

interface DeckCardGroupsProps {
  deckFormat: DeckFormat;
  cards: DeckCard[];
  isOwner: boolean;
  busyCardKey: string | null;
  ownershipByRowKey: Map<string, DeckCardOwnership>;
  onSelectPreview: (entry: DeckCard) => void;
  onIncrement: (entry: DeckCard) => void;
  onDecrement: (entry: DeckCard) => void;
  onMoveZone: (entry: DeckCard, toZone: DeckZone) => void;
  onOpenPrintingPicker: (entry: DeckCard) => void;
}

interface CardRowProps {
  entry: DeckCard;
  isOwner: boolean;
  isBusy: boolean;
  isExpanded: boolean;
  incrementDisabledReason: string | null;
  offIdentityTooltip: string | null;
  ownership?: DeckCardOwnership;
  onToggleExpand: () => void;
  onSelectPreview: (entry: DeckCard) => void;
  onIncrement: (entry: DeckCard) => void;
  onDecrement: (entry: DeckCard) => void;
  onMoveZone: (entry: DeckCard, toZone: DeckZone) => void;
  onOpenPrintingPicker: (entry: DeckCard) => void;
}

function CardRow({
  entry,
  isOwner,
  isBusy,
  isExpanded,
  incrementDisabledReason,
  offIdentityTooltip,
  ownership,
  onToggleExpand,
  onSelectPreview,
  onIncrement,
  onDecrement,
  onMoveZone,
  onOpenPrintingPicker,
}: CardRowProps) {
  const displayName = entry.card.flavorName ?? entry.card.cardName;
  const nameTooltip = entry.card.flavorName
    ? `${entry.card.flavorName} (${entry.card.cardName})`
    : entry.card.cardName;

  return (
    <li
      onMouseEnter={() => onSelectPreview(entry)}
      onFocus={() => onSelectPreview(entry)}
      className={`rounded-lg transition-colors ${
        isExpanded
          ? "border border-cyber-cyan/50 bg-void/80"
          : "border border-transparent hover:bg-cyber-indigo/35"
      }`}
    >
      <div className="flex items-center justify-between gap-2.5 px-2.5 py-2 text-sm">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="w-6 shrink-0 text-right font-mono text-xs font-semibold text-cyber-cyan">
            {entry.quantity}x
          </span>

          {isOwner ? (
            <button
              type="button"
              aria-expanded={isExpanded}
              title={nameTooltip}
              onClick={() => {
                onSelectPreview(entry);
                onToggleExpand();
              }}
              className="min-w-0 flex-1 cursor-pointer truncate text-left font-medium text-ink transition-colors hover:text-cyber-cyan"
            >
              {displayName}
            </button>
          ) : (
            <Link
              href={`/cards/${entry.card.cardId}`}
              title={nameTooltip}
              className="min-w-0 flex-1 truncate font-medium text-ink transition-colors hover:text-cyber-cyan"
            >
              {displayName}
            </Link>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {offIdentityTooltip && (
            <span
              title={offIdentityTooltip}
              className="rounded border border-cyber-orange/70 bg-cyber-orange/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-cyber-orange"
            >
              Off-ID
            </span>
          )}
          <ManaCost manaCost={entry.card.manaCost} size="sm" />
        </div>
      </div>

      {isOwner && isExpanded && (
        <div className="space-y-2 border-t border-cyber-indigo/60 px-2.5 py-2">
          {entry.card.flavorName && (
            <p className="font-mono text-[10px] text-ink-muted">
              Oracle: {entry.card.cardName}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onDecrement(entry)}
                aria-label={`Remove one ${entry.card.cardName}`}
                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-cyber-indigo/80 bg-surface font-mono text-xs text-ink-muted transition-colors hover:border-cyber-orange hover:text-cyber-orange disabled:opacity-40"
              >
                -
              </button>
              <button
                type="button"
                disabled={isBusy || incrementDisabledReason !== null}
                title={incrementDisabledReason ?? undefined}
                onClick={() => onIncrement(entry)}
                aria-label={`Add one ${entry.card.cardName}`}
                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-cyber-indigo/80 bg-surface font-mono text-xs text-ink-muted transition-colors hover:border-cyber-cyan hover:text-cyber-cyan disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:border-cyber-indigo/80 disabled:hover:text-ink-muted"
              >
                +
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onOpenPrintingPicker(entry)}
                aria-label={`Change printing for ${entry.card.cardName}`}
                className="cursor-pointer rounded border border-cyber-indigo/80 bg-surface px-2 py-0.5 font-mono text-[11px] text-ink-muted transition-colors hover:border-cyber-yellow hover:text-cyber-yellow disabled:opacity-40"
              >
                {entry.card.cardSet
                  ? `Printing (${entry.card.cardSet.toUpperCase()})`
                  : "Printing"}
              </button>
              <select
                aria-label={`Move ${entry.card.cardName} to zone`}
                disabled={isBusy}
                value={entry.zone}
                onChange={(e) => onMoveZone(entry, e.target.value as DeckZone)}
                className="cursor-pointer rounded border border-cyber-indigo/80 bg-surface px-2 py-0.5 font-mono text-[11px] text-ink-muted focus:border-cyber-cyan focus:outline-none disabled:opacity-40"
              >
                {ZONE_OPTIONS.map((opt) => (
                  <option
                    key={opt.value}
                    value={opt.value}
                    className="bg-surface text-ink"
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2.5">
              {ownership && (
                <span
                  tabIndex={0}
                  title={`${ownership.ownedAnyPrinting} / ${ownership.needed}`}
                  aria-label={
                    ownership.missing === 0
                      ? `Owned (${ownership.ownedAnyPrinting} / ${ownership.needed})`
                      : `Not owned (${ownership.ownedAnyPrinting} / ${ownership.needed})`
                  }
                  className="group relative inline-flex h-6 w-6 items-center justify-center rounded border border-cyber-indigo/70 bg-surface focus:outline-none focus:ring-1 focus:ring-cyber-cyan/60"
                >
                  {ownership.missing === 0 ? (
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                      className="text-emerald-400"
                    >
                      <path d="M20 6L9 17l-5-5" />
                    </svg>
                  ) : (
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                      className="text-red-400"
                    >
                      <path d="M18 6L6 18M6 6l12 12" />
                    </svg>
                  )}
                  <span
                    role="tooltip"
                    className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded border border-cyber-indigo bg-void px-2 py-0.5 font-mono text-[10px] font-medium text-ink opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                  >
                    {ownership.ownedAnyPrinting} / {ownership.needed}
                  </span>
                </span>
              )}

              <Link
                href={`/cards/${entry.card.cardId}`}
                className="font-mono text-[11px] text-cyber-cyan hover:underline"
              >
                View card &rarr;
              </Link>
            </div>
          </div>
        </div>
      )}
    </li>
  );
}

export function DeckCardGroups({
  deckFormat,
  cards,
  isOwner,
  busyCardKey,
  ownershipByRowKey,
  onSelectPreview,
  onIncrement,
  onDecrement,
  onMoveZone,
  onOpenPrintingPicker,
}: DeckCardGroupsProps) {
  const [expandedRowKey, setExpandedRowKey] = useState<string | null>(null);

  const toggleRow = (rowKey: string) => {
    setExpandedRowKey((current) => (current === rowKey ? null : rowKey));
  };

  const playableCopiesByName = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of cards) {
      if (entry.zone === "MAYBEBOARD") continue;
      const key = entry.card.cardName.toLowerCase();
      map.set(key, (map.get(key) ?? 0) + entry.quantity);
    }
    return map;
  }, [cards]);

  const commanderAllowedColors = useMemo(() => {
    if (deckFormat !== "COMMANDER") return null;
    const commanders = cards.filter((c) => c.zone === "COMMANDER");
    return getCommanderAllowedColorIdentity(commanders);
  }, [deckFormat, cards]);

  const getIncrementDisabledReason = (entry: DeckCard): string | null => {
    if (deckFormat !== "COMMANDER" || entry.zone !== "MAINBOARD") {
      return null;
    }
    const maxCopies = resolveCommanderMaxCopies(entry.card);
    if (maxCopies === null) {
      return null;
    }
    const totalCopies =
      playableCopiesByName.get(entry.card.cardName.toLowerCase()) ??
      entry.quantity;
    if (totalCopies >= maxCopies) {
      return maxCopies === 1
        ? "Commander decks allow only 1 copy of this card"
        : `Commander decks allow up to ${maxCopies} copies of this card`;
    }
    return null;
  };

  const getOffIdentityTooltip = (entry: DeckCard): string | null => {
    if (
      deckFormat !== "COMMANDER" ||
      entry.zone !== "MAINBOARD" ||
      commanderAllowedColors === null
    ) {
      return null;
    }
    const disallowed = getDisallowedColorIdentity(
      entry.card.cardColorIdentity,
      commanderAllowedColors
    );
    if (disallowed.length === 0) {
      return null;
    }
    return `Color identity (${disallowed.join(", ")}) is outside commander's color identity (${formatColorIdentityLabel(commanderAllowedColors)})`;
  };

  const mainboardCards = cards.filter((c) => c.zone === "MAINBOARD");
  const sideboardCards = cards.filter((c) => c.zone === "SIDEBOARD");
  const maybeboardCards = cards.filter((c) => c.zone === "MAYBEBOARD");

  const mainboardGroups = groupDeckCardsByType(mainboardCards);
  const sideboardTotal = sideboardCards.reduce((sum, c) => sum + c.quantity, 0);
  const maybeboardTotal = maybeboardCards.reduce((sum, c) => sum + c.quantity, 0);

  return (
    <div className="space-y-6">
      <section aria-label="Mainboard cards by type">
        {mainboardGroups.length === 0 ? (
          <div className="cyber-panel rounded-xl px-6 py-12 text-center">
            <p className="font-mono text-xs tracking-[0.18em] text-cyber-blue uppercase">
              Empty Mainboard
            </p>
            <p className="mt-2 text-sm text-ink-muted">
              {isOwner
                ? "Use the quick-add bar, Basic Lands strip, or Import button above to start adding cards."
                : "This deck does not have any mainboard cards yet."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {mainboardGroups.map((group) => (
              <div key={group.type} className="cyber-panel rounded-xl p-4">
                <div className="mb-2.5 flex items-center justify-between border-b border-cyber-indigo/60 pb-2">
                  <h3 className="font-mono text-xs font-semibold tracking-[0.18em] text-cyber-cyan uppercase">
                    {group.label}
                  </h3>
                  <span className="rounded bg-void/80 px-2 py-0.5 font-mono text-[11px] text-ink-muted">
                    {group.totalQuantity}
                  </span>
                </div>
                <ul className="divide-y divide-cyber-indigo/25">
                  {group.entries.map((entry) => {
                    const rowKey = `${entry.zone}:${entry.cardId}`;
                    return (
                      <CardRow
                        key={rowKey}
                        entry={entry}
                        isOwner={isOwner}
                        isBusy={busyCardKey === rowKey}
                        isExpanded={expandedRowKey === rowKey}
                        incrementDisabledReason={getIncrementDisabledReason(
                          entry
                        )}
                        offIdentityTooltip={getOffIdentityTooltip(entry)}
                        ownership={ownershipByRowKey.get(rowKey)}
                        onToggleExpand={() => toggleRow(rowKey)}
                        onSelectPreview={onSelectPreview}
                        onIncrement={onIncrement}
                        onDecrement={onDecrement}
                        onMoveZone={onMoveZone}
                        onOpenPrintingPicker={onOpenPrintingPicker}
                      />
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      {sideboardCards.length > 0 && (
        <section aria-label="Sideboard" className="cyber-panel rounded-xl p-4">
          <div className="mb-2.5 flex items-center justify-between border-b border-cyber-indigo/60 pb-2">
            <h3 className="font-mono text-xs font-semibold tracking-[0.18em] text-cyber-blue uppercase">
              Sideboard
            </h3>
            <span className="rounded bg-void/80 px-2 py-0.5 font-mono text-[11px] text-ink-muted">
              {sideboardTotal}
            </span>
          </div>
          <ul className="grid grid-cols-1 gap-x-4 gap-y-0.5 md:grid-cols-2">
            {sideboardCards.map((entry) => {
              const rowKey = `${entry.zone}:${entry.cardId}`;
              return (
                <CardRow
                  key={rowKey}
                  entry={entry}
                  isOwner={isOwner}
                  isBusy={busyCardKey === rowKey}
                  isExpanded={expandedRowKey === rowKey}
                  incrementDisabledReason={null}
                  offIdentityTooltip={null}
                  ownership={ownershipByRowKey.get(rowKey)}
                  onToggleExpand={() => toggleRow(rowKey)}
                  onSelectPreview={onSelectPreview}
                  onIncrement={onIncrement}
                  onDecrement={onDecrement}
                  onMoveZone={onMoveZone}
                  onOpenPrintingPicker={onOpenPrintingPicker}
                />
              );
            })}
          </ul>
        </section>
      )}

      {maybeboardCards.length > 0 && (
        <section aria-label="Maybeboard" className="cyber-panel rounded-xl p-4">
          <div className="mb-2.5 flex items-center justify-between border-b border-cyber-indigo/60 pb-2">
            <h3 className="font-mono text-xs font-semibold tracking-[0.18em] text-ink-muted uppercase">
              Maybeboard
            </h3>
            <span className="rounded bg-void/80 px-2 py-0.5 font-mono text-[11px] text-ink-muted">
              {maybeboardTotal}
            </span>
          </div>
          <ul className="grid grid-cols-1 gap-x-4 gap-y-0.5 md:grid-cols-2">
            {maybeboardCards.map((entry) => {
              const rowKey = `${entry.zone}:${entry.cardId}`;
              return (
                <CardRow
                  key={rowKey}
                  entry={entry}
                  isOwner={isOwner}
                  isBusy={busyCardKey === rowKey}
                  isExpanded={expandedRowKey === rowKey}
                  incrementDisabledReason={null}
                  offIdentityTooltip={null}
                  ownership={ownershipByRowKey.get(rowKey)}
                  onToggleExpand={() => toggleRow(rowKey)}
                  onSelectPreview={onSelectPreview}
                  onIncrement={onIncrement}
                  onDecrement={onDecrement}
                  onMoveZone={onMoveZone}
                  onOpenPrintingPicker={onOpenPrintingPicker}
                />
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
