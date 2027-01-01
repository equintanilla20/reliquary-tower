import type {
  Card,
  Deck,
  DeckOwnershipSummary,
  DeckStats,
  DeckValidationResult,
} from "./api-types";

export const DECK_CARD_FIELDS_FRAGMENT = /* GraphQL */ `
  fragment DeckCardFields on DeckCard {
    cardId
    quantity
    zone
    card {
      cardId
      scryfallId
      cardName
      flavorName
      collectorNumber
      cardRarity
      cardType
      manaCost
      cmc
      cardColors
      cardColorIdentity
      cardSet
      cardSetName
      cardKeywords
      cardText
      artist
      imageUriSmall
      imageUriNormal
      imageUriLarge
      artCropUri
      borderCropUri
    }
  }
`;

export const DECK_FIELDS_FRAGMENT = /* GraphQL */ `
  ${DECK_CARD_FIELDS_FRAGMENT}
  fragment DeckFields on Deck {
    deckId
    deckName
    format
    visibility
    username
    createdAt
    updatedAt
    notes
    cards {
      ...DeckCardFields
    }
  }
`;

export interface DeckDetailBundleResponse {
  deckById: Deck | null;
  validateDeck: DeckValidationResult;
  deckStats: DeckStats;
}

export const DECK_DETAIL_BUNDLE_QUERY = /* GraphQL */ `
  ${DECK_FIELDS_FRAGMENT}
  query DeckDetailBundle($deckId: ID!) {
    deckById(deckId: $deckId) {
      ...DeckFields
    }
    validateDeck(deckId: $deckId) {
      valid
      format
      mainboardCount
      sideboardCount
      commanderCount
      maybeboardCount
      violations {
        code
        message
        cardId
        cardName
        zone
      }
    }
    deckStats(deckId: $deckId) {
      mainboardCount
      sideboardCount
      commanderCount
      maybeboardCount
      averageCmc
      manaCurve {
        cmc
        count
      }
      colorDistribution {
        color
        count
      }
      typeBreakdown {
        type
        count
      }
    }
  }
`;

export const DECK_OWNERSHIP_QUERY = /* GraphQL */ `
  query DeckOwnership($deckId: ID!) {
    deckOwnership(deckId: $deckId) {
      totalNeeded
      totalOwned
      totalMissing
      completionPercent
      cards {
        cardId
        cardName
        zone
        needed
        ownedAnyPrinting
        ownedExactPrinting
        missing
      }
    }
  }
`;

export const EXPORT_DECK_LIST_QUERY = /* GraphQL */ `
  query ExportDeckList($deckId: ID!) {
    exportDeckList(deckId: $deckId)
  }
`;

export const CARD_PRINTINGS_QUERY = /* GraphQL */ `
  query CardPrintings($cardName: String!) {
    cardPrintings(cardName: $cardName) {
      cardId
      scryfallId
      cardName
      flavorName
      collectorNumber
      cardSet
      cardSetName
      cardRarity
      artist
      imageUriSmall
      imageUriNormal
      artCropUri
    }
  }
`;

export const QUICK_CARD_SEARCH_QUERY = /* GraphQL */ `
  query QuickCardSearch($filter: CardFilter!) {
    searchCards(filter: $filter, page: 0, size: 8) {
      cardId
      cardName
      flavorName
      collectorNumber
      cardType
      cardText
      manaCost
      cmc
      cardColors
      cardColorIdentity
      cardSet
      imageUriSmall
      imageUriNormal
    }
  }
`;

export const COMMANDER_SEARCH_QUERY = /* GraphQL */ `
  query CommanderSearch($filter: CardFilter!) {
    searchCards(filter: $filter, page: 0, size: 8) {
      cardId
      cardName
      cardType
      manaCost
      cmc
      cardColors
      cardColorIdentity
      cardSet
      imageUriSmall
      imageUriNormal
    }
  }
`;

