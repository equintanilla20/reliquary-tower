package org.eqdev.server.dto.response;

import org.eqdev.server.model.AppUser;

public record PublicUserResponse(
    Long id,
    String username,
    CardResponse avatarCard
) {
    public PublicUserResponse(Long id, String username) {
        this(id, username, null);
    }

    public static PublicUserResponse from(AppUser user) {
        return new PublicUserResponse(
            user.getId(),
            user.getUsername(),
            user.getAvatarCard() != null ? CardResponse.from(user.getAvatarCard()) : null
        );
    }
}
