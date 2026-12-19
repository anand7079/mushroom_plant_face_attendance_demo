package com.mashcod.attendance.kiosk;

import com.mashcod.attendance.face.client.FaceVerificationClient;
import com.mashcod.attendance.face.client.dto.EmbeddingResponse;
import com.mashcod.attendance.face.client.dto.LivenessCheckResponse;
import com.mashcod.attendance.face.client.dto.VerifyRequest;
import com.mashcod.attendance.face.client.dto.VerifyResponse;
import com.mashcod.attendance.face.exception.EmployeeNotEnrolledException;
import com.mashcod.attendance.face.exception.FaceServiceException;
import com.mashcod.attendance.face.service.FaceEncryptionService;
import com.mashcod.attendance.office.OfficeNotFoundException;
import com.mashcod.attendance.persistence.entity.AttendanceAttempt;
import com.mashcod.attendance.persistence.entity.AttendanceEvent;
import com.mashcod.attendance.persistence.entity.AppUser;
import com.mashcod.attendance.persistence.entity.Employee;
import com.mashcod.attendance.persistence.entity.FaceProfile;
import com.mashcod.attendance.persistence.entity.Office;
import com.mashcod.attendance.persistence.repository.AppUserRepository;
import com.mashcod.attendance.persistence.repository.AttendanceAttemptRepository;
import com.mashcod.attendance.persistence.repository.AttendanceEventRepository;
import com.mashcod.attendance.persistence.repository.EmployeeRepository;
import com.mashcod.attendance.persistence.repository.FaceProfileRepository;
import com.mashcod.attendance.persistence.repository.OfficeRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
public class KioskAttendanceService {
    private static final String CHECK_IN = "CHECK_IN";
    private static final String CHECK_OUT = "CHECK_OUT";
    private static final String PENDING = "PENDING_REVIEW";
    // Short intervals are for the current demo; review before production rollout.
    private static final int CHECK_IN_RETRY_MINUTES = 2;
    private static final int CHECK_OUT_RETRY_MINUTES = 20;
    private static final int CHECK_OUT_DELAY_MINUTES = 120;

    private final EmployeeRepository employees;
    private final FaceProfileRepository faceProfiles;
    private final OfficeRepository offices;
    private final AttendanceEventRepository events;
    private final AttendanceAttemptRepository attempts;
    private final FaceVerificationClient faceClient;
    private final FaceEncryptionService encryption;
    private final AppUserRepository users;
    private final JdbcTemplate jdbc;

    public KioskAttendanceService(EmployeeRepository employees, FaceProfileRepository faceProfiles,
                                  OfficeRepository offices, AttendanceEventRepository events,
                                  AttendanceAttemptRepository attempts, FaceVerificationClient faceClient,
                                  FaceEncryptionService encryption, AppUserRepository users, JdbcTemplate jdbc) {
        this.employees = employees;
        this.faceProfiles = faceProfiles;
        this.offices = offices;
        this.events = events;
        this.attempts = attempts;
        this.faceClient = faceClient;
        this.encryption = encryption;
        this.users = users;
        this.jdbc = jdbc;
    }

