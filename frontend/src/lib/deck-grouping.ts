import type { DeckCard } from "./api-types";

export const CARD_TYPE_GROUPS = [
  "Creature",
  "Planeswalker",
  "Instant",
  "Sorcery",
  "Artifact",
  "Enchantment",
  "Battle",
  "Land",
  "Other",
] as const;

export type PrimaryCardType = (typeof CARD_TYPE_GROUPS)[number];

const GROUP_LABELS: Record<PrimaryCardType, string> = {
  Creature: "Creatures",
  Planeswalker: "Planeswalkers",
  Instant: "Instants",
  Sorcery: "Sorceries",
  Artifact: "Artifacts",
  Enchantment: "Enchantments",
  Battle: "Battles",
  Land: "Lands",
  Other: "Other",
};

/**
 * Classifies a card into a single primary type bucket using its front face
 * (before ` // `) in canonical MTG deck-list priority order:
 * Creature -> Planeswalker -> Instant -> Sorcery -> Battle -> Enchantment -> Artifact -> Land -> Other.
 * (e.g. an Artifact Creature groups with Creatures; an Enchantment Land groups with Lands if land-first?
 * Actually in MTG deck builders, Lands like Dryad Arbor or Artifact Lands: Creatures beat Artifacts,
 * and Land beats Artifact/Enchantment so Urza's Saga and Artifact Lands live with Lands.)
 */
export function getPrimaryCardType(
  cardType: string | null | undefined
): PrimaryCardType {
  if (!cardType) {
    return "Other";
  }

  const frontFace = cardType.split("//")[0].toLowerCase();

  if (frontFace.includes("creature")) return "Creature";
  if (frontFace.includes("planeswalker")) return "Planeswalker";
  if (frontFace.includes("land")) return "Land";
  if (frontFace.includes("instant")) return "Instant";
  if (frontFace.includes("sorcery")) return "Sorcery";
  if (frontFace.includes("battle")) return "Battle";
  if (frontFace.includes("enchantment")) return "Enchantment";
  if (frontFace.includes("artifact")) return "Artifact";

  return "Other";
}

export interface CardTypeGroup {
  type: PrimaryCardType;
  label: string;
  totalQuantity: number;
  entries: DeckCard[];
}

export function groupDeckCardsByType(cards: DeckCard[]): CardTypeGroup[] {
  const buckets = new Map<PrimaryCardType, DeckCard[]>();

  for (const entry of cards) {
    const primary = getPrimaryCardType(entry.card.cardType);
    const list = buckets.get(primary) ?? [];
    list.push(entry);
    buckets.set(primary, list);
  }

  const groups: CardTypeGroup[] = [];
  for (const type of CARD_TYPE_GROUPS) {
    const entries = buckets.get(type);
    if (!entries || entries.length === 0) {
      continue;
    }

    const sorted = [...entries].sort((a, b) => {
      const cmcA = a.card.cmc ?? 0;
      const cmcB = b.card.cmc ?? 0;
      if (cmcA !== cmcB) {
        return cmcA - cmcB;
      }
      return a.card.cardName.localeCompare(b.card.cardName);
    });

    const totalQuantity = sorted.reduce((sum, item) => sum + item.quantity, 0);
    groups.push({
      type,
      label: GROUP_LABELS[type],
      totalQuantity,
      entries: sorted,
    });
  }

  return groups;
}
