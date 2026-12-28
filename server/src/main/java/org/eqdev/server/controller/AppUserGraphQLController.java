package org.eqdev.server.controller;

import java.util.List;
import java.util.Optional;

import org.eqdev.server.dto.LoginRequest;
import org.eqdev.server.dto.RegisterUser;
import org.eqdev.server.dto.UpdateUserProfile;
import org.eqdev.server.dto.response.AuthResponse;
import org.eqdev.server.dto.response.PublicUserResponse;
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
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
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
        log.debug("GraphQL Query received: me for user ID: {}", userId);
        return appUserService.getById(userId);
    }

    @QueryMapping
    @PreAuthorize("hasRole('ADMIN')")
    public List<UserResponse> allUsers() {
        log.info("Admin action by user ID {}: allUsers", JwtService.extractUserIdOrNull(JwtService.currentJwtOrNull()));
        return appUserService.getAllUsers();
    }

    @QueryMapping
    @PreAuthorize("hasRole('ADMIN')")
    public UserResponse userByUsername(@Argument @NotBlank String username) {
        log.info("Admin action by user ID {}: userByUsername", JwtService.extractUserIdOrNull(JwtService.currentJwtOrNull()));
        return appUserService.getByUsername(username);
    }

    @QueryMapping
    @PreAuthorize("hasRole('ADMIN')")
    public UserResponse userByEmail(@Argument @NotBlank @Email String email) {
        log.info("Admin action by user ID {}: userByEmail", JwtService.extractUserIdOrNull(JwtService.currentJwtOrNull()));
        return appUserService.getByEmail(email);
    }

    @QueryMapping
    public List<PublicUserResponse> searchUsers(
        @Argument @NotBlank String query,
        @Argument @Min(0) Integer page,
        @Argument @Min(1) @Max(100) Integer size
    ) {
        int pageNum = page != null ? page : 0;
        int pageSize = size != null ? size : 10;
        log.debug("GraphQL Query received: searchUsers page={}, size={}", pageNum, pageSize);
        return appUserService.searchUsers(query, pageNum, pageSize);
    }

    @QueryMapping
    public Optional<PublicUserResponse> publicUserByUsername(@Argument @NotBlank String username) {
        log.debug("GraphQL Query received: publicUserByUsername");
        return appUserService.findPublicUserByUsername(username);
    }

    @MutationMapping
    public AuthResponse registerUser(@Argument @Valid RegisterUser input) {
        log.debug("GraphQL Mutation received: registerUser");
        return appUserService.registerUser(input);
    }

    @MutationMapping
    public AuthResponse login(@Argument @Valid LoginRequest input) {
        log.debug("GraphQL Mutation received: login");
        return appUserService.login(input);
    }

    @MutationMapping
    @PreAuthorize("isAuthenticated()")
    public Boolean deleteAccount(@AuthenticationPrincipal Jwt jwt) {
        Long userId = JwtService.extractUserId(jwt);
        log.debug("GraphQL Mutation received: deleteAccount for user ID: {}", userId);
        return appUserService.deleteUserAccount(userId);
    }

    @MutationMapping
    @PreAuthorize("isAuthenticated()")
    public UserResponse updateUserProfile(
        @Argument @Valid UpdateUserProfile input,
        @AuthenticationPrincipal Jwt jwt
    ) {
        Long userId = JwtService.extractUserId(jwt);
        log.debug("GraphQL Mutation received: updateUserProfile for user ID: {}", userId);
        return appUserService.updateProfile(userId, input);
    }
}
