package com.mashcod.attendance.persistence.repository;

import com.mashcod.attendance.persistence.entity.AppUser;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.List;
import java.util.UUID;

@Repository
public interface AppUserRepository extends JpaRepository<AppUser, UUID> {

    Optional<AppUser> findByCompanyIdAndEmail(UUID companyId, String email);

    List<AppUser> findAllByEmail(String email);

    Page<AppUser> findByCompanyId(UUID companyId, Pageable pageable);
}
