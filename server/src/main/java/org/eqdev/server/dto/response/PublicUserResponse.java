package org.eqdev.server.dto.response;

import org.eqdev.server.model.AppUser;

public record PublicUserResponse(
    Long id,
    String username
) {
    public static PublicUserResponse from(AppUser user) {
        return new PublicUserResponse(
            user.getId(),
            user.getUsername()
        );
    }
}
