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
                registerUser(input: { username: "pg_mage", email: "pg_mage@example.com", password: "password123" }) {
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
