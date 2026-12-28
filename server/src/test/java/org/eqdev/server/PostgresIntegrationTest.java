package org.eqdev.server;

import static org.junit.jupiter.api.Assertions.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.eqdev.server.dto.CardFilter;
import org.eqdev.server.dto.response.CardResponse;
import org.eqdev.server.model.Card;
import org.eqdev.server.repository.AppUserRepository;
import org.eqdev.server.repository.CardRepository;
import org.eqdev.server.repository.DeckRepository;
import org.eqdev.server.repository.UserInventoryRepository;
import org.eqdev.server.service.CardService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.client.RestClient;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers(disabledWithoutDocker = true)
class PostgresIntegrationTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:15-alpine");

    @LocalServerPort
    private int port;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private CardRepository cardRepository;

    @Autowired
    private DeckRepository deckRepository;

    @Autowired
    private UserInventoryRepository userInventoryRepository;

    @Autowired
    private AppUserRepository appUserRepository;

    @Autowired
    private CardService cardService;

    private RestClient restClient;

    @BeforeEach
    void setUp() {
        restClient = RestClient.builder()
            .baseUrl("http://localhost:" + port)
            .build();

        userInventoryRepository.deleteAll();
        deckRepository.deleteAll();
        appUserRepository.deleteAll();
        cardRepository.deleteAll();
    }

    @Test
    void flywayMigrationsAndScalingIndexes_ShouldBeAppliedInPostgres() {
        Integer pgTrgmCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM pg_extension WHERE extname = 'pg_trgm'",
            Integer.class
        );
        assertEquals(1, pgTrgmCount, "pg_trgm extension should be installed by V3 migration");

        List<String> indexes = jdbcTemplate.queryForList(
            "SELECT indexname FROM pg_indexes WHERE tablename = 'card'",
            String.class
        );
        assertTrue(indexes.contains("idx_card_name_trgm"));
        assertTrue(indexes.contains("idx_card_name_lower"));
        assertTrue(indexes.contains("idx_card_type_trgm"));
        assertTrue(indexes.contains("idx_card_legalities_gin"));
        assertTrue(indexes.contains("uq_card_scryfall_id"));
    }

    @Test
    void jsonbLegalityFilter_ShouldQueryPostgresJsonbDirectly() {
        Card solRing = buildCard(
            "Sol Ring", "uncommon", "Artifact", 1.0, null, null, "cmd", "Commander",
            Map.of("commander", "legal", "standard", "not_legal")
        );
        Card lancer = buildCard(
            "Dragonback Lancer", "common", "Creature — Human Soldier", 4.0, "W", "W", "tdm", "Tarkir: Dragonstorm",
            Map.of("commander", "legal", "standard", "legal")
        );
        Card lotus = buildCard(
            "Black Lotus", "rare", "Artifact", 0.0, null, null, "lea", "Alpha",
            Map.of("commander", "banned", "standard", "not_legal")
        );
        cardRepository.saveAll(List.of(solRing, lancer, lotus));

        CardFilter standardLegal = new CardFilter(null, null, null, null, null, null, null, "standard", "legal");
        List<CardResponse> standardResults = cardService.searchCardsAdvanced(standardLegal, 0, 10);
        assertEquals(List.of("Dragonback Lancer"), standardResults.stream().map(CardResponse::cardName).toList());

        CardFilter commanderLegal = new CardFilter(null, null, null, null, null, null, null, "commander", "legal");
        List<CardResponse> commanderResults = cardService.searchCardsAdvanced(commanderLegal, 0, 10);
        assertEquals(List.of("Dragonback Lancer", "Sol Ring"),
            commanderResults.stream().map(CardResponse::cardName).toList());
    }

    @Test
    void reprintDeduplicationAndPagination_ShouldReturnFullDistinctPagesInPostgres() {
        cardRepository.saveAll(List.of(
            buildCard("Black Lotus", "rare", "Artifact", 0.0, null, null, "lea", "Alpha", Map.of()),
            buildCard("Lightning Bolt", "common", "Instant", 1.0, "R", "R", "lea", "Alpha", Map.of()),
            buildCard("Sol Ring", "uncommon", "Artifact", 1.0, null, null, "lea", "Alpha", Map.of()),
            buildCard("Sol Ring", "uncommon", "Artifact", 1.0, null, null, "cmd", "Commander", Map.of()),
            buildCard("Sol Ring", "uncommon", "Artifact", 1.0, null, null, "c21", "Commander 2021", Map.of()),
            buildCard("Zetalpa, Primal Dawn", "rare", "Legendary Creature — Elder Dinosaur", 8.0, "W", "W", "rix", "Rivals of Ixalan", Map.of())
        ));

        CardFilter all = new CardFilter(null, null, null, null, null, null, null, null, null);
        List<CardResponse> page0 = cardService.searchCardsAdvanced(all, 0, 2);
        List<CardResponse> page1 = cardService.searchCardsAdvanced(all, 1, 2);

        assertEquals(List.of("Black Lotus", "Lightning Bolt"), page0.stream().map(CardResponse::cardName).toList());
        assertEquals(List.of("Sol Ring", "Zetalpa, Primal Dawn"), page1.stream().map(CardResponse::cardName).toList());
    }

    @Test
    @SuppressWarnings("unchecked")
    void endToEndAuthenticatedGraphQlFlow_ShouldWorkOverHttpAgainstPostgres() {
        Card savedCard = cardRepository.save(buildCard(
            "Lightning Bolt", "common", "Instant", 1.0, "R", "R", "lea", "Alpha",
            Map.of("modern", "legal", "commander", "legal")
        ));

        // 1. Unauthenticated call to me -> UNAUTHORIZED
        Map<String, Object> unauthResponse = executeGraphQl("query { me { id } }", null);
        List<Map<String, Object>> unauthErrors = (List<Map<String, Object>>) unauthResponse.get("errors");
        assertNotNull(unauthErrors);
        Map<String, Object> extensions = (Map<String, Object>) unauthErrors.get(0).get("extensions");
        assertEquals("UNAUTHORIZED", extensions.get("classification"));

        // 2. Register user and obtain JWT
        Map<String, Object> registerResp = executeGraphQl("""
            mutation {
                registerUser(input: { username: "pg_mage", email: "pg_mage@example.com", password: "Password123!" }) {
                    token
                    tokenType
                    user { id username role }
                }
            }
            """, null);
        Map<String, Object> registerData = (Map<String, Object>) ((Map<String, Object>) registerResp.get("data")).get("registerUser");
        String token = (String) registerData.get("token");
        assertNotNull(token);

        // 3. Authenticated me query
        Map<String, Object> meResp = executeGraphQl("query { me { username role } }", token);
        Map<String, Object> meData = (Map<String, Object>) ((Map<String, Object>) meResp.get("data")).get("me");
        assertEquals("pg_mage", meData.get("username"));

        // 4. Create deck and add card
        Map<String, Object> deckResp = executeGraphQl("""
            mutation {
                createDeck(deckName: "Burn") { deckId deckName username }
            }
            """, token);
        String deckId = (String) ((Map<String, Object>) ((Map<String, Object>) deckResp.get("data")).get("createDeck")).get("deckId");

        Map<String, Object> addDeckCardResp = executeGraphQl("""
            mutation {
                addCardToDeck(deckId: "%s", cardId: "%d", quantity: 4) {
                    deckName
                    cards {
                        quantity
                        card { cardName }
                    }
                }
            }
            """.formatted(deckId, savedCard.getCardId()), token);
        Map<String, Object> deckAfterAdd = (Map<String, Object>) ((Map<String, Object>) addDeckCardResp.get("data")).get("addCardToDeck");
        List<Map<String, Object>> deckCards = (List<Map<String, Object>>) deckAfterAdd.get("cards");
        assertEquals(1, deckCards.size());
        assertEquals(4, deckCards.get(0).get("quantity"));
        assertEquals("Lightning Bolt", ((Map<String, Object>) deckCards.get(0).get("card")).get("cardName"));

        // 5. Add BOTH non-foil and foil copies of the same card to UserInventory (tests V2 composite PK in real Postgres)
        executeGraphQl("""
            mutation {
                nonFoil: addCardToInventory(cardId: "%d", quantity: 3, isFoil: false) { quantity isFoil }
                foil: addCardToInventory(cardId: "%d", quantity: 1, isFoil: true) { quantity isFoil }
            }
            """.formatted(savedCard.getCardId(), savedCard.getCardId()), token);

        Map<String, Object> invResp = executeGraphQl("""
            query {
                myInventory {
                    cardId
                    quantity
                    isFoil
                    card { cardName }
                }
            }
            """, token);
        List<Map<String, Object>> inventory = (List<Map<String, Object>>) ((Map<String, Object>) invResp.get("data")).get("myInventory");
        assertEquals(2, inventory.size());

        // 6. Regular user calling admin-only allUsers -> FORBIDDEN
        Map<String, Object> forbiddenResp = executeGraphQl("query { allUsers { id } }", token);
        List<Map<String, Object>> forbiddenErrors = (List<Map<String, Object>>) forbiddenResp.get("errors");
        assertNotNull(forbiddenErrors);
        Map<String, Object> forbiddenExt = (Map<String, Object>) forbiddenErrors.get(0).get("extensions");
        assertEquals("FORBIDDEN", forbiddenExt.get("classification"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void deckFormatsZonesAndPreferredPrintings_ShouldPersistInPostgres() {
        Card solRingCmd = cardRepository.save(buildCard(
            "Sol Ring", "uncommon", "Artifact", 1.0, null, null, "cmd", "Commander",
            Map.of("commander", "legal")
        ));
        Card solRingLea = cardRepository.save(buildCard(
            "Sol Ring", "uncommon", "Artifact", 1.0, null, null, "lea", "Alpha",
            Map.of("commander", "legal")
        ));
        Card bolt = cardRepository.save(buildCard(
            "Lightning Bolt", "common", "Instant", 1.0, "R", "R", "lea", "Alpha",
            Map.of("commander", "legal")
        ));

        // 1. Register user
        Map<String, Object> registerResp = executeGraphQl("""
            mutation {
                registerUser(input: { username: "zone_mage", email: "zone_mage@example.com", password: "Password123!" }) {
                    token
                }
            }
            """, null);
        String token = (String) ((Map<String, Object>) ((Map<String, Object>) registerResp.get("data")).get("registerUser")).get("token");

        // 2. Browse printings via cardPrintings
        Map<String, Object> printingsResp = executeGraphQl("""
            query {
                cardPrintings(cardName: "sol ring") {
                    cardId
                    cardSet
                }
            }
            """, null);
        List<Map<String, Object>> printings = (List<Map<String, Object>>) ((Map<String, Object>) printingsResp.get("data")).get("cardPrintings");
        assertEquals(2, printings.size());
        assertEquals(List.of("cmd", "lea"), printings.stream().map(p -> (String) p.get("cardSet")).toList());

        // 3. Create COMMANDER deck
        Map<String, Object> createResp = executeGraphQl("""
            mutation {
                createDeck(deckName: "Mono Red EDH", format: COMMANDER) {
                    deckId
                    format
                }
            }
            """, token);
        Map<String, Object> createdDeck = (Map<String, Object>) ((Map<String, Object>) createResp.get("data")).get("createDeck");
        String deckId = (String) createdDeck.get("deckId");
        assertEquals("COMMANDER", createdDeck.get("format"));

        // 4. Add Bolt to BOTH MAINBOARD and SIDEBOARD (exercises V4 composite PK (deck_id, card_id, zone))
        executeGraphQl("""
            mutation {
                main: addCardToDeck(deckId: "%s", cardId: "%d", quantity: 3, zone: MAINBOARD) { deckId }
                side: addCardToDeck(deckId: "%s", cardId: "%d", quantity: 1, zone: SIDEBOARD) { deckId }
                ring: addCardToDeck(deckId: "%s", cardId: "%d", quantity: 1, zone: MAINBOARD) { deckId }
            }
            """.formatted(deckId, bolt.getCardId(), deckId, bolt.getCardId(), deckId, solRingCmd.getCardId()), token);

        // 5. Move 1 copy of Bolt from MAINBOARD -> SIDEBOARD (merges into existing sideboard entry)
        Map<String, Object> movedResp = executeGraphQl("""
            mutation {
                moveCardZone(deckId: "%s", cardId: "%d", fromZone: MAINBOARD, toZone: SIDEBOARD, quantity: 1) {
                    cards { cardId quantity zone }
                }
            }
            """.formatted(deckId, bolt.getCardId()), token);
        List<Map<String, Object>> movedCards = (List<Map<String, Object>>) ((Map<String, Object>) ((Map<String, Object>) movedResp.get("data")).get("moveCardZone")).get("cards");
        assertEquals(3, movedCards.size());

        // 6. Swap Sol Ring printing from cmd -> lea in MAINBOARD
        Map<String, Object> swapResp = executeGraphQl("""
            mutation {
                changeDeckCardPrinting(deckId: "%s", oldCardId: "%d", newCardId: "%d", zone: MAINBOARD) {
                    cards {
                        cardId
                        quantity
                        zone
                        card { cardName cardSet }
                    }
                }
            }
            """.formatted(deckId, solRingCmd.getCardId(), solRingLea.getCardId()), token);
        List<Map<String, Object>> swappedCards = (List<Map<String, Object>>) ((Map<String, Object>) ((Map<String, Object>) swapResp.get("data")).get("changeDeckCardPrinting")).get("cards");
        Map<String, Object> swappedRing = swappedCards.stream()
            .filter(c -> String.valueOf(solRingLea.getCardId()).equals(c.get("cardId")))
            .findFirst()
            .orElseThrow();
        assertEquals(1, swappedRing.get("quantity"));
        assertEquals("MAINBOARD", swappedRing.get("zone"));
        assertEquals("lea", ((Map<String, Object>) swappedRing.get("card")).get("cardSet"));

        // 7. Reject swapping to a different card name -> BAD_REQUEST
        Map<String, Object> mismatchResp = executeGraphQl("""
            mutation {
                changeDeckCardPrinting(deckId: "%s", oldCardId: "%d", newCardId: "%d", zone: MAINBOARD) {
                    deckId
                }
            }
            """.formatted(deckId, solRingLea.getCardId(), bolt.getCardId()), token);
        List<Map<String, Object>> mismatchErrors = (List<Map<String, Object>>) mismatchResp.get("errors");
        assertNotNull(mismatchErrors);
        assertEquals("BAD_REQUEST", ((Map<String, Object>) mismatchErrors.get(0).get("extensions")).get("classification"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void validateDeck_StandardAndCommander_ShouldEvaluateRealPostgresJsonbLegalities() {
        Card plains = cardRepository.save(buildCard(
            "Plains", "common", "Basic Land — Plains", 0.0, null, "W", "fdn", "Foundations",
            Map.of("standard", "legal", "commander", "legal")
        ));
        Card hare = buildCard(
            "Hare Apparent", "common", "Creature — Rabbit Noble", 2.0, "W", "W", "fdn", "Foundations",
            Map.of("standard", "legal", "commander", "legal")
        );
        hare.setCardText("A deck can have any number of cards named Hare Apparent.");
        hare = cardRepository.save(hare);

        Card commander = cardRepository.save(buildCard(
            "Giada, Font of Hope", "rare", "Legendary Creature — Angel", 2.0, "W", "W", "fdn", "Foundations",
            Map.of("standard", "legal", "commander", "legal")
        ));
        Card bolt = cardRepository.save(buildCard(
            "Lightning Bolt", "common", "Instant", 1.0, "R", "R", "lea", "Alpha",
            Map.of("standard", "not_legal", "commander", "legal")
        ));

        Map<String, Object> registerResp = executeGraphQl("""
            mutation {
                registerUser(input: { username: "val_mage", email: "val_mage@example.com", password: "Password123!" }) {
                    token
                }
            }
            """, null);
        String token = (String) ((Map<String, Object>) ((Map<String, Object>) registerResp.get("data")).get("registerUser")).get("token");

        // 1. Valid 60-card Standard deck using Hare Apparent unlimited exemption
        Map<String, Object> stdCreate = executeGraphQl("""
            mutation {
                createDeck(deckName: "Hare Standard", format: STANDARD) { deckId }
            }
            """, token);
        String stdDeckId = (String) ((Map<String, Object>) ((Map<String, Object>) stdCreate.get("data")).get("createDeck")).get("deckId");

        executeGraphQl("""
            mutation {
                p: addCardToDeck(deckId: "%s", cardId: "%d", quantity: 24, zone: MAINBOARD) { deckId }
                h: addCardToDeck(deckId: "%s", cardId: "%d", quantity: 36, zone: MAINBOARD) { deckId }
            }
            """.formatted(stdDeckId, plains.getCardId(), stdDeckId, hare.getCardId()), token);

        Map<String, Object> stdValidResp = executeGraphQl("""
            query {
                validateDeck(deckId: "%s") {
                    valid
                    format
                    mainboardCount
                    violations { code }
                }
            }
            """.formatted(stdDeckId), null);
        Map<String, Object> stdResult = (Map<String, Object>) ((Map<String, Object>) stdValidResp.get("data")).get("validateDeck");
        assertEquals(true, stdResult.get("valid"));
        assertEquals("STANDARD", stdResult.get("format"));
        assertEquals(60, stdResult.get("mainboardCount"));

        // 2. Commander deck with a red off-color card -> COLOR_IDENTITY_VIOLATION
        Map<String, Object> cmdCreate = executeGraphQl("""
            mutation {
                createDeck(deckName: "Giada EDH", format: COMMANDER) { deckId }
            }
            """, token);
        String cmdDeckId = (String) ((Map<String, Object>) ((Map<String, Object>) cmdCreate.get("data")).get("createDeck")).get("deckId");

        executeGraphQl("""
            mutation {
                c: addCardToDeck(deckId: "%s", cardId: "%d", quantity: 1, zone: COMMANDER) { deckId }
                p: addCardToDeck(deckId: "%s", cardId: "%d", quantity: 98, zone: MAINBOARD) { deckId }
                b: addCardToDeck(deckId: "%s", cardId: "%d", quantity: 1, zone: MAINBOARD) { deckId }
            }
            """.formatted(cmdDeckId, commander.getCardId(), cmdDeckId, plains.getCardId(), cmdDeckId, bolt.getCardId()), token);

        Map<String, Object> cmdValidResp = executeGraphQl("""
            query {
                validateDeck(deckId: "%s") {
                    valid
                    format
                    mainboardCount
                    commanderCount
                    violations { code cardName }
                }
            }
            """.formatted(cmdDeckId), null);
        Map<String, Object> cmdResult = (Map<String, Object>) ((Map<String, Object>) cmdValidResp.get("data")).get("validateDeck");
        assertEquals(false, cmdResult.get("valid"));
        assertEquals(99, cmdResult.get("mainboardCount"));
        assertEquals(1, cmdResult.get("commanderCount"));
        List<Map<String, Object>> violations = (List<Map<String, Object>>) cmdResult.get("violations");
        assertEquals(1, violations.size());
        assertEquals("COLOR_IDENTITY_VIOLATION", violations.get(0).get("code"));
        assertEquals("Lightning Bolt", violations.get(0).get("cardName"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void deckOwnershipAndDeckStats_ShouldWorkEndToEndAgainstPostgres() {
        Card boltLea = cardRepository.save(buildCard(
            "Lightning Bolt", "common", "Instant", 1.0, "R", "R", "lea", "Alpha",
            Map.of("commander", "legal")
        ));
        Card boltM11 = cardRepository.save(buildCard(
            "Lightning Bolt", "common", "Instant", 1.0, "R", "R", "m11", "Magic 2011",
            Map.of("commander", "legal")
        ));
        Card mountain = cardRepository.save(buildCard(
            "Mountain", "common", "Basic Land — Mountain", 0.0, null, "R", "fdn", "Foundations",
            Map.of("commander", "legal")
        ));
        Card solRing = cardRepository.save(buildCard(
            "Sol Ring", "uncommon", "Artifact", 1.0, null, null, "cmd", "Commander",
            Map.of("commander", "legal")
        ));

        Map<String, Object> registerResp = executeGraphQl("""
            mutation {
                registerUser(input: { username: "stats_mage", email: "stats_mage@example.com", password: "Password123!" }) {
                    token
                }
            }
            """, null);
        String token = (String) ((Map<String, Object>) ((Map<String, Object>) registerResp.get("data")).get("registerUser")).get("token");

        Map<String, Object> createResp = executeGraphQl("""
            mutation {
                createDeck(deckName: "Red Deck", format: STANDARD) { deckId }
            }
            """, token);
        String deckId = (String) ((Map<String, Object>) ((Map<String, Object>) createResp.get("data")).get("createDeck")).get("deckId");

        // Deck uses boltLea (4), mountain (2), solRing (1) -> 7 needed
        executeGraphQl("""
            mutation {
                b: addCardToDeck(deckId: "%s", cardId: "%d", quantity: 4, zone: MAINBOARD) { deckId }
                m: addCardToDeck(deckId: "%s", cardId: "%d", quantity: 2, zone: MAINBOARD) { deckId }
                s: addCardToDeck(deckId: "%s", cardId: "%d", quantity: 1, zone: MAINBOARD) { deckId }
            }
            """.formatted(deckId, boltLea.getCardId(), deckId, mountain.getCardId(), deckId, solRing.getCardId()), token);

        // User owns 2x boltM11 (different printing) + 1x boltLea foil = 3 Bolts total, plus 5x solRing
        executeGraphQl("""
            mutation {
                alt: addCardToInventory(cardId: "%d", quantity: 2, isFoil: false) { quantity }
                exactFoil: addCardToInventory(cardId: "%d", quantity: 1, isFoil: true) { quantity }
                rings: addCardToInventory(cardId: "%d", quantity: 5, isFoil: false) { quantity }
            }
            """.formatted(boltM11.getCardId(), boltLea.getCardId(), solRing.getCardId()), token);

        Map<String, Object> ownershipResp = executeGraphQl("""
            query {
                deckOwnership(deckId: "%s") {
                    totalNeeded
                    totalOwned
                    totalMissing
                    completionPercent
                    cards {
                        cardName
                        needed
                        ownedAnyPrinting
                        ownedExactPrinting
                        missing
                    }
                }
            }
            """.formatted(deckId), token);
        Map<String, Object> ownership = (Map<String, Object>) ((Map<String, Object>) ownershipResp.get("data")).get("deckOwnership");
        assertEquals(7, ownership.get("totalNeeded"));
        assertEquals(4, ownership.get("totalOwned")); // 3 Bolts + 1 Sol Ring (capped)
        assertEquals(3, ownership.get("totalMissing")); // 1 Bolt + 2 Mountains
        List<Map<String, Object>> rows = (List<Map<String, Object>>) ownership.get("cards");
        Map<String, Object> boltRow = rows.stream()
            .filter(r -> "Lightning Bolt".equals(r.get("cardName")))
            .findFirst()
            .orElseThrow();
        assertEquals(3, boltRow.get("ownedAnyPrinting"));
        assertEquals(1, boltRow.get("ownedExactPrinting"));
        assertEquals(1, boltRow.get("missing"));

        // Public deckStats query (no auth header)
        Map<String, Object> statsResp = executeGraphQl("""
            query {
                deckStats(deckId: "%s") {
                    mainboardCount
                    averageCmc
                    manaCurve { cmc count }
                    colorDistribution { color count }
                    typeBreakdown { type count }
                }
            }
            """.formatted(deckId), null);
        Map<String, Object> stats = (Map<String, Object>) ((Map<String, Object>) statsResp.get("data")).get("deckStats");
        assertEquals(7, stats.get("mainboardCount"));
        assertEquals(1.0, ((Number) stats.get("averageCmc")).doubleValue(), 0.001);
        List<Map<String, Object>> curve = (List<Map<String, Object>>) stats.get("manaCurve");
        assertEquals(1, curve.size());
        assertEquals(1, curve.get(0).get("cmc"));
        assertEquals(5, curve.get(0).get("count")); // 4 Bolts + 1 Sol Ring (2 Mountains excluded)
    }

    @Test
    @SuppressWarnings("unchecked")
    void exportAndImportDeckList_RoundTripAndReplaceOverlap_ShouldPreserveZonesAndPrintingsInPostgres() {
        Card commander = cardRepository.save(buildCard(
            "Giada, Font of Hope", "rare", "Legendary Creature — Angel", 2.0, "W", "W", "fdn", "Foundations",
            Map.of("commander", "legal")
        ));
        Card solRingCmd = cardRepository.save(buildCard(
            "Sol Ring", "uncommon", "Artifact", 1.0, null, null, "cmd", "Commander",
            Map.of("commander", "legal")
        ));
        Card solRingLea = cardRepository.save(buildCard(
            "Sol Ring", "uncommon", "Artifact", 1.0, null, null, "lea", "Alpha",
            Map.of("commander", "legal")
        ));
        Card plains = cardRepository.save(buildCard(
            "Plains", "common", "Basic Land — Plains", 0.0, null, "W", "fdn", "Foundations",
            Map.of("commander", "legal")
        ));

        Map<String, Object> registerResp = executeGraphQl("""
            mutation {
                registerUser(input: { username: "io_mage", email: "io_mage@example.com", password: "Password123!" }) {
                    token
                }
            }
            """, null);
        String token = (String) ((Map<String, Object>) ((Map<String, Object>) registerResp.get("data")).get("registerUser")).get("token");

        Map<String, Object> srcCreate = executeGraphQl("""
            mutation { createDeck(deckName: "Source EDH", format: COMMANDER) { deckId } }
            """, token);
        String sourceDeckId = (String) ((Map<String, Object>) ((Map<String, Object>) srcCreate.get("data")).get("createDeck")).get("deckId");

        // Save preferred LEA printing of Sol Ring explicitly (not lowest cardId CMD!)
        executeGraphQl("""
            mutation {
                c: addCardToDeck(deckId: "%s", cardId: "%d", quantity: 1, zone: COMMANDER) { deckId }
                r: addCardToDeck(deckId: "%s", cardId: "%d", quantity: 1, zone: MAINBOARD) { deckId }
                p: addCardToDeck(deckId: "%s", cardId: "%d", quantity: 35, zone: MAINBOARD) { deckId }
            }
            """.formatted(sourceDeckId, commander.getCardId(), sourceDeckId, solRingLea.getCardId(), sourceDeckId, plains.getCardId()), token);

        // 1. Export public decklist
        Map<String, Object> exportResp = executeGraphQl("""
            query { exportDeckList(deckId: "%s") }
            """.formatted(sourceDeckId), null);
        String exportedText = (String) ((Map<String, Object>) exportResp.get("data")).get("exportDeckList");
        assertTrue(exportedText.contains("Commander\n1 Giada, Font of Hope (FDN)"));
        assertTrue(exportedText.contains("1 Sol Ring (LEA)"));
        assertTrue(exportedText.contains("35 Plains (FDN)"));

        // 2. Round-trip import into a second deck
        Map<String, Object> dstCreate = executeGraphQl("""
            mutation { createDeck(deckName: "Imported EDH", format: COMMANDER) { deckId } }
            """, token);
        String targetDeckId = (String) ((Map<String, Object>) ((Map<String, Object>) dstCreate.get("data")).get("createDeck")).get("deckId");

        Map<String, Object> importResp = executeGraphQlWithVariables("""
            mutation($deckId: ID!, $text: String!, $replace: Boolean!) {
                importDeckList(deckId: $deckId, text: $text, replaceExisting: $replace) {
                    importedCount
                    unmatchedLines
                    deck {
                        cards { cardId quantity zone card { cardName cardSet } }
                    }
                }
            }
            """, Map.of("deckId", targetDeckId, "text", exportedText + "\n1 Made Up Card", "replace", false), token);
        Map<String, Object> importData = (Map<String, Object>) ((Map<String, Object>) importResp.get("data")).get("importDeckList");
        assertEquals(37, importData.get("importedCount"));
        assertEquals(List.of("1 Made Up Card"), importData.get("unmatchedLines"));
        List<Map<String, Object>> importedCards = (List<Map<String, Object>>) ((Map<String, Object>) importData.get("deck")).get("cards");
        Map<String, Object> importedRing = importedCards.stream()
            .filter(c -> "Sol Ring".equals(((Map<String, Object>) c.get("card")).get("cardName")))
            .findFirst()
            .orElseThrow();
        assertEquals(String.valueOf(solRingLea.getCardId()), importedRing.get("cardId"));
        assertEquals("lea", ((Map<String, Object>) importedRing.get("card")).get("cardSet"));

        // 3. Re-import with replaceExisting = true overwriting overlapping composite PKs (verifies flush order in Postgres)
        Map<String, Object> replaceResp = executeGraphQlWithVariables("""
            mutation($deckId: ID!, $text: String!, $replace: Boolean!) {
                importDeckList(deckId: $deckId, text: $text, replaceExisting: $replace) {
                    importedCount
                    deck {
                        cards { cardId quantity zone }
                    }
                }
            }
            """, Map.of("deckId", targetDeckId, "text", exportedText, "replace", true), token);
        Map<String, Object> replaceData = (Map<String, Object>) ((Map<String, Object>) replaceResp.get("data")).get("importDeckList");
        assertEquals(37, replaceData.get("importedCount"));
        List<Map<String, Object>> replacedCards = (List<Map<String, Object>>) ((Map<String, Object>) replaceData.get("deck")).get("cards");
        assertEquals(3, replacedCards.size());
    }

    @Test
    @SuppressWarnings("unchecked")
    void validateDeck_ChooseABackgroundCommanderPairing_ShouldCombineColorIdentitiesInPostgres() {
        Card wilson = buildCard(
            "Wilson, Refined Grizzly", "uncommon", "Legendary Creature — Bear Warrior", 2.0, "G", "G", "clb", "Battle for Baldur's Gate",
            Map.of("commander", "legal")
        );
        wilson.setCardKeywords("Choose a Background");
        wilson.setCardText("Choose a Background");
        wilson = cardRepository.save(wilson);

        Card cultist = cardRepository.save(buildCard(
            "Cultist of the Absolute", "rare", "Legendary Enchantment — Background", 1.0, "B", "B", "clb", "Battle for Baldur's Gate",
            Map.of("commander", "legal")
        ));
        Card forest = cardRepository.save(buildCard(
            "Forest", "common", "Basic Land — Forest", 0.0, null, "G", "fdn", "Foundations",
            Map.of("commander", "legal")
        ));
        Card swamp = cardRepository.save(buildCard(
            "Swamp", "common", "Basic Land — Swamp", 0.0, null, "B", "fdn", "Foundations",
            Map.of("commander", "legal")
        ));

        Map<String, Object> registerResp = executeGraphQl("""
            mutation {
                registerUser(input: { username: "bg_mage", email: "bg_mage@example.com", password: "Password123!" }) {
                    token
                }
            }
            """, null);
        String token = (String) ((Map<String, Object>) ((Map<String, Object>) registerResp.get("data")).get("registerUser")).get("token");

        Map<String, Object> createResp = executeGraphQl("""
            mutation { createDeck(deckName: "Golgari Bear", format: COMMANDER) { deckId } }
            """, token);
        String deckId = (String) ((Map<String, Object>) ((Map<String, Object>) createResp.get("data")).get("createDeck")).get("deckId");

        executeGraphQl("""
            mutation {
                c1: addCardToDeck(deckId: "%s", cardId: "%d", quantity: 1, zone: COMMANDER) { deckId }
                c2: addCardToDeck(deckId: "%s", cardId: "%d", quantity: 1, zone: COMMANDER) { deckId }
                f: addCardToDeck(deckId: "%s", cardId: "%d", quantity: 49, zone: MAINBOARD) { deckId }
                s: addCardToDeck(deckId: "%s", cardId: "%d", quantity: 49, zone: MAINBOARD) { deckId }
            }
            """.formatted(deckId, wilson.getCardId(), deckId, cultist.getCardId(), deckId, forest.getCardId(), deckId, swamp.getCardId()), token);

        Map<String, Object> valResp = executeGraphQl("""
            query {
                validateDeck(deckId: "%s") {
                    valid
                    commanderCount
                    mainboardCount
                    violations { code message }
                }
            }
            """.formatted(deckId), null);
        Map<String, Object> result = (Map<String, Object>) ((Map<String, Object>) valResp.get("data")).get("validateDeck");
        assertEquals(true, result.get("valid"));
        assertEquals(2, result.get("commanderCount"));
        assertEquals(98, result.get("mainboardCount"));
        assertTrue(((List<?>) result.get("violations")).isEmpty());
    }

    @Test
    @SuppressWarnings("unchecked")
    void deckVisibility_PrivateDecks_ShouldHideFromOthersReturnNotFoundAndRevealWhenPublishedInPostgres() {
        // Register owner (alice) and another viewer (bob)
        Map<String, Object> aliceReg = executeGraphQl("""
            mutation {
                registerUser(input: { username: "alice_vis", email: "alice_vis@example.com", password: "Password123!" }) {
                    token
                }
            }
            """, null);
        String aliceToken = (String) ((Map<String, Object>) ((Map<String, Object>) aliceReg.get("data")).get("registerUser")).get("token");

        Map<String, Object> bobReg = executeGraphQl("""
            mutation {
                registerUser(input: { username: "bob_vis", email: "bob_vis@example.com", password: "Password123!" }) {
                    token
                }
            }
            """, null);
        String bobToken = (String) ((Map<String, Object>) ((Map<String, Object>) bobReg.get("data")).get("registerUser")).get("token");

        // 1. Alice creates a PRIVATE deck
        Map<String, Object> createPriv = executeGraphQl("""
            mutation {
                createDeck(deckName: "Secret Brew", format: STANDARD, visibility: PRIVATE) {
                    deckId
                    visibility
                }
            }
            """, aliceToken);
        Map<String, Object> privDeck = (Map<String, Object>) ((Map<String, Object>) createPriv.get("data")).get("createDeck");
        String privateDeckId = (String) privDeck.get("deckId");
        assertEquals("PRIVATE", privDeck.get("visibility"));

        // 2. Anonymous and Bob see an EMPTY deck list for Alice
        Map<String, Object> anonList = executeGraphQl("""
            query { allDecksForUser(username: "alice_vis") { deckId } }
            """, null);
        assertTrue(((List<?>) ((Map<String, Object>) anonList.get("data")).get("allDecksForUser")).isEmpty());

        Map<String, Object> bobList = executeGraphQl("""
            query { allDecksForUser(username: "alice_vis") { deckId } }
            """, bobToken);
        assertTrue(((List<?>) ((Map<String, Object>) bobList.get("data")).get("allDecksForUser")).isEmpty());

        // 3. Bob gets NOT_FOUND across every single-deck read query on Alice's private deck
        for (String query : List.of(
            "query { deckById(deckId: \"%s\") { deckId } }".formatted(privateDeckId),
            "query { validateDeck(deckId: \"%s\") { valid } }".formatted(privateDeckId),
            "query { deckStats(deckId: \"%s\") { mainboardCount } }".formatted(privateDeckId),
            "query { exportDeckList(deckId: \"%s\") }".formatted(privateDeckId),
            "query { deckOwnership(deckId: \"%s\") { totalNeeded } }".formatted(privateDeckId)
        )) {
            Map<String, Object> resp = executeGraphQl(query, bobToken);
            List<Map<String, Object>> errors = (List<Map<String, Object>>) resp.get("errors");
            assertNotNull(errors, "Expected NOT_FOUND for query: " + query);
            assertEquals("NOT_FOUND", ((Map<String, Object>) errors.get(0).get("extensions")).get("classification"));
        }

        // 4. Alice (the owner) can read her own private deck in both deckById and allDecksForUser
        Map<String, Object> aliceOwnList = executeGraphQl("""
            query { allDecksForUser(username: "alice_vis") { deckId visibility } }
            """, aliceToken);
        assertEquals(1, ((List<?>) ((Map<String, Object>) aliceOwnList.get("data")).get("allDecksForUser")).size());

        Map<String, Object> aliceRead = executeGraphQl("""
            query { deckById(deckId: "%s") { deckName visibility } }
            """.formatted(privateDeckId), aliceToken);
        assertEquals("Secret Brew", ((Map<String, Object>) ((Map<String, Object>) aliceRead.get("data")).get("deckById")).get("deckName"));

        // 5. Alice toggles visibility to PUBLIC -> Bob can now view it
        executeGraphQl("""
            mutation {
                updateDeck(deckId: "%s", deckName: "Secret Brew", visibility: PUBLIC) {
                    deckId
                    visibility
                }
            }
            """.formatted(privateDeckId), aliceToken);

        Map<String, Object> bobAfterPublish = executeGraphQl("""
            query { allDecksForUser(username: "alice_vis") { deckId visibility } }
            """, bobToken);
        List<Map<String, Object>> bobDecks = (List<Map<String, Object>>) ((Map<String, Object>) bobAfterPublish.get("data")).get("allDecksForUser");
        assertEquals(1, bobDecks.size());
        assertEquals("PUBLIC", bobDecks.get(0).get("visibility"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void publicDiscoveryQueries_ShouldBrowseFilterAndSearchPublicDecksAndUsersInPostgres() {
        Card solRingCmd = cardRepository.save(buildCard(
            "Sol Ring", "uncommon", "Artifact", 1.0, null, null, "cmd", "Commander",
            Map.of("commander", "legal")
        ));
        Card solRingLea = cardRepository.save(buildCard(
            "Sol Ring", "uncommon", "Artifact", 1.0, null, null, "lea", "Alpha",
            Map.of("commander", "legal")
        ));

        Map<String, Object> aliceReg = executeGraphQl("""
            mutation {
                registerUser(input: { username: "cyber_alice", email: "alice@disc.org", password: "Password123!" }) {
                    token
                }
            }
            """, null);
        String aliceToken = (String) ((Map<String, Object>) ((Map<String, Object>) aliceReg.get("data")).get("registerUser")).get("token");

        Map<String, Object> bobReg = executeGraphQl("""
            mutation {
                registerUser(input: { username: "cyber_bob", email: "bob@disc.org", password: "Password123!" }) {
                    token
                }
            }
            """, null);
        String bobToken = (String) ((Map<String, Object>) ((Map<String, Object>) bobReg.get("data")).get("registerUser")).get("token");

        // Create 3 decks: 1st public Standard, 2nd private Commander (must stay hidden), 3rd public Commander (most recent)
        Map<String, Object> stdResp = executeGraphQl("""
            mutation { createDeck(deckName: "Neon Burn", format: STANDARD, visibility: PUBLIC) { deckId } }
            """, aliceToken);
        String stdDeckId = (String) ((Map<String, Object>) ((Map<String, Object>) stdResp.get("data")).get("createDeck")).get("deckId");

        Map<String, Object> privResp = executeGraphQl("""
            mutation { createDeck(deckName: "Hidden Tech", format: COMMANDER, visibility: PRIVATE) { deckId } }
            """, aliceToken);
        String privDeckId = (String) ((Map<String, Object>) ((Map<String, Object>) privResp.get("data")).get("createDeck")).get("deckId");

        Map<String, Object> cmdResp = executeGraphQl("""
            mutation { createDeck(deckName: "Neon Ramp EDH", format: COMMANDER, visibility: PUBLIC) { deckId } }
            """, bobToken);
        String cmdDeckId = (String) ((Map<String, Object>) ((Map<String, Object>) cmdResp.get("data")).get("createDeck")).get("deckId");

        // Add different printings of Sol Ring to all 3 decks (plus 2 zones on cmdDeck to verify deduplication)
        executeGraphQl("""
            mutation {
                a: addCardToDeck(deckId: "%s", cardId: "%d", quantity: 1, zone: MAINBOARD) { deckId }
                p: addCardToDeck(deckId: "%s", cardId: "%d", quantity: 1, zone: MAINBOARD) { deckId }
            }
            """.formatted(stdDeckId, solRingCmd.getCardId(), privDeckId, solRingCmd.getCardId()), aliceToken);

        executeGraphQl("""
            mutation {
                m: addCardToDeck(deckId: "%s", cardId: "%d", quantity: 1, zone: MAINBOARD) { deckId }
                mb: addCardToDeck(deckId: "%s", cardId: "%d", quantity: 1, zone: MAYBEBOARD) { deckId }
            }
            """.formatted(cmdDeckId, solRingLea.getCardId(), cmdDeckId, solRingCmd.getCardId()), bobToken);

        // 1. publicDecks returns only PUBLIC decks ordered newest-first
        Map<String, Object> browseResp = executeGraphQl("""
            query { publicDecks { deckId deckName format visibility username } }
            """, null);
        List<Map<String, Object>> browsed = (List<Map<String, Object>>) ((Map<String, Object>) browseResp.get("data")).get("publicDecks");
        assertEquals(List.of(cmdDeckId, stdDeckId), browsed.stream().map(d -> (String) d.get("deckId")).toList());

        // 2. publicDecks with query + format filter
        Map<String, Object> filteredResp = executeGraphQl("""
            query { publicDecks(query: "neon", format: STANDARD) { deckId deckName } }
            """, null);
        List<Map<String, Object>> filtered = (List<Map<String, Object>>) ((Map<String, Object>) filteredResp.get("data")).get("publicDecks");
        assertEquals(List.of(stdDeckId), filtered.stream().map(d -> (String) d.get("deckId")).toList());

        // 3. publicDecksContainingCard matches any printing case-insensitively, excludes PRIVATE, deduplicates zones, sorts newest-first
        Map<String, Object> byCardResp = executeGraphQl("""
            query { publicDecksContainingCard(cardName: "sol ring") { deckId deckName } }
            """, null);
        List<Map<String, Object>> byCard = (List<Map<String, Object>>) ((Map<String, Object>) byCardResp.get("data")).get("publicDecksContainingCard");
        assertEquals(List.of(cmdDeckId, stdDeckId), byCard.stream().map(d -> (String) d.get("deckId")).toList());

        // 4. searchUsers searches case-insensitively and returns alphabetically ordered PublicUsers without auth
        Map<String, Object> usersResp = executeGraphQl("""
            query { searchUsers(query: "CYBER_") { id username } }
            """, null);
        List<Map<String, Object>> users = (List<Map<String, Object>>) ((Map<String, Object>) usersResp.get("data")).get("searchUsers");
        assertEquals(List.of("cyber_alice", "cyber_bob"), users.stream().map(u -> (String) u.get("username")).toList());
    }

    private Map<String, Object> executeGraphQlWithVariables(String query, Map<String, Object> variables, String bearerToken) {
        RestClient.RequestBodySpec req = restClient.post()
            .uri("/graphql")
            .contentType(MediaType.APPLICATION_JSON);
        if (bearerToken != null) {
            req = req.header("Authorization", "Bearer " + bearerToken);
        }
        return req.body(Map.of("query", query, "variables", variables))
            .retrieve()
            .body(new ParameterizedTypeReference<>() {});
    }

    private Map<String, Object> executeGraphQl(String query, String bearerToken) {
        RestClient.RequestBodySpec req = restClient.post()
            .uri("/graphql")
            .contentType(MediaType.APPLICATION_JSON);
        if (bearerToken != null) {
            req = req.header("Authorization", "Bearer " + bearerToken);
        }
        return req.body(Map.of("query", query))
            .retrieve()
            .body(new ParameterizedTypeReference<>() {});
    }

    private Card buildCard(
        String name,
        String rarity,
        String type,
        Double cmc,
        String colors,
        String colorIdentity,
        String set,
        String setName,
        Map<String, String> legalities
    ) {
        Card card = new Card();
        card.setScryfallId(UUID.randomUUID());
        card.setCardName(name);
        card.setCardRarity(rarity);
        card.setCardType(type);
        card.setCmc(cmc);
        card.setCardColors(colors);
        card.setCardColorIdentity(colorIdentity);
        card.setCardSet(set);
        card.setCardSetName(setName);
        card.setLegalities(legalities);
        return card;
    }
}
