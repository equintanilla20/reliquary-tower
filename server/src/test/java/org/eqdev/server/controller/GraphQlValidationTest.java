package org.eqdev.server.controller;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.verifyNoInteractions;

import org.eqdev.server.exception.GlobalGraphQlExceptionHandler;
import org.eqdev.server.security.WithMockJwt;
import org.eqdev.server.service.AppUserService;
import org.eqdev.server.service.CardService;
import org.eqdev.server.service.DeckAnalyticsService;
import org.eqdev.server.service.DeckImportExportService;
import org.eqdev.server.service.DeckService;
import org.eqdev.server.service.DeckValidationService;
import org.eqdev.server.service.UserInventoryService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.ImportAutoConfiguration;
import org.springframework.boot.graphql.test.autoconfigure.GraphQlTest;
import org.springframework.boot.validation.autoconfigure.ValidationAutoConfiguration;
import org.springframework.context.annotation.Import;
import org.springframework.graphql.execution.ErrorType;
import org.springframework.graphql.test.tester.GraphQlTester;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

@GraphQlTest({
    AppUserGraphQLController.class,
    CardGraphQLController.class,
    DeckGraphQLController.class,
    UserInventoryGraphQLController.class
})
@Import(GlobalGraphQlExceptionHandler.class)
@ImportAutoConfiguration(ValidationAutoConfiguration.class)
class GraphQlValidationTest {

    @Autowired
    private GraphQlTester graphQlTester;

    @MockitoBean
    private AppUserService appUserService;

    @MockitoBean
    private CardService cardService;

    @MockitoBean
    private DeckService deckService;

    @MockitoBean
    private DeckValidationService deckValidationService;

    @MockitoBean
    private DeckAnalyticsService deckAnalyticsService;

    @MockitoBean
    private DeckImportExportService deckImportExportService;

    @MockitoBean
    private UserInventoryService userInventoryService;

    @Test
    void allCards_NegativePage_ShouldReturnBadRequest() {
        graphQlTester.document("""
                query {
                    allCards(page: -1, size: 20) {
                        cardId
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.BAD_REQUEST, errors.get(0).getErrorType());
            });
        verifyNoInteractions(cardService);
    }

    @Test
    void allCards_SizeAboveMax_ShouldReturnBadRequest() {
        graphQlTester.document("""
                query {
                    allCards(page: 0, size: 101) {
                        cardId
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.BAD_REQUEST, errors.get(0).getErrorType());
            });
        verifyNoInteractions(cardService);
    }

    @Test
    void searchCardsByName_BlankName_ShouldReturnBadRequest() {
        graphQlTester.document("""
                query {
                    searchCardsByName(cardName: "   ") {
                        cardId
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.BAD_REQUEST, errors.get(0).getErrorType());
            });
        verifyNoInteractions(cardService);
    }

    @Test
    void searchCards_NegativeCmc_ShouldReturnBadRequest() {
        graphQlTester.document("""
                query {
                    searchCards(filter: { cmc: -1.0 }, page: 0, size: 10) {
                        cardId
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.BAD_REQUEST, errors.get(0).getErrorType());
                assertTrue(errors.get(0).getMessage().contains("CMC must be non-negative"));
            });
        verifyNoInteractions(cardService);
    }

    @Test
    @WithMockJwt(userId = 1L)
    void createDeck_BlankDeckName_ShouldReturnBadRequest() {
        graphQlTester.document("""
                mutation {
                    createDeck(deckName: "  ") {
                        deckId
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.BAD_REQUEST, errors.get(0).getErrorType());
            });
        verifyNoInteractions(deckService);
    }

    @Test
    @WithMockJwt(userId = 1L)
    void addCardToDeck_ZeroQuantity_ShouldReturnBadRequest() {
        graphQlTester.document("""
                mutation {
                    addCardToDeck(deckId: "1", cardId: "100", quantity: 0) {
                        deckId
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.BAD_REQUEST, errors.get(0).getErrorType());
            });
        verifyNoInteractions(deckService);
    }

    @Test
    @WithMockJwt(userId = 1L)
    void addCardToInventory_NegativeQuantity_ShouldReturnBadRequest() {
        graphQlTester.document("""
                mutation {
                    addCardToInventory(cardId: "100", quantity: -5) {
                        cardId
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.BAD_REQUEST, errors.get(0).getErrorType());
            });
        verifyNoInteractions(userInventoryService);
    }

    @Test
    @WithMockJwt(userId = 1L)
    void updateInventoryQuantity_NegativeQuantity_ShouldReturnBadRequest() {
        graphQlTester.document("""
                mutation {
                    updateInventoryQuantity(cardId: "100", quantity: -1) {
                        cardId
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.BAD_REQUEST, errors.get(0).getErrorType());
            });
        verifyNoInteractions(userInventoryService);
    }

