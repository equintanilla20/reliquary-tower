import type { AvatarCardSummary, Card, PublicUser, UserInventory } from "./api-types";
import type { BrowserDeck } from "./discovery-queries";

export interface UserProfileBundleResponse {
  publicUserByUsername: PublicUser | null;
  allDecksForUser: BrowserDeck[];
}

export interface CollectionBundleResponse {
  myDecks: BrowserDeck[];
  myInventory: UserInventory[];
}

export const COLLECTION_BUNDLE_QUERY = /* GraphQL */ `
  query CollectionBundle {
    myDecks {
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
    myInventory {
      userId
      cardId
      quantity
      isFoil
      card {
        cardId
        cardName
        cardType
        cardRarity
        cardSet
        cardSetName
        cmc
        cardColors
        imageUriSmall
        imageUriNormal
      }
    }
  }
`;

export const USER_PUBLIC_DECKS_QUERY = /* GraphQL */ `
  query AllDecksForUser($username: String!) {
    publicUserByUsername(username: $username) {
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
    allDecksForUser(username: $username) {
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

export const CREATE_DECK_MUTATION = /* GraphQL */ `
  mutation CreateDeck(
    $deckName: String!
    $format: DeckFormat
    $visibility: DeckVisibility
  ) {
    createDeck(deckName: $deckName, format: $format, visibility: $visibility) {
      deckId
      deckName
      format
      visibility
      username
      createdAt
    }
  }
`;

export const INVENTORY_CARD_SEARCH_QUERY = /* GraphQL */ `
  query InventoryCardSearch($cardName: String!) {
    searchCardsByName(cardName: $cardName, page: 0, size: 12) {
      cardId
      cardName
      cardType
      cardRarity
      cardSet
      cardSetName
      imageUriSmall
      imageUriNormal
    }
  }
`;

export const ADD_CARD_TO_INVENTORY_MUTATION = /* GraphQL */ `
  mutation AddCardToInventory($cardId: ID!, $quantity: Int!, $isFoil: Boolean) {
    addCardToInventory(cardId: $cardId, quantity: $quantity, isFoil: $isFoil) {
      userId
      cardId
      quantity
      isFoil
    }
  }
`;

export const UPDATE_INVENTORY_QUANTITY_MUTATION = /* GraphQL */ `
  mutation UpdateInventoryQuantity(
    $cardId: ID!
    $quantity: Int!
    $isFoil: Boolean
  ) {
    updateInventoryQuantity(
      cardId: $cardId
      quantity: $quantity
      isFoil: $isFoil
    ) {
      userId
      cardId
      quantity
      isFoil
    }
  }
`;

export const REMOVE_CARD_FROM_INVENTORY_MUTATION = /* GraphQL */ `
  mutation RemoveCardFromInventory(
    $cardId: ID!
    $quantity: Int
    $isFoil: Boolean
  ) {
    removeCardFromInventory(
      cardId: $cardId
      quantity: $quantity
      isFoil: $isFoil
    )
  }
`;

export const SEARCH_AVATAR_CARDS_QUERY = /* GraphQL */ `
  query SearchAvatarCards($query: String!) {
    searchAvatarCards(query: $query, page: 0, size: 24) {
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
`;

export const UPDATE_USER_PROFILE_MUTATION = /* GraphQL */ `
  mutation UpdateUserProfile($input: UpdateUserInput!) {
    updateUserProfile(input: $input) {
      id
      username
      email
      role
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
  }
`;

export const DELETE_ACCOUNT_MUTATION = /* GraphQL */ `
  mutation DeleteAccount {
    deleteAccount
  }
`;

export type AvatarSearchCard = AvatarCardSummary;

export type InventorySearchCard = Pick<
  Card,
  | "cardId"
  | "cardName"
  | "cardType"
  | "cardRarity"
  | "cardSet"
  | "cardSetName"
  | "imageUriSmall"
  | "imageUriNormal"
>;
