package com.mashcod.attendance.auth.service;

import com.mashcod.attendance.auth.dto.AuthUserResponse;
import com.mashcod.attendance.auth.dto.LoginResponse;
import com.mashcod.attendance.persistence.entity.AppUser;
import com.mashcod.attendance.persistence.repository.AppUserRepository;
import com.mashcod.attendance.security.jwt.JwtService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.util.Base64;
import java.util.UUID;

@Service
public class KioskSessionService {
    private final JdbcTemplate jdbc;
    private final AppUserRepository users;
    private final JwtService jwt;
    private final long ttlDays;
    private final SecureRandom random = new SecureRandom();

    public KioskSessionService(JdbcTemplate jdbc, AppUserRepository users, JwtService jwt,
                               @Value("${app.security.kiosk-session-ttl-days:365}") long ttlDays) {
        this.jdbc = jdbc;
        this.users = users;
        this.jwt = jwt;
        this.ttlDays = ttlDays;
    }

    @Transactional
    public IssuedSession create(UUID userId) {
        jdbc.update("UPDATE auth_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE user_id=? AND revoked_at IS NULL", userId);
        String token = newRefreshToken();
        OffsetDateTime expiry = OffsetDateTime.now().plusDays(ttlDays);
        jdbc.update("INSERT INTO auth_sessions (user_id, refresh_token_hash, expires_at) VALUES (?, ?, ?)",
                userId, hash(token), expiry);
        return new IssuedSession(token, expiry);
    }

    @Transactional
    public RefreshedSession refresh(String token) {
        if (token == null || token.isBlank()) throw new AuthService.InvalidCredentialsException("Kiosk session expired");
        String hash = hash(token);
        UUID userId = jdbc.query("SELECT user_id FROM auth_sessions WHERE refresh_token_hash=? AND revoked_at IS NULL AND expires_at > CURRENT_TIMESTAMP FOR UPDATE",
                rs -> rs.next() ? UUID.fromString(rs.getString(1)) : null, hash);
        if (userId == null) throw new AuthService.InvalidCredentialsException("Kiosk session expired");
        jdbc.update("UPDATE auth_sessions SET revoked_at=CURRENT_TIMESTAMP, last_used_at=CURRENT_TIMESTAMP WHERE refresh_token_hash=?", hash);
        AppUser user = users.findById(userId).orElseThrow(() -> new AuthService.InvalidCredentialsException("Kiosk user not found"));
        if (!"ACTIVE".equals(user.getStatus()) || !"ADMIN".equals(user.getRole()))
            throw new AuthService.InvalidCredentialsException("Kiosk account is not active");
        IssuedSession next = create(userId);
        return new RefreshedSession(response(user), next);
    }

    @Transactional
    public void revoke(String token) {
        if (token != null && !token.isBlank()) {
            jdbc.update("UPDATE auth_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE refresh_token_hash=? AND revoked_at IS NULL", hash(token));
        }
    }

    private LoginResponse response(AppUser user) {
        String token = jwt.generateToken(user.getEmail(), user.getRole(),
                user.getCompanyId() == null ? null : user.getCompanyId().toString());
        return new LoginResponse(token, "Bearer", 900,
                new AuthUserResponse(user.getId(), user.getEmail(), user.getRole(),
                        user.getCompanyId() == null ? null : user.getCompanyId().toString()));
    }

    private String newRefreshToken() {
        byte[] bytes = new byte[48];
        random.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private String hash(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return java.util.HexFormat.of().formatHex(digest);
        } catch (Exception ex) {
            throw new IllegalStateException("Unable to hash session token", ex);
        }
    }

    public record IssuedSession(String refreshToken, OffsetDateTime expiresAt) {}
    public record RefreshedSession(LoginResponse response, IssuedSession session) {}
}
