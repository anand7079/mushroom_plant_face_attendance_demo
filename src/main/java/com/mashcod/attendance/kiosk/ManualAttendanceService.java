package com.mashcod.attendance.kiosk;

import com.mashcod.attendance.persistence.entity.AppUser;
import com.mashcod.attendance.persistence.entity.AttendanceAttempt;
import com.mashcod.attendance.persistence.entity.AttendanceEvent;
import com.mashcod.attendance.persistence.entity.Employee;
import com.mashcod.attendance.persistence.entity.Office;
import com.mashcod.attendance.persistence.repository.AppUserRepository;
import com.mashcod.attendance.persistence.repository.AttendanceAttemptRepository;
import com.mashcod.attendance.persistence.repository.AttendanceEventRepository;
import com.mashcod.attendance.persistence.repository.EmployeeRepository;
import com.mashcod.attendance.persistence.repository.OfficeRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

@Service
public class ManualAttendanceService {
    private final EmployeeRepository employees;
    private final AttendanceEventRepository events;
    private final AttendanceAttemptRepository attempts;
    private final OfficeRepository offices;
    private final AppUserRepository users;
    private final JdbcTemplate jdbc;

    public ManualAttendanceService(EmployeeRepository employees, AttendanceEventRepository events,
                                   AttendanceAttemptRepository attempts, OfficeRepository offices,
                                   AppUserRepository users, JdbcTemplate jdbc) {
        this.employees = employees;
        this.events = events;
        this.attempts = attempts;
        this.offices = offices;
        this.users = users;
        this.jdbc = jdbc;
    }

    @Transactional
    public ManualAttendanceResult mark(UUID employeeId, UUID companyId, LocalDate workDate,
                                       LocalTime checkInTime, LocalTime checkOutTime, String actorEmail) {
        if (workDate == null || checkInTime == null || checkOutTime == null)
            throw new IllegalArgumentException("Date, check-in time, and check-out time are required");
        if (!checkOutTime.isAfter(checkInTime))
            throw new IllegalArgumentException("Check-out time must be later than check-in time on the selected date");

        Employee employee = employees.findByIdAndCompanyIdForUpdate(employeeId, companyId)
                .orElseThrow(() -> new IllegalArgumentException("Employee not found"));
        if (!"ACTIVE".equals(employee.getStatus())) throw new IllegalArgumentException("Employee is not active");

        ZoneId zone = offices.findFirstByCompanyId(companyId).map(o -> safeZone(o.getTimezone()))
                .orElse(ZoneId.of("Asia/Kolkata"));
        OffsetDateTime start = workDate.atStartOfDay(zone).toOffsetDateTime();
        OffsetDateTime end = workDate.plusDays(1).atStartOfDay(zone).toOffsetDateTime();
        List<AttendanceEvent> dayEvents = events
                .findByCompanyIdAndEmployeeIdAndEventTimeBetweenOrderByEventTimeAsc(companyId, employeeId, start, end);
        List<AttendanceEvent> inEvents = dayEvents.stream().filter(e -> "CHECK_IN".equals(e.getEventType())).toList();
        List<AttendanceEvent> outEvents = dayEvents.stream().filter(e -> "CHECK_OUT".equals(e.getEventType())).toList();

        if (inEvents.size() > 1 || outEvents.size() > 1 || (!inEvents.isEmpty() && !outEvents.isEmpty())) {
            throw new AttendanceAlreadyRecordedException(
                    "Attendance is already recorded for " + employee.getEmployeeCode() + " on " + workDate);
        }

        boolean replacingIncomplete = !dayEvents.isEmpty();
        OffsetDateTime manualIn = workDate.atTime(checkInTime).atZone(zone).toOffsetDateTime();
        OffsetDateTime manualOut = workDate.atTime(checkOutTime).atZone(zone).toOffsetDateTime();
        AttendanceEvent checkIn = inEvents.isEmpty() ? new AttendanceEvent() : inEvents.get(0);
        AttendanceEvent checkOut = outEvents.isEmpty() ? new AttendanceEvent() : outEvents.get(0);
        prepareEvent(checkIn, employeeId, companyId, "CHECK_IN", manualIn, actorEmail,
                inEvents.isEmpty() ? "admin-manual:" + workDate + ":CHECK_IN" : checkIn.getIdempotencyKey());
        prepareEvent(checkOut, employeeId, companyId, "CHECK_OUT", manualOut, actorEmail,
                outEvents.isEmpty() ? "admin-manual:" + workDate + ":CHECK_OUT" : checkOut.getIdempotencyKey());
        events.save(checkIn);
        events.save(checkOut);

        AppUser actor = users.findByCompanyIdAndEmail(companyId, actorEmail.toLowerCase().trim()).orElse(null);
        OffsetDateTime reviewedAt = OffsetDateTime.now(zone);
        for (AttendanceAttempt attempt : attempts.findByCompanyIdAndEmployeeIdAndWorkDateOrderByEventTimeAsc(
                companyId, employeeId, workDate)) {
            if ("PENDING_REVIEW".equals(attempt.getStatus())) {
                attempt.setStatus("RETRY_SUPERSEDED");
                attempt.setReviewReason("Pending attempt resolved by manual attendance entry");
                attempt.setReviewedAt(reviewedAt);
                attempt.setReviewedByUserId(actor == null ? null : actor.getId());
            }
        }
        attempts.flush();
        events.flush();
        jdbc.update("INSERT INTO audit_logs (id, company_id, actor_user_id, action, entity_type, entity_id, reason, metadata) " +
                        "VALUES (gen_random_uuid(), ?, ?, ?, 'ATTENDANCE', ?, ?, '{}'::jsonb)",
                companyId, actor == null ? null : actor.getId(),
                replacingIncomplete ? "INCOMPLETE_ATTENDANCE_REPLACED_MANUALLY" : "MANUAL_ATTENDANCE_MARKED",
                employeeId, employee.getEmployeeCode() + " " + workDate + " CHECK_IN=" + manualIn + " CHECK_OUT=" + manualOut);

        return new ManualAttendanceResult(employeeId, employee.getEmployeeCode(), employee.getFullName(),
                workDate, manualIn, manualOut, replacingIncomplete);
    }

    private void prepareEvent(AttendanceEvent event, UUID employeeId, UUID companyId, String eventType,
                              OffsetDateTime eventTime, String actorEmail, String idempotencyKey) {
        event.setCompanyId(companyId);
        event.setEmployeeId(employeeId);
        event.setEventType(eventType);
        event.setEventTime(eventTime);
        event.setFaceMatch(false);
        event.setFaceMatchScore(null);
        event.setIdempotencyKey(idempotencyKey);
        event.setSource("ADMIN_MANUAL");
        event.setVerificationReference("ADMIN_MANUAL");
        event.setOfficeId(null);
        event.setLatitude(null);
        event.setLongitude(null);
        event.setGpsAccuracyMeters(null);
        event.setDistanceFromOfficeMeters(null);
    }

    private ZoneId safeZone(String id) {
        try { return ZoneId.of(id); } catch (Exception ignored) { return ZoneId.of("Asia/Kolkata"); }
    }

    public record ManualAttendanceResult(UUID employeeId, String employeeCode, String fullName,
                                         LocalDate workDate, OffsetDateTime checkInTime,
                                         OffsetDateTime checkOutTime, boolean replacedIncompleteAttendance) {}
}