    @Transactional
    public AttendanceResult capture(UUID employeeId, UUID companyId, byte[] image, String filename,
                                    String contentType, String idempotencyKey, String actorEmail) {
        Employee employee = employees.findByIdAndCompanyIdForUpdate(employeeId, companyId)
                .orElseThrow(() -> new IllegalArgumentException("Employee not found"));
        AttendanceAttempt previousAttempt = attempts.findByCompanyIdAndEmployeeIdAndIdempotencyKey(companyId, employeeId, idempotencyKey)
                .orElse(null);
        if (previousAttempt != null) {
            return resultForAttempt(previousAttempt);
        }
        AttendanceEvent previousEvent = events.findByIdempotencyKey(idempotencyKey).orElse(null);
        if (previousEvent != null && previousEvent.getCompanyId().equals(companyId)
                && previousEvent.getEmployeeId().equals(employeeId)) {
            return new AttendanceResult("VERIFIED", previousEvent.getEventType(), previousEvent.getFaceMatch(),
                    previousEvent.getFaceMatchScore() == null ? null : previousEvent.getFaceMatchScore().doubleValue(),
                    null, null, previousEvent.getEventTime(), null, false);
        }
        if (!"ACTIVE".equals(employee.getStatus())) throw new IllegalArgumentException("Employee is not active");
        FaceProfile profile = faceProfiles.findByEmployeeIdAndStatus(employeeId, "ACTIVE")
                .orElseThrow(() -> new EmployeeNotEnrolledException(employeeId));
        if (profile.getEnrollmentPhotoCiphertext() == null) {
            throw new FaceServiceException("Employee must be re-enrolled with a photo before kiosk attendance", "ENROLLMENT_PHOTO_MISSING");
        }

        Office office = offices.findFirstByCompanyId(companyId).orElse(null);
        ZoneId zone = office != null ? safeZone(office.getTimezone()) : ZoneId.of("Asia/Kolkata");
        OffsetDateTime now = OffsetDateTime.now(zone);
        LocalDate workDate = now.toLocalDate();
        Window window = window(workDate, zone);
        Action action = nextAction(companyId, employeeId, window, now);
        if (!action.allowed()) {
            return new AttendanceResult(action.status(), action.eventType(), null, null, action.eligibleAt(),
                    null, null, action.reason(), false);
        }

        String reason = null;
        Boolean match = null;
        Double similarity = null;
        try {
            LivenessCheckResponse live = faceClient.checkLiveness(image, filename, contentType);
            if (live == null || live.getLiveness() == null || !"PASS".equals(live.getLiveness().getStatus())) {
                reason = live != null && live.getLiveness() != null && live.getLiveness().getReasonCode() != null
                        ? live.getLiveness().getReasonCode() : "LIVENESS_FAILED";
            } else {
                EmbeddingResponse probe = faceClient.generateEmbedding(image, filename, contentType);
                if (probe == null || probe.getEmbedding() == null || probe.getEmbedding().isEmpty()) {
                    reason = "EMPTY_EMBEDDING";
                } else {
                    VerifyRequest request = new VerifyRequest();
                    request.setModel(profile.getModelName());
                    request.setModelVersion(profile.getModelVersion());
                    request.setEmbeddingVersion(1);
                    request.setEnrolledEmbedding(parseEmbedding(encryption.decrypt(profile.getEmbeddingCiphertext())));
                    request.setProbeEmbedding(probe.getEmbedding());
                    VerifyResponse response = faceClient.verifyEmbeddings(request);
                    match = response.isMatch();
                    similarity = response.getSimilarity();
                    if (!match) reason = "IDENTITY_MISMATCH";
                }
            }
        } catch (RuntimeException ex) {
            reason = ex instanceof FaceServiceException fse ? fse.getErrorCode() : "FACE_VERIFICATION_UNAVAILABLE";
        }

        if (reason != null) {
            AttendanceAttempt attempt = new AttendanceAttempt();
            attempt.setCompanyId(companyId);
            attempt.setEmployeeId(employeeId);
            attempt.setEventType(action.eventType());
            attempt.setWorkDate(workDate);
            attempt.setEventTime(now);
            attempt.setStatus(PENDING);
            attempt.setFaceMatch(match);
            attempt.setFaceMatchScore(score(similarity));
            attempt.setReasonCode(reason);
            attempt.setCapturedPhotoCiphertext(encryption.encryptBytes(image));
            attempt.setCapturedPhotoContentType(safeContentType(contentType));
            attempt.setIdempotencyKey(idempotencyKey);
            attempts.save(attempt);
            List<AttendanceAttempt> sameType = attempts.findByCompanyIdAndEmployeeIdAndWorkDateAndEventTypeAndStatusOrderByEventTimeAsc(
                    companyId, employeeId, workDate, action.eventType(), PENDING);
            OffsetDateTime retryUntil = sameType.get(0).getEventTime()
                    .plusMinutes(retryWindowMinutes(action.eventType()));
            return new AttendanceResult("PENDING_REVIEW", action.eventType(), match, similarity, null, retryUntil, now,
                    reason, true);
        }

        AttendanceEvent event = makeEvent(employeeId, companyId, action.eventType(), now, true,
                similarity, idempotencyKey, "KIOSK", null);
        events.save(event);
        List<AttendanceAttempt> pending = attempts.findByCompanyIdAndEmployeeIdAndWorkDateAndEventTypeAndStatusOrderByEventTimeAsc(
                companyId, employeeId, workDate, action.eventType(), PENDING);
        for (AttendanceAttempt old : pending) {
            old.setStatus("RETRY_SUPERSEDED");
            old.setReviewReason("A retry for this attendance action was verified successfully.");
        }
        attempts.saveAll(pending);
        writeAudit(companyId, actorEmail, "KIOSK_ATTENDANCE_VERIFIED", employee.getEmployeeCode() + " " + action.eventType());
        return new AttendanceResult("VERIFIED", action.eventType(), true, similarity, null, null, now, null, false);
    }

