"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import type {
  BulkInventoryResult,
  DeckCard,
  DeckOwnershipSummary,
  DeckStats,
  DeckToInventoryMode,
  DeckValidationResult,
} from "@/lib/api-types";
import { formatDeckFormatLabel } from "@/lib/deck-helpers";
import { ApiError } from "@/lib/graphql-client";
import { ManaCost } from "@/components/ManaCost";

interface DeckAnalyticsSidebarProps {
  previewCard: DeckCard | null;
  validation: DeckValidationResult | null;
  stats: DeckStats | null;
  ownership: DeckOwnershipSummary | null;
  notes: string | null;
  onAddDeckToCollection?: (
    mode: DeckToInventoryMode
  ) => Promise<BulkInventoryResult>;
}

const COLOR_BAR_STYLES: Record<string, string> = {
  W: "bg-[#f8f5d6]",
  U: "bg-[#6287f8]",
  B: "bg-[#7c6ea8]",
  R: "bg-[#ff6e27]",
  G: "bg-[#34d399]",
  C: "bg-[#73fffe]",
};

export function DeckAnalyticsSidebar({
  previewCard,
  validation,
  stats,
  ownership,
  notes,
  onAddDeckToCollection,
}: DeckAnalyticsSidebarProps) {
  const [showViolations, setShowViolations] = useState(false);
  const [confirmingCollectionSync, setConfirmingCollectionSync] =
    useState(false);
  const [syncingCollection, setSyncingCollection] = useState(false);
  const [collectionFeedback, setCollectionFeedback] = useState<string | null>(
    null
  );
  const [collectionError, setCollectionError] = useState<string | null>(null);

  const handleSyncToCollection = async (mode: DeckToInventoryMode) => {
    if (!onAddDeckToCollection) return;
    setSyncingCollection(true);
    setCollectionError(null);
    setCollectionFeedback(null);
    try {
      const result = await onAddDeckToCollection(mode);
      setConfirmingCollectionSync(false);
      if (result.addedCopies === 0) {
        setCollectionFeedback("All playable cards are already in your collection.");
      } else {
        setCollectionFeedback(
          `Added ${result.addedCopies} ${result.addedCopies === 1 ? "card" : "cards"} to your collection.`
        );
      }
    } catch (err) {
      setCollectionError(
        err instanceof ApiError
          ? err.message
          : "Could not add deck cards to collection."
      );
    } finally {
      setSyncingCollection(false);
    }
  };

  const previewImg =
    previewCard?.card.imageUriNormal ??
    previewCard?.card.imageUriLarge ??
    previewCard?.card.imageUriSmall ??
    null;

  const maxCurveCount = Math.max(
    1,
    ...(stats?.manaCurve.map((b) => b.count) ?? [1])
  );
  const totalColorCount =
    stats?.colorDistribution.reduce((sum, c) => sum + c.count, 0) ?? 0;

  return (
    <aside className="space-y-3.5 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:pr-1">
      {/* Hover Card Preview */}
      {previewCard && (
        <div className="cyber-panel hidden overflow-hidden rounded-xl p-3 lg:block">
          <Link
            href={`/cards/${previewCard.card.cardId}`}
            className="relative mx-auto block aspect-[488/680] w-full max-w-[220px] overflow-hidden rounded-lg border border-cyber-indigo/70 bg-void"
          >
            {previewImg ? (
              <Image
                src={previewImg}
                alt={previewCard.card.cardName}
                fill
                sizes="220px"
                className="object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center p-4 text-center font-mono text-xs text-ink-muted">
                {previewCard.card.flavorName ?? previewCard.card.cardName}
              </div>
            )}
          </Link>
          <div className="mt-2 flex items-center justify-between gap-2 px-1">
            <p className="truncate text-xs font-medium text-ink">
              {previewCard.card.flavorName ?? previewCard.card.cardName}
            </p>
            <ManaCost manaCost={previewCard.card.manaCost} size="sm" />
          </div>
        </div>
      )}

      {/* Format Legality */}
      {validation && (
        <div className="cyber-panel rounded-xl p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[11px] tracking-[0.16em] text-ink-muted uppercase">
                {formatDeckFormatLabel(validation.format)} Legality
              </p>
              <p
                className={`mt-1 text-sm font-semibold ${
                  validation.valid ? "text-cyber-cyan" : "text-cyber-orange"
                }`}
              >
                {validation.valid
                  ? "Format Legal"
                  : `${validation.violations.length} ${
                      validation.violations.length === 1 ? "Issue" : "Issues"
                    }`}
              </p>
            </div>

            {!validation.valid && (
              <button
                type="button"
                onClick={() => setShowViolations((prev) => !prev)}
                className="cursor-pointer rounded-md border border-cyber-orange/60 bg-cyber-orange/10 px-2.5 py-1 font-mono text-[11px] text-cyber-orange transition-colors hover:bg-cyber-orange/20"
              >
                {showViolations ? "Hide" : "Inspect"}
              </button>
            )}
          </div>

          {!validation.valid && showViolations && (
            <ul className="mt-3 space-y-2 border-t border-cyber-indigo/60 pt-3">
              {validation.violations.map((v, idx) => (
                <li
                  key={`${v.code}-${v.cardId ?? idx}`}
                  className="rounded-lg border border-cyber-orange/35 bg-void/70 px-3 py-2 text-xs text-ink/90"
                >
                  <p>{v.message}</p>
                  {(v.zone || v.cardName) && (
                    <p className="mt-1 font-mono text-[10px] text-ink-muted">
                      {[v.zone, v.cardName].filter(Boolean).join(" · ")}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Collection Ownership (Authenticated Viewers) */}
      {ownership && (
        <div className="cyber-panel rounded-xl p-4">
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-mono text-[11px] tracking-[0.16em] text-ink-muted uppercase">
              Collection Ownership
            </p>
            <span className="font-mono text-xs font-semibold text-cyber-cyan">
              {ownership.completionPercent.toFixed(0)}%
            </span>
          </div>

          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-void">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyber-blue via-cyber-cyan to-cyber-yellow transition-all duration-300"
              style={{
                width: `${Math.min(100, Math.max(0, ownership.completionPercent))}%`,
              }}
            />
          </div>

          <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-ink-muted">
            <span>
              {ownership.totalOwned} / {ownership.totalNeeded} owned
            </span>
            <span>{ownership.totalMissing} missing</span>
          </div>

          {onAddDeckToCollection && ownership.totalNeeded > 0 && (
            <div className="mt-3 border-t border-cyber-indigo/50 pt-3">
              {!confirmingCollectionSync ? (
                <div className="flex items-center justify-between gap-2">
                  {ownership.totalMissing > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmingCollectionSync(true);
                        setCollectionFeedback(null);
                        setCollectionError(null);
                      }}
                      className="w-full cursor-pointer rounded-lg border border-cyber-cyan/60 bg-cyber-cyan/10 px-3 py-1.5 font-mono text-[11px] font-medium text-cyber-cyan transition-colors hover:bg-cyber-cyan/20"
                    >
                      + Add to collection
                    </button>
                  ) : (
                    <>
                      <span className="font-mono text-[11px] text-emerald-400">
                        All cards in collection ✓
                      </span>
                      <button
                        type="button"
                        disabled={syncingCollection}
                        onClick={() => handleSyncToCollection("ALL_CARDS")}
                        className="cursor-pointer font-mono text-[10px] text-ink-muted hover:text-cyber-cyan disabled:opacity-50"
                      >
                        {syncingCollection ? "Adding..." : "+ Add all copies"}
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-[11px] text-ink-muted">
                    Add playable deck cards to your inventory:
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={syncingCollection}
                      onClick={() => handleSyncToCollection("MISSING_ONLY")}
                      className="cursor-pointer rounded-md border border-cyber-cyan/70 bg-cyber-cyan/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-cyber-cyan hover:bg-cyber-cyan/25 disabled:opacity-50"
                    >
                      {syncingCollection
                        ? "Adding..."
                        : `Missing only (+${ownership.totalMissing})`}
                    </button>
                    <button
                      type="button"
                      disabled={syncingCollection}
                      onClick={() => handleSyncToCollection("ALL_CARDS")}
                      className="cursor-pointer rounded-md border border-cyber-indigo bg-void/80 px-2.5 py-1 font-mono text-[11px] text-ink-muted hover:border-cyber-blue hover:text-ink disabled:opacity-50"
                    >
                      All copies (+{ownership.totalNeeded})
                    </button>
                    <button
                      type="button"
                      disabled={syncingCollection}
                      onClick={() => setConfirmingCollectionSync(false)}
                      className="cursor-pointer px-1.5 py-1 font-mono text-[10px] text-ink-muted hover:text-ink"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {collectionFeedback && (
                <p className="mt-2 font-mono text-[11px] text-cyber-cyan">
                  {collectionFeedback}
                </p>
              )}
              {collectionError && (
                <p role="alert" className="mt-2 text-[11px] text-cyber-orange">
                  {collectionError}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Mana Curve & Stats */}
      {stats && (
        <div className="cyber-panel space-y-4 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <p className="font-mono text-[11px] tracking-[0.16em] text-ink-muted uppercase">
              Mana Curve
            </p>
            <span className="font-mono text-xs text-cyber-cyan">
              Avg MV {stats.averageCmc.toFixed(2)}
            </span>
          </div>

          {stats.manaCurve.length === 0 ? (
            <p className="text-xs text-ink-muted">No non-land spells yet.</p>
          ) : (
            <div
              className="flex h-24 items-end gap-1.5 pt-2"
              aria-label="Mana curve chart"
            >
              {stats.manaCurve.map((bucket) => {
                const pct = Math.max(
                  10,
                  Math.round((bucket.count / maxCurveCount) * 100)
                );
                return (
                  <div
                    key={bucket.cmc}
                    className="flex flex-1 flex-col items-center gap-1"
                  >
                    <span className="font-mono text-[10px] text-ink-muted">
                      {bucket.count}
                    </span>
                    <div className="flex h-14 w-full items-end">
                      <div
                        className="w-full rounded-t bg-gradient-to-t from-cyber-blue to-cyber-cyan"
                        style={{ height: `${pct}%` }}
                      />
                    </div>
                    <span className="font-mono text-[10px] text-ink">
                      {bucket.cmc}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {totalColorCount > 0 && (
            <div className="border-t border-cyber-indigo/60 pt-3">
              <p className="mb-2 font-mono text-[11px] tracking-[0.16em] text-ink-muted uppercase">
                Color Distribution
              </p>
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-void">
                {stats.colorDistribution
                  .filter((c) => c.count > 0)
                  .map((item) => (
                    <div
                      key={item.color}
                      title={`${item.color}: ${item.count}`}
                      className={COLOR_BAR_STYLES[item.color] ?? "bg-cyber-indigo"}
                      style={{
                        width: `${(item.count / totalColorCount) * 100}%`,
                      }}
                    />
                  ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-2 font-mono text-[11px] text-ink-muted">
                {stats.colorDistribution
                  .filter((c) => c.count > 0)
                  .map((item) => (
                    <span key={item.color}>
                      {item.color}: <strong className="text-ink">{item.count}</strong>
                    </span>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Deck Notes */}
      {notes && notes.trim().length > 0 && (
        <div className="cyber-panel rounded-xl p-4">
          <p className="mb-2 font-mono text-[11px] tracking-[0.16em] text-ink-muted uppercase">
            Deck Notes
          </p>
          <p className="whitespace-pre-line text-xs leading-relaxed text-ink/90">
            {notes}
          </p>
        </div>
      )}
    </aside>
  );
}
