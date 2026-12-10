package com.mashcod.attendance.kiosk;

import com.mashcod.attendance.security.user.CustomUserDetails;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/kiosk")
public class KioskController {
    private final KioskEmployeeService employees;

    public KioskController(KioskEmployeeService employees) { this.employees = employees; }

    @GetMapping("/employees")
    public List<KioskEmployeeResponse> employees(@AuthenticationPrincipal CustomUserDetails user) {
        return employees.list(UUID.fromString(user.getCompanyId()));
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
}