    @Transactional(readOnly = true)
    public AttendanceResult captureResult(UUID employeeId, UUID companyId, String idempotencyKey) {
        AttendanceAttempt attempt = attempts.findByCompanyIdAndEmployeeIdAndIdempotencyKey(companyId, employeeId, idempotencyKey)
                .orElse(null);
        if (attempt != null) return resultForAttempt(attempt);
        AttendanceEvent event = events.findByIdempotencyKey(idempotencyKey)
                .filter(e -> e.getCompanyId().equals(companyId) && e.getEmployeeId().equals(employeeId)).orElse(null);
        if (event == null) return null;
        return new AttendanceResult("VERIFIED", event.getEventType(), event.getFaceMatch(),
                event.getFaceMatchScore() == null ? null : event.getFaceMatchScore().doubleValue(),
                null, null, event.getEventTime(), null, false);
    }

    private AttendanceResult resultForAttempt(AttendanceAttempt attempt) {
        String status = switch (attempt.getStatus()) {
            case "REJECTED" -> "REJECTED";
            case "APPROVED", "RETRY_SUPERSEDED" -> "VERIFIED";
            default -> "PENDING_REVIEW";
        };
        OffsetDateTime retryUntil = PENDING.equals(status)
                ? attempt.getEventTime().plusMinutes(retryWindowMinutes(attempt.getEventType())) : null;
        return new AttendanceResult(status, attempt.getEventType(), attempt.getFaceMatch(),
                attempt.getFaceMatchScore() == null ? null : attempt.getFaceMatchScore().doubleValue(),
                null, retryUntil, attempt.getEventTime(), attempt.getReasonCode(), PENDING.equals(status));
    }

    @Transactional(readOnly = true)
    public KioskState state(UUID employeeId, UUID companyId) {
        Employee employee = employees.findByIdAndCompanyId(employeeId, companyId)
                .orElseThrow(() -> new IllegalArgumentException("Employee not found"));
        Office office = offices.findFirstByCompanyId(companyId).orElse(null);
        ZoneId zone = office != null ? safeZone(office.getTimezone()) : ZoneId.of("Asia/Kolkata");
        OffsetDateTime now = OffsetDateTime.now(zone);
        Window window = window(now.toLocalDate(), zone);
        Action action = nextAction(companyId, employeeId, window, now);
        List<AttendanceEvent> today = events.findByCompanyIdAndEmployeeIdAndEventTimeBetweenOrderByEventTimeAsc(
                companyId, employeeId, window.start(), window.end());
        OffsetDateTime in = today.stream().filter(e -> CHECK_IN.equals(e.getEventType())).map(AttendanceEvent::getEventTime).findFirst().orElse(null);
        OffsetDateTime out = today.stream().filter(e -> CHECK_OUT.equals(e.getEventType())).map(AttendanceEvent::getEventTime).findFirst().orElse(null);
        return new KioskState(employeeId, employee.getEmployeeCode(), employee.getFullName(), action.eventType(),
                action.eligibleAt(), action.allowed(), action.status(), in, out, now.toLocalDate());
    }

