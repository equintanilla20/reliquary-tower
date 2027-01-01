# Reliquary Tower API Specification

> **Source of Truth:** This document pairs with the machine-readable GraphQL schema at [`server/src/main/resources/graphql/schema.graphqls`](../server/src/main/resources/graphql/schema.graphqls).
> Whenever backend operations, types, auth rules, validation constraints, or error mappings change, **both** `schema.graphqls` and this file must be updated in the same PR.

---

## Table of Contents

1. [Endpoints & Environment Behavior](#1-endpoints--environment-behavior)
2. [Authentication & Authorization](#2-authentication--authorization)
3. [Error Handling Contract](#3-error-handling-contract)
4. [Data Types & Field Conventions](#4-data-types--field-conventions)
5. [Operations Reference](#5-operations-reference)
   - [Authentication & User Management](#51-authentication--user-management)
   - [Card Catalog & Search](#52-card-catalog--search)
   - [Decks](#53-decks)
   - [User Inventory](#54-user-inventory)
6. [Frontend Integration & Examples](#6-frontend-integration--examples)
7. [Maintenance Policy](#7-maintenance-policy)

---

## 1. Endpoints & Environment Behavior

| Endpoint | Method | Access | Notes |
| :--- | :--- | :--- | :--- |
| `/graphql` | `POST` | Public (per-operation auth) | Primary GraphQL endpoint (`Content-Type: application/json`). |
| `/graphiql` | `GET` | Public (dev only) | Interactive GraphQL IDE. Disabled when `SPRING_PROFILES_ACTIVE=prod`. |
| `/actuator/health` | `GET` | Public | Spring Boot health probe. |
| `/actuator/**` | `GET` | `ROLE_ADMIN` | All other actuator endpoints require an admin JWT. |

### Local Development Defaults
- **Server base URL:** `http://localhost:8080`
- **GraphQL endpoint:** `http://localhost:8080/graphql`
- **GraphiQL UI:** `http://localhost:8080/graphiql`
- **Schema Introspection:** Enabled in default/dev profile; **disabled** in `prod` profile.

### CORS
- Configured via `APP_CORS_ALLOWED_ORIGINS` (comma-separated list; default: `http://localhost:3000`).
- Allowed methods: `GET`, `POST`, `OPTIONS`.
- Allowed headers: `Authorization`, `Content-Type`.
- `allowCredentials`: `true`.

---

## 2. Authentication & Authorization

### JWT Format & Usage
Authentication is stateless using **HS256-signed JWTs** issued by `registerUser` and `login`.

Send the token on authenticated requests via the HTTP header:

```http
Authorization: Bearer <token>
```

| Detail | Value |
| :--- | :--- |
| Algorithm | `HS256` |
| Default lifetime (`expiresIn`) | `86400` seconds (24 hours; configurable via `JWT_EXPIRATION_SECONDS`) |
| Issuer (`iss`) | `reliquary-tower` (configurable via `JWT_ISSUER`) |
| Subject (`sub`) | Numeric user ID as a string (e.g. `"42"`) |
| Custom claims | `username` (`String`), `roles` (`["ROLE_USER"]` or `["ROLE_ADMIN"]`) |

> **Frontend Note — Expired or Malformed Tokens:**
> - If a request includes an **invalid or expired** `Authorization: Bearer ...` header, Spring Security's OAuth2 resource server rejects it at the HTTP filter layer with **HTTP `401 Unauthorized`** before GraphQL executes.
> - If a request **omits** the `Authorization` header on a protected operation, GraphQL executes and returns **HTTP `200`** with a GraphQL error whose `extensions.classification` is `"UNAUTHORIZED"`.
> - There is currently no refresh-token endpoint. The frontend should clear the stored token and redirect to login on either HTTP `401` or GraphQL `UNAUTHORIZED`.

### Permissions Matrix

| Access Level | Operations |
| :--- | :--- |
| **Public** (no token required) | **Queries:** `allCards`, `searchCards`, `searchCardsByName`, `searchAvatarCards`, `cardByCardId`, `cardPrintings`, `cardsByRarity`, `cardsByType`, `cardsByColor`, `cardsByColorIdentity`, `cardsBySet`, `cardsBySetName`, `searchUsers`, `publicUserByUsername`, `publicDecks`, `publicDecksContainingCard`, `deckById`, `validateDeck`, `deckStats`, `exportDeckList`, `allDecksForUser`<br>**Mutations:** `registerUser`, `login` |
| **Authenticated** (`ROLE_USER` or `ROLE_ADMIN`) | **Queries:** `me`, `myDecks`, `myInventory`, `deckOwnership`<br>**Mutations:** `updateUserProfile`, `deleteAccount`, `createDeck`, `addCardToInventory`, `updateInventoryQuantity`, `removeCardFromInventory`, `addDeckCardsToInventory` |
| **Authenticated + Resource Owner** | **Mutations:** `updateDeck`, `deleteDeck`, `addCardToDeck`, `removeCardFromDeck`, `moveCardZone`, `changeDeckCardPrinting`, `importDeckList` |
| **Admin Only** (`ROLE_ADMIN`) | **Queries:** `allUsers`, `userByUsername`, `userByEmail`, `allDecks` |

---

## 3. Error Handling Contract

GraphQL application errors are returned with **HTTP `200`** and a standard GraphQL `errors` array:

```json
{
  "data": {
    "deckById": null
  },
  "errors": [
    {
      "message": "Deck with ID 999 not found",
      "locations": [{ "line": 2, "column": 3 }],
      "path": ["deckById"],
      "extensions": {
        "classification": "NOT_FOUND"
      }
    }
  ]
}
```

### Error Classifications (`extensions.classification`)

| Classification | Triggered By | Example Message / Frontend Handling |
| :--- | :--- | :--- |
| `BAD_REQUEST` | Bean Validation failures (`ConstraintViolationException`), duplicate username/email (`DuplicateResourceException`), `IllegalArgumentException` | Validation errors join sorted violations with `; ` (e.g. `registerUser.input.password: Password must be between 8 and 128 characters`). Duplicates return `"Username already taken"` or `"Email already in use"`. Display inline form feedback. |
| `UNAUTHORIZED` | Invalid login credentials (`InvalidCredentialsException`), or unauthenticated call to a protected operation | `"Invalid username or password"` or `"Authentication required"`. Show login error or prompt re-authentication. |
| `FORBIDDEN` | Authenticated user lacks `ROLE_ADMIN`, or attempts to mutate another user's deck (`DeckAccessDeniedException`) | `"Access denied"` or `"Unauthorized access to deck <id>"`. Show permission denied state. |
| `NOT_FOUND` | Missing user, deck, card, or card-in-deck (`ResourceNotFoundException` subclasses) | `"Deck with ID 99 not found"`, `"Card with ID 5 not found"`. Show 404 / missing item state. |
| `INTERNAL_ERROR` | Any unhandled server/database exception | Always returns generic `"An unexpected error occurred"` (internal stack traces and DB details are never exposed). Show retryable generic error toast. |
| `InvalidSyntax` / `ValidationError` | Malformed GraphQL syntax or invalid query/argument types (GraphQL-Java built-in) | Indicates a client query bug or schema mismatch. |

---

## 4. Data Types & Field Conventions

### `User`, `PublicUser` & `AuthPayload`
- `User.id` is serialized as a GraphQL `ID!` (string representation of a numeric `Long`).
- `User.role` is normalized with the `ROLE_` prefix (e.g. `"ROLE_USER"`, `"ROLE_ADMIN"`).
- `User.avatarCard` and `PublicUser.avatarCard` optionally reference a Planeswalker or Legendary Creature `Card` printing whose `artCropUri` is used as the user's profile avatar.
- `PublicUser` exposes only `id`, `username`, and `avatarCard` for public user discovery (`searchUsers`, `publicUserByUsername`) without leaking email addresses or roles.
- `AuthPayload.tokenType` is always `"Bearer"`.

### `Card` & `LegalityEntry`
- **`cardId` vs `scryfallId`:** `cardId` is Reliquary Tower's internal numeric ID used across decks and inventory. `scryfallId` is the Scryfall printing UUID (nullable for legacy seed rows without a UUID).
- **Reskins & collector numbers:** `flavorName` holds Scryfall's alternate printed flavor name for Secret Lair / Universes Beyond / Box Topper reskins (e.g. `"Mister Sinister, Hubris Unbound"` for *Endrek Sahr, Master Breeder*, or `"Osgiliath, Fallen Capital"` for *Kor Haven*), and `collectorNumber` holds the set collector number (e.g. `"1744"`, `"369"`). Both are nullable.
- **Mana costs:** `manaCost` holds Scryfall's brace-delimited mana cost string (e.g. `"{2}{U}{U}"`, `"{3}{G}{W}{U}{B}"`, or `"{1}{R} // {1}{U}"` for split/MDFC cards), or `null` for lands/costless cards.
- **Comma-separated string fields:** `cardColors` (e.g. `"W,U"`), `cardColorIdentity` (e.g. `"B,G"`), and `cardKeywords` (e.g. `"Flying,Vigilance"`) are stored as comma-separated strings, or `null` when empty/colorless. Split on `,` on the frontend if needed.
- **Multi-face cards:** `cardName` and `cardType` join faces with ` // ` (e.g. `Delver of Secrets // Insectile Aberration`); `cardText` joins face oracle text with `\n//\n`.
- **`legalities`:** Always a non-null list (`[LegalityEntry!]!`) of `{ format, status }` pairs (e.g. `{ format: "standard", status: "legal" }`, `{ format: "commander", status: "banned" }`).
- **Images:** Six optional Scryfall image URI fields: `imageUriSmall`, `imageUriNormal`, `imageUriLarge`, `imageUriPng`, `artCropUri`, `borderCropUri`.

### `Deck`, `DeckCard`, `DeckFormat`, `DeckVisibility` & `DeckZone`
- **`DeckFormat` enum:** `CASUAL` (default), `STANDARD`, `COMMANDER`.
- **`DeckVisibility` enum:** `PUBLIC` (default), `PRIVATE`.
  - `PUBLIC` decks are readable by anyone and listed in `allDecksForUser`.
  - `PRIVATE` decks are visible **only to their owner and `ROLE_ADMIN`**. They are omitted from `allDecksForUser` for other viewers (returning an empty list if a user only has private decks), and single-deck read queries (`deckById`, `validateDeck`, `deckStats`, `exportDeckList`, `deckOwnership`) return `NOT_FOUND` to unauthorized viewers so private deck IDs are not leaked.
- **`DeckZone` enum:** `MAINBOARD` (default), `SIDEBOARD`, `COMMANDER`, `MAYBEBOARD`.
- `createdAt` and `updatedAt` are ISO-8601 local timestamps (`LocalDateTime.toString()`, e.g. `"2026-12-17T01:15:00.123456"`), populated automatically by JPA auditing.
- `Deck.cards` is always non-null (`[DeckCard!]!`) and holds entries uniquely keyed by **`(deckId, cardId, zone)`**, allowing the same printing to be split across multiple zones (e.g. `MAINBOARD` and `SIDEBOARD`).
- `DeckCard.card` is resolved via `@BatchMapping` (DataLoader), so requesting nested card fields across many deck entries executes a single batched query.

### `DeckValidationResult`, `DeckViolation` & `ViolationCode`
- Deck validation is **non-blocking**: deck mutations never reject cards based on format rules so users can brew works-in-progress freely. Call `validateDeck(deckId)` to render live legality badges and violation lists.
- **`MAYBEBOARD`** cards are counted in `maybeboardCount` but excluded from deck size, copy-limit, color identity, and format legality checks.
- **Copy limits** sum across `MAINBOARD + SIDEBOARD + COMMANDER` grouped by case-insensitive `cardName` (so different printings of the same card count together). Basic lands (`Basic` + `Land` in `cardType`) and oracle-text exemptions (`"a deck can have any number of cards named"` such as *Hare Apparent*, or `"a deck can have up to <N> cards named"` such as *Seven Dwarves* / *Nazgûl*) are automatically honored.
- **`ViolationCode` values:** `DECK_SIZE_TOO_SMALL`, `DECK_SIZE_TOO_LARGE`, `SIDEBOARD_TOO_LARGE`, `ZONE_NOT_ALLOWED`, `COPY_LIMIT_EXCEEDED`, `CARD_BANNED`, `CARD_NOT_LEGAL`, `COMMANDER_REQUIRED`, `INVALID_COMMANDER_COUNT`, `INVALID_COMMANDER_TYPE`, `INVALID_COMMANDER_PAIRING`, `COLOR_IDENTITY_VIOLATION`.

### `DeckOwnershipSummary` & `DeckStats`
- **`DeckOwnershipSummary`:** Compares all playable zones (`COMMANDER + MAINBOARD + SIDEBOARD`, excluding `MAYBEBOARD`) against the authenticated user's inventory. Summary totals (`totalOwned`, `totalMissing`, `completionPercent`) count **any printing and finish** (foil + non-foil combined across sets) capped at `needed` per card name so extra copies never push completion above `100.0`. Per-row `DeckCardOwnership` exposes both `ownedAnyPrinting` and `ownedExactPrinting`, allocating owned copies across zones in `COMMANDER -> MAINBOARD -> SIDEBOARD` order so `sum(row.missing) == totalMissing`.
- **`DeckStats`:** Reports all 4 zone counts, plus analytics over **`COMMANDER + MAINBOARD`** (excluding `SIDEBOARD` and `MAYBEBOARD`):
  - `manaCurve` & `averageCmc` exclude cards whose front face is a `Land`.
  - `colorDistribution` counts non-land `cardColors` across fixed `W, U, B, R, G, C` buckets (multicolor spells increment each matching color; colorless spells increment `C`).
  - `typeBreakdown` counts `Creature`, `Instant`, `Sorcery`, `Artifact`, `Enchantment`, `Planeswalker`, `Land`, and `Battle` on each card's front face (dual-type cards increment each matching type; non-zero types returned in canonical order).

### `UserInventory`
- Flattened structure keyed uniquely by **`(userId, cardId, isFoil)`**. A user can hold separate non-foil (`isFoil: false`) and foil (`isFoil: true`) rows for the same `cardId`.
- `UserInventory.card` is resolved via `@BatchMapping` (DataLoader).

---

## 5. Operations Reference

### 5.1 Authentication & User Management

#### Mutations

| Mutation | Auth | Input / Validation | Returns & Behavior |
| :--- | :--- | :--- | :--- |
| `registerUser(input: RegisterUserInput!)` | Public | `username`: non-blank, 3–32 chars, unique<br>`email`: non-blank, valid email, max 255 chars, unique<br>`password`: non-blank, 8–128 chars, must include ≥1 letter, ≥1 digit, and ≥1 symbol | `AuthPayload!`. Creates a `ROLE_USER` account with BCrypt-hashed password and returns a signed JWT. Fails with `BAD_REQUEST` if username or email already exists. |
| `login(input: LoginInput!)` | Public | `usernameOrEmail`: non-blank<br>`password`: non-blank<br>`rememberMe`: optional `Boolean` (default `false`) | `AuthPayload!`. Looks up by username first, then email. Issues a 24-hour JWT by default or a 30-day JWT when `rememberMe: true` (reflected in `expiresIn`). Fails with `UNAUTHORIZED` (`"Invalid username or password"`) on mismatch. |
| `updateUserProfile(input: UpdateUserInput!)` | Authenticated | All fields optional (partial update):<br>`username`: 3–32 chars, unique<br>`email`: valid email, max 255 chars, unique<br>`password`: 8–128 chars, must include ≥1 letter, ≥1 digit, and ≥1 symbol<br>`avatarCardId`: optional `ID` of a Planeswalker or Legendary Creature printing with `artCropUri`<br>`clearAvatar`: optional `Boolean` (`true` resets avatar to `null`; cannot be combined with `avatarCardId`) | `User!`. Updates only non-null fields for the authenticated user (derived from JWT `sub`). Fails with `NOT_FOUND` if `avatarCardId` does not exist, or `BAD_REQUEST` on duplicate username/email, invalid avatar card type/artwork, conflicting `avatarCardId` + `clearAvatar`, or validation errors. |
| `deleteAccount` | Authenticated | None (user derived from JWT `sub`) | `Boolean!`. Permanently deletes the authenticated user's account and returns `true`. Fails with `NOT_FOUND` if the user no longer exists. |

#### Queries

| Query | Auth | Arguments / Validation | Returns & Behavior |
| :--- | :--- | :--- | :--- |
| `me` | Authenticated | None | `User!`. Returns the authenticated user's profile. |
| `allUsers` | Admin | None | `[User!]!`. Returns all registered users. |
| `userByUsername(username: String!)` | Admin | `username`: non-blank | `User`. Throws `NOT_FOUND` if no user matches. |
| `userByEmail(email: String!)` | Admin | `email`: non-blank, valid email | `User`. Throws `NOT_FOUND` if no user matches. |
| `searchUsers(query: String!, page: Int = 0, size: Int = 10)` | Public | `query`: non-blank<br>`page`: `>= 0` (default `0`)<br>`size`: `1..100` (default `10`) | `[PublicUser!]!`. Case-insensitive substring search on `username`, sorted alphabetically. Never exposes emails or roles. |
| `publicUserByUsername(username: String!)` | Public | `username`: non-blank | `PublicUser` (nullable). Returns the user's public profile (`id`, `username`, `avatarCard`) by exact username, or `null` if not found. Never exposes emails or roles. |

---

### 5.2 Card Catalog & Search

All card queries are **public** and sorted by `cardName` ascending.

> **Frontend Performance Guidance:** Prefer the paginated queries (`searchCards`, `searchCardsByName`, `allCards`) for UI browsing and autocomplete. The unpaginated `cardsBy*` queries return every matching row and are best reserved for small scopes (such as a single set via `cardsBySet`).

#### Paginated Queries

| Query | Arguments & Validation | Returns & Behavior |
| :--- | :--- | :--- |
| `allCards(page: Int!, size: Int!)` | `page`: `>= 0`<br>`size`: `1..100` | `[Card!]!`. Paginated list of **all printings** (reprints included). |
| `searchCards(filter: CardFilter!, page: Int!, size: Int!)` | `filter`: `CardFilter!` (`cmc >= 0.0` if set)<br>`page`: `>= 0`<br>`size`: `1..100` | `[Card!]!`. Combines all non-null filter fields with logical **AND**, **deduplicates reprints to one representative printing per `cardName` (lowest `cardId`) in SQL before pagination**, and sorts by `cardName` ascending. |
| `searchCardsByName(cardName: String!, page: Int = 0, size: Int = 20)` | `cardName`: non-blank<br>`page`: `>= 0` (default `0`)<br>`size`: `1..100` (default `20`) | `[Card!]!`. Case-insensitive substring match against `cardName` or `flavorName`. **Includes all printings** (not deduplicated). |
| `searchAvatarCards(query: String!, page: Int = 0, size: Int = 24)` | `query`: non-blank<br>`page`: `>= 0` (default `0`)<br>`size`: `1..100` (default `24`) | `[Card!]!`. Case-insensitive substring match against `cardName` or `flavorName` restricted to **Planeswalker and Legendary Creature printings with non-blank `artCropUri`**, sorted by `cardName`, `cardSet`, and `cardId`. Includes individual printings so users can select alternate artwork. |

#### `CardFilter` Semantics
- `cardName`: case-insensitive substring match against `cardName` or `flavorName` (`ILIKE %value%`).
- `cardRarity`: case-insensitive exact match (e.g. `"rare"`, `"mythic"`).
- `cardType`: case-insensitive substring match (e.g. `"Creature"`, `"Legendary"`).
- `cardColors`: list of color strings; card must match **all** specified colors (AND semantics, case-insensitive substring per element).
- `cmc`: exact numeric match (`>= 0.0`).
- `cardSet`: case-insensitive exact set code match (e.g. `"fdn"`, `"blb"`).
- `cardKeywords`: list of keyword strings; card must match **all** specified keywords (AND semantics, case-insensitive substring per element).
- `format` & `status`: **both must be non-null** to apply legality filtering (e.g. `format: "standard", status: "legal"`). Providing only one of the pair is ignored.

#### Direct & Unpaginated Lookup Queries

| Query | Arguments & Validation | Returns & Behavior |
| :--- | :--- | :--- |
| `cardByCardId(cardId: ID!)` | `cardId`: numeric ID | `Card` (nullable). Returns `null` if no printing exists with that ID (does **not** throw `NOT_FOUND`). |
| `cardPrintings(cardName: String!)` | `cardName`: non-blank | `[Card!]!`. Case-insensitive **exact** match on `cardName`, returning every available printing/art sorted by `cardSet` ascending then `cardId` ascending. Use this to populate a preferred-printing picker UI. |
| `cardsByRarity(rarity: String!)` | `rarity`: non-blank | `[Card!]!`. Case-insensitive exact match on `cardRarity`. |
| `cardsByType(type: String!)` | `type`: non-blank | `[Card!]!`. Case-insensitive substring match on `cardType`. |
| `cardsByColor(color: String!)` | `color`: non-blank | `[Card!]!`. Case-insensitive substring match on `cardColors`. |
| `cardsByColorIdentity(colorIdentity: String!)` | `colorIdentity`: non-blank | `[Card!]!`. Case-insensitive substring match on `cardColorIdentity`. |
| `cardsBySet(set: String!)` | `set`: non-blank | `[Card!]!`. Case-insensitive exact match on `cardSet`. |
| `cardsBySetName(setName: String!)` | `setName`: non-blank | `[Card!]!`. Case-insensitive exact match on `cardSetName`. |

---

### 5.3 Decks

#### Queries

| Query | Auth | Arguments & Validation | Returns & Behavior |
| :--- | :--- | :--- | :--- |
| `publicDecks(query: String, format: DeckFormat, page: Int = 0, size: Int = 20)` | Public | `query`: optional deck name filter<br>`format`: optional `DeckFormat`<br>`page`: `>= 0` (default `0`)<br>`size`: `1..100` (default `20`) | `[Deck!]!`. Returns only `PUBLIC` decks sorted by `createdAt DESC` (newest first, tie-broken by `deckId DESC`). Optional `query` performs a case-insensitive substring match against `deckName`. |
| `publicDecksContainingCard(cardName: String!, page: Int = 0, size: Int = 10)` | Public | `cardName`: non-blank<br>`page`: `>= 0` (default `0`)<br>`size`: `1..100` (default `10`) | `[Deck!]!`. Returns `PUBLIC` decks containing any printing of `cardName` (case-insensitive exact name match), sorted by `createdAt DESC` (newest first). |
| `myDecks` | Authenticated | None | `[Deck!]!`. Returns all decks owned by the authenticated user. |
| `deckById(deckId: ID!)` | Public / Owner | `deckId`: numeric ID | `Deck`. Returns the deck with its `cards`. Throws `NOT_FOUND` if missing or `PRIVATE` to the caller. |
| `validateDeck(deckId: ID!)` | Public / Owner | `deckId`: numeric ID | `DeckValidationResult!`. Evaluates the deck against its `DeckFormat` rules (`CASUAL`: always valid; `STANDARD`: `>= 60` mainboard, `<= 15` sideboard, no commander zone, 4-copy limit, `"standard"` legality; `COMMANDER`: 1 commander or 2 legally paired commanders via `Partner`, `Partner with`, `Friends forever`, `Choose a Background` + `Background`, or `Doctor's companion` + `Time Lord Doctor`, exact 100 across `COMMANDER + MAINBOARD`, no sideboard, singleton, combined color identity subset, `"commander"` legality). Throws `NOT_FOUND` if missing or `PRIVATE` to the caller. |
| `deckOwnership(deckId: ID!)` | Authenticated | `deckId`: numeric ID | `DeckOwnershipSummary!`. Compares any readable deck (own or public) against the authenticated user's inventory. Excludes `MAYBEBOARD`; counts any printing/finish in summary totals while returning `ownedExactPrinting` per row. Throws `NOT_FOUND` if missing or `PRIVATE` to another user. |
| `deckStats(deckId: ID!)` | Public / Owner | `deckId`: numeric ID | `DeckStats!`. Returns zone counts, non-land mana curve, average non-land CMC, WUBRG+C non-land color distribution, and front-face card type breakdown across `COMMANDER + MAINBOARD`. Throws `NOT_FOUND` if missing or `PRIVATE` to the caller. |
| `exportDeckList(deckId: ID!)` | Public / Owner | `deckId`: numeric ID | `String!`. Exports the deck in clean Arena / Moxfield text grouped by non-empty zone (`Commander`, `Deck`, `Sideboard`, `Maybeboard`) with `(SET)` codes preserving saved preferred printings (empty string for an empty deck). Throws `NOT_FOUND` if missing or `PRIVATE` to the caller. |
| `allDecksForUser(username: String!)` | Public / Owner | `username`: non-blank | `[Deck!]!`. Returns all decks for `username` when viewed by the owner or `ROLE_ADMIN`; otherwise returns only `PUBLIC` decks (empty list if none are public). |
| `allDecks` | Admin | None | `[Deck!]!`. Returns every deck across all users. |

#### Mutations

All deck mutations derive the acting user from the JWT and enforce ownership — attempting to modify another user's deck fails with `FORBIDDEN`.

| Mutation | Auth | Arguments & Validation | Returns & Behavior |
| :--- | :--- | :--- | :--- |
| `createDeck(deckName: String!, format: DeckFormat = CASUAL, visibility: DeckVisibility = PUBLIC)` | Authenticated | `deckName`: non-blank, max 100 chars<br>`format`: optional `DeckFormat` (default `CASUAL`)<br>`visibility`: optional `DeckVisibility` (default `PUBLIC`) | `Deck!`. Creates a new empty deck owned by the authenticated user. |
| `updateDeck(deckId: ID!, deckName: String!, format: DeckFormat, notes: String, visibility: DeckVisibility)` | Owner | `deckId`: numeric ID<br>`deckName`: non-blank, max 100 chars<br>`format`: optional `DeckFormat`<br>`notes`: optional, max 2000 chars<br>`visibility`: optional `DeckVisibility` | `Deck!`. Updates `deckName`. Omitted/null `format`, `notes`, or `visibility` preserve their existing values (passing `notes: ""` clears notes). Fails with `NOT_FOUND` or `FORBIDDEN`. |
| `deleteDeck(deckId: ID!)` | Owner | `deckId`: numeric ID | `Boolean!`. Permanently deletes the deck and returns `true`. Fails with `NOT_FOUND` or `FORBIDDEN`. |
| `addCardToDeck(deckId: ID!, cardId: ID!, quantity: Int!, zone: DeckZone = MAINBOARD)` | Owner | `quantity`: `1..999`<br>`zone`: optional `DeckZone` (default `MAINBOARD`) | `Deck!`. Increments quantity if `(cardId, zone)` is already in the deck, otherwise adds a new `DeckCard` entry. Fails with `NOT_FOUND` (deck or card) or `FORBIDDEN`. |
| `removeCardFromDeck(deckId: ID!, cardId: ID!, quantity: Int!, zone: DeckZone = MAINBOARD)` | Owner | `quantity`: `1..999`<br>`zone`: optional `DeckZone` (default `MAINBOARD`) | `Deck!`. Subtracts `quantity` from `(cardId, zone)`; removes the entry completely if the resulting quantity is `<= 0`. Fails with `NOT_FOUND` if the deck does not exist or the card is not in that zone, or `FORBIDDEN` if not the owner. |
| `moveCardZone(deckId: ID!, cardId: ID!, fromZone: DeckZone!, toZone: DeckZone!, quantity: Int)` | Owner | `fromZone`, `toZone`: `DeckZone!`<br>`quantity`: optional, `1..999` when provided | `Deck!`. Moves copies of `cardId` from `fromZone` to `toZone`. If `fromZone == toZone`, returns the deck unchanged. If `quantity` is omitted/null or `>= existing`, moves all copies; otherwise splits `quantity` copies and merges into `toZone` if already present. Fails with `NOT_FOUND` if the card is not in `fromZone`, or `FORBIDDEN`. |
| `changeDeckCardPrinting(deckId: ID!, oldCardId: ID!, newCardId: ID!, zone: DeckZone = MAINBOARD, quantity: Int)` | Owner | `zone`: optional `DeckZone` (default `MAINBOARD`)<br>`quantity`: optional, `1..999` when provided | `Deck!`. Swaps a card's saved printing from `oldCardId` to `newCardId` within `zone`. Verifies both printings exist (`NOT_FOUND`) and share the same `cardName` case-insensitively (`BAD_REQUEST` if different cards). If `quantity` is omitted/null or `>= existing`, swaps all copies; otherwise swaps `quantity` copies and merges into `newCardId` if already present in `zone`. |
| `importDeckList(deckId: ID!, text: String!, replaceExisting: Boolean = false)` | Owner | `text`: non-blank, max 50,000 chars<br>`replaceExisting`: optional (default `false`) | `DeckImportResult!`. Parses Arena / Moxfield / Archidekt text (section headers `Commander`, `Deck`/`Mainboard`, `Sideboard`, `Maybeboard`, `4x` prefixes, `(SET)` codes + collector numbers including Secret Lair symbols, foil/category markers `*F*`/`[Category]`/`^Tag^`/`#Tag`, `SB:` prefixes, split/DFC names + front-face fallback, and reskin `flavorName` matching) and applies resolved entries in one transaction. Prefers exact `(SET, collectorNumber)` match, then `(SET)`, then default printing. Returns `{ deck, importedCount, unmatchedLines }` without aborting valid cards on typos. Fails with `NOT_FOUND` or `FORBIDDEN`. |

---

### 5.4 User Inventory

All inventory operations require authentication and automatically scope to the authenticated user (`sub` claim). `isFoil` defaults to `false` on all mutations.

#### Queries

| Query | Auth | Returns & Behavior |
| :--- | :--- | :--- |
| `myInventory` | Authenticated | `[UserInventory!]!`. Returns all `(cardId, isFoil)` inventory entries owned by the authenticated user. |

#### Mutations

| Mutation | Auth | Arguments & Validation | Returns & Behavior |
| :--- | :--- | :--- | :--- |
| `addCardToInventory(cardId: ID!, quantity: Int!, isFoil: Boolean = false)` | Authenticated | `quantity`: `1..999`<br>`isFoil`: optional (default `false`) | `UserInventory!`. Increments quantity if the `(userId, cardId, isFoil)` entry already exists, otherwise creates it. Fails with `NOT_FOUND` if `cardId` does not exist. |
| `updateInventoryQuantity(cardId: ID!, quantity: Int!, isFoil: Boolean = false)` | Authenticated | `quantity`: `0..999`<br>`isFoil`: optional (default `false`) | `UserInventory` (nullable). Sets exact quantity (upserting if missing and `quantity > 0`). If **`quantity == 0`**, deletes the entry if present and returns **`null`**. Fails with `NOT_FOUND` if creating a new entry for an unknown `cardId`. |
| `removeCardFromInventory(cardId: ID!, quantity: Int, isFoil: Boolean = false)` | Authenticated | `quantity`: optional, `1..999` when provided<br>`isFoil`: optional (default `false`) | `Boolean!`. If `quantity` is omitted/null or subtracting `quantity` yields `<= 0`, deletes the entry; otherwise decrements it. Returns `true` if a matching entry existed, or `false` if nothing was found. |
| `addDeckCardsToInventory(deckId: ID!, mode: DeckToInventoryMode = MISSING_ONLY)` | Authenticated | `deckId`: numeric ID<br>`mode`: `MISSING_ONLY` (default) or `ALL_CARDS` | `BulkInventoryResult!`. Adds playable cards (`COMMANDER`, `MAINBOARD`, `SIDEBOARD`, excluding `MAYBEBOARD`) from any readable deck into the user's non-foil inventory in one transaction. `MISSING_ONLY` adds only copies needed to reach 100% ownership; `ALL_CARDS` adds every playable copy on top of existing inventory. Fails with `NOT_FOUND` if the deck is missing or `PRIVATE` to another user. |

---

## 6. Frontend Integration & Examples

### Configuring `graphql-request` (Next.js / TypeScript)

```ts
import { GraphQLClient, ClientError } from "graphql-request";

const GRAPHQL_ENDPOINT =
  process.env.NEXT_PUBLIC_GRAPHQL_URL ?? "http://localhost:8080/graphql";

export function createGraphQLClient(token?: string) {
  return new GraphQLClient(GRAPHQL_ENDPOINT, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
}

export function getGraphQLErrorClassification(error: unknown): string | null {
  if (error instanceof ClientError) {
    return (
      (error.response.errors?.[0]?.extensions?.classification as string) ?? null
    );
  }
  return null;
}
```

### Type Generation Tip (GraphQL Codegen)
Because `server/src/main/resources/graphql/schema.graphqls` is checked into the monorepo, you can point `@graphql-codegen/cli` directly at `../server/src/main/resources/graphql/schema.graphqls` to generate fully typed TypeScript models and operations without needing a running backend during builds.

### Copy-Pasteable Operation Examples

#### 1. Register & Login
```graphql
mutation Register($input: RegisterUserInput!) {
  registerUser(input: $input) {
    token
    tokenType
    expiresIn
    user {
      id
      username
      email
      role
    }
  }
}
```
```json
{
  "input": {
    "username": "jace_beleren",
    "email": "jace@example.com",
    "password": "planeswalker123"
  }
}
```

```graphql
mutation Login($input: LoginInput!) {
  login(input: $input) {
    token
    expiresIn
    user {
      id
      username
      role
    }
  }
}
```

#### 2. Fetch Current User (`Authorization: Bearer <token>`)
```graphql
query Me {
  me {
    id
    username
    email
    role
  }
}
```

#### 3. Search Standard-Legal Blue Creatures (Deduplicated & Paginated)
```graphql
query SearchCards($filter: CardFilter!, $page: Int!, $size: Int!) {
  searchCards(filter: $filter, page: $page, size: $size) {
    cardId
    scryfallId
    cardName
    cardType
    cmc
    cardColors
    cardSet
    imageUriNormal
  }
}
```
```json
{
  "filter": {
    "cardType": "Creature",
    "cardColors": ["U"],
    "format": "standard",
    "status": "legal"
  },
  "page": 0,
  "size": 24
}
```

#### 4. Create a Deck, Add Cards to Zones & Choose Preferred Printing
```graphql
mutation CreateDeck($deckName: String!, $format: DeckFormat, $visibility: DeckVisibility) {
  createDeck(deckName: $deckName, format: $format, visibility: $visibility) {
    deckId
    deckName
    format
    visibility
    username
    createdAt
    cards {
      cardId
      quantity
      zone
    }
  }
}
```

```graphql
mutation AddCardToDeck($deckId: ID!, $cardId: ID!, $quantity: Int!, $zone: DeckZone) {
  addCardToDeck(deckId: $deckId, cardId: $cardId, quantity: $quantity, zone: $zone) {
    deckId
    deckName
    format
    updatedAt
    cards {
      cardId
      quantity
      zone
      card {
        cardName
        cardSet
        imageUriSmall
      }
    }
  }
}
```

```graphql
query CardPrintings($cardName: String!) {
  cardPrintings(cardName: $cardName) {
    cardId
    scryfallId
    cardName
    cardSet
    cardSetName
    artist
    imageUriNormal
  }
}
```

```graphql
mutation ChangePrinting(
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
    cards {
      cardId
      quantity
      zone
      card {
        cardName
        cardSet
      }
    }
  }
}
```

```graphql
query ValidateDeck($deckId: ID!) {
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
}
```

```graphql
query DeckOwnershipAndStats($deckId: ID!) {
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
  deckStats(deckId: $deckId) {
    mainboardCount
    sideboardCount
    commanderCount
    maybeboardCount
    averageCmc
    manaCurve { cmc count }
    colorDistribution { color count }
    typeBreakdown { type count }
  }
}
```

```graphql
mutation ImportDeckList($deckId: ID!, $text: String!, $replaceExisting: Boolean) {
  importDeckList(deckId: $deckId, text: $text, replaceExisting: $replaceExisting) {
    importedCount
    unmatchedLines
    deck {
      deckId
      deckName
      cards {
        cardId
        quantity
        zone
      }
    }
  }
}
```

```graphql
query ExportDeckList($deckId: ID!) {
  exportDeckList(deckId: $deckId)
}
```

#### 5. Manage Collection Inventory
```graphql
mutation UpdateInventory($cardId: ID!, $quantity: Int!, $isFoil: Boolean) {
  updateInventoryQuantity(cardId: $cardId, quantity: $quantity, isFoil: $isFoil) {
    cardId
    quantity
    isFoil
    card {
      cardName
      cardSet
    }
  }
}
```
```json
{
  "cardId": "101",
  "quantity": 4,
  "isFoil": false
}
```

---

## 7. Maintenance Policy

To keep frontend and backend development aligned as features evolve (including upcoming MTG Domain Features in Epic `#51`: deck formats/zones, preferred printings, format validation, ownership gap analysis, deck stats, and bulk import/export):

1. **Backend PRs** that add, modify, or remove any GraphQL type, field, input, query, mutation, auth rule, validation constraint, or error classification **must** update both [`server/src/main/resources/graphql/schema.graphqls`](../server/src/main/resources/graphql/schema.graphqls) (including `"""..."""` descriptions) and [`docs/API.md`](./API.md) in the same PR.
2. **Frontend PRs** adding or modifying API calls should verify operation names, argument types, nullability, auth headers, and `extensions.classification` error handling against [`docs/API.md`](./API.md) and [`schema.graphqls`](../server/src/main/resources/graphql/schema.graphqls).
