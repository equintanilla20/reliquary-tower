package org.eqdev.server.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UpdateUserProfile(
    @Size(min = 3, max = 32, message = "Username must be between 3 and 32 characters")
    String username,

    @Email(message = "Email must be valid")
    @Size(max = 255, message = "Email must be at most 255 characters")
    String email,

    @Size(min = 8, max = 128, message = "Password must be between 8 and 128 characters")
    @Pattern(
        regexp = "^(?=.*[A-Za-z])(?=.*\\d)(?=.*[^A-Za-z0-9\\s]).+$",
        message = "Password must include at least one letter, one digit, and one symbol"
    )
    String password,

    Long avatarCardId,

    Boolean clearAvatar
) {
    public UpdateUserProfile(String username, String email, String password) {
        this(username, email, password, null, null);
    }
}
