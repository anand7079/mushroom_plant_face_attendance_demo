package com.mashcod.attendance.auth.service;

import com.mashcod.attendance.auth.dto.AuthUserResponse;
import com.mashcod.attendance.auth.dto.LoginRequest;
import com.mashcod.attendance.auth.dto.LoginResponse;
import com.mashcod.attendance.persistence.entity.AppUser;
import com.mashcod.attendance.persistence.repository.AppUserRepository;
import com.mashcod.attendance.persistence.repository.CompanyRepository;
import com.mashcod.attendance.security.jwt.JwtService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
public class AuthService {

    private final AppUserRepository appUserRepository;
    private final CompanyRepository companyRepository;
    private final JwtService jwtService;
    private final PasswordEncoder passwordEncoder;

    public AuthService(AppUserRepository appUserRepository,
                       CompanyRepository companyRepository,
                       JwtService jwtService,
                       PasswordEncoder passwordEncoder) {
        this.appUserRepository = appUserRepository;
        this.companyRepository = companyRepository;
        this.jwtService = jwtService;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional
    public LoginResponse login(LoginRequest loginRequest) {
        String email = loginRequest.getEmail().toLowerCase().trim();
        var matchingAccounts = appUserRepository.findAllByEmail(email).stream()
                .filter(user -> "ADMIN".equals(user.getRole()))
                .filter(user -> "ACTIVE".equals(user.getStatus()))
                .filter(user -> companyRepository.findById(user.getCompanyId())
                        .map(company -> "ACTIVE".equals(company.getStatus())).orElse(false))
                .filter(user -> passwordEncoder.matches(loginRequest.getPassword(), user.getPasswordHash()))
                .toList();
        if (matchingAccounts.size() != 1) {
            throw new InvalidCredentialsException("Invalid login credentials");
        }
        AppUser appUser = matchingAccounts.get(0);
        appUser.setLastLoginAt(java.time.OffsetDateTime.now());
        appUserRepository.save(appUser);

        return loginResponse(appUser);
    }

    @Transactional
    public LoginResponse reauthenticateForCompany(LoginRequest loginRequest, UUID companyId) {
        String email = loginRequest.getEmail().toLowerCase().trim();
        AppUser appUser = appUserRepository.findByCompanyIdAndEmail(companyId, email)
                .filter(user -> "ACTIVE".equals(user.getStatus()))
                .filter(user -> passwordEncoder.matches(loginRequest.getPassword(), user.getPasswordHash()))
                .orElseThrow(() -> new InvalidCredentialsException("Invalid login credentials"));
        return loginResponse(appUser);
    }

    private LoginResponse loginResponse(AppUser appUser) {

        String accessToken = jwtService.generateToken(
                appUser.getId().toString(),
                appUser.getRole(),
                appUser.getCompanyId() != null ? appUser.getCompanyId().toString() : null
        );

        AuthUserResponse user = new AuthUserResponse(
                appUser.getId(),
                appUser.getEmail(),
                appUser.getRole(),
                appUser.getCompanyId() != null ? appUser.getCompanyId().toString() : null
        );

        return new LoginResponse(accessToken, "Bearer", 900, user);
    }

    @Transactional(readOnly = true)
    public AuthUserResponse getCurrentUser(String userId) {
        AppUser appUser;
        try {
            appUser = appUserRepository.findById(UUID.fromString(userId))
                    .orElseThrow(() -> new InvalidCredentialsException("User not found"));
        } catch (IllegalArgumentException invalidId) {
            var matches = appUserRepository.findAllByEmail(userId.toLowerCase().trim());
            if (matches.size() != 1) throw new InvalidCredentialsException("User not found");
            appUser = matches.get(0);
        }
        return new AuthUserResponse(
                appUser.getId(),
                appUser.getEmail(),
                appUser.getRole(),
                appUser.getCompanyId() != null ? appUser.getCompanyId().toString() : null
        );
    }

    public static class InvalidCredentialsException extends RuntimeException {
        public InvalidCredentialsException(String message) {
            super(message);
        }
    }
}
