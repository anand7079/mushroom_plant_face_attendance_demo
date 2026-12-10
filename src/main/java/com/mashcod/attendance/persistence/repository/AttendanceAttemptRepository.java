package com.mashcod.attendance.persistence.repository;

import com.mashcod.attendance.persistence.entity.AttendanceAttempt;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AttendanceAttemptRepository extends JpaRepository<AttendanceAttempt, UUID> {
    Optional<AttendanceAttempt> findByCompanyIdAndEmployeeIdAndIdempotencyKey(
            UUID companyId, UUID employeeId, String idempotencyKey);

    List<AttendanceAttempt> findByCompanyIdAndEmployeeIdAndWorkDateOrderByEventTimeAsc(
            UUID companyId, UUID employeeId, LocalDate workDate);

    List<AttendanceAttempt> findByCompanyIdAndEmployeeIdAndWorkDateAndEventTypeAndStatusOrderByEventTimeAsc(
            UUID companyId, UUID employeeId, LocalDate workDate, String eventType, String status);

    List<AttendanceAttempt> findByCompanyIdAndStatusOrderByEventTimeDesc(UUID companyId, String status);
}
