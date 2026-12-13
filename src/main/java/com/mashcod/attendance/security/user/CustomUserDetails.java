package com.mashcod.attendance.security.user;

import com.mashcod.attendance.persistence.entity.AppUser;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.Collections;

public class CustomUserDetails implements UserDetails {

    private final String username;
    private final String id;
    private final String password;
    private final String role;
    private final String companyId;
    private final boolean active;

    public CustomUserDetails(AppUser appUser) {
        this.username = appUser.getEmail();
        this.id = appUser.getId().toString();
        this.password = appUser.getPasswordHash();
        this.role = appUser.getRole();
        this.companyId = appUser.getCompanyId() != null ? appUser.getCompanyId().toString() : null;
        this.active = "ACTIVE".equals(appUser.getStatus());
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return Collections.singletonList(new SimpleGrantedAuthority("ROLE_" + role));
    }

    @Override
    public String getPassword() {
        return password;
    }

    @Override
    public String getUsername() {
        return username;
    }

    public String getRole() {
        return role;
    }

    public String getCompanyId() {
        return companyId;
    }

    public String getId() { return id; }

    @Override
    public boolean isAccountNonExpired() {
        return active;
    }

    @Override
    public boolean isAccountNonLocked() {
        return active;
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return active;
    }

    @Override
    public boolean isEnabled() {
        return active;
    }
}
