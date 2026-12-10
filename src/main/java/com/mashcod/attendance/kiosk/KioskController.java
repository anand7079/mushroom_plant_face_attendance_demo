package com.mashcod.attendance.kiosk;

import com.mashcod.attendance.security.user.CustomUserDetails;
import com.mashcod.attendance.security.jwt.JwtService;
import com.mashcod.attendance.employee.dto.CreateEmployeeRequest;
import com.mashcod.attendance.face.service.EmployeeFaceEnrollmentService;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import java.io.IOException;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/kiosk")
public class KioskController {
    private final KioskEmployeeService employees;
    private final EmployeeRemovalService employeeRemoval;
    private final JwtService jwtService;

    public KioskController(KioskEmployeeService employees, EmployeeRemovalService employeeRemoval, JwtService jwtService) {
        this.employees = employees;
        this.employeeRemoval = employeeRemoval;
        this.jwtService = jwtService;
    }

    @GetMapping("/employees")
    public List<KioskEmployeeResponse> employees(@AuthenticationPrincipal CustomUserDetails user) {
        return employees.list(UUID.fromString(user.getCompanyId()));
    }

    @GetMapping("/employee-options")
    public List<KioskEmployeeService.EmployeeOption> employeeOptions(
            @AuthenticationPrincipal CustomUserDetails user,
            @RequestHeader("X-Admin-Panel-Token") String panelToken) {
        requirePanelToken(user, panelToken);
        return employees.options(UUID.fromString(user.getCompanyId()));
    }

    @PostMapping(value = "/employees", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public KioskEmployeeService.EmployeeCreation createEmployee(
            @AuthenticationPrincipal CustomUserDetails user,
            @RequestHeader("X-Admin-Panel-Token") String panelToken,
            @RequestPart("employee") CreateEmployeeRequest request,
            @RequestPart(value = "file", required = false) MultipartFile file) throws IOException {
        requirePanelToken(user, panelToken);
        return employees.create(request, UUID.fromString(user.getCompanyId()), user.getUsername(),
                file == null || file.isEmpty() ? null : file.getBytes(),
                file == null ? null : file.getOriginalFilename(), file == null ? null : file.getContentType());
    }

    @PostMapping(value = "/employees/{employeeId}/photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public EmployeeFaceEnrollmentService.EnrollmentResult replaceEmployeePhoto(
            @AuthenticationPrincipal CustomUserDetails user,
            @RequestHeader("X-Admin-Panel-Token") String panelToken,
            @PathVariable UUID employeeId,
            @RequestPart("file") MultipartFile file) throws IOException {
        requirePanelToken(user, panelToken);
        return employees.replacePhoto(employeeId, UUID.fromString(user.getCompanyId()), user.getUsername(),
                file.getBytes(), file.getOriginalFilename(), file.getContentType());
    }

    @PostMapping("/employees/{employeeId}/remove")
    public ResponseEntity<byte[]> removeEmployee(@AuthenticationPrincipal CustomUserDetails user,
                                                  @RequestHeader("X-Admin-Panel-Token") String panelToken,
                                                  @PathVariable UUID employeeId) {
        requirePanelToken(user, panelToken);
        EmployeeRemovalService.RemovalReport report = employeeRemoval.remove(employeeId,
                UUID.fromString(user.getCompanyId()), user.getUsername());
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"" + report.filename() + "\"")
                .body(report.pdf());
    }

    @GetMapping("/employees/{employeeId}/photo")
    public ResponseEntity<byte[]> photo(@AuthenticationPrincipal CustomUserDetails user,
                                        @PathVariable UUID employeeId) {
        MediaType type;
        try { type = MediaType.parseMediaType(employees.photoContentType(employeeId, UUID.fromString(user.getCompanyId()))); }
        catch (Exception ignored) { type = MediaType.IMAGE_JPEG; }
        return ResponseEntity.ok().contentType(type)
                .cacheControl(CacheControl.noStore())
                .header(HttpHeaders.PRAGMA, "no-cache")
                .body(employees.photo(employeeId, UUID.fromString(user.getCompanyId())));
    }

    private void requirePanelToken(CustomUserDetails user, String token) {
        if (!jwtService.isAdminPanelTokenValid(token, user.getUsername(), user.getCompanyId()))
            throw new AccessDeniedException("Reauthenticate to use the admin attendance panel");
    }
}