    @Transactional(readOnly = true)
    public List<PendingReview> pending(UUID companyId) {
        java.util.Map<ReviewGroup, List<AttendanceAttempt>> grouped = new java.util.LinkedHashMap<>();
        for (AttendanceAttempt attempt : attempts.findByCompanyIdAndStatusOrderByEventTimeDesc(companyId, PENDING)) {
            ReviewGroup key = new ReviewGroup(attempt.getEmployeeId(), attempt.getWorkDate(), attempt.getEventType());
            grouped.computeIfAbsent(key, ignored -> new ArrayList<>()).add(attempt);
        }

        List<PendingReview> result = new ArrayList<>();
        for (java.util.Map.Entry<ReviewGroup, List<AttendanceAttempt>> entry : grouped.entrySet()) {
            ReviewGroup group = entry.getKey();
            List<AttendanceAttempt> retries = entry.getValue();
            AttendanceAttempt firstAttempt = retries.stream()
                    .min(java.util.Comparator.comparing(AttendanceAttempt::getEventTime)).orElseThrow();
            Employee employee = employees.findByIdAndCompanyId(group.employeeId(), companyId).orElse(null);
            if (employee == null) continue;
            Window window = window(group.workDate(), zoneFor(companyId));
            List<AttendanceEvent> dayEvents = events.findByCompanyIdAndEmployeeIdAndEventTimeBetweenOrderByEventTimeAsc(
                    companyId, employee.getId(), window.start(), window.end());
            OffsetDateTime in = dayEvents.stream().filter(e -> CHECK_IN.equals(e.getEventType())).map(AttendanceEvent::getEventTime).findFirst().orElse(null);
            OffsetDateTime out = dayEvents.stream().filter(e -> CHECK_OUT.equals(e.getEventType())).map(AttendanceEvent::getEventTime).findFirst().orElse(null);
            result.add(new PendingReview(firstAttempt.getId(), employee.getId(), employee.getEmployeeCode(), employee.getFullName(),
                    group.eventType(), group.workDate(), firstAttempt.getEventTime(), firstAttempt.getReasonCode(),
                    firstAttempt.getFaceMatch(), firstAttempt.getFaceMatchScore(), in, out, retries.size(),
                    "/api/v1/attendance/kiosk/reviews/" + firstAttempt.getId() + "/captured-photo",
                    "/api/v1/admin/kiosk/employees/" + employee.getId() + "/photo"));
        }
        result.sort(java.util.Comparator.comparing(PendingReview::eventTime).reversed());
        return result;
    }

    @Transactional(readOnly = true)
    public byte[] capturedPhoto(UUID attemptId, UUID companyId) {
        AttendanceAttempt attempt = attempts.findById(attemptId)
                .filter(a -> a.getCompanyId().equals(companyId))
                .orElseThrow(() -> new IllegalArgumentException("Pending attendance attempt not found"));
        return encryption.decryptBytes(attempt.getCapturedPhotoCiphertext());
    }

    @Transactional(readOnly = true)
    public String capturedPhotoContentType(UUID attemptId, UUID companyId) {
        AttendanceAttempt attempt = attempts.findById(attemptId).filter(a -> a.getCompanyId().equals(companyId))
                .orElseThrow(() -> new IllegalArgumentException("Pending attendance attempt not found"));
        return attempt.getCapturedPhotoContentType();
    }

