"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { UserInventory } from "@/lib/api-types";
import {
  INVENTORY_CARD_SEARCH_QUERY,
  type InventorySearchCard,
} from "@/lib/collection-queries";
import { ApiError, graphqlRequest } from "@/lib/graphql-client";

type FoilFilter = "ALL" | "FOIL" | "NON_FOIL";

interface CollectionCardsTabProps {
  inventory: UserInventory[];
  busyKey: string | null;
  onAddCard: (cardId: string, quantity: number, isFoil: boolean) => Promise<void>;
  onUpdateQuantity: (
    cardId: string,
    quantity: number,
    isFoil: boolean
  ) => Promise<void>;
  onRemoveEntry: (cardId: string, isFoil: boolean) => Promise<void>;
}

export function CollectionCardsTab({
  inventory,
  busyKey,
  onAddCard,
  onUpdateQuantity,
  onRemoveEntry,
}: CollectionCardsTabProps) {
  // Quick-add search state
  const [searchQuery, setSearchQuery] = useState("");
  const [addQuantity, setAddQuantity] = useState(1);
  const [addFoil, setAddFoil] = useState(false);
  const [searchResults, setSearchResults] = useState<InventorySearchCard[]>([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Owned list filter state
  const [ownedFilter, setOwnedFilter] = useState("");
  const [foilFilter, setFoilFilter] = useState<FoilFilter>("ALL");

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const seqRef = useRef(0);

  const trimmedSearch = searchQuery.trim();

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  useEffect(() => {
    if (trimmedSearch.length < 2) {
      seqRef.current += 1;
      setSearchResults([]);
      setSearching(false);
      setSearchError(null);
      return;
    }

    const seq = ++seqRef.current;
    setSearching(true);
    setSearchError(null);

    const timer = window.setTimeout(async () => {
      try {
        const data = await graphqlRequest<{
          searchCardsByName: InventorySearchCard[];
        }>(
          INVENTORY_CARD_SEARCH_QUERY,
          { cardName: trimmedSearch },
          { token: null, skipUnauthorizedHandler: true }
        );
        if (seqRef.current === seq) {
          setSearchResults(data.searchCardsByName);
          setDropdownOpen(true);
        }
      } catch (err) {
        if (seqRef.current === seq) {
          setSearchResults([]);
          setSearchError(
            err instanceof ApiError ? err.message : "Card search failed."
          );
          setDropdownOpen(true);
        }
      } finally {
        if (seqRef.current === seq) {
          setSearching(false);
        }
      }
    }, 250);

    return () => window.clearTimeout(timer);
  }, [trimmedSearch]);

  const handleQuickAdd = async (card: InventorySearchCard) => {
    const submittedSearch = searchQuery;
    setAddingId(card.cardId);
    setSearchError(null);
    try {
      await onAddCard(card.cardId, addQuantity, addFoil);
      setSearchQuery((current) =>
        current === submittedSearch ? "" : current
      );
      setSearchResults([]);
      setDropdownOpen(false);
    } catch (err) {
      setSearchError(
        err instanceof ApiError ? err.message : "Could not add card to collection."
      );
    } finally {
      setAddingId(null);
    }
  };

  const filteredInventory = useMemo(() => {
    const needle = ownedFilter.trim().toLowerCase();
    return [...inventory]
      .filter((entry) => {
        if (foilFilter === "FOIL" && !entry.isFoil) return false;
        if (foilFilter === "NON_FOIL" && entry.isFoil) return false;
        if (!needle) return true;
        return (
          entry.card.cardName.toLowerCase().includes(needle) ||
          (entry.card.cardSet ?? "").toLowerCase().includes(needle) ||
          (entry.card.cardSetName ?? "").toLowerCase().includes(needle)
        );
      })
      .sort((a, b) => {
        const nameCmp = a.card.cardName.localeCompare(b.card.cardName);
        if (nameCmp !== 0) return nameCmp;
        if (a.isFoil !== b.isFoil) return a.isFoil ? 1 : -1;
        return (a.card.cardSet ?? "").localeCompare(b.card.cardSet ?? "");
      });
  }, [inventory, ownedFilter, foilFilter]);

  const totalCopies = useMemo(
    () => inventory.reduce((sum, item) => sum + item.quantity, 0),
    [inventory]
  );

  return (
    <div className="space-y-5">
      {/* Quick-add printing to inventory */}
      <div
        ref={searchContainerRef}
        className="cyber-panel relative rounded-xl p-4"
      >
        <p className="mb-2.5 font-mono text-[11px] tracking-[0.18em] text-cyber-cyan uppercase">
          Add Cards to Inventory
        </p>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <input
              type="search"
              aria-label="Search cards to add to inventory"
              value={searchQuery}
              onFocus={() => {
                if (trimmedSearch.length >= 2) setDropdownOpen(true);
              }}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setDropdownOpen(e.target.value.trim().length >= 2);
              }}
              placeholder="Search by card name (shows all printings)..."
              className="w-full rounded-lg border border-cyber-indigo bg-void/90 px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted/60 focus:border-cyber-cyan focus:outline-none"
            />
            {searching && (
              <span className="absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 animate-spin rounded-full border-2 border-cyber-indigo border-t-cyber-cyan" />
            )}
          </div>

          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 font-mono text-xs text-ink-muted">
              <span>Qty</span>
              <input
                type="number"
                min={1}
                max={999}
                aria-label="Inventory quantity to add"
                value={addQuantity}
                onChange={(e) =>
                  setAddQuantity(
                    Math.max(1, Math.min(999, Number(e.target.value) || 1))
                  )
                }
                className="w-16 rounded-lg border border-cyber-indigo bg-void/90 px-2 py-2 text-center font-mono text-xs text-ink focus:border-cyber-cyan focus:outline-none"
              />
            </label>

            <button
              type="button"
              aria-pressed={addFoil}
              onClick={() => setAddFoil((prev) => !prev)}
              className={`cursor-pointer rounded-lg border px-3 py-2 font-mono text-xs transition-all ${
                addFoil
                  ? "border-cyber-yellow/80 bg-cyber-yellow/20 text-cyber-yellow"
                  : "border-cyber-indigo bg-void/90 text-ink-muted hover:text-ink"
              }`}
            >
              {addFoil ? "★ Foil" : "Non-foil"}
            </button>
          </div>
        </div>

        {dropdownOpen && trimmedSearch.length >= 2 && (
          <div className="cyber-panel cyber-glow-cyan absolute right-0 left-0 z-30 mt-2 max-h-72 overflow-y-auto rounded-xl p-1.5 shadow-2xl">
            {searchError ? (
              <p className="px-3 py-3 text-xs text-cyber-orange">
                {searchError}
              </p>
            ) : searchResults.length === 0 && !searching ? (
              <p className="px-3 py-3 text-xs text-ink-muted">
                No printings matching &ldquo;{trimmedSearch}&rdquo;.
              </p>
            ) : (
              <ul className="space-y-0.5">
                {searchResults.map((card) => (
                  <li key={card.cardId}>
                    <button
                      type="button"
                      disabled={addingId === card.cardId}
                      onClick={() => handleQuickAdd(card)}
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
                            {card.cardSet ? card.cardSet.toUpperCase() : "SET"}
                            {card.cardSetName ? ` · ${card.cardSetName}` : ""}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded border px-2 py-0.5 font-mono text-[11px] ${
                          addFoil
                            ? "border-cyber-yellow/60 bg-cyber-yellow/15 text-cyber-yellow"
                            : "border-cyber-cyan/50 bg-cyber-cyan/10 text-cyber-cyan"
                        }`}
                      >
                        {addingId === card.cardId
                          ? "Adding..."
                          : `+${addQuantity}${addFoil ? " Foil" : ""}`}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Filter bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <input
            type="search"
            aria-label="Filter owned cards"
            value={ownedFilter}
            onChange={(e) => setOwnedFilter(e.target.value)}
            placeholder="Filter your cards by name or set..."
            className="w-full max-w-xs rounded-lg border border-cyber-indigo bg-surface/80 px-3 py-1.5 text-xs text-ink placeholder:text-ink-muted/60 focus:border-cyber-cyan focus:outline-none"
          />
          <div className="flex items-center gap-1">
            {(
              [
                { value: "ALL", label: "All" },
                { value: "NON_FOIL", label: "Non-foil" },
                { value: "FOIL", label: "Foil" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={foilFilter === opt.value}
                onClick={() => setFoilFilter(opt.value)}
                className={`cursor-pointer rounded-md border px-2.5 py-1 font-mono text-[11px] transition-all ${
                  foilFilter === opt.value
                    ? "border-cyber-cyan/70 bg-cyber-cyan/15 text-cyber-cyan"
                    : "border-cyber-indigo/80 bg-surface/70 text-ink-muted hover:text-ink"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <p className="font-mono text-xs text-ink-muted">
          {inventory.length} {inventory.length === 1 ? "entry" : "entries"} ·{" "}
          <span className="text-ink">{totalCopies}</span> total copies
        </p>
      </div>

      {/* Inventory table */}
      {filteredInventory.length === 0 ? (
        <div className="cyber-panel rounded-xl px-6 py-12 text-center">
          <p className="font-mono text-xs tracking-[0.2em] text-cyber-blue uppercase">
            {inventory.length === 0 ? "Empty Inventory" : "No Matching Cards"}
          </p>
          <p className="mt-2 text-sm text-ink-muted">
            {inventory.length === 0
              ? "Search for any card above, or open any deck and click + Add to collection in the sidebar to add an entire deck at once."
              : "Try adjusting your search or foil filter."}
          </p>
        </div>
      ) : (
        <div className="cyber-panel overflow-hidden rounded-xl">
          <ul className="divide-y divide-cyber-indigo/50">
            {filteredInventory.map((entry) => {
              const rowKey = `${entry.cardId}:${entry.isFoil ? "foil" : "normal"}`;
              const isBusy = busyKey === rowKey;
              return (
                <li
                  key={rowKey}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-cyber-indigo/25"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Link
                      href={`/cards/${entry.card.cardId}`}
                      className="relative h-11 w-8 shrink-0 overflow-hidden rounded border border-cyber-indigo/80 bg-void"
                    >
                      {entry.card.imageUriSmall ? (
                        <Image
                          src={entry.card.imageUriSmall}
                          alt={entry.card.cardName}
                          fill
                          sizes="32px"
                          className="object-cover"
                        />
                      ) : null}
                    </Link>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/cards/${entry.card.cardId}`}
                          className="truncate text-sm font-medium text-ink transition-colors hover:text-cyber-cyan"
                        >
                          {entry.card.cardName}
                        </Link>
                        {entry.isFoil && (
                          <span className="shrink-0 rounded border border-cyber-yellow/60 bg-cyber-yellow/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-cyber-yellow uppercase">
                            Foil
                          </span>
                        )}
                      </div>
                      <p className="truncate font-mono text-[11px] text-ink-muted">
                        {entry.card.cardSet
                          ? entry.card.cardSet.toUpperCase()
                          : "SET"}
                        {entry.card.cardSetName
                          ? ` · ${entry.card.cardSetName}`
                          : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      aria-label={`Decrease ${entry.card.cardName} quantity`}
                      onClick={() =>
                        onUpdateQuantity(
                          entry.cardId,
                          entry.quantity - 1,
                          entry.isFoil
                        )
                      }
                      className="flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-cyber-indigo bg-void/80 font-mono text-xs text-ink-muted hover:border-cyber-orange hover:text-cyber-orange disabled:opacity-40"
                    >
                      -
                    </button>
                    <span className="w-8 text-center font-mono text-sm font-semibold text-cyber-cyan">
                      {entry.quantity}
                    </span>
                    <button
                      type="button"
                      disabled={isBusy}
                      aria-label={`Increase ${entry.card.cardName} quantity`}
                      onClick={() =>
                        onUpdateQuantity(
                          entry.cardId,
                          entry.quantity + 1,
                          entry.isFoil
                        )
                      }
                      className="flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-cyber-indigo bg-void/80 font-mono text-xs text-ink-muted hover:border-cyber-cyan hover:text-cyber-cyan disabled:opacity-40"
                    >
                      +
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      aria-label={`Remove ${entry.card.cardName} from inventory`}
                      onClick={() => onRemoveEntry(entry.cardId, entry.isFoil)}
                      className="ml-1 cursor-pointer rounded border border-cyber-indigo/70 px-2 py-1 font-mono text-[11px] text-ink-muted hover:border-cyber-orange/70 hover:text-cyber-orange disabled:opacity-40"
                    >
                      Remove
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
