/**
 * TypeScript contract matching server/src/main/resources/graphql/schema.graphqls
 * and docs/API.md.
 */

export type DeckFormat = "CASUAL" | "STANDARD" | "COMMANDER";

export type DeckVisibility = "PUBLIC" | "PRIVATE";

export type DeckZone = "MAINBOARD" | "SIDEBOARD" | "COMMANDER" | "MAYBEBOARD";

export type ViolationCode =
  | "DECK_SIZE_TOO_SMALL"
  | "DECK_SIZE_TOO_LARGE"
  | "SIDEBOARD_TOO_LARGE"
  | "ZONE_NOT_ALLOWED"
  | "COPY_LIMIT_EXCEEDED"
  | "CARD_BANNED"
  | "CARD_NOT_LEGAL"
  | "COMMANDER_REQUIRED"
  | "INVALID_COMMANDER_COUNT"
  | "INVALID_COMMANDER_TYPE"
  | "INVALID_COMMANDER_PAIRING"
  | "COLOR_IDENTITY_VIOLATION";

export type ErrorClassification =
  | "BAD_REQUEST"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "INTERNAL_ERROR"
  | "InvalidSyntax"
  | "ValidationError";

export interface AvatarCardSummary {
  cardId: string;
  cardName: string;
  flavorName?: string | null;
  cardType: string | null;
  cardSet: string | null;
  cardSetName: string | null;
  collectorNumber?: string | null;
  artist: string | null;
  artCropUri: string | null;
}

export interface User {
  id: string;
  username: string;
  email: string;
  role: string;
  avatarCard?: AvatarCardSummary | null;
}

export interface PublicUser {
  id: string;
  username: string;
  avatarCard?: AvatarCardSummary | null;
}

export interface AuthPayload {
  token: string;
  tokenType: string;
  expiresIn: number;
  user: User;
}

export interface LegalityEntry {
  format: string;
  status: string;
}

export interface Card {
  cardId: string;
  scryfallId: string | null;
  cardName: string;
  flavorName?: string | null;
  collectorNumber?: string | null;
  cardRarity: string | null;
  cardType: string | null;
  manaCost?: string | null;
  cmc: number | null;
  cardColors: string | null;
  cardColorIdentity: string | null;
  cardSet: string | null;
  cardSetName: string | null;
  cardKeywords: string | null;
  cardText: string | null;
  legalities: LegalityEntry[];
  artist: string | null;
  imageUriSmall: string | null;
  imageUriNormal: string | null;
  imageUriLarge: string | null;
  imageUriPng: string | null;
  artCropUri: string | null;
  borderCropUri: string | null;
}

export interface DeckCard {
  cardId: string;
  quantity: number;
  zone: DeckZone;
  card: Card;
}

export interface Deck {
  deckId: string;
  deckName: string;
  format: DeckFormat;
  visibility: DeckVisibility;
  username: string;
  createdAt: string | null;
  updatedAt: string | null;
  cards: DeckCard[];
  notes: string | null;
}

export interface DeckViolation {
  code: ViolationCode;
  message: string;
  cardId: string | null;
  cardName: string | null;
  zone: DeckZone | null;
}

export interface DeckValidationResult {
  valid: boolean;
  format: DeckFormat;
  mainboardCount: number;
  sideboardCount: number;
  commanderCount: number;
  maybeboardCount: number;
  violations: DeckViolation[];
}

export interface DeckCardOwnership {
  cardId: string;
  cardName: string;
  zone: DeckZone;
  needed: number;
  ownedAnyPrinting: number;
  ownedExactPrinting: number;
  missing: number;
}

export interface DeckOwnershipSummary {
  totalNeeded: number;
  totalOwned: number;
  totalMissing: number;
  completionPercent: number;
  cards: DeckCardOwnership[];
}

export interface ManaCurveBucket {
  cmc: number;
  count: number;
}

export interface ColorCount {
  color: string;
  count: number;
}

export interface TypeCount {
  type: string;
  count: number;
}

export interface DeckStats {
  mainboardCount: number;
  sideboardCount: number;
  commanderCount: number;
  maybeboardCount: number;
  averageCmc: number;
  manaCurve: ManaCurveBucket[];
  colorDistribution: ColorCount[];
  typeBreakdown: TypeCount[];
}

export interface DeckImportResult {
  deck: Deck;
  importedCount: number;
  unmatchedLines: string[];
}

export interface UserInventory {
  userId: string;
  cardId: string;
  quantity: number;
  isFoil: boolean;
  card: Card;
}

export type DeckToInventoryMode = "MISSING_ONLY" | "ALL_CARDS";

export interface BulkInventoryResult {
  addedCopies: number;
  updatedEntries: number;
}

export interface CardFilter {
  cardName?: string | null;
  cardRarity?: string | null;
  cardType?: string | null;
  cardColors?: string[] | null;
  cmc?: number | null;
  cardSet?: string | null;
  cardKeywords?: string[] | null;
  format?: string | null;
  status?: string | null;
}

export interface RegisterUserInput {
  username: string;
  email: string;
  password: string;
}

export interface LoginInput {
  usernameOrEmail: string;
  password: string;
  rememberMe?: boolean;
}

export interface UpdateUserInput {
  username?: string | null;
  email?: string | null;
  password?: string | null;
  avatarCardId?: string | null;
  clearAvatar?: boolean | null;
}
