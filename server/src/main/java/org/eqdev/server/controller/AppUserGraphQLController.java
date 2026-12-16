package org.eqdev.server.controller;

import java.util.List;

import org.eqdev.server.dto.LoginRequest;
import org.eqdev.server.dto.RegisterUser;
import org.eqdev.server.dto.UpdateUserProfile;
import org.eqdev.server.dto.response.AuthResponse;
import org.eqdev.server.dto.response.UserResponse;
import org.eqdev.server.security.JwtService;
import org.eqdev.server.service.AppUserService;
import org.springframework.graphql.data.method.annotation.Argument;
import org.springframework.graphql.data.method.annotation.MutationMapping;
import org.springframework.graphql.data.method.annotation.QueryMapping;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Controller;
import org.springframework.validation.annotation.Validated;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import lombok.extern.slf4j.Slf4j;

@Controller
@Validated
@Slf4j
public class AppUserGraphQLController {

    private final AppUserService appUserService;

    public AppUserGraphQLController(AppUserService appUserService) {
        this.appUserService = appUserService;
    }

    @QueryMapping
    @PreAuthorize("isAuthenticated()")
    public UserResponse me(@AuthenticationPrincipal Jwt jwt) {
        Long userId = JwtService.extractUserId(jwt);
        log.info("GraphQL Query received: me for user ID: {}", userId);
        return appUserService.getById(userId);
    }

    @QueryMapping
    @PreAuthorize("hasRole('ADMIN')")
    public List<UserResponse> allUsers() {
        log.info("GraphQL Query received: allUsers");
        return appUserService.getAllUsers();
    }

    @QueryMapping
    @PreAuthorize("hasRole('ADMIN')")
    public UserResponse userByUsername(@Argument @NotBlank String username) {
        log.info("GraphQL Query received: userByUsername for username: {}", username);
        return appUserService.getByUsername(username);
    }

    @QueryMapping
    @PreAuthorize("hasRole('ADMIN')")
    public UserResponse userByEmail(@Argument @NotBlank @Email String email) {
        log.info("GraphQL Query received: userByEmail for email: {}", email);
        return appUserService.getByEmail(email);
    }

    @MutationMapping
    public AuthResponse registerUser(@Argument @Valid RegisterUser input) {
        log.info("GraphQL Mutation received: registerUser for username: {}", input.username());
        return appUserService.registerUser(input);
    }

    @MutationMapping
    public AuthResponse login(@Argument @Valid LoginRequest input) {
        log.info("GraphQL Mutation received: login for identifier: {}", input.usernameOrEmail());
        return appUserService.login(input);
    }

    @MutationMapping
    @PreAuthorize("isAuthenticated()")
    public Boolean deleteAccount(@AuthenticationPrincipal Jwt jwt) {
        Long userId = JwtService.extractUserId(jwt);
        log.info("GraphQL Mutation received: deleteAccount for user ID: {}", userId);
        return appUserService.deleteUserAccount(userId);
    }

    @MutationMapping
    @PreAuthorize("isAuthenticated()")
    public UserResponse updateUserProfile(
        @Argument @Valid UpdateUserProfile input,
        @AuthenticationPrincipal Jwt jwt
    ) {
        Long userId = JwtService.extractUserId(jwt);
        log.info("GraphQL Mutation received: updateUserProfile for user ID: {}", userId);
        return appUserService.updateProfile(userId, input);
    }
}
