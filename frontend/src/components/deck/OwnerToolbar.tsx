"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import type { DeckCard, DeckFormat, DeckZone } from "@/lib/api-types";
import {
  formatColorIdentityLabel,
  getCommanderAllowedColorIdentity,
  getDisallowedColorIdentity,
  parseColorCodes,
  resolveCommanderMaxCopies,
  type ManaColorCode,
} from "@/lib/deck-helpers";
import {
  QUICK_CARD_SEARCH_QUERY,
  type QuickSearchCard,
} from "@/lib/deck-queries";
import { ApiError, graphqlRequest } from "@/lib/graphql-client";

interface OwnerToolbarProps {
  deckFormat: DeckFormat;
  deckCards: DeckCard[];
  commanders: DeckCard[];
  onAddCard: (cardId: string, quantity: number, zone: DeckZone) => Promise<void>;
}

interface PendingColorWarning {
  cardId: string;
  cardName: string;
  quantity: number;
  zone: DeckZone;
  cardColors: ManaColorCode[];
  allowedColors: ManaColorCode[];
  disallowedColors: ManaColorCode[];
  source: "search" | "basic-land";
  submittedQuery?: string;
}

const ZONE_CHOICES: Array<{ value: DeckZone; label: string }> = [
  { value: "MAINBOARD", label: "Mainboard" },
  { value: "COMMANDER", label: "Commander" },
  { value: "SIDEBOARD", label: "Sideboard" },
  { value: "MAYBEBOARD", label: "Maybeboard" },
];

const BASIC_LANDS: Array<{
  name: string;
  code: string;
  colorIdentity: string | null;
  accent: string;
}> = [
  {
    name: "Plains",
    code: "W",
    colorIdentity: "W",
    accent: "border-[#fbf665]/50 text-[#f8f5d6] hover:border-[#fbf665]",
  },
  {
    name: "Island",
    code: "U",
    colorIdentity: "U",
    accent: "border-[#73fffe]/50 text-[#73fffe] hover:border-[#73fffe]",
  },
  {
    name: "Swamp",
    code: "B",
    colorIdentity: "B",
    accent: "border-[#6287f8]/50 text-[#c4b8ff] hover:border-[#6287f8]",
  },
  {
    name: "Mountain",
    code: "R",
    colorIdentity: "R",
    accent: "border-[#ff6e27]/50 text-[#ff8b54] hover:border-[#ff6e27]",
  },
  {
    name: "Forest",
    code: "G",
    colorIdentity: "G",
    accent: "border-[#34d399]/50 text-[#6ee7b7] hover:border-[#34d399]",
  },
  {
    name: "Wastes",
    code: "C",
    colorIdentity: null,
    accent:
      "border-cyber-indigo text-ink-muted hover:border-cyber-cyan hover:text-ink",
  },
];

const LAND_QTY_PRESETS = [1, 5, 10] as const;

