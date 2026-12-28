import type { DeckFormat, DeckVisibility, DeckZone, PublicUser } from "./api-types";

export interface BrowserDeckCard {
  cardId: string;
  quantity: number;
  zone: DeckZone;
  card: {
    cardId: string;
    cardName: string;
    cardColors: string | null;
    cardColorIdentity: string | null;
    artCropUri: string | null;
    imageUriSmall: string | null;
    imageUriNormal: string | null;
  };
}

export interface BrowserDeck {
  deckId: string;
  deckName: string;
  format: DeckFormat;
  visibility: DeckVisibility;
  username: string;
  createdAt: string | null;
  updatedAt: string | null;
  cards: BrowserDeckCard[];
}

export interface OmnibarDeckResult {
  deckId: string;
  deckName: string;
  format: DeckFormat;
  username: string;
  cards: Array<{
    quantity: number;
    zone: DeckZone;
    card: {
      cardName: string;
      artCropUri: string | null;
    };
  }>;
}

export interface OmnibarCardResult {
  cardId: string;
  cardName: string;
  flavorName?: string | null;
  collectorNumber?: string | null;
  cardType: string | null;
  cardSet: string | null;
  cardColors: string | null;
  cmc: number | null;
  imageUriSmall: string | null;
  artCropUri: string | null;
}

export interface OmnibarSearchResponse {
  decks: OmnibarDeckResult[];
  users: PublicUser[];
  cards: OmnibarCardResult[];
}

export const PUBLIC_DECKS_QUERY = /* GraphQL */ `
  query PublicDecks(
    $query: String
    $format: DeckFormat
    $page: Int
    $size: Int
  ) {
    publicDecks(query: $query, format: $format, page: $page, size: $size) {
      deckId
      deckName
      format
      visibility
      username
      createdAt
      updatedAt
      cards {
        cardId
        quantity
        zone
        card {
          cardId
          cardName
          cardColors
          cardColorIdentity
          artCropUri
          imageUriSmall
          imageUriNormal
        }
      }
    }
  }
`;

export const OMNIBAR_SEARCH_QUERY = /* GraphQL */ `
  query OmnibarSearch($query: String!, $cardFilter: CardFilter!) {
    decks: publicDecks(query: $query, page: 0, size: 5) {
      deckId
      deckName
      format
      username
      cards {
        quantity
        zone
        card {
          cardName
          artCropUri
        }
      }
    }
    users: searchUsers(query: $query, page: 0, size: 5) {
      id
      username
      avatarCard {
        cardId
        cardName
        flavorName
        cardType
        cardSet
        cardSetName
        collectorNumber
        artist
        artCropUri
      }
    }
    cards: searchCards(filter: $cardFilter, page: 0, size: 6) {
      cardId
      cardName
      flavorName
      collectorNumber
      cardType
      cardSet
      cardColors
      cmc
      imageUriSmall
      artCropUri
    }
  }
`;
