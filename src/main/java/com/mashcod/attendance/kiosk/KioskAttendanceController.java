package com.mashcod.attendance.kiosk;

import com.mashcod.attendance.security.user.CustomUserDetails;
import com.mashcod.attendance.security.jwt.JwtService;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/attendance/kiosk")
public class KioskAttendanceController {
    private final KioskAttendanceService attendance;
    private final JwtService jwtService;
    private final ManualAttendanceService manualAttendance;
    private final PayrollService payroll;

    public KioskAttendanceController(KioskAttendanceService attendance, JwtService jwtService,
                                     ManualAttendanceService manualAttendance, PayrollService payroll) {
        this.attendance = attendance;
        this.jwtService = jwtService;
        this.manualAttendance = manualAttendance;
        this.payroll = payroll;
    }

    @GetMapping("/{employeeId}/state")
    public KioskAttendanceService.KioskState state(@AuthenticationPrincipal CustomUserDetails user,
                                                   @PathVariable UUID employeeId) {
        return attendance.state(employeeId, UUID.fromString(user.getCompanyId()));
    }

    @PostMapping("/manual")
    public ManualAttendanceService.ManualAttendanceResult manualAttendance(
            @AuthenticationPrincipal CustomUserDetails user,
            @RequestHeader("X-Admin-Panel-Token") String panelToken,
            @RequestBody ManualAttendanceRequest request) {
        requirePanelToken(user, panelToken);
        return manualAttendance.mark(request.employeeId(), UUID.fromString(user.getCompanyId()),
                request.workDate(), request.checkInTime(), request.checkOutTime(), user.getUsername());
    }

    @PostMapping("/payroll")
    public PayrollService.PayrollResponse generatePayroll(
            @AuthenticationPrincipal CustomUserDetails user,
            @RequestHeader("X-Admin-Panel-Token") String panelToken,
            @RequestBody PayrollRequest request) {
        requirePanelToken(user, panelToken);
        return payroll.generate(request.employeeId(), UUID.fromString(user.getCompanyId()),
                request.dateFrom(), request.dateTo(), user.getUsername());
    }

    @GetMapping("/payroll")
    public java.util.List<PayrollService.PayrollResponse> recentPayroll(
            @AuthenticationPrincipal CustomUserDetails user,
            @RequestHeader("X-Admin-Panel-Token") String panelToken) {
        requirePanelToken(user, panelToken);
        return payroll.recent(UUID.fromString(user.getCompanyId()));
    }

    @PostMapping(value = "/{employeeId}/capture", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public KioskAttendanceService.AttendanceResult capture(@AuthenticationPrincipal CustomUserDetails user,
            @PathVariable UUID employeeId, @RequestPart("file") MultipartFile file,
            @RequestParam String idempotencyKey) throws IOException {
        return attendance.capture(employeeId, UUID.fromString(user.getCompanyId()), file.getBytes(),
                file.getOriginalFilename(), file.getContentType(), idempotencyKey, user.getUsername());
    }

    @GetMapping("/{employeeId}/capture-result/{idempotencyKey}")
    public ResponseEntity<KioskAttendanceService.AttendanceResult> captureResult(
            @AuthenticationPrincipal CustomUserDetails user, @PathVariable UUID employeeId,
            @PathVariable String idempotencyKey) {
        KioskAttendanceService.AttendanceResult result = attendance.captureResult(employeeId,
                UUID.fromString(user.getCompanyId()), idempotencyKey);
        return result == null ? ResponseEntity.<KioskAttendanceService.AttendanceResult>notFound().build()
                : ResponseEntity.ok(result);
    }

    @GetMapping("/reviews")
    public java.util.List<KioskAttendanceService.PendingReview> pending(@AuthenticationPrincipal CustomUserDetails user,
            @RequestHeader("X-Admin-Panel-Token") String panelToken) {
        requirePanelToken(user, panelToken);
        return attendance.pending(UUID.fromString(user.getCompanyId()));
    }

    @GetMapping("/reviews/{attemptId}/captured-photo")
    public ResponseEntity<byte[]> capturedPhoto(@AuthenticationPrincipal CustomUserDetails user,
                                                 @PathVariable UUID attemptId,
                                                 @RequestHeader("X-Admin-Panel-Token") String panelToken) {
        requirePanelToken(user, panelToken);
        MediaType type;
        try { type = MediaType.parseMediaType(attendance.capturedPhotoContentType(attemptId, UUID.fromString(user.getCompanyId()))); }
        catch (Exception ignored) { type = MediaType.IMAGE_JPEG; }
        return ResponseEntity.ok().contentType(type)
                .cacheControl(CacheControl.noStore()).header(HttpHeaders.PRAGMA, "no-cache")
                .body(attendance.capturedPhoto(attemptId, UUID.fromString(user.getCompanyId())));
    }

    @PostMapping("/reviews/{attemptId}/decision")
    public KioskAttendanceService.ReviewDecision decision(@AuthenticationPrincipal CustomUserDetails user,
            @PathVariable UUID attemptId, @RequestBody DecisionRequest request,
            @RequestHeader("X-Admin-Panel-Token") String panelToken) {
        requirePanelToken(user, panelToken);
        return attendance.decide(attemptId, UUID.fromString(user.getCompanyId()), user.getUsername(),
                request.accept(), request.reason());
    }

    @GetMapping("/today")
    public java.util.List<java.util.Map<String, Object>> today(@AuthenticationPrincipal CustomUserDetails user,
            @RequestHeader("X-Admin-Panel-Token") String panelToken) {
        requirePanelToken(user, panelToken);
        return attendance.today(UUID.fromString(user.getCompanyId()));
    }

    @GetMapping("/by-date")
    public java.util.List<java.util.Map<String, Object>> attendanceByDate(
            @AuthenticationPrincipal CustomUserDetails user,
            @RequestHeader("X-Admin-Panel-Token") String panelToken,
            @RequestParam LocalDate date,
            @RequestParam(required = false) UUID employeeId) {
        requirePanelToken(user, panelToken);
        return attendance.attendanceForDate(UUID.fromString(user.getCompanyId()), date, employeeId);
    }

    @GetMapping("/month")
    public java.util.List<java.util.Map<String, Object>> month(@AuthenticationPrincipal CustomUserDetails user,
            @RequestParam int year, @RequestParam int month, @RequestHeader("X-Admin-Panel-Token") String panelToken) {
        requirePanelToken(user, panelToken);
        return attendance.monthly(UUID.fromString(user.getCompanyId()), year, month);
    }

    public record DecisionRequest(boolean accept, String reason) {}
    public record ManualAttendanceRequest(UUID employeeId, LocalDate workDate,
                                          LocalTime checkInTime, LocalTime checkOutTime) {}
    public record PayrollRequest(UUID employeeId, LocalDate dateFrom, LocalDate dateTo) {}

    private void requirePanelToken(CustomUserDetails user, String token) {
        if (!jwtService.isAdminPanelTokenValid(token, user.getUsername(), user.getCompanyId()))
            throw new AccessDeniedException("Reauthenticate to use the admin attendance panel");
    }
}
