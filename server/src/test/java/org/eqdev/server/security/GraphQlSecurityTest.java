package org.eqdev.server.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.util.List;

import org.eqdev.server.controller.AppUserGraphQLController;
import org.eqdev.server.controller.CardGraphQLController;
import org.eqdev.server.controller.DeckGraphQLController;
import org.eqdev.server.controller.UserInventoryGraphQLController;
import org.eqdev.server.dto.response.CardResponse;
import org.eqdev.server.dto.response.DeckResponse;
import org.eqdev.server.dto.response.UserResponse;
import org.eqdev.server.exception.GlobalGraphQlExceptionHandler;
import org.eqdev.server.model.DeckFormat;
import org.eqdev.server.model.DeckVisibility;
import org.eqdev.server.service.AppUserService;
import org.eqdev.server.service.CardService;
import org.eqdev.server.service.DeckAnalyticsService;
import org.eqdev.server.service.DeckImportExportService;
import org.eqdev.server.service.DeckService;
import org.eqdev.server.service.DeckValidationService;
import org.eqdev.server.service.UserInventoryService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.graphql.test.autoconfigure.GraphQlTest;
import org.springframework.context.annotation.Import;
import org.springframework.graphql.execution.ErrorType;
import org.springframework.graphql.test.tester.GraphQlTester;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

@GraphQlTest({
    AppUserGraphQLController.class,
    CardGraphQLController.class,
    DeckGraphQLController.class,
    UserInventoryGraphQLController.class
})
@Import({GlobalGraphQlExceptionHandler.class, GraphQlSecurityTest.MethodSecurityTestConfig.class})
class GraphQlSecurityTest {

    @EnableMethodSecurity
    static class MethodSecurityTestConfig {}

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
    void publicCardQuery_WithoutAuth_ShouldSucceed() {
        CardResponse bolt = new CardResponse(
            1L, null, "Lightning Bolt", "common", "Instant", 1.0,
            "R", "R", "lea", "Alpha", null, null, List.of(), null, null, null, null, null, null, null
        );
        when(cardService.allCards(0, 10)).thenReturn(List.of(bolt));

        graphQlTester.document("""
                query {
                    allCards(page: 0, size: 10) {
                        cardName
                    }
                }
                """)
            .execute()
            .path("allCards[0].cardName").entity(String.class).isEqualTo("Lightning Bolt");
    }

    @Test
    void publicDeckRead_WithoutAuth_ShouldSucceed() {
        DeckResponse deck = new DeckResponse(1L, "Public Commander", DeckFormat.COMMANDER, DeckVisibility.PUBLIC, "jace", null, null, null, List.of());
        when(deckService.getDeckById(1L, null, false)).thenReturn(deck);

        graphQlTester.document("""
                query {
                    deckById(deckId: "1") {
                        deckName
                    }
                }
                """)
            .execute()
            .path("deckById.deckName").entity(String.class).isEqualTo("Public Commander");
    }

    @Test
    void me_WithoutAuth_ShouldReturnUnauthorized() {
        graphQlTester.document("""
                query {
                    me {
                        id
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.UNAUTHORIZED, errors.get(0).getErrorType());
            });
        verifyNoInteractions(appUserService);
    }

    @Test
    void createDeck_WithoutAuth_ShouldReturnUnauthorized() {
        graphQlTester.document("""
                mutation {
                    createDeck(deckName: "Unauthorized Deck") {
                        deckId
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.UNAUTHORIZED, errors.get(0).getErrorType());
            });
        verifyNoInteractions(deckService);
    }

    @Test
    void myInventory_WithoutAuth_ShouldReturnUnauthorized() {
        graphQlTester.document("""
                query {
                    myInventory {
                        cardId
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.UNAUTHORIZED, errors.get(0).getErrorType());
            });
        verifyNoInteractions(userInventoryService);
    }

    @Test
    @WithMockJwt(userId = 1L, username = "regular_user", roles = {"ROLE_USER"})
    void allUsers_AsRegularUser_ShouldReturnForbidden() {
        graphQlTester.document("""
                query {
                    allUsers {
                        id
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.FORBIDDEN, errors.get(0).getErrorType());
            });
        verifyNoInteractions(appUserService);
    }

    @Test
    @WithMockJwt(userId = 1L, username = "regular_user", roles = {"ROLE_USER"})
    void allDecks_AsRegularUser_ShouldReturnForbidden() {
        graphQlTester.document("""
                query {
                    allDecks {
                        deckId
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.FORBIDDEN, errors.get(0).getErrorType());
            });
        verifyNoInteractions(deckService);
    }

    @Test
    @WithMockJwt(userId = 99L, username = "admin_user", roles = {"ROLE_ADMIN"})
    void allUsers_AsAdmin_ShouldSucceed() {
        UserResponse user = new UserResponse(1L, "regular_user", "u@eqdev.org", "ROLE_USER");
        when(appUserService.getAllUsers()).thenReturn(List.of(user));

        graphQlTester.document("""
                query {
                    allUsers {
                        username
                    }
                }
                """)
            .execute()
            .path("allUsers[0].username").entity(String.class).isEqualTo("regular_user");
    }

    @Test
    @WithMockJwt(userId = 99L, username = "admin_user", roles = {"ROLE_ADMIN"})
    void allDecks_AsAdmin_ShouldSucceed() {
        DeckResponse deck = new DeckResponse(1L, "Any Deck", DeckFormat.CASUAL, DeckVisibility.PUBLIC, "regular_user", null, null, null, List.of());
        when(deckService.allDecks()).thenReturn(List.of(deck));

        graphQlTester.document("""
                query {
                    allDecks {
                        deckName
                    }
                }
                """)
            .execute()
            .path("allDecks[0].deckName").entity(String.class).isEqualTo("Any Deck");
    }

    @Test
    void changeDeckCardPrinting_WithoutAuth_ShouldReturnUnauthorized() {
        graphQlTester.document("""
                mutation {
                    changeDeckCardPrinting(deckId: "1", oldCardId: "100", newCardId: "200") {
                        deckId
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.UNAUTHORIZED, errors.get(0).getErrorType());
            });
        verifyNoInteractions(deckService);
    }

    @Test
    void deckOwnership_WithoutAuth_ShouldReturnUnauthorized() {
        graphQlTester.document("""
                query {
                    deckOwnership(deckId: "1") {
                        totalNeeded
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.UNAUTHORIZED, errors.get(0).getErrorType());
            });
        verifyNoInteractions(deckAnalyticsService);
    }

    @Test
    void importDeckList_WithoutAuth_ShouldReturnUnauthorized() {
        graphQlTester.document("""
                mutation {
                    importDeckList(deckId: "1", text: "4 Lightning Bolt") {
                        importedCount
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.UNAUTHORIZED, errors.get(0).getErrorType());
            });
        verifyNoInteractions(deckImportExportService);
    }
}