    @Transactional
    public ReviewDecision decide(UUID attemptId, UUID companyId, String actorEmail, boolean accept, String reason) {
        AttendanceAttempt attempt = attempts.findById(attemptId)
                .filter(a -> a.getCompanyId().equals(companyId))
                .orElseThrow(() -> new IllegalArgumentException("Pending attendance attempt not found"));
        employees.findByIdAndCompanyIdForUpdate(attempt.getEmployeeId(), companyId)
                .orElseThrow(() -> new IllegalArgumentException("Employee not found"));
        List<AttendanceAttempt> pendingGroup = attempts
                .findByCompanyIdAndEmployeeIdAndWorkDateAndEventTypeAndStatusOrderByEventTimeAsc(
                        companyId, attempt.getEmployeeId(), attempt.getWorkDate(), attempt.getEventType(), PENDING);
        if (pendingGroup.isEmpty()) throw new IllegalStateException("Attendance attempts are no longer pending review");
        AttendanceAttempt firstAttempt = pendingGroup.get(0);
        AppUser actor = users.findByCompanyIdAndEmail(companyId, actorEmail.toLowerCase().trim()).orElseThrow();
        OffsetDateTime reviewedAt = OffsetDateTime.now(zoneFor(companyId));
        for (AttendanceAttempt pendingAttempt : pendingGroup) {
            pendingAttempt.setReviewedByUserId(actor.getId());
            pendingAttempt.setReviewedAt(reviewedAt);
            pendingAttempt.setReviewReason(reason);
        }
        if (accept) {
            boolean eventExists = events.findByCompanyIdAndEmployeeIdAndEventTimeBetweenOrderByEventTimeAsc(
                            companyId, firstAttempt.getEmployeeId(),
                            window(firstAttempt.getWorkDate(), zoneFor(companyId)).start(),
                            window(firstAttempt.getWorkDate(), zoneFor(companyId)).end())
                    .stream().anyMatch(e -> firstAttempt.getEventType().equals(e.getEventType()));
            if (eventExists) throw new IllegalStateException("A successful event of this type already exists for this workday");
            AttendanceEvent event = makeEvent(firstAttempt.getEmployeeId(), companyId, firstAttempt.getEventType(),
                    firstAttempt.getEventTime(), Boolean.TRUE.equals(firstAttempt.getFaceMatch()),
                    firstAttempt.getFaceMatchScore() == null ? null : firstAttempt.getFaceMatchScore().doubleValue(),
                    "admin-review:" + firstAttempt.getId(), "ADMIN_REVIEW", "ADMIN_APPROVED:" + firstAttempt.getReasonCode());
            events.save(event);
            for (AttendanceAttempt pendingAttempt : pendingGroup) {
                pendingAttempt.setStatus(pendingAttempt.getId().equals(firstAttempt.getId()) ? "APPROVED" : "RETRY_SUPERSEDED");
            }
        } else {
            pendingGroup.forEach(pendingAttempt -> pendingAttempt.setStatus("REJECTED"));
        }
        attempts.saveAll(pendingGroup);
        writeAudit(companyId, actorEmail, accept ? "ATTENDANCE_ATTEMPT_APPROVED" : "ATTENDANCE_ATTEMPT_REJECTED",
                firstAttempt.getEmployeeId() + " " + firstAttempt.getEventType() + ": " + (reason == null ? "" : reason));
        return new ReviewDecision(firstAttempt.getId(), accept ? "APPROVED" : "REJECTED",
                firstAttempt.getEventType(), firstAttempt.getEventTime());
    }

    @Transactional(readOnly = true)
    public List<java.util.Map<String, Object>> today(UUID companyId) {
        ZoneId zone = zoneFor(companyId);
        Window window = window(OffsetDateTime.now(zone).toLocalDate(), zone);
        return jdbc.queryForList("""
            SELECT e.id AS "employeeId", e.employee_code AS "employeeCode", e.full_name AS "fullName",
                       MIN(a.event_time) FILTER (WHERE a.event_type='CHECK_IN') AS "checkInTime",
                       MAX(a.event_time) FILTER (WHERE a.event_type='CHECK_OUT') AS "checkOutTime",
                       COUNT(*) FILTER (WHERE a.event_type='CHECK_IN') AS checkIns,
                       COUNT(*) FILTER (WHERE a.event_type='CHECK_OUT') AS checkOuts
                FROM employees e LEFT JOIN attendance_events a
                  ON a.employee_id=e.id AND a.company_id=e.company_id AND a.event_time >= ? AND a.event_time < ?
                WHERE e.company_id=? AND e.status='ACTIVE'
                GROUP BY e.id, e.employee_code, e.full_name ORDER BY e.employee_code
                """, window.start(), window.end(), companyId);
    }

