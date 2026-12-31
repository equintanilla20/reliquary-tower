"use client";

import Image from "next/image";
import Link from "next/link";
import type { DeckCard, DeckFormat } from "@/lib/api-types";
import { parseColorCodes } from "@/lib/deck-helpers";
import { ManaCost } from "@/components/ManaCost";
import { ManaPips } from "@/components/ManaPips";

interface CommanderShowcaseProps {
  deckFormat: DeckFormat;
  commanders: DeckCard[];
  isOwner: boolean;
  busyCardKey: string | null;
  onSelectPreview: (entry: DeckCard) => void;
  onAddCommander: () => void;
  onChangeCommander: (entry: DeckCard) => void;
  onRemoveCommander: (entry: DeckCard) => void;
  onMoveToMainboard: (entry: DeckCard) => void;
  onOpenPrintingPicker: (entry: DeckCard) => void;
}

export function CommanderShowcase({
  deckFormat,
  commanders,
  isOwner,
  busyCardKey,
  onSelectPreview,
  onAddCommander,
  onChangeCommander,
  onRemoveCommander,
  onMoveToMainboard,
  onOpenPrintingPicker,
}: CommanderShowcaseProps) {
  const isCommanderFormat = deckFormat === "COMMANDER";

  // Empty Commander CTA for owners of Commander decks
  if (commanders.length === 0) {
    if (!isCommanderFormat || !isOwner) {
      return null;
    }

    return (
      <section
        aria-label="Commander showcase"
        className="cyber-panel relative overflow-hidden rounded-2xl border-dashed border-cyber-orange/60"
      >
        <div
          className="h-0.5 w-full bg-gradient-to-r from-cyber-orange via-cyber-yellow to-cyber-cyan"
          aria-hidden="true"
        />
        <div className="flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-cyber-orange" />
              <h2 className="font-mono text-xs font-semibold tracking-[0.22em] text-cyber-orange uppercase">
                Command Zone
              </h2>
            </div>
            <p className="mt-1.5 text-sm font-medium text-ink">
              No commander set yet
            </p>
            <p className="mt-0.5 text-xs text-ink-muted">
              Choose a legendary commander to anchor your deck&apos;s color
              identity and legality checks.
            </p>
          </div>
          <button
            type="button"
            onClick={onAddCommander}
            className="cyber-glow-orange shrink-0 cursor-pointer rounded-lg bg-cyber-orange px-4 py-2 text-xs font-semibold text-void transition-all hover:brightness-110"
          >
            + Add Commander
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Commander showcase"
      className="cyber-panel relative overflow-hidden rounded-2xl border-cyber-orange/50"
    >
      <div
        className="h-0.5 w-full bg-gradient-to-r from-cyber-orange via-cyber-yellow to-cyber-cyan"
        aria-hidden="true"
      />
      <div className="p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-cyber-orange" />
            <h2 className="font-mono text-xs font-semibold tracking-[0.22em] text-cyber-orange uppercase">
              {commanders.length > 1 ? "Commanders" : "Commander"}
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono text-[11px] text-ink-muted">
              {commanders.length}{" "}
              {commanders.length === 1 ? "slot" : "paired slots"}
            </span>
            {isCommanderFormat && isOwner && commanders.length === 1 && (
              <button
                type="button"
                onClick={onAddCommander}
                className="cursor-pointer rounded-md border border-cyber-orange/60 bg-cyber-orange/10 px-2.5 py-1 font-mono text-[11px] text-cyber-orange transition-colors hover:bg-cyber-orange/20"
              >
                + Add Partner
              </button>
            )}
          </div>
        </div>

        <div
          className={`grid gap-5 ${
            commanders.length > 1 ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1"
          }`}
        >
          {commanders.map((entry) => {
            const cardKey = `${entry.zone}:${entry.cardId}`;
            const isBusy = busyCardKey === cardKey;
            const imageSrc =
              entry.card.imageUriNormal ??
              entry.card.imageUriLarge ??
              entry.card.imageUriSmall;
            const identity = parseColorCodes(
              entry.card.cardColorIdentity ?? entry.card.cardColors
            );

            return (
              <div
                key={cardKey}
                onMouseEnter={() => onSelectPreview(entry)}
                className="flex flex-col gap-4 rounded-xl border border-cyber-indigo/70 bg-void/70 p-4 sm:flex-row sm:items-start"
              >
                <Link
                  href={`/cards/${entry.card.cardId}`}
                  className="relative mx-auto aspect-[488/680] w-44 shrink-0 overflow-hidden rounded-xl border border-cyber-orange/40 bg-surface shadow-lg transition-transform duration-200 hover:scale-[1.02] sm:mx-0 sm:w-40"
                >
                  {imageSrc ? (
                    <Image
                      src={imageSrc}
                      alt={entry.card.cardName}
                      fill
                      sizes="176px"
                      className="object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center p-3 text-center font-mono text-xs text-ink-muted">
                      {entry.card.cardName}
                    </div>
                  )}
                </Link>

                <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/cards/${entry.card.cardId}`}
                        className="text-lg font-semibold tracking-tight text-ink transition-colors hover:text-cyber-cyan"
                      >
                        {entry.card.flavorName ?? entry.card.cardName}
                      </Link>
                      {entry.card.flavorName && (
                        <p className="mt-0.5 font-mono text-[11px] text-cyber-cyan/80">
                          {entry.card.cardName}
                        </p>
                      )}
                      {entry.card.cardType && (
                        <p className="mt-0.5 text-xs text-ink-muted">
                          {entry.card.cardType}
                        </p>
                      )}
                    </div>
                    {entry.card.manaCost ? (
                      <ManaCost manaCost={entry.card.manaCost} size="md" />
                    ) : (
                      <ManaPips colors={identity} size="md" />
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-ink-muted">
                    {entry.card.cardSet && (
                      <span className="rounded border border-cyber-indigo/80 bg-surface px-2 py-0.5 uppercase">
                        {entry.card.cardSet}
                      </span>
                    )}
                    {entry.card.artist && (
                      <span className="truncate">Art by {entry.card.artist}</span>
                    )}
                  </div>

                  {entry.card.cardText && (
                    <p className="whitespace-pre-line text-xs leading-relaxed text-ink/85">
                      {entry.card.cardText}
                    </p>
                  )}

                  {isOwner && (
                    <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
                      {isCommanderFormat ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onChangeCommander(entry)}
                          className="cursor-pointer rounded-md border border-cyber-orange/70 bg-cyber-orange/15 px-2.5 py-1 font-mono text-[11px] font-medium text-cyber-orange transition-colors hover:bg-cyber-orange/25 disabled:opacity-50"
                        >
                          Change Commander
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onRemoveCommander(entry)}
                          className="cursor-pointer rounded-md border border-cyber-indigo/70 px-2.5 py-1 font-mono text-[11px] text-ink-muted transition-colors hover:border-cyber-orange/70 hover:text-cyber-orange disabled:opacity-50"
                        >
                          Remove
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onOpenPrintingPicker(entry)}
                        className="cursor-pointer rounded-md border border-cyber-indigo bg-surface px-2.5 py-1 font-mono text-[11px] text-ink transition-colors hover:border-cyber-cyan hover:text-cyber-cyan disabled:opacity-50"
                      >
                        Change printing
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onMoveToMainboard(entry)}
                        className="cursor-pointer rounded-md border border-cyber-indigo bg-surface px-2.5 py-1 font-mono text-[11px] text-ink-muted transition-colors hover:border-cyber-blue hover:text-ink disabled:opacity-50"
                      >
                        Move to Mainboard
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
