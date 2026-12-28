package org.eqdev.server.security;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.ConstructorBinding;

@ConfigurationProperties(prefix = "app.jwt")
public record JwtProperties(
    String secret,
    long expirationSeconds,
    long rememberMeExpirationSeconds,
    String issuer
) {
    public static final long DEFAULT_REMEMBER_ME_EXPIRATION_SECONDS = 2592000L; // 30 days

    @ConstructorBinding
    public JwtProperties {}

    public JwtProperties(String secret, long expirationSeconds, String issuer) {
        this(secret, expirationSeconds, DEFAULT_REMEMBER_ME_EXPIRATION_SECONDS, issuer);
    }

    public long effectiveRememberMeExpirationSeconds() {
        return rememberMeExpirationSeconds > 0
            ? rememberMeExpirationSeconds
            : DEFAULT_REMEMBER_ME_EXPIRATION_SECONDS;
    }
}