    @Transactional(readOnly = true)
    public List<java.util.Map<String, Object>> attendanceForDate(UUID companyId, LocalDate date, UUID employeeId) {
        if (date == null) throw new IllegalArgumentException("Attendance date is required");
        ZoneId zone = zoneFor(companyId);
        Window window = window(date, zone);
        return jdbc.queryForList("""
                SELECT e.id AS "employeeId", e.employee_code AS "employeeCode", e.full_name AS "fullName",
                       MIN(a.event_time) FILTER (WHERE a.event_type='CHECK_IN') AS "checkInTime",
                       MAX(a.event_time) FILTER (WHERE a.event_type='CHECK_OUT') AS "checkOutTime"
                FROM employees e
                LEFT JOIN attendance_events a
                  ON a.employee_id=e.id AND a.company_id=e.company_id
                 AND a.event_time >= ? AND a.event_time < ?
                WHERE e.company_id=? AND e.status='ACTIVE'
                  AND (CAST(? AS uuid) IS NULL OR e.id=CAST(? AS uuid))
                GROUP BY e.id, e.employee_code, e.full_name
                ORDER BY e.employee_code
                """, window.start(), window.end(), companyId, employeeId, employeeId);
    }

    @Transactional(readOnly = true)
    public List<java.util.Map<String, Object>> monthly(UUID companyId, int year, int month) {
        ZoneId zone = zoneFor(companyId);
        LocalDate first = LocalDate.of(year, month, 1);
        OffsetDateTime start = first.atStartOfDay(zone).toOffsetDateTime();
        OffsetDateTime end = first.plusMonths(1).atStartOfDay(zone).toOffsetDateTime();
        List<AttendanceEvent> monthEvents = events
                .findByCompanyIdAndEventTimeGreaterThanEqualAndEventTimeLessThanOrderByEventTimeAsc(
                        companyId, start, end);
        java.util.Map<UUID, java.util.Map<LocalDate, List<AttendanceEvent>>> byEmployeeAndDay = new java.util.HashMap<>();
        for (AttendanceEvent event : monthEvents) {
            LocalDate workDate = event.getEventTime().atZoneSameInstant(zone).toLocalDate();
            byEmployeeAndDay.computeIfAbsent(event.getEmployeeId(), ignored -> new java.util.HashMap<>())
                    .computeIfAbsent(workDate, ignored -> new ArrayList<>()).add(event);
        }

        List<java.util.Map<String, Object>> summaries = new ArrayList<>();
        for (Employee employee : employees.findByCompanyIdAndStatusOrderByEmployeeCodeAsc(companyId, "ACTIVE")) {
            java.util.Map<LocalDate, List<AttendanceEvent>> employeeDays =
                    byEmployeeAndDay.getOrDefault(employee.getId(), java.util.Map.of());
            long checkInDays = 0;
            long checkOutDays = 0;
            double workingHours = 0;
            for (List<AttendanceEvent> dayEvents : employeeDays.values()) {
                OffsetDateTime checkIn = dayEvents.stream().filter(e -> CHECK_IN.equals(e.getEventType()))
                        .map(AttendanceEvent::getEventTime).min(OffsetDateTime::compareTo).orElse(null);
                OffsetDateTime checkOut = dayEvents.stream().filter(e -> CHECK_OUT.equals(e.getEventType()))
                        .map(AttendanceEvent::getEventTime).max(OffsetDateTime::compareTo).orElse(null);
                if (checkIn != null) checkInDays++;
                if (checkOut != null) checkOutDays++;
                if (checkIn != null && checkOut != null && checkOut.isAfter(checkIn)) {
                    workingHours += java.time.Duration.between(checkIn, checkOut).toMillis() / 3_600_000.0;
                }
            }
            java.util.Map<String, Object> summary = new java.util.LinkedHashMap<>();
            summary.put("employeeCode", employee.getEmployeeCode());
            summary.put("fullName", employee.getFullName());
            summary.put("checkInDays", checkInDays);
            summary.put("checkOutDays", checkOutDays);
            summary.put("workingHours", workingHours);
            summaries.add(summary);
        }
        return summaries;
    }

