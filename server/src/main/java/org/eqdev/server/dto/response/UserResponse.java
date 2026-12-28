package org.eqdev.server.dto.response;

import org.eqdev.server.model.AppUser;

public record UserResponse(
    Long id,
    String username,
    String email,
    String role,
    CardResponse avatarCard
) {
    public UserResponse(Long id, String username, String email, String role) {
        this(id, username, email, role, null);
    }

    public static UserResponse from(AppUser user) {
        return new UserResponse(
            user.getId(),
            user.getUsername(),
            user.getEmail(),
            user.getRole(),
            user.getAvatarCard() != null ? CardResponse.from(user.getAvatarCard()) : null
        );
    }
}
