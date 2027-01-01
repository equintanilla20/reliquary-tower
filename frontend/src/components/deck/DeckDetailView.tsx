"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import type {
  BulkInventoryResult,
  Deck,
  DeckCard,
  DeckCardOwnership,
  DeckFormat,
  DeckImportResult,
  DeckOwnershipSummary,
  DeckStats,
  DeckToInventoryMode,
  DeckValidationResult,
  DeckVisibility,
  DeckZone,
} from "@/lib/api-types";
import {
  formatDeckFormatLabel,
  formatRelativeDate,
  getDeckColorIdentity,
  getDeckPlayableCardCount,
  resolveCommanderMaxCopies,
} from "@/lib/deck-helpers";
import {
  ADD_CARD_TO_DECK_MUTATION,
  ADD_DECK_CARDS_TO_INVENTORY_MUTATION,
  CHANGE_DECK_CARD_PRINTING_MUTATION,
  DECK_DETAIL_BUNDLE_QUERY,
  DECK_OWNERSHIP_QUERY,
  DELETE_DECK_MUTATION,
  IMPORT_DECK_LIST_MUTATION,
  MOVE_CARD_ZONE_MUTATION,
  REMOVE_CARD_FROM_DECK_MUTATION,
  UPDATE_DECK_MUTATION,
  type DeckDetailBundleResponse,
} from "@/lib/deck-queries";
import { ApiError, graphqlRequest } from "@/lib/graphql-client";
import { ManaPips } from "@/components/ManaPips";
import { CommanderPickerModal } from "@/components/deck/CommanderPickerModal";
import { CommanderShowcase } from "@/components/deck/CommanderShowcase";
import { DeckAnalyticsSidebar } from "@/components/deck/DeckAnalyticsSidebar";
import { DeckCardGroups } from "@/components/deck/DeckCardGroups";
import {
  DeckSettingsModal,
  ImportExportModal,
  PrintingPickerModal,
} from "@/components/deck/DeckModals";
import { OwnerToolbar } from "@/components/deck/OwnerToolbar";

interface DeckDetailViewProps {
  deckId: string;
}

