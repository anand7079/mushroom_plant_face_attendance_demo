package com.mashcod.attendance.face.controller;

import com.mashcod.attendance.employee.EmployeeNotFoundException;
import com.mashcod.attendance.face.service.FaceAttendanceVerificationService;
import com.mashcod.attendance.persistence.entity.AppUser;
import com.mashcod.attendance.persistence.entity.Employee;
import com.mashcod.attendance.persistence.repository.AppUserRepository;
import com.mashcod.attendance.persistence.repository.EmployeeRepository;
import com.mashcod.attendance.security.user.CustomUserDetails;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/attendance/face")
@Tag(name = "Face Attendance Verification", description = "Authenticated face attendance verification APIs")
@SecurityRequirement(name = "bearerAuth")
public class FaceAttendanceController {

    private final FaceAttendanceVerificationService verificationService;
    private final AppUserRepository appUserRepository;
    private final EmployeeRepository employeeRepository;

    public FaceAttendanceController(FaceAttendanceVerificationService verificationService,
                                    AppUserRepository appUserRepository,
                                    EmployeeRepository employeeRepository) {
        this.verificationService = verificationService;
        this.appUserRepository = appUserRepository;
        this.employeeRepository = employeeRepository;
    }

    @Operation(summary = "Verify face attendance", security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Attendance verified"),
            @ApiResponse(responseCode = "400", description = "Invalid capture or validation failed"),
            @ApiResponse(responseCode = "403", description = "Forbidden"),
            @ApiResponse(responseCode = "404", description = "Employee not found or not enrolled"),
            @ApiResponse(responseCode = "503", description = "Face service unavailable")
    })
    @PostMapping(value = "/verify", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<FaceAttendanceVerificationService.VerificationResult> verifyAttendance(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Parameter(description = "Face image file") @RequestPart("file") MultipartFile file,
            @Parameter(description = "Latitude") @RequestParam BigDecimal latitude,
            @Parameter(description = "Longitude") @RequestParam BigDecimal longitude,
            @Parameter(description = "GPS accuracy in meters") @RequestParam(required = false) BigDecimal gpsAccuracyMeters,
            @Parameter(description = "Idempotency key") @RequestParam String idempotencyKey) throws IOException {

        UUID companyId = UUID.fromString(userDetails.getCompanyId());

        AppUser appUser = appUserRepository.findById(UUID.fromString(userDetails.getId()))
                .orElseThrow(() -> new EmployeeNotFoundException(
                        "Employee not found for user: " + userDetails.getUsername()));

        Employee employee = employeeRepository.findByUserId(appUser.getId())
                .orElseThrow(() -> new EmployeeNotFoundException(
                        "Employee not found for user: " + appUser.getId()));

        FaceAttendanceVerificationService.VerificationResult result = verificationService.verifyAttendance(
                employee.getId(), companyId,
                file.getBytes(), file.getOriginalFilename(), file.getContentType(),
                latitude, longitude, gpsAccuracyMeters, idempotencyKey,
                userDetails.getUsername());

        if ("VERIFIED".equals(result.status())) {
            return ResponseEntity.ok(result);
        } else if ("DUPLICATE".equals(result.status())) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(result);
        } else {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(result);
        }
    }
}