export function OwnerToolbar({
  deckFormat,
  deckCards,
  commanders,
  onAddCard,
}: OwnerToolbarProps) {
  const [query, setQuery] = useState("");
  const [zone, setZone] = useState<DeckZone>("MAINBOARD");
  const [quantity, setQuantity] = useState(1);
  const [results, setResults] = useState<QuickSearchCard[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [addingCardId, setAddingCardId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [landQty, setLandQty] = useState<number>(1);
  const [addingLand, setAddingLand] = useState<string | null>(null);
  const [landError, setLandError] = useState<string | null>(null);
  const [pendingWarning, setPendingWarning] =
    useState<PendingColorWarning | null>(null);
  const [confirmingWarning, setConfirmingWarning] = useState(false);
  const basicLandIdCacheRef = useRef<Map<string, string>>(new Map());

  const containerRef = useRef<HTMLDivElement>(null);
  const seqRef = useRef(0);

  const trimmed = query.trim();

  const playableCopiesByName = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of deckCards) {
      if (entry.zone === "MAYBEBOARD") continue;
      const key = entry.card.cardName.toLowerCase();
      map.set(key, (map.get(key) ?? 0) + entry.quantity);
    }
    return map;
  }, [deckCards]);

  const commanderAllowedColors = useMemo(() => {
    if (deckFormat !== "COMMANDER") return null;
    return getCommanderAllowedColorIdentity(commanders);
  }, [deckFormat, commanders]);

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

  const getCopyConstraint = (card: QuickSearchCard) => {
    if (deckFormat !== "COMMANDER" || zone !== "MAINBOARD") {
      return {
        maxCopies: null as number | null,
        atCopyLimit: false,
        effectiveQty: quantity,
      };
    }
    const maxCopies = resolveCommanderMaxCopies(card);
    if (maxCopies === null) {
      return {
        maxCopies: null,
        atCopyLimit: false,
        effectiveQty: quantity,
      };
    }
    const existing =
      playableCopiesByName.get(card.cardName.toLowerCase()) ?? 0;
    const remaining = Math.max(0, maxCopies - existing);
    return {
      maxCopies,
      atCopyLimit: remaining === 0,
      effectiveQty: Math.min(quantity, remaining),
    };
  };

  const executeAddCard = async (
    cardId: string,
    qtyToAdd: number,
    targetZone: DeckZone,
    submittedQuery?: string
  ) => {
    setAddingCardId(cardId);
    setError(null);
    try {
      await onAddCard(cardId, qtyToAdd, targetZone);
      if (submittedQuery !== undefined) {
        setQuery((current) => (current === submittedQuery ? "" : current));
        setResults((current) => (query === submittedQuery ? [] : current));
        setIsOpen(false);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not add card.");
    } finally {
      setAddingCardId(null);
    }
  };

  const handleSelectCard = async (card: QuickSearchCard) => {
    const { atCopyLimit, effectiveQty } = getCopyConstraint(card);
    if (atCopyLimit || effectiveQty <= 0) {
      return;
    }

    const submittedQuery = query;

    if (
      deckFormat === "COMMANDER" &&
      zone === "MAINBOARD" &&
      commanderAllowedColors !== null
    ) {
      const disallowedColors = getDisallowedColorIdentity(
        card.cardColorIdentity,
        commanderAllowedColors
      );
      if (disallowedColors.length > 0) {
        setIsOpen(false);
        setPendingWarning({
          cardId: card.cardId,
          cardName: card.cardName,
          quantity: effectiveQty,
          zone,
          cardColors: parseColorCodes(card.cardColorIdentity),
          allowedColors: Array.from(commanderAllowedColors),
          disallowedColors,
          source: "search",
          submittedQuery,
        });
        return;
      }
    }

    setPendingWarning(null);
    await executeAddCard(card.cardId, effectiveQty, zone, submittedQuery);
  };

  const handleQuickAddBasicLand = async (
    land: (typeof BASIC_LANDS)[number]
  ) => {
    setAddingLand(land.name);
    setLandError(null);
    try {
      let cardId = basicLandIdCacheRef.current.get(land.name);
      if (!cardId) {
        const data = await graphqlRequest<{ searchCards: QuickSearchCard[] }>(
          QUICK_CARD_SEARCH_QUERY,
          { filter: { cardName: land.name, cardType: "Basic Land" } },
          { token: null, skipUnauthorizedHandler: true }
        );
        const exact = data.searchCards.find(
          (c) => c.cardName.toLowerCase() === land.name.toLowerCase()
        );
        if (!exact) {
          setLandError(`Could not find ${land.name} in the card catalog.`);
          return;
        }
        cardId = exact.cardId;
        basicLandIdCacheRef.current.set(land.name, cardId);
      }

      if (deckFormat === "COMMANDER" && commanderAllowedColors !== null) {
        const disallowedColors = getDisallowedColorIdentity(
          land.colorIdentity,
          commanderAllowedColors
        );
        if (disallowedColors.length > 0) {
          setPendingWarning({
            cardId,
            cardName: land.name,
            quantity: landQty,
            zone: "MAINBOARD",
            cardColors: parseColorCodes(land.colorIdentity),
            allowedColors: Array.from(commanderAllowedColors),
            disallowedColors,
            source: "basic-land",
          });
          return;
        }
      }

      setPendingWarning(null);
      await onAddCard(cardId, landQty, "MAINBOARD");
    } catch (err) {
      setLandError(
        err instanceof ApiError ? err.message : `Could not add ${land.name}.`
      );
    } finally {
      setAddingLand(null);
    }
  };

  const handleConfirmPendingWarning = async () => {
    if (!pendingWarning) return;
    const target = pendingWarning;
    setConfirmingWarning(true);
    setError(null);
    setLandError(null);
    try {
      await onAddCard(target.cardId, target.quantity, target.zone);
      if (target.source === "search" && target.submittedQuery !== undefined) {
        const submitted = target.submittedQuery;
        setQuery((current) => (current === submitted ? "" : current));
        setResults((current) => (query === submitted ? [] : current));
      }
      setPendingWarning(null);
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : "Could not add card.";
      if (target.source === "basic-land") {
        setLandError(msg);
      } else {
        setError(msg);
      }
    } finally {
      setConfirmingWarning(false);
    }
  };

  return (
    <div
      ref={containerRef}
      className="cyber-panel relative space-y-3 rounded-xl p-3.5 sm:p-4"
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
                setQuantity(
                  Math.max(1, Math.min(99, Number(e.target.value) || 1))
                )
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

      {/* Color Identity Warning Banner */}
      {pendingWarning && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-lg border border-cyber-orange/70 bg-cyber-orange/15 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="min-w-0 text-xs text-ink">
            <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-cyber-orange uppercase">
              Color Identity Warning
            </p>
            <p className="mt-1 text-ink/90">
              <strong className="text-ink">{pendingWarning.cardName}</strong> (
              {formatColorIdentityLabel(pendingWarning.cardColors)}) is outside
              your commander&apos;s color identity (
              {formatColorIdentityLabel(pendingWarning.allowedColors)}).
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={confirmingWarning}
              onClick={() => setPendingWarning(null)}
              className="cursor-pointer rounded-md border border-cyber-indigo bg-void/80 px-3 py-1.5 font-mono text-[11px] text-ink-muted transition-colors hover:text-ink disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={confirmingWarning}
              onClick={handleConfirmPendingWarning}
              className="cursor-pointer rounded-md border border-cyber-orange/80 bg-cyber-orange px-3 py-1.5 font-mono text-[11px] font-semibold text-void transition-all hover:brightness-110 disabled:opacity-50"
            >
              {confirmingWarning ? "Adding..." : "Add Anyway"}
            </button>
          </div>
        </div>
      )}

      {/* Quick Basic Lands Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-cyber-indigo/50 pt-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 font-mono text-[11px] tracking-[0.14em] text-ink-muted uppercase">
            Basic Lands
          </span>
          {BASIC_LANDS.map((land) => {
            const isOffIdentity =
              deckFormat === "COMMANDER" &&
              commanderAllowedColors !== null &&
              getDisallowedColorIdentity(
                land.colorIdentity,
                commanderAllowedColors
              ).length > 0;

            return (
              <button
                key={land.name}
                type="button"
                disabled={addingLand !== null}
                title={
                  isOffIdentity
                    ? `${land.name} (${land.code}) is outside your commander's color identity`
                    : undefined
                }
                onClick={() => handleQuickAddBasicLand(land)}
                aria-label={`Add ${landQty} ${land.name}`}
                className={`cursor-pointer rounded-md border bg-void/75 px-2.5 py-1 font-mono text-[11px] transition-colors disabled:opacity-50 ${
                  land.accent
                } ${isOffIdentity ? "opacity-55" : ""}`}
              >
                {addingLand === land.name ? "..." : `+${landQty} ${land.name}`}
              </button>
            );
          })}
        </div>

        <div
          className="flex items-center gap-1"
          role="group"
          aria-label="Basic land quantity"
        >
          {LAND_QTY_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              aria-pressed={landQty === preset}
              onClick={() => setLandQty(preset)}
              className={`cursor-pointer rounded border px-2 py-0.5 font-mono text-[10px] transition-colors ${
                landQty === preset
                  ? "border-cyber-cyan/70 bg-cyber-cyan/15 text-cyber-cyan"
                  : "border-cyber-indigo/70 bg-void/60 text-ink-muted hover:text-ink"
              }`}
            >
              x{preset}
            </button>
          ))}
        </div>
      </div>

      {landError && (
        <p role="alert" className="text-xs text-cyber-orange">
          {landError}
        </p>
      )}

      {isOpen && trimmed.length >= 2 && (
        <div className="cyber-panel cyber-glow-cyan absolute right-0 left-0 z-30 mt-1 max-h-72 overflow-y-auto rounded-xl p-1.5 shadow-2xl">
          {error ? (
            <p className="px-3 py-3 text-xs text-cyber-orange">{error}</p>
          ) : results.length === 0 && !isSearching ? (
            <p className="px-3 py-3 text-xs text-ink-muted">
              No cards matching &ldquo;{trimmed}&rdquo;.
            </p>
          ) : (
            <ul className="space-y-0.5">
              {results.map((card) => {
                const { maxCopies, atCopyLimit, effectiveQty } =
                  getCopyConstraint(card);
                const disallowedColors =
                  deckFormat === "COMMANDER" &&
                  zone === "MAINBOARD" &&
                  commanderAllowedColors !== null
                    ? getDisallowedColorIdentity(
                        card.cardColorIdentity,
                        commanderAllowedColors
                      )
                    : [];

                return (
                  <li key={card.cardId}>
                    <button
                      type="button"
                      disabled={addingCardId === card.cardId || atCopyLimit}
                      onClick={() => handleSelectCard(card)}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-cyber-indigo/40 disabled:cursor-not-allowed disabled:opacity-50"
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
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-sm font-medium text-ink">
                              {card.flavorName ? (
                                <>
                                  {card.flavorName}{" "}
                                  <span className="font-normal text-ink-muted">
                                    ({card.cardName})
                                  </span>
                                </>
                              ) : (
                                card.cardName
                              )}
                            </p>
                            {disallowedColors.length > 0 && (
                              <span className="shrink-0 rounded border border-cyber-orange/70 bg-cyber-orange/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-cyber-orange">
                                Off-ID ({disallowedColors.join(",")})
                              </span>
                            )}
                          </div>
                          <p className="truncate text-xs text-ink-muted">
                            {card.cardType ?? "Card"}
                            {card.cardSet
                              ? ` · ${card.cardSet.toUpperCase()}`
                              : ""}
                          </p>
                        </div>
                      </div>
                      {atCopyLimit ? (
                        <span className="shrink-0 rounded border border-cyber-indigo bg-void/70 px-2 py-0.5 font-mono text-[11px] text-ink-muted">
                          {maxCopies === 1
                            ? "In deck (1 max)"
                            : `Max ${maxCopies} in deck`}
                        </span>
                      ) : (
                        <span className="shrink-0 rounded border border-cyber-cyan/50 bg-cyber-cyan/10 px-2 py-0.5 font-mono text-[11px] text-cyber-cyan">
                          {addingCardId === card.cardId
                            ? "Adding..."
                            : `+${effectiveQty} ${zone.toLowerCase()}`}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