export function DeckDetailView({ deckId }: DeckDetailViewProps) {
  const router = useRouter();
  const {
    user,
    isAuthenticated,
    isLoading: authLoading,
    openAuthModal,
  } = useAuth();

  const [deck, setDeck] = useState<Deck | null>(null);
  const [validation, setValidation] = useState<DeckValidationResult | null>(null);
  const [stats, setStats] = useState<DeckStats | null>(null);
  const [ownership, setOwnership] = useState<DeckOwnershipSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyCardKey, setBusyCardKey] = useState<string | null>(null);

  const [previewCard, setPreviewCard] = useState<DeckCard | null>(null);
  const [printingTarget, setPrintingTarget] = useState<DeckCard | null>(null);
  const [commanderPickerOpen, setCommanderPickerOpen] = useState(false);
  const [replacingCommander, setReplacingCommander] = useState<DeckCard | null>(
    null
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [importExportTab, setImportExportTab] = useState<
    "import" | "export" | null
  >(null);

  const wasAuthenticatedRef = useRef(false);

  const loadDeckBundle = useCallback(async () => {
    setError(null);
    setNotFound(false);

    try {
      const bundle = await graphqlRequest<DeckDetailBundleResponse>(
        DECK_DETAIL_BUNDLE_QUERY,
        { deckId },
        { skipUnauthorizedHandler: true, retryAnonymousOn401: true }
      );

      if (!bundle.deckById) {
        setNotFound(true);
        setDeck(null);
        return;
      }

      setDeck(bundle.deckById);
      setValidation(bundle.validateDeck);
      setStats(bundle.deckStats);

      setPreviewCard((current) => {
        if (
          current &&
          bundle.deckById?.cards.some(
            (c) => c.cardId === current.cardId && c.zone === current.zone
          )
        ) {
          return current;
        }
        return (
          bundle.deckById?.cards.find((c) => c.zone === "COMMANDER") ??
          bundle.deckById?.cards[0] ??
          null
        );
      });
    } catch (err) {
      if (err instanceof ApiError && err.classification === "NOT_FOUND") {
        setNotFound(true);
        setDeck(null);
      } else {
        setError(
          err instanceof ApiError ? err.message : "Failed to load deck."
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, [deckId]);

  const loadOwnership = useCallback(async () => {
    if (!isAuthenticated) {
      setOwnership(null);
      return;
    }
    try {
      const data = await graphqlRequest<{ deckOwnership: DeckOwnershipSummary }>(
        DECK_OWNERSHIP_QUERY,
        { deckId }
      );
      setOwnership(data.deckOwnership);
    } catch {
      setOwnership(null);
    }
  }, [deckId, isAuthenticated]);

  useEffect(() => {
    if (authLoading) return;
    if (
      wasAuthenticatedRef.current &&
      !isAuthenticated &&
      deck?.visibility === "PRIVATE"
    ) {
      wasAuthenticatedRef.current = false;
      router.replace("/");
      return;
    }
    wasAuthenticatedRef.current = isAuthenticated;
    setIsLoading(true);
    loadDeckBundle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, isAuthenticated, loadDeckBundle]);

  useEffect(() => {
    if (authLoading || !deck) return;
    loadOwnership();
  }, [authLoading, deck, loadOwnership]);

  const refreshAll = useCallback(async () => {
    await loadDeckBundle();
    if (isAuthenticated) {
      await loadOwnership();
    }
  }, [loadDeckBundle, loadOwnership, isAuthenticated]);

  const isOwner = Boolean(
    isAuthenticated && user && deck && user.username === deck.username
  );

  const commanders = useMemo(
    () => (deck ? deck.cards.filter((c) => c.zone === "COMMANDER") : []),
    [deck]
  );

  const ownershipByRowKey = useMemo(() => {
    const map = new Map<string, DeckCardOwnership>();
    if (!ownership) return map;
    for (const row of ownership.cards) {
      map.set(`${row.zone}:${row.cardId}`, row);
    }
    return map;
  }, [ownership]);

  const handleAddCard = async (
    cardId: string,
    quantity: number,
    zone: DeckZone
  ) => {
    setActionError(null);
    await graphqlRequest(ADD_CARD_TO_DECK_MUTATION, {
      deckId,
      cardId,
      quantity,
      zone,
    });
    await refreshAll();
  };

  const handleIncrement = async (entry: DeckCard) => {
    if (deck && deck.format === "COMMANDER" && entry.zone === "MAINBOARD") {
      const maxCopies = resolveCommanderMaxCopies(entry.card);
      if (maxCopies !== null) {
        const currentTotal = deck.cards
          .filter(
            (c) =>
              c.zone !== "MAYBEBOARD" &&
              c.card.cardName.toLowerCase() ===
                entry.card.cardName.toLowerCase()
          )
          .reduce((sum, c) => sum + c.quantity, 0);
        if (currentTotal >= maxCopies) {
          return;
        }
      }
    }

    const key = `${entry.zone}:${entry.cardId}`;
    setBusyCardKey(key);
    setActionError(null);
    try {
      await graphqlRequest(ADD_CARD_TO_DECK_MUTATION, {
        deckId,
        cardId: entry.cardId,
        quantity: 1,
        zone: entry.zone,
      });
      await refreshAll();
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "Could not update card quantity."
      );
    } finally {
      setBusyCardKey(null);
    }
  };

  const handleDecrement = async (entry: DeckCard) => {
    const key = `${entry.zone}:${entry.cardId}`;
    setBusyCardKey(key);
    setActionError(null);
    try {
      await graphqlRequest(REMOVE_CARD_FROM_DECK_MUTATION, {
        deckId,
        cardId: entry.cardId,
        quantity: 1,
        zone: entry.zone,
      });
      await refreshAll();
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "Could not remove card."
      );
    } finally {
      setBusyCardKey(null);
    }
  };

  const handleMoveZone = async (entry: DeckCard, toZone: DeckZone) => {
    if (entry.zone === toZone) return;
    const key = `${entry.zone}:${entry.cardId}`;
    setBusyCardKey(key);
    setActionError(null);
    try {
      await graphqlRequest(MOVE_CARD_ZONE_MUTATION, {
        deckId,
        cardId: entry.cardId,
        fromZone: entry.zone,
        toZone,
      });
      await refreshAll();
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "Could not move card zone."
      );
    } finally {
      setBusyCardKey(null);
    }
  };

  const handleSelectPrinting = async (entry: DeckCard, newCardId: string) => {
    await graphqlRequest(CHANGE_DECK_CARD_PRINTING_MUTATION, {
      deckId,
      oldCardId: entry.cardId,
      newCardId,
      zone: entry.zone,
    });
    await refreshAll();
  };

  const handleSelectCommander = async (
    newCardId: string,
    replacing: DeckCard | null
  ) => {
    if (replacing && replacing.cardId === newCardId) {
      return;
    }
    if (replacing) {
      await graphqlRequest(REMOVE_CARD_FROM_DECK_MUTATION, {
        deckId,
        cardId: replacing.cardId,
        quantity: replacing.quantity,
        zone: "COMMANDER",
      });
    }
    await graphqlRequest(ADD_CARD_TO_DECK_MUTATION, {
      deckId,
      cardId: newCardId,
      quantity: 1,
      zone: "COMMANDER",
    });
    await refreshAll();
  };

  const handleSaveSettings = async (input: {
    deckName: string;
    format: DeckFormat;
    visibility: DeckVisibility;
    notes: string;
  }) => {
    await graphqlRequest(UPDATE_DECK_MUTATION, {
      deckId,
      deckName: input.deckName,
      format: input.format,
      visibility: input.visibility,
      notes: input.notes,
    });
    await refreshAll();
  };

  const handleDeleteDeck = async () => {
    await graphqlRequest(DELETE_DECK_MUTATION, { deckId });
    router.push("/collection");
  };

  const handleImportList = async (
    text: string,
    replaceExisting: boolean
  ): Promise<DeckImportResult> => {
    const data = await graphqlRequest<{ importDeckList: DeckImportResult }>(
      IMPORT_DECK_LIST_MUTATION,
      { deckId, text, replaceExisting }
    );
    await refreshAll();
    return data.importDeckList;
  };

  const handleAddDeckToCollection = async (
    mode: DeckToInventoryMode
  ): Promise<BulkInventoryResult> => {
    const data = await graphqlRequest<{
      addDeckCardsToInventory: BulkInventoryResult;
    }>(ADD_DECK_CARDS_TO_INVENTORY_MUTATION, { deckId, mode });
    await loadOwnership();
    return data.addDeckCardsToInventory;
  };

  if (isLoading) {
    return (
      <div className="space-y-6" aria-label="Loading deck">
        <div className="cyber-panel h-28 animate-pulse rounded-2xl" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="cyber-panel h-96 animate-pulse rounded-xl lg:col-span-8" />
          <div className="cyber-panel h-96 animate-pulse rounded-xl lg:col-span-4" />
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="cyber-panel rounded-2xl px-6 py-16 text-center">
        <p className="font-mono text-xs tracking-[0.2em] text-cyber-orange uppercase">
          404 · Deck Not Found
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-ink">
          This deck does not exist or is private
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
          If this is your private deck, log in to view and edit it.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {!isAuthenticated && (
            <button
              type="button"
              onClick={() =>
                openAuthModal("login", "Log in to view your private deck.")
              }
              className="cyber-glow-orange cursor-pointer rounded-lg bg-cyber-orange px-4 py-2 font-mono text-xs font-semibold text-void hover:brightness-110"
            >
              Log in
            </button>
          )}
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

  if (error || !deck) {
    return (
      <div
        role="alert"
        className="cyber-panel rounded-2xl border-cyber-orange/60 px-6 py-12 text-center"
      >
        <p className="text-sm font-medium text-cyber-orange">
          {error ?? "Unable to display deck."}
        </p>
        <button
          type="button"
          onClick={() => loadDeckBundle()}
          className="mt-4 cursor-pointer rounded-lg border border-cyber-cyan/70 bg-cyber-cyan/10 px-4 py-2 font-mono text-xs text-cyber-cyan hover:bg-cyber-cyan/20"
        >
          Retry
        </button>
      </div>
    );
  }

  const totalPlayable = getDeckPlayableCardCount(deck.cards);
  const colorIdentity = getDeckColorIdentity(deck.cards);

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="cyber-panel rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-cyber-orange/70 bg-cyber-orange/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold tracking-[0.14em] text-cyber-orange uppercase">
                {formatDeckFormatLabel(deck.format)}
              </span>
              {deck.visibility === "PRIVATE" && (
                <span className="rounded-md border border-cyber-yellow/70 bg-cyber-yellow/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold tracking-[0.14em] text-cyber-yellow uppercase">
                  Private
                </span>
              )}
              <ManaPips colors={colorIdentity} />
            </div>

            <h1 className="truncate text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              {deck.deckName}
            </h1>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-ink-muted">
              <Link
                href={`/users/${encodeURIComponent(deck.username)}`}
                className="text-cyber-cyan hover:underline"
              >
                @{deck.username}
              </Link>
              <span aria-hidden="true">·</span>
              <span>
                {totalPlayable} {totalPlayable === 1 ? "card" : "cards"}
              </span>
              <span aria-hidden="true">·</span>
              <span>Updated {formatRelativeDate(deck.updatedAt ?? deck.createdAt)}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setImportExportTab("export")}
              className="cursor-pointer rounded-lg border border-cyber-indigo bg-surface px-3.5 py-2 font-mono text-xs text-ink transition-colors hover:border-cyber-cyan hover:text-cyber-cyan"
            >
              Export
            </button>

            {isOwner && (
              <>
                <button
                  type="button"
                  onClick={() => setImportExportTab("import")}
                  className="cursor-pointer rounded-lg border border-cyber-indigo bg-surface px-3.5 py-2 font-mono text-xs text-ink transition-colors hover:border-cyber-cyan hover:text-cyber-cyan"
                >
                  Import
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="cursor-pointer rounded-lg border border-cyber-blue/70 bg-cyber-blue/15 px-3.5 py-2 font-mono text-xs font-medium text-ink transition-colors hover:border-cyber-cyan hover:text-cyber-cyan"
                >
                  Settings
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-cyber-orange/60 bg-cyber-orange/10 px-4 py-3 text-xs text-cyber-orange"
        >
          {actionError}
        </div>
      )}

      {/* Prominent Commander Showcase */}
      <CommanderShowcase
        deckFormat={deck.format}
        commanders={commanders}
        isOwner={isOwner}
        busyCardKey={busyCardKey}
        onSelectPreview={setPreviewCard}
        onAddCommander={() => {
          setReplacingCommander(null);
          setCommanderPickerOpen(true);
        }}
        onChangeCommander={(entry) => {
          setReplacingCommander(entry);
          setCommanderPickerOpen(true);
        }}
        onRemoveCommander={handleDecrement}
        onMoveToMainboard={(entry) => handleMoveZone(entry, "MAINBOARD")}
        onOpenPrintingPicker={setPrintingTarget}
      />

      {/* Owner Quick-Add Bar */}
      {isOwner && (
        <OwnerToolbar
          deckFormat={deck.format}
          deckCards={deck.cards}
          commanders={commanders}
          onAddCard={handleAddCard}
        />
      )}

      {/* Main Content Grid: Card Breakdown by Type + Sticky Analytics Sidebar */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <DeckCardGroups
            deckFormat={deck.format}
            cards={deck.cards}
            isOwner={isOwner}
            busyCardKey={busyCardKey}
            ownershipByRowKey={ownershipByRowKey}
            onSelectPreview={setPreviewCard}
            onIncrement={handleIncrement}
            onDecrement={handleDecrement}
            onMoveZone={handleMoveZone}
            onOpenPrintingPicker={setPrintingTarget}
          />
        </div>

        <div className="lg:sticky lg:top-20 lg:col-span-4 lg:self-start">
          <DeckAnalyticsSidebar
            previewCard={previewCard}
            validation={validation}
            stats={stats}
            ownership={ownership}
            notes={deck.notes}
            onAddDeckToCollection={
              isAuthenticated ? handleAddDeckToCollection : undefined
            }
          />
        </div>
      </div>

      {/* Modals */}
      <CommanderPickerModal
        open={commanderPickerOpen}
        replacingCommander={replacingCommander}
        onClose={() => {
          setCommanderPickerOpen(false);
          setReplacingCommander(null);
        }}
        onSelectCommander={handleSelectCommander}
        onRemoveCommander={handleDecrement}
      />
      <PrintingPickerModal
        entry={printingTarget}
        onClose={() => setPrintingTarget(null)}
        onSelectPrinting={handleSelectPrinting}
      />
      <DeckSettingsModal
        deck={deck}
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveSettings}
        onDelete={handleDeleteDeck}
      />
      <ImportExportModal
        deckId={deckId}
        initialTab={importExportTab}
        isOwner={isOwner}
        onClose={() => setImportExportTab(null)}
        onImport={handleImportList}
        onAddMissingToCollection={
          isAuthenticated
            ? () => handleAddDeckToCollection("MISSING_ONLY")
            : undefined
        }
      />
    </div>
  );
}
