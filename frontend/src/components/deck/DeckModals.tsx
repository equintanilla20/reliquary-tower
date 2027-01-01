"use client";

import Image from "next/image";
import { useEffect, useState, type FormEvent } from "react";
import type {
  BulkInventoryResult,
  Deck,
  DeckCard,
  DeckFormat,
  DeckImportResult,
  DeckVisibility,
} from "@/lib/api-types";
import {
  CARD_PRINTINGS_QUERY,
  EXPORT_DECK_LIST_QUERY,
  type PrintingOption,
} from "@/lib/deck-queries";
import { ApiError, graphqlRequest } from "@/lib/graphql-client";

interface PrintingPickerModalProps {
  entry: DeckCard | null;
  onClose: () => void;
  onSelectPrinting: (entry: DeckCard, newCardId: string) => Promise<void>;
}

export function PrintingPickerModal({
  entry,
  onClose,
  onSelectPrinting,
}: PrintingPickerModalProps) {
  const [printings, setPrintings] = useState<PrintingOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!entry) return;
    let active = true;
    setLoading(true);
    setError(null);

    graphqlRequest<{ cardPrintings: PrintingOption[] }>(
      CARD_PRINTINGS_QUERY,
      { cardName: entry.card.cardName },
      { token: null, skipUnauthorizedHandler: true }
    )
      .then((data) => {
        if (active) setPrintings(data.cardPrintings);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof ApiError ? err.message : "Failed to load printings."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [entry]);

  if (!entry) return null;

  const handleChoose = async (newCardId: string) => {
    if (newCardId === entry.cardId) {
      onClose();
      return;
    }
    setSavingId(newCardId);
    setError(null);
    try {
      await onSelectPrinting(entry, newCardId);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not change printing."
      );
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060711]/80 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Choose preferred printing"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cyber-panel flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl shadow-2xl">
        <div className="flex items-center justify-between border-b border-cyber-indigo/70 px-5 py-4">
          <div>
            <p className="font-mono text-[11px] tracking-[0.2em] text-cyber-yellow uppercase">
              Preferred Printing
            </p>
            <h2 className="mt-0.5 text-lg font-semibold text-ink">
              {entry.card.cardName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md border border-cyber-indigo/70 px-2.5 py-1 font-mono text-xs text-ink-muted hover:text-ink"
          >
            Close
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {error && (
            <p className="mb-4 rounded-lg border border-cyber-orange/60 bg-cyber-orange/10 px-3 py-2 text-xs text-cyber-orange">
              {error}
            </p>
          )}
          {loading ? (
            <p className="py-10 text-center font-mono text-xs text-ink-muted">
              Loading printings...
            </p>
          ) : printings.length === 0 ? (
            <p className="py-10 text-center text-sm text-ink-muted">
              No alternate printings found.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {printings.map((printing) => {
                const isCurrent = printing.cardId === entry.cardId;
                const img = printing.imageUriNormal ?? printing.imageUriSmall;
                return (
                  <button
                    key={printing.cardId}
                    type="button"
                    disabled={savingId !== null}
                    onClick={() => handleChoose(printing.cardId)}
                    className={`cursor-pointer overflow-hidden rounded-lg border p-2 text-left transition-all ${
                      isCurrent
                        ? "border-cyber-cyan bg-cyber-cyan/10"
                        : "border-cyber-indigo/80 bg-void/70 hover:border-cyber-yellow"
                    }`}
                  >
                    <div className="relative aspect-[488/680] w-full overflow-hidden rounded bg-surface">
                      {img ? (
                        <Image
                          src={img}
                          alt={`${printing.cardName} (${printing.cardSet ?? ""})`}
                          fill
                          sizes="180px"
                          className="object-cover"
                        />
                      ) : null}
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-1 font-mono text-[11px]">
                      <span className="truncate font-semibold text-ink uppercase">
                        {printing.cardSet ?? "SET"}
                        {printing.collectorNumber
                          ? ` #${printing.collectorNumber}`
                          : ""}
                      </span>
                      {isCurrent && (
                        <span className="text-cyber-cyan">Active</span>
                      )}
                    </div>
                    {printing.flavorName && (
                      <p className="truncate text-[11px] font-medium text-cyber-yellow/90">
                        {printing.flavorName}
                      </p>
                    )}
                    {printing.cardSetName && (
                      <p className="truncate text-[11px] text-ink-muted">
                        {printing.cardSetName}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface DeckSettingsModalProps {
  deck: Deck;
  open: boolean;
  onClose: () => void;
  onSave: (input: {
    deckName: string;
    format: DeckFormat;
    visibility: DeckVisibility;
    notes: string;
  }) => Promise<void>;
  onDelete: () => Promise<void>;
}

export function DeckSettingsModal({
  deck,
  open,
  onClose,
  onSave,
  onDelete,
}: DeckSettingsModalProps) {
  const [deckName, setDeckName] = useState(deck.deckName);
  const [format, setFormat] = useState<DeckFormat>(deck.format);
  const [visibility, setVisibility] = useState<DeckVisibility>(deck.visibility);
  const [notes, setNotes] = useState(deck.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDeckName(deck.deckName);
      setFormat(deck.format);
      setVisibility(deck.visibility);
      setNotes(deck.notes ?? "");
      setConfirmDelete(false);
      setError(null);
    }
  }, [open, deck]);

  if (!open) return null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmedName = deckName.trim();
    if (!trimmedName) {
      setError("Deck name cannot be blank.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave({
        deckName: trimmedName,
        format,
        visibility,
        notes,
      });
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update deck.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setSaving(true);
    setError(null);
    try {
      await onDelete();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete deck.");
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060711]/80 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Deck settings"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cyber-panel w-full max-w-lg overflow-hidden rounded-xl shadow-2xl">
        <div className="flex items-center justify-between border-b border-cyber-indigo/70 px-6 py-4">
          <h2 className="text-lg font-semibold text-ink">Deck Settings</h2>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md border border-cyber-indigo/70 px-2.5 py-1 font-mono text-xs text-ink-muted hover:text-ink"
          >
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <p className="rounded-lg border border-cyber-orange/60 bg-cyber-orange/10 px-3 py-2 text-xs text-cyber-orange">
              {error}
            </p>
          )}

          <div>
            <label
              htmlFor="settings-deck-name"
              className="mb-1.5 block font-mono text-xs text-ink-muted"
            >
              DECK NAME
            </label>
            <input
              id="settings-deck-name"
              type="text"
              maxLength={100}
              value={deckName}
              onChange={(e) => setDeckName(e.target.value)}
              className="w-full rounded-lg border border-cyber-indigo bg-void/90 px-3.5 py-2 text-sm text-ink focus:border-cyber-cyan focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-format"
                className="mb-1.5 block font-mono text-xs text-ink-muted"
              >
                FORMAT
              </label>
              <select
                id="settings-format"
                value={format}
                onChange={(e) => setFormat(e.target.value as DeckFormat)}
                className="w-full cursor-pointer rounded-lg border border-cyber-indigo bg-void/90 px-3 py-2 text-sm text-ink focus:border-cyber-cyan focus:outline-none"
              >
                <option value="COMMANDER" className="bg-surface">
                  Commander
                </option>
                <option value="STANDARD" className="bg-surface">
                  Standard
                </option>
                <option value="CASUAL" className="bg-surface">
                  Casual
                </option>
              </select>
            </div>

            <div>
              <span className="mb-1.5 block font-mono text-xs text-ink-muted">
                VISIBILITY
              </span>
              <div className="grid grid-cols-2 rounded-lg border border-cyber-indigo bg-void/90 p-1">
                {(["PUBLIC", "PRIVATE"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setVisibility(mode)}
                    className={`cursor-pointer rounded py-1 font-mono text-xs transition-all ${
                      visibility === mode
                        ? mode === "PUBLIC"
                          ? "bg-cyber-cyan/20 text-cyber-cyan"
                          : "bg-cyber-yellow/20 text-cyber-yellow"
                        : "text-ink-muted hover:text-ink"
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="settings-notes"
              className="mb-1.5 block font-mono text-xs text-ink-muted"
            >
              NOTES / PRIMER
            </label>
            <textarea
              id="settings-notes"
              rows={4}
              maxLength={2000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Game plan, wincons, or upgrade ideas..."
              className="w-full rounded-lg border border-cyber-indigo bg-void/90 px-3.5 py-2 text-sm text-ink placeholder:text-ink-muted/50 focus:border-cyber-cyan focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between border-t border-cyber-indigo/60 pt-4">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="cursor-pointer font-mono text-xs text-ink-muted transition-colors hover:text-cyber-orange"
              >
                Delete deck
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleDelete}
                  className="cursor-pointer rounded-md border border-cyber-orange bg-cyber-orange/20 px-3 py-1 font-mono text-xs text-cyber-orange hover:bg-cyber-orange/30"
                >
                  Confirm delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="cursor-pointer font-mono text-xs text-ink-muted hover:text-ink"
                >
                  Cancel
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="cyber-glow-orange cursor-pointer rounded-lg bg-cyber-orange px-4 py-2 text-sm font-semibold text-void transition-all hover:brightness-110 disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface ImportExportModalProps {
  deckId: string;
  initialTab: "import" | "export" | null;
  isOwner: boolean;
  onClose: () => void;
  onImport: (text: string, replaceExisting: boolean) => Promise<DeckImportResult>;
  onAddMissingToCollection?: () => Promise<BulkInventoryResult>;
}

export function ImportExportModal({
  deckId,
  initialTab,
  isOwner,
  onClose,
  onImport,
  onAddMissingToCollection,
}: ImportExportModalProps) {
  const [tab, setTab] = useState<"import" | "export">(initialTab ?? "export");
  const [exportText, setExportText] = useState("");
  const [exportLoading, setExportLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [importText, setImportText] = useState("");
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [alsoAddToCollection, setAlsoAddToCollection] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<DeckImportResult | null>(
    null
  );
  const [collectionAddedCopies, setCollectionAddedCopies] = useState<
    number | null
  >(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialTab) {
      setTab(initialTab);
      setError(null);
      setImportResult(null);
      setCollectionAddedCopies(null);
      setAlsoAddToCollection(false);
      setCopied(false);
    }
  }, [initialTab]);

  useEffect(() => {
    if (!initialTab || tab !== "export") return;
    let active = true;
    setExportLoading(true);
    setError(null);

    graphqlRequest<{ exportDeckList: string }>(
      EXPORT_DECK_LIST_QUERY,
      { deckId },
      { skipUnauthorizedHandler: true, retryAnonymousOn401: true }
    )
      .then((data) => {
        if (active) setExportText(data.exportDeckList);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof ApiError ? err.message : "Failed to export deck."
          );
        }
      })
      .finally(() => {
        if (active) setExportLoading(false);
      });

    return () => {
      active = false;
    };
  }, [initialTab, tab, deckId]);

  if (!initialTab) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(exportText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Clipboard copy failed. You can copy the text manually.");
    }
  };

  const handleImportSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!importText.trim()) {
      setError("Paste a deck list to import.");
      return;
    }
    setImporting(true);
    setError(null);
    setImportResult(null);
    setCollectionAddedCopies(null);
    try {
      const result = await onImport(importText, replaceExisting);
      setImportResult(result);
      if (alsoAddToCollection && onAddMissingToCollection) {
        const added = await onAddMissingToCollection();
        setCollectionAddedCopies(added.addedCopies);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Import failed.");
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#060711]/80 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Import or export deck list"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cyber-panel w-full max-w-xl overflow-hidden rounded-xl shadow-2xl">
        <div className="flex items-center justify-between border-b border-cyber-indigo/70 px-6 py-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab("export")}
              className={`cursor-pointer rounded-md px-3 py-1 font-mono text-xs ${
                tab === "export"
                  ? "bg-cyber-cyan/15 text-cyber-cyan"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              Export
            </button>
            {isOwner && (
              <button
                type="button"
                onClick={() => setTab("import")}
                className={`cursor-pointer rounded-md px-3 py-1 font-mono text-xs ${
                  tab === "import"
                    ? "bg-cyber-cyan/15 text-cyber-cyan"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                Import
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md border border-cyber-indigo/70 px-2.5 py-1 font-mono text-xs text-ink-muted hover:text-ink"
          >
            Close
          </button>
        </div>

        <div className="p-6">
          {error && (
            <p className="mb-4 rounded-lg border border-cyber-orange/60 bg-cyber-orange/10 px-3 py-2 text-xs text-cyber-orange">
              {error}
            </p>
          )}

          {tab === "export" ? (
            <div className="space-y-4">
              <p className="text-xs text-ink-muted">
                Arena / Moxfield format preserving zones and saved printings.
              </p>
              <textarea
                readOnly
                rows={12}
                aria-label="Exported deck list"
                value={exportLoading ? "Generating export..." : exportText}
                className="w-full rounded-lg border border-cyber-indigo bg-void/90 p-3 font-mono text-xs text-ink focus:outline-none"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={exportLoading || !exportText}
                  onClick={handleCopy}
                  className="cursor-pointer rounded-lg border border-cyber-cyan/70 bg-cyber-cyan/15 px-4 py-2 font-mono text-xs font-semibold text-cyber-cyan hover:bg-cyber-cyan/25 disabled:opacity-50"
                >
                  {copied ? "Copied!" : "Copy to clipboard"}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleImportSubmit} className="space-y-4">
              <p className="text-xs text-ink-muted">
                Paste an Arena or Moxfield list (supports{" "}
                <code className="text-ink">Commander</code>,{" "}
                <code className="text-ink">Deck</code>,{" "}
                <code className="text-ink">Sideboard</code>,{" "}
                <code className="text-ink">Maybeboard</code>, and{" "}
                <code className="text-ink">(SET)</code> codes).
              </p>
              <textarea
                rows={10}
                aria-label="Deck list to import"
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder={"Commander\n1 Atraxa, Praetors' Voice\n\nDeck\n1 Sol Ring (CMD)"}
                className="w-full rounded-lg border border-cyber-indigo bg-void/90 p-3 font-mono text-xs text-ink placeholder:text-ink-muted/45 focus:border-cyber-cyan focus:outline-none"
              />

              <div className="space-y-2">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-muted">
                  <input
                    type="checkbox"
                    checked={replaceExisting}
                    onChange={(e) => setReplaceExisting(e.target.checked)}
                    className="accent-cyber-orange"
                  />
                  <span>Replace existing cards in this deck</span>
                </label>

                {onAddMissingToCollection && (
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-muted">
                    <input
                      type="checkbox"
                      checked={alsoAddToCollection}
                      onChange={(e) => setAlsoAddToCollection(e.target.checked)}
                      className="accent-cyber-cyan"
                    />
                    <span>Also add missing cards to my collection</span>
                  </label>
                )}
              </div>

              {importResult && (
                <div className="rounded-lg border border-cyber-cyan/50 bg-cyber-cyan/10 p-3 text-xs text-ink">
                  <p className="font-semibold text-cyber-cyan">
                    Imported {importResult.importedCount} cards.
                  </p>
                  {collectionAddedCopies !== null && (
                    <p className="mt-1 font-mono text-[11px] text-emerald-400">
                      {collectionAddedCopies === 0
                        ? "All imported cards were already in your collection."
                        : `Added ${collectionAddedCopies} missing ${collectionAddedCopies === 1 ? "card" : "cards"} to your collection.`}
                    </p>
                  )}
                  {importResult.unmatchedLines.length > 0 && (
                    <div className="mt-2">
                      <p className="font-mono text-[11px] text-cyber-yellow">
                        Unmatched lines ({importResult.unmatchedLines.length}):
                      </p>
                      <ul className="mt-1 list-disc pl-4 font-mono text-[11px] text-ink-muted">
                        {importResult.unmatchedLines.map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={importing}
                  className="cyber-glow-orange cursor-pointer rounded-lg bg-cyber-orange px-4 py-2 text-sm font-semibold text-void hover:brightness-110 disabled:opacity-60"
                >
                  {importing ? "Importing..." : "Import cards"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
