package com.mashcod.attendance.security.jwt;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.MalformedJwtException;
import io.jsonwebtoken.UnsupportedJwtException;
import io.jsonwebtoken.security.Keys;
import io.jsonwebtoken.security.SignatureException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.function.Function;

@Service
public class JwtService {

    private static final String DEV_SECRET = "dev-secret-do-not-use-in-production-32chars!";

    private final SecretKey secretKey;
    private final long accessTokenTtlSeconds;
    private final long adminPanelTokenTtlSeconds;
    private final String issuer;

    public JwtService(
            @Value("${app.security.jwt.secret:}") String secret,
            @Value("${app.security.jwt.access-token-ttl-seconds:900}") long accessTokenTtlSeconds,
            @Value("${app.security.jwt.admin-panel-token-ttl-seconds:900}") long adminPanelTokenTtlSeconds,
            @Value("${app.security.jwt.issuer:mashcod-face-attendance}") String issuer) {
        String effectiveSecret = secret != null && !secret.isBlank() ? secret : DEV_SECRET;
        if (effectiveSecret.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalArgumentException("JWT_SECRET must be at least 32 characters");
        }
        this.secretKey = Keys.hmacShaKeyFor(effectiveSecret.getBytes(StandardCharsets.UTF_8));
        this.accessTokenTtlSeconds = accessTokenTtlSeconds;
        this.adminPanelTokenTtlSeconds = adminPanelTokenTtlSeconds;
        this.issuer = issuer;
    }

    public String generateToken(String subject, String role, String companyId) {
        Date now = new Date();
        Date expiry = new Date(now.getTime() + accessTokenTtlSeconds * 1000);

        return Jwts.builder()
                .subject(subject)
                .claim("role", role)
                .claim("companyId", companyId)
                .issuedAt(now)
                .expiration(expiry)
                .issuer(issuer)
                .signWith(secretKey)
                .compact();
    }

    public String generateAdminPanelToken(String subject, String companyId) {
        Date now = new Date();
        Date expiry = new Date(now.getTime() + adminPanelTokenTtlSeconds * 1000);
        return Jwts.builder().subject(subject).claim("role", "ADMIN")
                .claim("companyId", companyId).claim("scope", "ADMIN_PANEL")
                .issuedAt(now).expiration(expiry).issuer(issuer).signWith(secretKey).compact();
    }

    public boolean isAdminPanelTokenValid(String token, String subject, String companyId) {
        if (token == null || token.isBlank()) return false;
        try {
            Claims claims = extractAllClaims(token);
            return subject.equals(claims.getSubject())
                    && "ADMIN".equals(claims.get("role", String.class))
                    && "ADMIN_PANEL".equals(claims.get("scope", String.class))
                    && java.util.Objects.equals(companyId, claims.get("companyId", String.class))
                    && claims.getExpiration().after(new Date());
        } catch (Exception ignored) {
            return false;
        }
    }

    public String extractUsername(String token) {
        return extractClaim(token, Claims::getSubject);
    }

    public String extractRole(String token) {
        return extractClaim(token, claims -> claims.get("role", String.class));
    }

    public String extractCompanyId(String token) {
        return extractClaim(token, claims -> claims.get("companyId", String.class));
    }

    public Date extractExpiration(String token) {
        return extractClaim(token, Claims::getExpiration);
    }

    public <T> T extractClaim(String token, Function<Claims, T> claimsResolver) {
        final Claims claims = extractAllClaims(token);
        return claimsResolver.apply(claims);
    }

    private Claims extractAllClaims(String token) {
        return Jwts.parser()
                .verifyWith(secretKey)
                .requireIssuer(issuer)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }

    public boolean isTokenValid(String token, String username) {
        final String extractedUsername = extractUsername(token);
        return (extractedUsername.equals(username)) && !isTokenExpired(token);
    }

    private boolean isTokenExpired(String token) {
        return extractExpiration(token).before(new Date());
    }

    public boolean isExpired(String token) {
        try {
            extractAllClaims(token);
            return false;
        } catch (ExpiredJwtException e) {
            return true;
        } catch (Exception e) {
            return true;
        }
    }

    public boolean isMalformed(String token) {
        if (token == null || token.isBlank()) {
            return true;
        }
        try {
            extractAllClaims(token);
            return false;
        } catch (MalformedJwtException | SignatureException | UnsupportedJwtException | IllegalArgumentException e) {
            return true;
        } catch (Exception e) {
            return true;
        }
    }
}
