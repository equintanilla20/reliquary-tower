"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import type {
  DeckFormat,
  DeckVisibility,
  UserInventory,
} from "@/lib/api-types";
import {
  ADD_CARD_TO_INVENTORY_MUTATION,
  COLLECTION_BUNDLE_QUERY,
  CREATE_DECK_MUTATION,
  REMOVE_CARD_FROM_INVENTORY_MUTATION,
  UPDATE_INVENTORY_QUANTITY_MUTATION,
  type CollectionBundleResponse,
} from "@/lib/collection-queries";
import { ADD_CARD_TO_DECK_MUTATION } from "@/lib/deck-queries";
import type { BrowserDeck } from "@/lib/discovery-queries";
import { ApiError, graphqlRequest } from "@/lib/graphql-client";
import { CollectionAccountTab } from "@/components/collection/CollectionAccountTab";
import { CollectionCardsTab } from "@/components/collection/CollectionCardsTab";
import { CollectionDecksTab } from "@/components/collection/CollectionDecksTab";
import { CreateDeckModal } from "@/components/collection/CreateDeckModal";

type CollectionTab = "decks" | "cards" | "account";

function readTabFromLocation(): CollectionTab {
  if (typeof window === "undefined") {
    return "decks";
  }
  const param = new URLSearchParams(window.location.search).get("tab");
  if (param === "cards" || param === "account" || param === "decks") {
    return param;
  }
  return "decks";
}

