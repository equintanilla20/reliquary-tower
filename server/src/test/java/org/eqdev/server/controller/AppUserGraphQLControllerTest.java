package org.eqdev.server.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;

import org.eqdev.server.dto.LoginRequest;
import org.eqdev.server.dto.RegisterUser;
import org.eqdev.server.dto.UpdateUserProfile;
import org.eqdev.server.dto.response.AuthResponse;
import org.eqdev.server.dto.response.CardResponse;
import org.eqdev.server.dto.response.PublicUserResponse;
import org.eqdev.server.dto.response.UserResponse;
import org.eqdev.server.security.WithMockJwt;
import org.eqdev.server.service.AppUserService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.graphql.test.autoconfigure.GraphQlTest;
import org.springframework.graphql.test.tester.GraphQlTester;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

@GraphQlTest(AppUserGraphQLController.class)
class AppUserGraphQLControllerTest {

    @Autowired
    private GraphQlTester graphQlTester;

    @MockitoBean
    private AppUserService appUserService;

    @Test
    @WithMockJwt(userId = 1L, username = "mtg_wizard")
    void me_ShouldReturnAuthenticatedUser() {
        UserResponse user = new UserResponse(1L, "mtg_wizard", "wizard@eqdev.org", "ROLE_USER");
        when(appUserService.getById(1L)).thenReturn(user);

        graphQlTester.document("""
                query {
                    me {
                        id
                        username
                        email
                        role
                    }
                }
                """)
            .execute()
            .path("me.id").entity(String.class).isEqualTo("1")
            .path("me.username").entity(String.class).isEqualTo("mtg_wizard");
    }

    @Test
    @WithMockJwt(userId = 99L, username = "admin", roles = {"ROLE_ADMIN"})
    void allUsers_ShouldReturnUserResponses() {
        UserResponse user = new UserResponse(1L, "mtg_wizard", "wizard@eqdev.org", "ROLE_USER");
        when(appUserService.getAllUsers()).thenReturn(List.of(user));

        graphQlTester.document("""
                query {
                    allUsers {
                        id
                        username
                        email
                        role
                    }
                }
                """)
            .execute()
            .path("allUsers[0].username").entity(String.class).isEqualTo("mtg_wizard")
            .path("allUsers[0].email").entity(String.class).isEqualTo("wizard@eqdev.org")
            .path("allUsers[0].role").entity(String.class).isEqualTo("ROLE_USER");
    }

    @Test
    void registerUser_ShouldReturnAuthPayload() {
        UserResponse created = new UserResponse(2L, "planeswalker", "pw@eqdev.org", "ROLE_USER");
        AuthResponse auth = new AuthResponse("jwt-token-123", "Bearer", 86400L, created);
        when(appUserService.registerUser(any(RegisterUser.class))).thenReturn(auth);

        graphQlTester.document("""
                mutation {
                    registerUser(input: { username: "planeswalker", email: "pw@eqdev.org", password: "Password123!" }) {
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
                """)
            .execute()
            .path("registerUser.token").entity(String.class).isEqualTo("jwt-token-123")
            .path("registerUser.tokenType").entity(String.class).isEqualTo("Bearer")
            .path("registerUser.user.id").entity(String.class).isEqualTo("2")
            .path("registerUser.user.username").entity(String.class).isEqualTo("planeswalker");
    }

    @Test
    void login_ShouldReturnAuthPayload() {
        UserResponse user = new UserResponse(1L, "planeswalker", "pw@eqdev.org", "ROLE_USER");
        AuthResponse auth = new AuthResponse("jwt-login-token", "Bearer", 86400L, user);
        when(appUserService.login(any(LoginRequest.class))).thenReturn(auth);

        graphQlTester.document("""
                mutation {
                    login(input: { usernameOrEmail: "planeswalker", password: "password123" }) {
                        token
                        tokenType
                        user {
                            username
                        }
                    }
                }
                """)
            .execute()
            .path("login.token").entity(String.class).isEqualTo("jwt-login-token")
            .path("login.user.username").entity(String.class).isEqualTo("planeswalker");
    }

    @Test
    @WithMockJwt(userId = 1L, username = "planeswalker")
    void updateUserProfile_ShouldUseAuthenticatedUserId() {
        UserResponse updated = new UserResponse(1L, "archmage", "pw@eqdev.org", "ROLE_USER");
        when(appUserService.updateProfile(eq(1L), any(UpdateUserProfile.class))).thenReturn(updated);

        graphQlTester.document("""
                mutation {
                    updateUserProfile(input: { username: "archmage" }) {
                        id
                        username
                    }
                }
                """)
            .execute()
            .path("updateUserProfile.username").entity(String.class).isEqualTo("archmage");
    }

    @Test
    void searchUsers_ShouldReturnPublicUsersWithoutAuth() {
        when(appUserService.searchUsers("jace", 0, 10))
            .thenReturn(List.of(new PublicUserResponse(7L, "jace_beleren")));

        graphQlTester.document("""
                query {
                    searchUsers(query: "jace") {
                        id
                        username
                    }
                }
                """)
            .execute()
            .path("searchUsers[0].id").entity(String.class).isEqualTo("7")
            .path("searchUsers[0].username").entity(String.class).isEqualTo("jace_beleren");
    }

    @Test
    void publicUserByUsername_ShouldReturnPublicUserWithAvatarCard() {
        CardResponse avatar = new CardResponse(
            50L, null, "Jace, the Mind Sculptor", "mythic", "Legendary Planeswalker — Jace", 4.0,
            "U", "U", "wwk", "Worldwake", null, null, List.of(), "Jason Chan",
            null, null, null, null, "https://cards.scryfall.io/art_crop/front/jace.jpg", null
        );
        when(appUserService.findPublicUserByUsername("jace_beleren"))
            .thenReturn(Optional.of(new PublicUserResponse(7L, "jace_beleren", avatar)));

        graphQlTester.document("""
                query {
                    publicUserByUsername(username: "jace_beleren") {
                        id
                        username
                        avatarCard {
                            cardId
                            cardName
                            artCropUri
                        }
                    }
                }
                """)
            .execute()
            .path("publicUserByUsername.id").entity(String.class).isEqualTo("7")
            .path("publicUserByUsername.username").entity(String.class).isEqualTo("jace_beleren")
            .path("publicUserByUsername.avatarCard.cardName").entity(String.class).isEqualTo("Jace, the Mind Sculptor")
            .path("publicUserByUsername.avatarCard.artCropUri").entity(String.class)
            .isEqualTo("https://cards.scryfall.io/art_crop/front/jace.jpg");
    }
}
