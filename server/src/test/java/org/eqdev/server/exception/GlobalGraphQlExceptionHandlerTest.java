package org.eqdev.server.exception;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import org.eqdev.server.controller.AppUserGraphQLController;
import org.eqdev.server.controller.DeckGraphQLController;
import org.eqdev.server.controller.UserInventoryGraphQLController;
import org.eqdev.server.dto.LoginRequest;
import org.eqdev.server.dto.RegisterUser;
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
import org.springframework.boot.graphql.test.autoconfigure.GraphQlTest;
import org.springframework.context.annotation.Import;
import org.springframework.graphql.execution.ErrorType;
import org.springframework.graphql.test.tester.GraphQlTester;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

@GraphQlTest({
    AppUserGraphQLController.class,
    DeckGraphQLController.class,
    UserInventoryGraphQLController.class
})
@Import(GlobalGraphQlExceptionHandler.class)
@TestPropertySource(properties = "logging.level.org.eqdev.server.exception.GlobalGraphQlExceptionHandler=OFF")
class GlobalGraphQlExceptionHandlerTest {

    @Autowired
    private GraphQlTester graphQlTester;

    @MockitoBean
    private AppUserService appUserService;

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

    @MockitoBean
    private CardService cardService;

    @Test
    void deckNotFoundException_ShouldMapToNotFound() {
        when(deckService.getDeckById(999L, null, false)).thenThrow(new DeckNotFoundException("Deck with ID 999 not found"));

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
    @WithMockJwt(userId = 99L, username = "admin", roles = {"ROLE_ADMIN"})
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
    @WithMockJwt(userId = 1L)
    void cardNotFoundException_ShouldMapToNotFound() {
        when(userInventoryService.addCardToInventory(1L, 999L, 1, false))
            .thenThrow(new CardNotFoundException("Card with ID 999 not found"));

        graphQlTester.document("""
                mutation {
                    addCardToInventory(cardId: "999", quantity: 1) {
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
    @WithMockJwt(userId = 2L, username = "intruder")
    void deckAccessDeniedException_ShouldMapToForbidden() {
        when(deckService.deleteDeck(1L, 2L))
            .thenThrow(new DeckAccessDeniedException("Unauthorized access to deck 1"));

        graphQlTester.document("""
                mutation {
                    deleteDeck(deckId: "1")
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
    void invalidCredentialsException_ShouldMapToUnauthorized() {
        when(appUserService.login(any(LoginRequest.class)))
            .thenThrow(new InvalidCredentialsException("Invalid username or password"));

        graphQlTester.document("""
                mutation {
                    login(input: { usernameOrEmail: "jace", password: "wrong" }) {
                        token
                    }
                }
                """)
            .execute()
            .errors()
            .satisfy(errors -> {
                assertEquals(1, errors.size());
                assertEquals(ErrorType.UNAUTHORIZED, errors.get(0).getErrorType());
                assertEquals("Invalid username or password", errors.get(0).getMessage());
            });
    }

    @Test
    void duplicateResourceException_ShouldMapToBadRequest() {
        when(appUserService.registerUser(any(RegisterUser.class)))
            .thenThrow(new DuplicateResourceException("Username already taken"));

        graphQlTester.document("""
                mutation {
                    registerUser(input: { username: "taken", email: "a@b.com", password: "Password123!" }) {
                        token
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
    @WithMockJwt(userId = 99L, username = "admin", roles = {"ROLE_ADMIN"})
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