export function CollectionHubView() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading: authLoading, openAuthModal } =
    useAuth();

  const [activeTab, setActiveTab] = useState<CollectionTab>(readTabFromLocation);

  const selectTab = (tab: CollectionTab) => {
    setActiveTab(tab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (tab === "decks") {
        url.searchParams.delete("tab");
      } else {
        url.searchParams.set("tab", tab);
      }
      window.history.replaceState(null, "", `${url.pathname}${url.search}`);
    }
  };
  const [decks, setDecks] = useState<BrowserDeck[]>([]);
  const [inventory, setInventory] = useState<UserInventory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const loadCollection = useCallback(async () => {
    setError(null);
    try {
      const data = await graphqlRequest<CollectionBundleResponse>(
        COLLECTION_BUNDLE_QUERY
      );
      setDecks(data.myDecks);
      setInventory(data.myInventory);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not load your collection."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    setLoading(true);
    loadCollection();
  }, [authLoading, isAuthenticated, loadCollection]);

  const handleCreateDeck = async (input: {
    deckName: string;
    format: DeckFormat;
    visibility: DeckVisibility;
    commanderCardId?: string;
  }) => {
    const data = await graphqlRequest<{ createDeck: { deckId: string } }>(
      CREATE_DECK_MUTATION,
      {
        deckName: input.deckName,
        format: input.format,
        visibility: input.visibility,
      }
    );
    const newDeckId = data.createDeck.deckId;
    if (input.commanderCardId) {
      await graphqlRequest(ADD_CARD_TO_DECK_MUTATION, {
        deckId: newDeckId,
        cardId: input.commanderCardId,
        quantity: 1,
        zone: "COMMANDER",
      });
    }
    setCreateOpen(false);
    router.push(`/decks/${newDeckId}`);
  };

  const handleAddCard = async (
    cardId: string,
    quantity: number,
    isFoil: boolean
  ) => {
    setActionError(null);
    await graphqlRequest(ADD_CARD_TO_INVENTORY_MUTATION, {
      cardId,
      quantity,
      isFoil,
    });
    await loadCollection();
  };

  const handleUpdateQuantity = async (
    cardId: string,
    quantity: number,
    isFoil: boolean
  ) => {
    const key = `${cardId}:${isFoil ? "foil" : "normal"}`;
    setBusyKey(key);
    setActionError(null);
    try {
      await graphqlRequest(UPDATE_INVENTORY_QUANTITY_MUTATION, {
        cardId,
        quantity: Math.max(0, quantity),
        isFoil,
      });
      await loadCollection();
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "Could not update quantity."
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleRemoveEntry = async (cardId: string, isFoil: boolean) => {
    const key = `${cardId}:${isFoil ? "foil" : "normal"}`;
    setBusyKey(key);
    setActionError(null);
    try {
      await graphqlRequest(REMOVE_CARD_FROM_INVENTORY_MUTATION, {
        cardId,
        isFoil,
      });
      await loadCollection();
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "Could not remove card."
      );
    } finally {
      setBusyKey(null);
    }
  };

  if (authLoading) {
    return (
      <div className="space-y-6" aria-label="Loading collection">
        <div className="cyber-panel h-24 animate-pulse rounded-2xl" />
        <div className="cyber-panel h-72 animate-pulse rounded-xl" />
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return (
      <div className="cyber-panel rounded-2xl px-6 py-16 text-center">
        <p className="font-mono text-xs tracking-[0.22em] text-cyber-cyan uppercase">
          Collection Access Required
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-ink">
          Log in to manage your decks and cards
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
          Track physical copies, build public or private decks, and check
          collection ownership across every deck on Reliquary Tower.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => openAuthModal("login")}
            className="cursor-pointer rounded-lg border border-cyber-cyan/70 bg-cyber-cyan/10 px-4 py-2 text-sm font-medium text-cyber-cyan hover:bg-cyber-cyan/20"
          >
            Log in
          </button>
          <button
            type="button"
            onClick={() => openAuthModal("register")}
            className="cyber-glow-orange cursor-pointer rounded-lg bg-cyber-orange px-4 py-2 text-sm font-semibold text-void hover:brightness-110"
          >
            Sign up
          </button>
        </div>
      </div>
    );
  }

  const totalInventoryCopies = inventory.reduce(
    (sum, item) => sum + item.quantity,
    0
  );

  return (
    <div className="space-y-6">
      <header className="cyber-panel rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-xs tracking-[0.2em] text-cyber-cyan uppercase">
              Personal Vault
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              {user.username}&apos;s Collection
            </h1>
            <p className="mt-1 font-mono text-xs text-ink-muted">
              {decks.length} {decks.length === 1 ? "deck" : "decks"} ·{" "}
              {totalInventoryCopies}{" "}
              {totalInventoryCopies === 1 ? "card" : "cards"} tracked
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Collection sections"
            className="inline-flex rounded-lg border border-cyber-indigo/80 bg-void/80 p-1"
          >
            {(
              [
                { id: "decks", label: "Decks" },
                { id: "cards", label: "Cards" },
                { id: "account", label: "Account" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => selectTab(tab.id)}
                className={`cursor-pointer rounded-md px-4 py-1.5 font-mono text-xs font-medium transition-all ${
                  activeTab === tab.id
                    ? "bg-elevated text-cyber-cyan ring-1 ring-cyber-cyan/40"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            ))}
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

      {error ? (
        <div
          role="alert"
          className="cyber-panel flex items-center justify-between gap-4 rounded-xl border-cyber-orange/60 px-6 py-6"
        >
          <p className="text-sm text-cyber-orange">{error}</p>
          <button
            type="button"
            onClick={() => loadCollection()}
            className="cursor-pointer rounded-lg border border-cyber-cyan/70 bg-cyber-cyan/10 px-4 py-2 font-mono text-xs text-cyber-cyan"
          >
            Retry
          </button>
        </div>
      ) : loading ? (
        <div className="cyber-panel h-64 animate-pulse rounded-xl" />
      ) : activeTab === "decks" ? (
        <CollectionDecksTab
          decks={decks}
          onOpenCreateDeck={() => setCreateOpen(true)}
        />
      ) : activeTab === "cards" ? (
        <CollectionCardsTab
          inventory={inventory}
          busyKey={busyKey}
          onAddCard={handleAddCard}
          onUpdateQuantity={handleUpdateQuantity}
          onRemoveEntry={handleRemoveEntry}
        />
      ) : (
        <CollectionAccountTab />
      )}

      <CreateDeckModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreate={handleCreateDeck}
      />
    </div>
  );
}
