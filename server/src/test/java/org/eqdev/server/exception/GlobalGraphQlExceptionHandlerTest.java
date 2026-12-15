package org.eqdev.server.exception;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import org.eqdev.server.controller.AppUserGraphQLController;
import org.eqdev.server.controller.DeckGraphQLController;
import org.eqdev.server.controller.UserInventoryGraphQLController;
import org.eqdev.server.dto.RegisterUser;
import org.eqdev.server.service.AppUserService;
import org.eqdev.server.service.CardService;
import org.eqdev.server.service.DeckService;
import org.eqdev.server.service.UserInventoryService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.graphql.test.autoconfigure.GraphQlTest;
import org.springframework.context.annotation.Import;
import org.springframework.graphql.execution.ErrorType;
import org.springframework.graphql.test.tester.GraphQlTester;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

@GraphQlTest({
    AppUserGraphQLController.class,
    DeckGraphQLController.class,
    UserInventoryGraphQLController.class
})
@Import(GlobalGraphQlExceptionHandler.class)
class GlobalGraphQlExceptionHandlerTest {

    @Autowired
    private GraphQlTester graphQlTester;

    @MockitoBean
    private AppUserService appUserService;

    @MockitoBean
    private DeckService deckService;

    @MockitoBean
    private UserInventoryService userInventoryService;

    @MockitoBean
    private CardService cardService;

    @Test
    void deckNotFoundException_ShouldMapToNotFound() {
        when(deckService.getDeckById(999L)).thenThrow(new DeckNotFoundException("Deck with ID 999 not found"));

        graphQlTester.document("""
                query {
                    deckById(deckId: "999") {
                        deckId
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.NOT_FOUND, errors.get(0).getErrorType());
                assertEquals("Deck with ID 999 not found", errors.get(0).getMessage());
            });
    }

    @Test
    void userNotFoundException_ShouldMapToNotFound() {
        when(appUserService.getByUsername("ghost")).thenThrow(new UserNotFoundException("User ghost not found"));

        graphQlTester.document("""
                query {
                    userByUsername(username: "ghost") {
                        id
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.NOT_FOUND, errors.get(0).getErrorType());
                assertEquals("User ghost not found", errors.get(0).getMessage());
            });
    }

    @Test
    void cardNotFoundException_ShouldMapToNotFound() {
        when(userInventoryService.addCardToInventory(1L, 999L, 1, false))
            .thenThrow(new CardNotFoundException("Card with ID 999 not found"));

        graphQlTester.document("""
                mutation {
                    addCardToInventory(userId: "1", cardId: "999", quantity: 1) {
                        cardId
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.NOT_FOUND, errors.get(0).getErrorType());
                assertEquals("Card with ID 999 not found", errors.get(0).getMessage());
            });
    }

    @Test
    void deckAccessDeniedException_ShouldMapToForbidden() {
        when(deckService.deleteDeck(1L, "intruder"))
            .thenThrow(new DeckAccessDeniedException("Unauthorized access to deck 1"));

        graphQlTester.document("""
                mutation {
                    deleteDeck(deckId: "1", username: "intruder")
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.FORBIDDEN, errors.get(0).getErrorType());
                assertEquals("Unauthorized access to deck 1", errors.get(0).getMessage());
            });
    }

    @Test
    void duplicateResourceException_ShouldMapToBadRequest() {
        when(appUserService.registerUser(any(RegisterUser.class)))
            .thenThrow(new DuplicateResourceException("Username already taken"));

        graphQlTester.document("""
                mutation {
                    registerUser(input: { username: "taken", email: "a@b.com", password: "password123" }) {
                        id
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.BAD_REQUEST, errors.get(0).getErrorType());
                assertEquals("Username already taken", errors.get(0).getMessage());
            });
    }

    @Test
    void unexpectedException_ShouldMapToInternalErrorWithoutLeakingDetails() {
        when(appUserService.getAllUsers())
            .thenThrow(new RuntimeException("JDBC connection failed: jdbc:postgresql://secret-host"));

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
                assertEquals(ErrorType.INTERNAL_ERROR, errors.get(0).getErrorType());
                assertEquals("An unexpected error occurred", errors.get(0).getMessage());
                assertFalse(errors.get(0).getMessage().contains("secret-host"));
            });
    }
}
