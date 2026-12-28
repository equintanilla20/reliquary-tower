package org.eqdev.server.security;

import static org.junit.jupiter.api.Assertions.*;

import java.nio.charset.StandardCharsets;
import java.util.List;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;

import org.eqdev.server.model.AppUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;

import com.nimbusds.jose.jwk.source.ImmutableSecret;

class JwtServiceTest {

    private static final String TEST_SECRET = "test-reliquary-tower-jwt-secret-key-at-least-32-bytes!";

    private JwtService jwtService;
    private JwtDecoder jwtDecoder;

    @BeforeEach
    void setUp() {
        SecretKey key = new SecretKeySpec(TEST_SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
        JwtEncoder encoder = new NimbusJwtEncoder(new ImmutableSecret<>(key));
        jwtDecoder = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
        jwtService = new JwtService(encoder, new JwtProperties(TEST_SECRET, 3600L, "reliquary-tower"));
    }

    @Test
    void generateToken_ShouldContainExpectedSubjectAndClaims() {
        AppUser user = new AppUser("jace", "jace@ravnica.org", "hashed", "ROLE_USER");
        user.setId(42L);

        String token = jwtService.generateToken(user);
        Jwt decoded = jwtDecoder.decode(token);

        assertEquals("42", decoded.getSubject());
        assertEquals(42L, JwtService.extractUserId(decoded));
        assertEquals("jace", decoded.getClaimAsString("username"));
        assertEquals(List.of("ROLE_USER"), decoded.getClaimAsStringList("roles"));
        assertEquals("reliquary-tower", decoded.getClaimAsString("iss"));
        assertNotNull(decoded.getExpiresAt());
    }

    @Test
    void generateToken_RoleWithoutPrefix_ShouldNormalizeWithRolePrefix() {
        AppUser admin = new AppUser("urza", "urza@dominaria.org", "hashed", "ADMIN");
        admin.setId(7L);

        String token = jwtService.generateToken(admin);
        Jwt decoded = jwtDecoder.decode(token);

        assertEquals(List.of("ROLE_ADMIN"), decoded.getClaimAsStringList("roles"));
    }

    @Test
    void generateToken_RememberMeTrue_ShouldUseExtendedExpiration() {
        AppUser user = new AppUser("jace", "jace@ravnica.org", "hashed", "ROLE_USER");
        user.setId(42L);

        String shortToken = jwtService.generateToken(user, false);
        String longToken = jwtService.generateToken(user, true);

        Jwt shortDecoded = jwtDecoder.decode(shortToken);
        Jwt longDecoded = jwtDecoder.decode(longToken);

        assertEquals(3600L, jwtService.getExpirationSeconds(false));
        assertEquals(JwtProperties.DEFAULT_REMEMBER_ME_EXPIRATION_SECONDS, jwtService.getExpirationSeconds(true));
        assertTrue(longDecoded.getExpiresAt().isAfter(shortDecoded.getExpiresAt().plusSeconds(86400L)));
    }

    @Test
    void decode_WithDifferentSecret_ShouldFailVerification() {
        AppUser user = new AppUser("jace", "jace@ravnica.org", "hashed", "ROLE_USER");
        user.setId(42L);
        String token = jwtService.generateToken(user);

        SecretKey wrongKey = new SecretKeySpec(
            "completely-different-secret-key-at-least-32-bytes-long!".getBytes(StandardCharsets.UTF_8),
            "HmacSHA256"
        );
        JwtDecoder otherDecoder = NimbusJwtDecoder.withSecretKey(wrongKey).macAlgorithm(MacAlgorithm.HS256).build();

        assertThrows(JwtException.class, () -> otherDecoder.decode(token));
    }
}
