package com.mashcod.attendance.auth.controller;

import com.mashcod.attendance.auth.dto.AuthUserResponse;
import com.mashcod.attendance.auth.dto.LoginRequest;
import com.mashcod.attendance.auth.dto.LoginResponse;
import com.mashcod.attendance.auth.service.AuthService;
import com.mashcod.attendance.auth.service.KioskSessionService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import com.mashcod.attendance.security.jwt.JwtService;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.CookieValue;

import java.time.Duration;

@RestController
@RequestMapping("/api/v1/auth")
@Tag(name = "Authentication", description = "Login and current user endpoints")
public class AuthController {

    private final AuthService authService;
    private final KioskSessionService kioskSessionService;
    private final JwtService jwtService;
    private final boolean secureCookie;

    public AuthController(AuthService authService, KioskSessionService kioskSessionService, JwtService jwtService,
                          @Value("${app.security.cookie-secure:false}") boolean secureCookie) {
        this.authService = authService;
        this.kioskSessionService = kioskSessionService;
        this.jwtService = jwtService;
        this.secureCookie = secureCookie;
    }

    @Operation(summary = "Authenticate user and return JWT access token")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Authentication successful"),
            @ApiResponse(responseCode = "401", description = "Invalid credentials")
    })
    @PostMapping("/login")
    public ResponseEntity<LoginResponse> login(@Valid @RequestBody LoginRequest loginRequest) {
        LoginResponse response = authService.login(loginRequest);
        if (response.getUser() == null || !"ADMIN".equals(response.getUser().getRole())) {
            throw new AuthService.InvalidCredentialsException("Only an administrator can sign in to the attendance kiosk");
        }
        KioskSessionService.IssuedSession session = kioskSessionService.create(response.getUser().getId());
        return ResponseEntity.ok().header(HttpHeaders.SET_COOKIE, cookie(session.refreshToken(), session.expiresAt().toInstant().getEpochSecond() - java.time.Instant.now().getEpochSecond()).toString()).body(response);
    }

    @PostMapping("/refresh")
    public ResponseEntity<LoginResponse> refresh(@CookieValue(value = "kiosk_refresh", required = false) String token) {
        KioskSessionService.RefreshedSession refreshed = kioskSessionService.refresh(token);
        long maxAge = refreshed.session().expiresAt().toInstant().getEpochSecond() - java.time.Instant.now().getEpochSecond();
        return ResponseEntity.ok().header(HttpHeaders.SET_COOKIE, cookie(refreshed.session().refreshToken(), maxAge).toString())
                .body(refreshed.response());
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@CookieValue(value = "kiosk_refresh", required = false) String token) {
        kioskSessionService.revoke(token);
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, cookie("", 0).toString()).build();
    }

    @PostMapping("/reauth")
    public AdminPanelToken reauthenticate(@AuthenticationPrincipal UserDetails currentUser,
                                          @Valid @RequestBody LoginRequest credentials) {
        var identity = (com.mashcod.attendance.security.user.CustomUserDetails) currentUser;
        LoginResponse authenticated = authService.reauthenticateForCompany(credentials,
                java.util.UUID.fromString(identity.getCompanyId()));
        if (authenticated.getUser() == null || !"ADMIN".equals(authenticated.getUser().getRole())
                || !authenticated.getUser().getId().toString().equals(identity.getId())) {
            throw new AccessDeniedException("The credentials must belong to the signed-in administrator");
        }
        return new AdminPanelToken(jwtService.generateAdminPanelToken(currentUser.getUsername(),
                authenticated.getUser().getCompanyId()), 900);
    }

    public record AdminPanelToken(String token, long expiresInSeconds) {}


    private ResponseCookie cookie(String value, long maxAge) {
        return ResponseCookie.from("kiosk_refresh", value)
                .httpOnly(true).secure(secureCookie).sameSite(secureCookie ? "None" : "Lax")
                .path("/api/v1/auth").maxAge(Duration.ofSeconds(Math.max(0, maxAge))).build();
    }

    @Operation(summary = "Get current authenticated user profile", security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Current user profile"),
            @ApiResponse(responseCode = "401", description = "Missing or invalid token")
    })
    @GetMapping("/me")
    public ResponseEntity<AuthUserResponse> getCurrentUser(@AuthenticationPrincipal UserDetails userDetails) {
        AuthUserResponse user = authService.getCurrentUser(((com.mashcod.attendance.security.user.CustomUserDetails) userDetails).getId());
        return ResponseEntity.ok(user);
    }
}
