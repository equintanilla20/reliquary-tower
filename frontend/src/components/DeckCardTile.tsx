import Image from "next/image";
import Link from "next/link";
import type { DeckFormat } from "@/lib/api-types";
import type { BrowserDeck } from "@/lib/discovery-queries";
import {
  formatDeckFormatLabel,
  formatRelativeDate,
  getCommanderSubtitle,
  getDeckColorIdentity,
  getDeckFeaturedArt,
  getDeckPlayableCardCount,
} from "@/lib/deck-helpers";
import { ManaPips } from "@/components/ManaPips";

const FORMAT_BADGE_CLASSES: Record<DeckFormat, string> = {
  COMMANDER: "border-cyber-orange/70 bg-cyber-orange/15 text-cyber-orange",
  STANDARD: "border-cyber-cyan/70 bg-cyber-cyan/15 text-cyber-cyan",
  CASUAL: "border-cyber-blue/70 bg-cyber-blue/15 text-[#9eb5ff]",
};

interface DeckCardTileProps {
  deck: BrowserDeck;
}

export function DeckCardTile({ deck }: DeckCardTileProps) {
  const featuredArt = getDeckFeaturedArt(deck.cards);
  const commanderSubtitle = getCommanderSubtitle(deck);
  const colorIdentity = getDeckColorIdentity(deck.cards);
  const cardCount = getDeckPlayableCardCount(deck.cards);
  const createdLabel = formatRelativeDate(deck.createdAt);

  return (
    <article className="cyber-panel group flex flex-col overflow-hidden rounded-xl transition-all duration-200 hover:-translate-y-0.5 hover:border-cyber-cyan/60">
      <Link href={`/decks/${deck.deckId}`} className="block flex-1">
        <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-cyber-indigo/70 bg-void">
          {featuredArt ? (
            <Image
              src={featuredArt}
              alt={deck.deckName}
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              className="object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_center,rgba(98,135,248,0.18),transparent_65%)]">
              <span className="font-mono text-xs tracking-[0.25em] text-cyber-indigo uppercase">
                No Art Yet
              </span>
            </div>
          )}

          <div
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-surface via-surface/25 to-transparent"
            aria-hidden="true"
          />

          <div className="absolute top-3 left-3 flex items-center gap-2">
            <span
              className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.14em] uppercase backdrop-blur-sm ${FORMAT_BADGE_CLASSES[deck.format]}`}
            >
              {formatDeckFormatLabel(deck.format)}
            </span>
            {deck.visibility === "PRIVATE" && (
              <span className="rounded-md border border-cyber-yellow/70 bg-cyber-yellow/15 px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.14em] text-cyber-yellow uppercase backdrop-blur-sm">
                Private
              </span>
            )}
          </div>

          {colorIdentity.length > 0 && (
            <div className="absolute right-3 bottom-3">
              <ManaPips colors={colorIdentity} />
            </div>
          )}
        </div>

        <div className="p-4 pb-3">
          <h3 className="truncate text-base font-semibold tracking-tight text-ink transition-colors group-hover:text-cyber-cyan">
            {deck.deckName}
          </h3>
          {commanderSubtitle ? (
            <p className="mt-1 truncate text-xs text-cyber-yellow/90">
              {commanderSubtitle}
            </p>
          ) : (
            <p className="mt-1 font-mono text-xs text-ink-muted">
              {cardCount} {cardCount === 1 ? "card" : "cards"}
            </p>
          )}
        </div>
      </Link>

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-cyber-indigo/50 px-4 py-2.5 font-mono text-[11px] text-ink-muted">
        <Link
          href={`/users/${encodeURIComponent(deck.username)}`}
          className="truncate transition-colors hover:text-cyber-cyan"
        >
          @{deck.username}
        </Link>
        <div className="flex shrink-0 items-center gap-2">
          {commanderSubtitle && (
            <span>
              {cardCount} {cardCount === 1 ? "card" : "cards"}
            </span>
          )}
          {commanderSubtitle && <span aria-hidden="true">·</span>}
          <time dateTime={deck.createdAt ?? undefined}>{createdLabel}</time>
        </div>
      </div>
    </article>
  );
}