    private Action nextAction(UUID companyId, UUID employeeId, Window window, OffsetDateTime now) {
        List<AttendanceEvent> today = events.findByCompanyIdAndEmployeeIdAndEventTimeBetweenOrderByEventTimeAsc(
                companyId, employeeId, window.start(), window.end());
        AttendanceEvent checkIn = today.stream().filter(e -> CHECK_IN.equals(e.getEventType())).findFirst().orElse(null);
        AttendanceEvent checkOut = today.stream().filter(e -> CHECK_OUT.equals(e.getEventType())).findFirst().orElse(null);
        if (checkOut != null) return new Action(CHECK_OUT, false, "DAY_COMPLETE", null, "Attendance is complete for today");

        if (checkIn != null) {
            OffsetDateTime eligible = checkIn.getEventTime().plusMinutes(CHECK_OUT_DELAY_MINUTES);
            if (now.isBefore(eligible)) return new Action(CHECK_OUT, false, "TOO_EARLY", eligible, "Check-out is available two hours after check-in");
            List<AttendanceAttempt> outAttempts = attempts.findByCompanyIdAndEmployeeIdAndWorkDateOrderByEventTimeAsc(
                    companyId, employeeId, window.date()).stream().filter(a -> CHECK_OUT.equals(a.getEventType())).toList();
            if (!outAttempts.isEmpty()) {
                AttendanceAttempt latestOut = outAttempts.get(outAttempts.size() - 1);
                AttendanceAttempt pendingOut = outAttempts.stream().filter(a -> PENDING.equals(a.getStatus()))
                        .min(java.util.Comparator.comparing(AttendanceAttempt::getEventTime)).orElse(null);
                if (!"REJECTED".equals(latestOut.getStatus()) && pendingOut != null
                        && !now.isBefore(pendingOut.getEventTime().plusMinutes(CHECK_OUT_RETRY_MINUTES))) {
                    return new Action(CHECK_OUT, false, "REVIEW_PENDING", null,
                            "Check-out retry window has closed; ask the administrator to review");
                }
            }
            return new Action(CHECK_OUT, true, "READY", null, null);
        }

        List<AttendanceAttempt> allAttempts = attempts.findByCompanyIdAndEmployeeIdAndWorkDateOrderByEventTimeAsc(
                companyId, employeeId, window.date());
        List<AttendanceAttempt> inAttempts = allAttempts.stream().filter(a -> CHECK_IN.equals(a.getEventType())).toList();
        if (inAttempts.isEmpty()) return new Action(CHECK_IN, true, "READY", null, null);
        AttendanceAttempt latestIn = inAttempts.get(inAttempts.size() - 1);
        AttendanceAttempt pendingIn = inAttempts.stream().filter(a -> PENDING.equals(a.getStatus()))
                .min(java.util.Comparator.comparing(AttendanceAttempt::getEventTime)).orElse(null);
        if ("REJECTED".equals(latestIn.getStatus())) return new Action(CHECK_IN, true, "READY", null, null);
        OffsetDateTime first = pendingIn != null ? pendingIn.getEventTime() : inAttempts.get(0).getEventTime();
        boolean retryOpen = pendingIn != null && now.isBefore(first.plusMinutes(CHECK_IN_RETRY_MINUTES));
        if (retryOpen) return new Action(CHECK_IN, true, "RETRY_WINDOW", first.plusMinutes(CHECK_IN_RETRY_MINUTES), null);
        OffsetDateTime outEligible = inAttempts.get(0).getEventTime().plusMinutes(CHECK_OUT_DELAY_MINUTES);
        if (now.isBefore(outEligible)) return new Action(CHECK_IN, false, "RETRY_WINDOW_CLOSED", outEligible,
                "The check-in retry window is closed; check-out becomes available two hours after the first attempt");
        List<AttendanceAttempt> outAttempts = allAttempts.stream().filter(a -> CHECK_OUT.equals(a.getEventType())).toList();
        if (!outAttempts.isEmpty()) {
            AttendanceAttempt firstOut = outAttempts.get(0);
            boolean pendingOutRetryOpen = PENDING.equals(firstOut.getStatus())
                    && now.isBefore(firstOut.getEventTime().plusMinutes(CHECK_OUT_RETRY_MINUTES));
            if (!pendingOutRetryOpen) return new Action(CHECK_OUT, false, "REVIEW_PENDING", null, "Check-out retry window has closed; ask the administrator to review");
        }
        return new Action(CHECK_OUT, true, "READY", null, null);
    }

