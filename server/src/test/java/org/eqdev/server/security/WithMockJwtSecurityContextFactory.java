package org.eqdev.server.security;

import java.time.Instant;
import java.util.Arrays;
import java.util.List;

import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.test.context.support.WithSecurityContextFactory;

public class WithMockJwtSecurityContextFactory implements WithSecurityContextFactory<WithMockJwt> {

    @Override
    public SecurityContext createSecurityContext(WithMockJwt annotation) {
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        List<String> roles = Arrays.asList(annotation.roles());

        Jwt jwt = Jwt.withTokenValue("mock-jwt-token")
            .header("alg", "HS256")
            .subject(String.valueOf(annotation.userId()))
            .claim("username", annotation.username())
            .claim("roles", roles)
            .issuedAt(Instant.now())
            .expiresAt(Instant.now().plusSeconds(3600))
            .build();

        List<SimpleGrantedAuthority> authorities = roles.stream()
            .map(SimpleGrantedAuthority::new)
            .toList();

        context.setAuthentication(new JwtAuthenticationToken(jwt, authorities, annotation.username()));
        return context;
    }
}