export const ADD_CARD_TO_DECK_MUTATION = /* GraphQL */ `
  mutation AddCardToDeck(
    $deckId: ID!
    $cardId: ID!
    $quantity: Int!
    $zone: DeckZone
  ) {
    addCardToDeck(
      deckId: $deckId
      cardId: $cardId
      quantity: $quantity
      zone: $zone
    ) {
      deckId
    }
  }
`;

export const REMOVE_CARD_FROM_DECK_MUTATION = /* GraphQL */ `
  mutation RemoveCardFromDeck(
    $deckId: ID!
    $cardId: ID!
    $quantity: Int!
    $zone: DeckZone
  ) {
    removeCardFromDeck(
      deckId: $deckId
      cardId: $cardId
      quantity: $quantity
      zone: $zone
    ) {
      deckId
    }
  }
`;

export const MOVE_CARD_ZONE_MUTATION = /* GraphQL */ `
  mutation MoveCardZone(
    $deckId: ID!
    $cardId: ID!
    $fromZone: DeckZone!
    $toZone: DeckZone!
    $quantity: Int
  ) {
    moveCardZone(
      deckId: $deckId
      cardId: $cardId
      fromZone: $fromZone
      toZone: $toZone
      quantity: $quantity
    ) {
      deckId
    }
  }
`;

export const CHANGE_DECK_CARD_PRINTING_MUTATION = /* GraphQL */ `
  mutation ChangeDeckCardPrinting(
    $deckId: ID!
    $oldCardId: ID!
    $newCardId: ID!
    $zone: DeckZone
    $quantity: Int
  ) {
    changeDeckCardPrinting(
      deckId: $deckId
      oldCardId: $oldCardId
      newCardId: $newCardId
      zone: $zone
      quantity: $quantity
    ) {
      deckId
    }
  }
`;

export const UPDATE_DECK_MUTATION = /* GraphQL */ `
  mutation UpdateDeck(
    $deckId: ID!
    $deckName: String!
    $format: DeckFormat
    $notes: String
    $visibility: DeckVisibility
  ) {
    updateDeck(
      deckId: $deckId
      deckName: $deckName
      format: $format
      notes: $notes
      visibility: $visibility
    ) {
      deckId
      deckName
      format
      notes
      visibility
    }
  }
`;

export const DELETE_DECK_MUTATION = /* GraphQL */ `
  mutation DeleteDeck($deckId: ID!) {
    deleteDeck(deckId: $deckId)
  }
`;

export const IMPORT_DECK_LIST_MUTATION = /* GraphQL */ `
  mutation ImportDeckList(
    $deckId: ID!
    $text: String!
    $replaceExisting: Boolean
  ) {
    importDeckList(
      deckId: $deckId
      text: $text
      replaceExisting: $replaceExisting
    ) {
      importedCount
      unmatchedLines
      deck {
        deckId
      }
    }
  }
`;

export const ADD_DECK_CARDS_TO_INVENTORY_MUTATION = /* GraphQL */ `
  mutation AddDeckCardsToInventory(
    $deckId: ID!
    $mode: DeckToInventoryMode
  ) {
    addDeckCardsToInventory(deckId: $deckId, mode: $mode) {
      addedCopies
      updatedEntries
    }
  }
`;

export type QuickSearchCard = Pick<
  Card,
  | "cardId"
  | "cardName"
  | "flavorName"
  | "collectorNumber"
  | "cardType"
  | "cardText"
  | "manaCost"
  | "cmc"
  | "cardColors"
  | "cardColorIdentity"
  | "cardSet"
  | "imageUriSmall"
  | "imageUriNormal"
>;

export type PrintingOption = Pick<
  Card,
  | "cardId"
  | "scryfallId"
  | "cardName"
  | "flavorName"
  | "collectorNumber"
  | "cardSet"
  | "cardSetName"
  | "cardRarity"
  | "artist"
  | "imageUriSmall"
  | "imageUriNormal"
  | "artCropUri"
>;

export type DeckOwnershipData = DeckOwnershipSummary;
