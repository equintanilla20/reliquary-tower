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
type CollectionViewMode = "grid" | "list";

const GRID_PAGE_SIZE_OPTIONS = [20, 40, 60, 100] as const;
const LIST_PAGE_SIZE_OPTIONS = [25, 50, 100] as const;
const DEFAULT_GRID_PAGE_SIZE = 20;
const DEFAULT_LIST_PAGE_SIZE = 25;

const VIEW_MODE_STORAGE_KEY = "reliquary_collection_view_mode";
const GRID_PAGE_SIZE_STORAGE_KEY = "reliquary_collection_grid_page_size";
const LIST_PAGE_SIZE_STORAGE_KEY = "reliquary_collection_list_page_size";

function readStoredViewMode(): CollectionViewMode {
  if (typeof window === "undefined") return "grid";
  try {
    const raw = window.localStorage.getItem(VIEW_MODE_STORAGE_KEY);
    return raw === "list" ? "list" : "grid";
  } catch {
    return "grid";
  }
}

function readStoredPageSize(
  key: string,
  allowed: readonly number[],
  fallback: number
): number {
  if (typeof window === "undefined") return fallback;
  try {
    const parsed = Number(window.localStorage.getItem(key));
    return allowed.includes(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function persistPreference(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

function getVisiblePageTokens(
  currentPage: number,
  totalPages: number
): Array<number | "ellipsis"> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  const tokens: Array<number | "ellipsis"> = [1];
  const windowStart = Math.max(2, currentPage - 1);
  const windowEnd = Math.min(totalPages - 1, currentPage + 1);

  if (windowStart > 2) tokens.push("ellipsis");
  for (let p = windowStart; p <= windowEnd; p += 1) {
    tokens.push(p);
  }
  if (windowEnd < totalPages - 1) tokens.push("ellipsis");
  tokens.push(totalPages);
  return tokens;
}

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

  // Owned list filter, view mode, and pagination state
  const [ownedFilter, setOwnedFilter] = useState("");
  const [foilFilter, setFoilFilter] = useState<FoilFilter>("ALL");
  const [viewMode, setViewMode] = useState<CollectionViewMode>(() =>
    readStoredViewMode()
  );
  const [gridPageSize, setGridPageSize] = useState<number>(() =>
    readStoredPageSize(
      GRID_PAGE_SIZE_STORAGE_KEY,
      GRID_PAGE_SIZE_OPTIONS,
      DEFAULT_GRID_PAGE_SIZE
    )
  );
  const [listPageSize, setListPageSize] = useState<number>(() =>
    readStoredPageSize(
      LIST_PAGE_SIZE_STORAGE_KEY,
      LIST_PAGE_SIZE_OPTIONS,
      DEFAULT_LIST_PAGE_SIZE
    )
  );
  const [currentPage, setCurrentPage] = useState(1);

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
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

  const pageSize = viewMode === "grid" ? gridPageSize : listPageSize;
  const pageSizeOptions =
    viewMode === "grid" ? GRID_PAGE_SIZE_OPTIONS : LIST_PAGE_SIZE_OPTIONS;
  const totalPages = Math.max(1, Math.ceil(filteredInventory.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedInventory = useMemo(
    () => filteredInventory.slice(startIndex, startIndex + pageSize),
    [filteredInventory, startIndex, pageSize]
  );
  const showingFrom = filteredInventory.length === 0 ? 0 : startIndex + 1;
  const showingTo = Math.min(
    startIndex + paginatedInventory.length,
    filteredInventory.length
  );
  const visiblePageTokens = useMemo(
    () => getVisiblePageTokens(safePage, totalPages),
    [safePage, totalPages]
  );

  const handleViewModeChange = (nextMode: CollectionViewMode) => {
    if (nextMode === viewMode) return;
    setViewMode(nextMode);
    setCurrentPage(1);
    persistPreference(VIEW_MODE_STORAGE_KEY, nextMode);
  };

  const handlePageSizeChange = (nextSize: number) => {
    setCurrentPage(1);
    if (viewMode === "grid") {
      setGridPageSize(nextSize);
      persistPreference(GRID_PAGE_SIZE_STORAGE_KEY, String(nextSize));
    } else {
      setListPageSize(nextSize);
      persistPreference(LIST_PAGE_SIZE_STORAGE_KEY, String(nextSize));
    }
  };

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    setCurrentPage(clamped);
    toolbarRef.current?.scrollIntoView?.({
      behavior: "smooth",
      block: "nearest",
    });
  };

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

      {/* Filter, view switcher, and page size toolbar */}
      <div ref={toolbarRef} className="space-y-2.5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <input
              type="search"
              aria-label="Filter owned cards"
              value={ownedFilter}
              onChange={(e) => {
                setOwnedFilter(e.target.value);
                setCurrentPage(1);
              }}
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
                  onClick={() => {
                    setFoilFilter(opt.value);
                    setCurrentPage(1);
                  }}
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

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Collection view mode"
              className="inline-flex rounded-lg border border-cyber-indigo/80 bg-surface/70 p-0.5"
            >
              <button
                type="button"
                aria-pressed={viewMode === "grid"}
                onClick={() => handleViewModeChange("grid")}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 font-mono text-[11px] transition-all ${
                  viewMode === "grid"
                    ? "bg-cyber-cyan/15 text-cyber-cyan shadow-xs"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 16 16"
                  fill="currentColor"
                  className="h-3.5 w-3.5"
                >
                  <rect x="1.5" y="1.5" width="5" height="5" rx="1" />
                  <rect x="9.5" y="1.5" width="5" height="5" rx="1" />
                  <rect x="1.5" y="9.5" width="5" height="5" rx="1" />
                  <rect x="9.5" y="9.5" width="5" height="5" rx="1" />
                </svg>
                Grid
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "list"}
                onClick={() => handleViewModeChange("list")}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 font-mono text-[11px] transition-all ${
                  viewMode === "list"
                    ? "bg-cyber-cyan/15 text-cyber-cyan shadow-xs"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 16 16"
                  fill="currentColor"
                  className="h-3.5 w-3.5"
                >
                  <rect x="1.5" y="2.5" width="13" height="2" rx="0.75" />
                  <rect x="1.5" y="7" width="13" height="2" rx="0.75" />
                  <rect x="1.5" y="11.5" width="13" height="2" rx="0.75" />
                </svg>
                List
              </button>
            </div>

            <label className="flex items-center gap-1.5 font-mono text-[11px] text-ink-muted">
              <span className="sr-only">Cards per page</span>
              <select
                aria-label="Cards per page"
                value={pageSize}
                onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                className="cursor-pointer rounded-lg border border-cyber-indigo/80 bg-surface/80 px-2.5 py-1 font-mono text-[11px] text-ink focus:border-cyber-cyan focus:outline-none"
              >
                {pageSizeOptions.map((size) => (
                  <option key={size} value={size}>
                    {size} / page
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-ink-muted">
          <p>
            {filteredInventory.length > 0 ? (
              <>
                Showing{" "}
                <span className="text-ink">
                  {showingFrom}–{showingTo}
                </span>{" "}
                of <span className="text-ink">{filteredInventory.length}</span>
                {filteredInventory.length !== inventory.length
                  ? " matching"
                  : ""}
              </>
            ) : (
              "Showing 0 entries"
            )}
          </p>
          <p>
            {inventory.length} {inventory.length === 1 ? "entry" : "entries"} ·{" "}
            <span className="text-ink">{totalCopies}</span> total copies
          </p>
        </div>
      </div>

      {/* Inventory grid or detail list */}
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
      ) : viewMode === "grid" ? (
        <ul
          aria-label="Owned cards grid"
          className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
        >
          {paginatedInventory.map((entry) => {
            const rowKey = `${entry.cardId}:${entry.isFoil ? "foil" : "normal"}`;
            const isBusy = busyKey === rowKey;
            const cardImage =
              entry.card.imageUriNormal ?? entry.card.imageUriSmall;
            return (
              <li
                key={rowKey}
                className={`cyber-panel group flex flex-col overflow-hidden rounded-xl transition-all ${
                  entry.isFoil
                    ? "border-cyber-yellow/50 hover:border-cyber-yellow/80"
                    : "hover:border-cyber-cyan/60"
                }`}
              >
                <Link
                  href={`/cards/${entry.card.cardId}`}
                  className="relative block aspect-[488/680] w-full overflow-hidden bg-void"
                >
                  {cardImage ? (
                    <Image
                      src={cardImage}
                      alt={entry.card.cardName}
                      fill
                      sizes="(max-width: 640px) 50vw, (max-width: 768px) 33vw, (max-width: 1024px) 25vw, 20vw"
                      className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 border-b border-cyber-indigo/50 bg-void/90 px-3 text-center">
                      <span className="font-mono text-[10px] tracking-[0.18em] text-cyber-blue uppercase">
                        {entry.card.cardSet
                          ? entry.card.cardSet.toUpperCase()
                          : "MTG"}
                      </span>
                      <span className="text-[11px] text-ink-muted/70">
                        No card art
                      </span>
                    </div>
                  )}

                  {entry.card.cardSet && (
                    <span className="pointer-events-none absolute top-2 left-2 rounded border border-cyber-indigo/80 bg-void/85 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink uppercase backdrop-blur-xs">
                      {entry.card.cardSet.toUpperCase()}
                    </span>
                  )}

                  {entry.isFoil && (
                    <span className="pointer-events-none absolute top-2 right-2 rounded border border-cyber-yellow/70 bg-void/85 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-cyber-yellow uppercase backdrop-blur-xs">
                      Foil
                    </span>
                  )}
                </Link>

                <div className="flex flex-1 flex-col justify-between gap-2 p-2.5">
                  <div className="min-w-0">
                    <Link
                      href={`/cards/${entry.card.cardId}`}
                      className="block truncate text-xs font-medium text-ink transition-colors hover:text-cyber-cyan"
                      title={entry.card.cardName}
                    >
                      {entry.card.cardName}
                    </Link>
                    <p className="truncate font-mono text-[10px] text-ink-muted">
                      {entry.card.cardSetName ??
                        (entry.card.cardSet
                          ? entry.card.cardSet.toUpperCase()
                          : "SET")}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-1 border-t border-cyber-indigo/40 pt-2">
                    <div className="flex items-center gap-1">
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
                        className="flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-cyber-indigo bg-void/80 font-mono text-xs text-ink-muted hover:border-cyber-orange hover:text-cyber-orange disabled:opacity-40"
                      >
                        -
                      </button>
                      <span className="min-w-6 text-center font-mono text-xs font-semibold text-cyber-cyan">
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
                        className="flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-cyber-indigo bg-void/80 font-mono text-xs text-ink-muted hover:border-cyber-cyan hover:text-cyber-cyan disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      aria-label={`Remove ${entry.card.cardName} from inventory`}
                      title="Remove from inventory"
                      onClick={() => onRemoveEntry(entry.cardId, entry.isFoil)}
                      className="flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-cyber-indigo/70 font-mono text-xs text-ink-muted hover:border-cyber-orange/70 hover:text-cyber-orange disabled:opacity-40"
                    >
                      ×
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="cyber-panel overflow-hidden rounded-xl">
          <ul
            aria-label="Owned cards list"
            className="divide-y divide-cyber-indigo/50"
          >
            {paginatedInventory.map((entry) => {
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

      {/* Pagination controls */}
      {totalPages > 1 && (
        <nav
          aria-label="Collection pagination"
          className="flex flex-wrap items-center justify-between gap-3 pt-1"
        >
          <p className="font-mono text-xs text-ink-muted">
            Page <span className="text-ink">{safePage}</span> of{" "}
            <span className="text-ink">{totalPages}</span>
          </p>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => handlePageChange(safePage - 1)}
              className="cursor-pointer rounded-md border border-cyber-indigo/80 bg-surface/70 px-2.5 py-1 font-mono text-xs text-ink-muted transition-colors hover:border-cyber-cyan/60 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>

            {visiblePageTokens.map((token, idx) =>
              token === "ellipsis" ? (
                <span
                  key={`ellipsis-${idx}`}
                  className="px-1 font-mono text-xs text-ink-muted"
                >
                  …
                </span>
              ) : (
                <button
                  key={token}
                  type="button"
                  aria-current={token === safePage ? "page" : undefined}
                  onClick={() => handlePageChange(token)}
                  className={`min-w-7 cursor-pointer rounded-md border px-2 py-1 font-mono text-xs transition-all ${
                    token === safePage
                      ? "border-cyber-cyan/70 bg-cyber-cyan/15 font-semibold text-cyber-cyan"
                      : "border-cyber-indigo/80 bg-surface/70 text-ink-muted hover:border-cyber-cyan/50 hover:text-ink"
                  }`}
                >
                  {token}
                </button>
              )
            )}

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => handlePageChange(safePage + 1)}
              className="cursor-pointer rounded-md border border-cyber-indigo/80 bg-surface/70 px-2.5 py-1 font-mono text-xs text-ink-muted transition-colors hover:border-cyber-cyan/60 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
