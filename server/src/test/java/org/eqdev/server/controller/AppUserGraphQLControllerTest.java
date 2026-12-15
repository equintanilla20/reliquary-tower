package org.eqdev.server.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import java.util.List;

import org.eqdev.server.dto.RegisterUser;
import org.eqdev.server.dto.response.UserResponse;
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
    void registerUser_ShouldReturnCreatedUser() {
        UserResponse created = new UserResponse(2L, "planeswalker", "pw@eqdev.org", "ROLE_USER");
        when(appUserService.registerUser(any(RegisterUser.class))).thenReturn(created);

        graphQlTester.document("""
                mutation {
                    registerUser(input: { username: "planeswalker", email: "pw@eqdev.org", password: "password123" }) {
                        id
                        username
                        email
                        role
                    }
                }
                """)
            .execute()
            .path("registerUser.id").entity(String.class).isEqualTo("2")
            .path("registerUser.username").entity(String.class).isEqualTo("planeswalker");
    }
}
