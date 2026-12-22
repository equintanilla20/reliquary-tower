"use client";

import Link from "next/link";
import type { DeckCard, DeckCardOwnership, DeckZone } from "@/lib/api-types";
import { groupDeckCardsByType } from "@/lib/deck-grouping";

const ZONE_OPTIONS: Array<{ value: DeckZone; label: string }> = [
  { value: "MAINBOARD", label: "Mainboard" },
  { value: "COMMANDER", label: "Commander" },
  { value: "SIDEBOARD", label: "Sideboard" },
  { value: "MAYBEBOARD", label: "Maybeboard" },
];

interface DeckCardGroupsProps {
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
  ownership?: DeckCardOwnership;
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
  ownership,
  onSelectPreview,
  onIncrement,
  onDecrement,
  onMoveZone,
  onOpenPrintingPicker,
}: CardRowProps) {
  return (
    <li
      onMouseEnter={() => onSelectPreview(entry)}
      onFocus={() => onSelectPreview(entry)}
      className="group flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-sm transition-colors hover:bg-cyber-indigo/35"
    >
      <div className="flex min-w-0 items-center gap-2">
        <span className="w-6 shrink-0 text-right font-mono text-xs font-semibold text-cyber-cyan">
          {entry.quantity}x
        </span>
        <Link
          href={`/cards/${entry.card.cardId}`}
          className="truncate text-ink transition-colors hover:text-cyber-cyan"
        >
          {entry.card.cardName}
        </Link>
        {entry.card.cardSet && (
          <span className="hidden shrink-0 rounded border border-cyber-indigo/70 bg-void/70 px-1.5 py-0.5 font-mono text-[10px] text-ink-muted uppercase sm:inline">
            {entry.card.cardSet}
          </span>
        )}
        {ownership && (
          <span
            title={`Owned (any printing): ${ownership.ownedAnyPrinting} · Exact printing: ${ownership.ownedExactPrinting}`}
            className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] ${
              ownership.missing === 0
                ? "bg-cyber-cyan/15 text-cyber-cyan"
                : "bg-cyber-yellow/15 text-cyber-yellow"
            }`}
          >
            {ownership.missing === 0 ? "Owned" : `-${ownership.missing}`}
          </span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {entry.card.cmc !== null && !isOwner && (
          <span className="font-mono text-[11px] text-ink-muted">
            {entry.card.cmc}
          </span>
        )}

        {isOwner && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onDecrement(entry)}
              aria-label={`Remove one ${entry.card.cardName}`}
              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-cyber-indigo/80 bg-void/70 font-mono text-xs text-ink-muted transition-colors hover:border-cyber-orange hover:text-cyber-orange disabled:opacity-40"
            >
              -
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onIncrement(entry)}
              aria-label={`Add one ${entry.card.cardName}`}
              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-cyber-indigo/80 bg-void/70 font-mono text-xs text-ink-muted transition-colors hover:border-cyber-cyan hover:text-cyber-cyan disabled:opacity-40"
            >
              +
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onOpenPrintingPicker(entry)}
              title="Change printing"
              aria-label={`Change printing for ${entry.card.cardName}`}
              className="cursor-pointer rounded border border-cyber-indigo/80 bg-void/70 px-1.5 py-0.5 font-mono text-[10px] text-ink-muted transition-colors hover:border-cyber-yellow hover:text-cyber-yellow disabled:opacity-40"
            >
              Art
            </button>
            <select
              aria-label={`Move ${entry.card.cardName} to zone`}
              disabled={isBusy}
              value={entry.zone}
              onChange={(e) => onMoveZone(entry, e.target.value as DeckZone)}
              className="cursor-pointer rounded border border-cyber-indigo/80 bg-void/80 px-1.5 py-0.5 font-mono text-[10px] text-ink-muted focus:border-cyber-cyan focus:outline-none disabled:opacity-40"
            >
              {ZONE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-surface text-ink">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    </li>
  );
}

export function DeckCardGroups({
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
                ? "Use the quick-add bar or Import button above to start adding cards."
                : "This deck does not have any mainboard cards yet."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {mainboardGroups.map((group) => (
              <div
                key={group.type}
                className="cyber-panel rounded-xl p-4"
              >
                <div className="mb-2.5 flex items-center justify-between border-b border-cyber-indigo/60 pb-2">
                  <h3 className="font-mono text-xs font-semibold tracking-[0.18em] text-cyber-cyan uppercase">
                    {group.label}
                  </h3>
                  <span className="rounded bg-void/80 px-2 py-0.5 font-mono text-[11px] text-ink-muted">
                    {group.totalQuantity}
                  </span>
                </div>
                <ul className="space-y-0.5">
                  {group.entries.map((entry) => {
                    const rowKey = `${entry.zone}:${entry.cardId}`;
                    return (
                      <CardRow
                        key={rowKey}
                        entry={entry}
                        isOwner={isOwner}
                        isBusy={busyCardKey === rowKey}
                        ownership={ownershipByRowKey.get(rowKey)}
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
                  ownership={ownershipByRowKey.get(rowKey)}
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
