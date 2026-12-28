package org.eqdev.server.security;

import java.time.Instant;
import java.util.List;

import org.eqdev.server.model.AppUser;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;

@Service
public class JwtService {

    private final JwtEncoder jwtEncoder;
    private final JwtProperties jwtProperties;

    public JwtService(JwtEncoder jwtEncoder, JwtProperties jwtProperties) {
        this.jwtEncoder = jwtEncoder;
        this.jwtProperties = jwtProperties;
    }

    public String generateToken(AppUser user) {
        return generateToken(user, false);
    }

    public String generateToken(AppUser user, boolean rememberMe) {
        Instant now = Instant.now();
        String normalizedRole = normalizeRole(user.getRole());
        long ttlSeconds = getExpirationSeconds(rememberMe);

        JwtClaimsSet claims = JwtClaimsSet.builder()
            .issuer(jwtProperties.issuer())
            .issuedAt(now)
            .expiresAt(now.plusSeconds(ttlSeconds))
            .subject(String.valueOf(user.getId()))
            .claim("username", user.getUsername())
            .claim("roles", List.of(normalizedRole))
            .build();

        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
        return jwtEncoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
    }

    public long getExpirationSeconds() {
        return jwtProperties.expirationSeconds();
    }

    public long getExpirationSeconds(boolean rememberMe) {
        return rememberMe
            ? jwtProperties.effectiveRememberMeExpirationSeconds()
            : jwtProperties.expirationSeconds();
    }

    public static Long extractUserId(Jwt jwt) {
        return Long.parseLong(jwt.getSubject());
    }

    public static Jwt currentJwtOrNull() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated() && auth.getPrincipal() instanceof Jwt jwt) {
            return jwt;
        }
        return null;
    }

    public static Long extractUserIdOrNull(Jwt jwt) {
        return jwt != null && jwt.getSubject() != null ? Long.parseLong(jwt.getSubject()) : null;
    }

    public static boolean isAdmin(Jwt jwt) {
        if (jwt == null) {
            return false;
        }
        List<String> roles = jwt.getClaimAsStringList("roles");
        return roles != null && roles.stream().anyMatch(role -> "ROLE_ADMIN".equalsIgnoreCase(role));
    }

    static String normalizeRole(String role) {
        if (role == null || role.isBlank()) {
            return "ROLE_USER";
        }
        String trimmed = role.trim().toUpperCase();
        return trimmed.startsWith("ROLE_") ? trimmed : "ROLE_" + trimmed;
    }
}