    private AttendanceEvent makeEvent(UUID employeeId, UUID companyId, String type, OffsetDateTime at,
                                      boolean faceMatch, Double similarity, String key, String source, String reference) {
        AttendanceEvent event = new AttendanceEvent();
        event.setCompanyId(companyId);
        event.setEmployeeId(employeeId);
        event.setEventType(type);
        event.setEventTime(at);
        event.setFaceMatch(faceMatch);
        event.setFaceMatchScore(score(similarity));
        event.setIdempotencyKey(key);
        event.setSource(source);
        event.setVerificationReference(reference);
        return event;
    }

    private List<Double> parseEmbedding(String json) {
        String value = json == null ? "" : json.trim();
        if (value.startsWith("[") && value.endsWith("]")) value = value.substring(1, value.length() - 1);
        if (value.isBlank()) return List.of();
        List<Double> values = new ArrayList<>();
        for (String part : value.split(",")) values.add(Double.parseDouble(part.trim()));
        return values;
    }

    private BigDecimal score(Double value) {
        return value == null ? null : BigDecimal.valueOf(value).setScale(5, RoundingMode.HALF_UP);
    }

    private int retryWindowMinutes(String eventType) {
        return CHECK_IN.equals(eventType) ? CHECK_IN_RETRY_MINUTES : CHECK_OUT_RETRY_MINUTES;
    }

    private String safeContentType(String value) {
        return value != null && (value.equals("image/jpeg") || value.equals("image/png")) ? value : "image/jpeg";
    }

    private ZoneId zoneFor(UUID companyId) {
        return offices.findFirstByCompanyId(companyId).map(o -> safeZone(o.getTimezone())).orElse(ZoneId.of("Asia/Kolkata"));
    }

    private ZoneId safeZone(String id) {
        try { return ZoneId.of(id); } catch (Exception ignored) { return ZoneId.of("Asia/Kolkata"); }
    }

    private Window window(LocalDate date, ZoneId zone) {
        return new Window(date, date.atStartOfDay(zone).toOffsetDateTime(), date.plusDays(1).atStartOfDay(zone).toOffsetDateTime());
    }

    private void writeAudit(UUID companyId, String actorEmail, String action, String reason) {
        UUID actorId = users.findByCompanyIdAndEmail(companyId, actorEmail.toLowerCase().trim()).map(AppUser::getId).orElse(null);
        jdbc.update("INSERT INTO audit_logs (id, company_id, actor_user_id, action, entity_type, entity_id, reason, metadata) " +
                "VALUES (gen_random_uuid(), ?, ?, ?, 'ATTENDANCE', NULL, ?, '{}'::jsonb)", companyId, actorId, action, reason);
    }

    private record Window(LocalDate date, OffsetDateTime start, OffsetDateTime end) {}
    private record Action(String eventType, boolean allowed, String status, OffsetDateTime eligibleAt, String reason) {}
    private record ReviewGroup(UUID employeeId, LocalDate workDate, String eventType) {}

    public record AttendanceResult(String status, String eventType, Boolean faceMatch, Double similarity,
                                   OffsetDateTime eligibleAt, OffsetDateTime retryUntil, OffsetDateTime eventTime, String reasonCode,
                                   boolean pendingReview) {}
    public record KioskState(UUID employeeId, String employeeCode, String fullName, String nextEventType,
                             OffsetDateTime eligibleAt, boolean captureAllowed, String state,
                             OffsetDateTime checkInTime, OffsetDateTime checkOutTime, LocalDate workDate) {}
    public record PendingReview(UUID id, UUID employeeId, String employeeCode, String employeeName,
                                String eventType, LocalDate eventDate, OffsetDateTime eventTime,
                                String reasonCode, Boolean faceMatch, BigDecimal similarity,
                                OffsetDateTime checkInTime, OffsetDateTime checkOutTime, int attemptCount,
                                String capturedPhotoUrl, String enrolledPhotoUrl) {}
    public record ReviewDecision(UUID id, String status, String eventType, OffsetDateTime eventTime) {}
}
