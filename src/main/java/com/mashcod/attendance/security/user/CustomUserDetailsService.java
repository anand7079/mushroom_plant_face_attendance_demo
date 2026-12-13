package com.mashcod.attendance.security.user;

import com.mashcod.attendance.persistence.entity.AppUser;
import com.mashcod.attendance.persistence.repository.AppUserRepository;
import com.mashcod.attendance.persistence.repository.CompanyRepository;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CustomUserDetailsService implements UserDetailsService {

    private final AppUserRepository appUserRepository;
    private final CompanyRepository companyRepository;

    public CustomUserDetailsService(AppUserRepository appUserRepository, CompanyRepository companyRepository) {
        this.appUserRepository = appUserRepository;
        this.companyRepository = companyRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public UserDetails loadUserByUsername(String email) throws UsernameNotFoundException {
        return loadUserById(email);
    }

    @Transactional(readOnly = true)
    public CustomUserDetails loadUserById(String id) throws UsernameNotFoundException {
        try {
            AppUser appUser = appUserRepository.findById(java.util.UUID.fromString(id))
                    .orElseThrow(() -> new UsernameNotFoundException("User not found"));
            boolean companyActive = companyRepository.findById(appUser.getCompanyId())
                    .map(company -> "ACTIVE".equals(company.getStatus())).orElse(false);
            if (!companyActive || !"ACTIVE".equals(appUser.getStatus()))
                throw new UsernameNotFoundException("User or company is not active");
            return new CustomUserDetails(appUser);
        } catch (IllegalArgumentException ex) {
            throw new UsernameNotFoundException("User not found", ex);
        }
    }
}
