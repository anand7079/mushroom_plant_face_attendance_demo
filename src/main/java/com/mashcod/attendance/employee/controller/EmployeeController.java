package com.mashcod.attendance.employee.controller;

import com.mashcod.attendance.employee.EmployeeService;
import com.mashcod.attendance.employee.dto.CreateEmployeeRequest;
import com.mashcod.attendance.employee.dto.EmployeeResponse;
import com.mashcod.attendance.employee.dto.EmployeeSummaryResponse;
import com.mashcod.attendance.employee.dto.UpdateEmployeeRequest;
import com.mashcod.attendance.security.user.CustomUserDetails;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/employees")
@Tag(name = "Employee Management", description = "Admin-protected employee lifecycle APIs")
@SecurityRequirement(name = "bearerAuth")
public class EmployeeController {

    private final EmployeeService employeeService;

    public EmployeeController(EmployeeService employeeService) {
        this.employeeService = employeeService;
    }

    @Operation(summary = "Create a new employee", security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
            @ApiResponse(responseCode = "201", description = "Employee created"),
            @ApiResponse(responseCode = "400", description = "Validation failed"),
            @ApiResponse(responseCode = "403", description = "Forbidden - ADMIN required"),
            @ApiResponse(responseCode = "409", description = "Duplicate employee code or active limit reached")
    })
    @PostMapping
    public ResponseEntity<EmployeeResponse> createEmployee(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody CreateEmployeeRequest request) {
        UUID companyId = UUID.fromString(userDetails.getCompanyId());
        EmployeeResponse response = employeeService.createEmployee(
                request, userDetails.getUsername(), companyId);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @Operation(summary = "List employees with pagination and filters", security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Paginated employee list"),
            @ApiResponse(responseCode = "400", description = "Invalid pagination parameters"),
            @ApiResponse(responseCode = "403", description = "Forbidden - ADMIN required")
    })
    @GetMapping
    public ResponseEntity<Page<EmployeeSummaryResponse>> listEmployees(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(required = false) String sort,
            @RequestParam(required = false) Boolean active) {
        UUID companyId = UUID.fromString(userDetails.getCompanyId());
        Page<EmployeeSummaryResponse> result = employeeService.listEmployees(
                page, size, sort, active, companyId);
        return ResponseEntity.ok(result);
    }

    @Operation(summary = "Get employee by ID", security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Employee details"),
            @ApiResponse(responseCode = "403", description = "Forbidden - ADMIN required"),
            @ApiResponse(responseCode = "404", description = "Employee not found")
    })
    @GetMapping("/{employeeId}")
    public ResponseEntity<EmployeeResponse> getEmployee(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Parameter(description = "Employee UUID") @PathVariable UUID employeeId) {
        UUID companyId = UUID.fromString(userDetails.getCompanyId());
        EmployeeResponse response = employeeService.getEmployee(employeeId, companyId);
        return ResponseEntity.ok(response);
    }

    @Operation(summary = "Update employee details", security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Employee updated"),
            @ApiResponse(responseCode = "400", description = "Validation failed"),
            @ApiResponse(responseCode = "403", description = "Forbidden - ADMIN required"),
            @ApiResponse(responseCode = "404", description = "Employee not found")
    })
    @PutMapping("/{employeeId}")
    public ResponseEntity<EmployeeResponse> updateEmployee(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Parameter(description = "Employee UUID") @PathVariable UUID employeeId,
            @Valid @RequestBody UpdateEmployeeRequest request) {
        UUID companyId = UUID.fromString(userDetails.getCompanyId());
        EmployeeResponse response = employeeService.updateEmployee(
                employeeId, request, userDetails.getUsername(), companyId);
        return ResponseEntity.ok(response);
    }

    @Operation(summary = "Deactivate employee", security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Employee deactivated"),
            @ApiResponse(responseCode = "403", description = "Forbidden - ADMIN required"),
            @ApiResponse(responseCode = "404", description = "Employee not found")
    })
    @PatchMapping("/{employeeId}/deactivate")
    public ResponseEntity<EmployeeResponse> deactivateEmployee(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Parameter(description = "Employee UUID") @PathVariable UUID employeeId) {
        UUID companyId = UUID.fromString(userDetails.getCompanyId());
        EmployeeResponse response = employeeService.deactivateEmployee(
                employeeId, userDetails.getUsername(), companyId);
        return ResponseEntity.ok(response);
    }

    @Operation(summary = "Activate employee", security = @SecurityRequirement(name = "bearerAuth"))
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Employee activated"),
            @ApiResponse(responseCode = "403", description = "Forbidden - ADMIN required"),
            @ApiResponse(responseCode = "404", description = "Employee not found"),
            @ApiResponse(responseCode = "409", description = "Active employee limit reached")
    })
    @PatchMapping("/{employeeId}/activate")
    public ResponseEntity<EmployeeResponse> activateEmployee(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Parameter(description = "Employee UUID") @PathVariable UUID employeeId) {
        UUID companyId = UUID.fromString(userDetails.getCompanyId());
        EmployeeResponse response = employeeService.activateEmployee(
                employeeId, userDetails.getUsername(), companyId);
        return ResponseEntity.ok(response);
    }
}
