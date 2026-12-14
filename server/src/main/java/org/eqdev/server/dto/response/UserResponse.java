package org.eqdev.server.dto.response;

import org.eqdev.server.model.AppUser;

public record UserResponse(
    Long id,
    String username,
    String email,
    String role
) {
    public static UserResponse from(AppUser user) {
        return new UserResponse(
            user.getId(),
            user.getUsername(),
            user.getEmail(),
            user.getRole()
        );
    }
}