    @Test
    void registerUser_InvalidEmailAndShortPassword_ShouldReturnBadRequest() {
        graphQlTester.document("""
                mutation {
                    registerUser(input: { username: "ab", email: "not-an-email", password: "short" }) {
                        token
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.BAD_REQUEST, errors.get(0).getErrorType());
                String msg = errors.get(0).getMessage();
                assertTrue(msg.contains("Username must be between 3 and 32 characters"));
                assertTrue(msg.contains("Email must be valid"));
                assertTrue(msg.contains("Password must be between 8 and 128 characters"));
                assertTrue(msg.contains("Password must include at least one letter, one digit, and one symbol"));
            });
        verifyNoInteractions(appUserService);
    }

    @Test
    void registerUser_PasswordMissingSymbol_ShouldReturnBadRequest() {
        graphQlTester.document("""
                mutation {
                    registerUser(input: { username: "valid_user", email: "valid@example.com", password: "password123" }) {
                        token
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.BAD_REQUEST, errors.get(0).getErrorType());
                assertTrue(errors.get(0).getMessage()
                    .contains("Password must include at least one letter, one digit, and one symbol"));
            });
        verifyNoInteractions(appUserService);
    }

    @Test
    @WithMockJwt(userId = 1L)
    void updateUserProfile_PasswordMissingDigit_ShouldReturnBadRequest() {
        graphQlTester.document("""
                mutation {
                    updateUserProfile(input: { password: "Password!" }) {
                        id
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.BAD_REQUEST, errors.get(0).getErrorType());
                assertTrue(errors.get(0).getMessage()
                    .contains("Password must include at least one letter, one digit, and one symbol"));
            });
        verifyNoInteractions(appUserService);
    }

    @Test
    void cardPrintings_BlankCardName_ShouldReturnBadRequest() {
        graphQlTester.document("""
                query {
                    cardPrintings(cardName: "   ") {
                        cardId
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.BAD_REQUEST, errors.get(0).getErrorType());
            });
        verifyNoInteractions(cardService);
    }

    @Test
    @WithMockJwt(userId = 1L)
    void moveCardZone_ZeroQuantity_ShouldReturnBadRequest() {
        graphQlTester.document("""
                mutation {
                    moveCardZone(deckId: "1", cardId: "100", fromZone: MAINBOARD, toZone: SIDEBOARD, quantity: 0) {
                        deckId
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.BAD_REQUEST, errors.get(0).getErrorType());
            });
        verifyNoInteractions(deckService);
    }

    @Test
    @WithMockJwt(userId = 1L)
    void changeDeckCardPrinting_ZeroQuantity_ShouldReturnBadRequest() {
        graphQlTester.document("""
                mutation {
                    changeDeckCardPrinting(deckId: "1", oldCardId: "100", newCardId: "200", quantity: 0) {
                        deckId
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.BAD_REQUEST, errors.get(0).getErrorType());
            });
        verifyNoInteractions(deckService);
    }

    @Test
    @WithMockJwt(userId = 1L)
    void importDeckList_BlankText_ShouldReturnBadRequest() {
        graphQlTester.document("""
                mutation {
                    importDeckList(deckId: "1", text: "   ") {
                        importedCount
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.BAD_REQUEST, errors.get(0).getErrorType());
            });
        verifyNoInteractions(deckImportExportService);
    }

    @Test
    void searchUsers_BlankQuery_ShouldReturnBadRequest() {
        graphQlTester.document("""
                query {
                    searchUsers(query: "   ") {
                        id
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.BAD_REQUEST, errors.get(0).getErrorType());
            });
        verifyNoInteractions(appUserService);
    }

    @Test
    void publicDecks_InvalidPagination_ShouldReturnBadRequest() {
        graphQlTester.document("""
                query {
                    publicDecks(page: -1, size: 101) {
                        deckId
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.BAD_REQUEST, errors.get(0).getErrorType());
            });
        verifyNoInteractions(deckService);
    }

    @Test
    void publicDecksContainingCard_BlankCardName_ShouldReturnBadRequest() {
        graphQlTester.document("""
                query {
                    publicDecksContainingCard(cardName: " ") {
                        deckId
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.BAD_REQUEST, errors.get(0).getErrorType());
            });
        verifyNoInteractions(deckService);
    }
}
