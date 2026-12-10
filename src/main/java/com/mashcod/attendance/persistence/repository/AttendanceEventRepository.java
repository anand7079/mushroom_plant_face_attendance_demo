package com.mashcod.attendance.persistence.repository;

import com.mashcod.attendance.persistence.entity.AttendanceEvent;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.time.OffsetDateTime;

@Repository
public interface AttendanceEventRepository extends JpaRepository<AttendanceEvent, UUID> {

    Optional<AttendanceEvent> findByIdempotencyKey(String idempotencyKey);

    Page<AttendanceEvent> findByCompanyId(UUID companyId, Pageable pageable);

    Page<AttendanceEvent> findByCompanyIdAndEmployeeIdOrderByEventTimeDesc(
            UUID companyId, UUID employeeId, Pageable pageable);

    List<AttendanceEvent> findByCompanyIdAndEmployeeIdAndEventTimeBetweenOrderByEventTimeAsc(
            UUID companyId, UUID employeeId, OffsetDateTime start, OffsetDateTime end);

    List<AttendanceEvent> findByCompanyIdAndEmployeeIdAndEventTimeGreaterThanEqualAndEventTimeLessThanOrderByEventTimeAsc(
            UUID companyId, UUID employeeId, OffsetDateTime start, OffsetDateTime end);

    List<AttendanceEvent> findByCompanyIdAndEventTimeGreaterThanEqualAndEventTimeLessThanOrderByEventTimeAsc(
            UUID companyId, OffsetDateTime start, OffsetDateTime end);

    Optional<AttendanceEvent> findFirstByCompanyIdAndEmployeeIdAndEventTimeBetweenAndEventTypeOrderByEventTimeAsc(
            UUID companyId, UUID employeeId, OffsetDateTime start, OffsetDateTime end, String eventType);
}
