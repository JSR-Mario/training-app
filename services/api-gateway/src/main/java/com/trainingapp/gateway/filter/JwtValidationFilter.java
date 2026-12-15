package com.trainingapp.gateway.filter;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.JwtParser;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilter;
import org.springframework.cloud.gateway.filter.factory.AbstractGatewayFilterFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.cors.reactive.CorsUtils;

import javax.crypto.SecretKey;
import java.util.HexFormat;
import java.util.UUID;

/**
 * Filter that intercepts incoming requests to protected routes, validates the JWT,
 * and extracts the userId and role to pass as headers downstream.
 */
@Component
public class JwtValidationFilter extends AbstractGatewayFilterFactory<JwtValidationFilter.Config> {

    private static final String TOKEN_TYPE_CLAIM = "type";
    private static final String TOKEN_TYPE_ACCESS = "access";

    @Value("${app.jwt.secret}")
    private String jwtSecret;

    private volatile JwtParser cachedParser;
    private volatile String cachedSecret;

    public JwtValidationFilter() {
        super(Config.class);
    }

    private JwtParser getParser() {
        JwtParser parser = this.cachedParser;
        if (parser == null || !jwtSecret.equals(this.cachedSecret)) {
            synchronized (this) {
                parser = this.cachedParser;
                if (parser == null || !jwtSecret.equals(this.cachedSecret)) {
                    byte[] keyBytes = HexFormat.of().parseHex(jwtSecret);
                    SecretKey key = Keys.hmacShaKeyFor(keyBytes);
                    parser = Jwts.parser()
                            .verifyWith(key)
                            .build();
                    this.cachedParser = parser;
                    this.cachedSecret = jwtSecret;
                }
            }
        }
        return parser;
    }

    @Override
    public GatewayFilter apply(Config config) {
        return (exchange, chain) -> {
            ServerHttpRequest request = exchange.getRequest();

            // Skip CORS preflight requests only, never arbitrary OPTIONS calls
            if (CorsUtils.isPreFlightRequest(request)) {
                return chain.filter(exchange);
            }

            if (!request.getHeaders().containsKey(HttpHeaders.AUTHORIZATION)) {
                exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
                return exchange.getResponse().setComplete();
            }

            String authHeader = request.getHeaders().getFirst(HttpHeaders.AUTHORIZATION);
            if (authHeader == null || !authHeader.startsWith("Bearer ")) {
                exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
                return exchange.getResponse().setComplete();
            }

            String token = authHeader.substring(7);

            try {
                Claims claims = getParser()
                        .parseSignedClaims(token)
                        .getPayload();

                String tokenType = claims.get(TOKEN_TYPE_CLAIM, String.class);
                if (!TOKEN_TYPE_ACCESS.equals(tokenType)) {
                    exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
                    return exchange.getResponse().setComplete();
                }

                String userId = claims.getSubject();
                if (userId == null || userId.isBlank()) {
                    exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
                    return exchange.getResponse().setComplete();
                }
                UUID.fromString(userId);

                String role = claims.get("role", String.class);
                String validRole = "ROLE_ADMIN".equals(role) ? "ROLE_ADMIN" : "ROLE_USER";

                // Mutate request to add X-User-Id and X-User-Role headers
                ServerHttpRequest modifiedRequest = exchange.getRequest().mutate()
                        .headers(headers -> {
                            headers.set("X-User-Id", userId);
                            headers.set("X-User-Role", validRole);
                        })
                        .build();

                return chain.filter(exchange.mutate().request(modifiedRequest).build());
            } catch (JwtException | IllegalArgumentException e) {
                exchange.getResponse().setStatusCode(HttpStatus.UNAUTHORIZED);
                return exchange.getResponse().setComplete();
            }
        };
    }

    public static class Config {
        // Empty class as we don't need any custom properties for the filter right now.
    }
}
