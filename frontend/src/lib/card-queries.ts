import type { Card, DeckFormat } from "./api-types";
import type { BrowserDeck } from "./discovery-queries";

export interface CardDetailExtrasResponse {
  cardPrintings: Card[];
  publicDecksContainingCard: BrowserDeck[];
}

export interface MyDeckSummary {
  deckId: string;
  deckName: string;
  format: DeckFormat;
}

export const CARD_BY_ID_QUERY = /* GraphQL */ `
  query CardById($cardId: ID!) {
    cardByCardId(cardId: $cardId) {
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
      legalities {
        format
        status
      }
      artist
      imageUriSmall
      imageUriNormal
      imageUriLarge
      imageUriPng
      artCropUri
      borderCropUri
    }
  }
`;

export const CARD_PRINTINGS_AND_DECKS_QUERY = /* GraphQL */ `
  query CardPrintingsAndDecks($cardName: String!) {
    cardPrintings(cardName: $cardName) {
      cardId
      scryfallId
      cardName
      flavorName
      collectorNumber
      cardRarity
      cardSet
      cardSetName
      artist
      imageUriSmall
      imageUriNormal
    }
    publicDecksContainingCard(cardName: $cardName, page: 0, size: 6) {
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

export const MY_DECK_SUMMARIES_QUERY = /* GraphQL */ `
  query MyDeckSummaries {
    myDecks {
      deckId
      deckName
      format
    }
  }
`;
