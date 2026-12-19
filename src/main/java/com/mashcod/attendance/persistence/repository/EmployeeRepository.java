package com.mashcod.attendance.persistence.repository;

import com.mashcod.attendance.persistence.entity.Employee;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface EmployeeRepository extends JpaRepository<Employee, UUID> {

    Optional<Employee> findByEmployeeCode(String employeeCode);

    Optional<Employee> findByCompanyIdAndEmployeeCode(UUID companyId, String employeeCode);

    boolean existsByCompanyIdAndEmployeeCode(UUID companyId, String employeeCode);

    Optional<Employee> findByUserId(UUID userId);

    Optional<Employee> findByIdAndCompanyId(UUID id, UUID companyId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from Employee e where e.id = :id and e.companyId = :companyId")
    Optional<Employee> findByIdAndCompanyIdForUpdate(@Param("id") UUID id,
                                                      @Param("companyId") UUID companyId);

    Page<Employee> findByCompanyId(UUID companyId, Pageable pageable);

    Page<Employee> findByCompanyIdAndStatusOrderByCreatedAtDesc(UUID companyId, String status, Pageable pageable);

    java.util.List<Employee> findByCompanyIdAndStatusOrderByEmployeeCodeAsc(UUID companyId, String status);

    java.util.List<Employee> findByCompanyIdOrderByEmployeeCodeAsc(UUID companyId);

    long countByCompanyIdAndStatus(UUID companyId, String status);
}
