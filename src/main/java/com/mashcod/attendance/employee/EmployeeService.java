package com.mashcod.attendance.employee;

import com.mashcod.attendance.employee.dto.CreateEmployeeRequest;
import com.mashcod.attendance.employee.dto.EmployeeResponse;
import com.mashcod.attendance.employee.dto.EmployeeSummaryResponse;
import com.mashcod.attendance.employee.dto.EmployeeAccountResponse;
import com.mashcod.attendance.employee.dto.ProvisionEmployeeAccountRequest;
import com.mashcod.attendance.employee.dto.UpdateEmployeeRequest;
import com.mashcod.attendance.persistence.entity.AppUser;
import com.mashcod.attendance.persistence.entity.Company;
import com.mashcod.attendance.persistence.entity.Employee;
import com.mashcod.attendance.persistence.repository.AppUserRepository;
import com.mashcod.attendance.persistence.repository.CompanyRepository;
import com.mashcod.attendance.persistence.repository.EmployeeRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class EmployeeService {

    private static final int MAX_PAGE_SIZE = 50;
    private static final List<String> ALLOWED_SORT_FIELDS = List.of("employeeCode", "fullName", "status", "createdAt", "updatedAt");

    private final EmployeeRepository employeeRepository;
    private final CompanyRepository companyRepository;
    private final AppUserRepository appUserRepository;
    private final JdbcTemplate jdbcTemplate;
    private final PasswordEncoder passwordEncoder;
    private final int maxActiveEmployees;

    public EmployeeService(EmployeeRepository employeeRepository,
                           CompanyRepository companyRepository,
                           AppUserRepository appUserRepository,
                           JdbcTemplate jdbcTemplate,
                           PasswordEncoder passwordEncoder,
                           @Value("${app.employee.max-active-employees:10}") int maxActiveEmployees) {
        this.employeeRepository = employeeRepository;
        this.companyRepository = companyRepository;
        this.appUserRepository = appUserRepository;
        this.jdbcTemplate = jdbcTemplate;
        this.passwordEncoder = passwordEncoder;
        this.maxActiveEmployees = maxActiveEmployees;
    }

    @Transactional
    public EmployeeAccountResponse provisionEmployeeAccount(UUID employeeId,
                                                           ProvisionEmployeeAccountRequest request,
                                                           String actorEmail,
                                                           UUID companyId) {
        Employee employee = employeeRepository.findByIdAndCompanyIdForUpdate(employeeId, companyId)
                .orElseThrow(() -> new EmployeeNotFoundException("Employee not found: " + employeeId));

        if (!"ACTIVE".equals(employee.getStatus())) {
            throw new IllegalArgumentException("Cannot provision a login account for an inactive employee");
        }
        if (employee.getUserId() != null) {
            throw new EmployeeAccountAlreadyExistsException(
                    "Employee already has a login account: " + employeeId);
        }

        String email = request.getEmail().trim().toLowerCase();
        if (appUserRepository.findByCompanyIdAndEmail(companyId, email).isPresent()) {
            throw new AccountEmailAlreadyExistsException("An account already exists for this email");
        }

        AppUser account = new AppUser();
        account.setCompanyId(companyId);
        account.setEmail(email);
        account.setPasswordHash(passwordEncoder.encode(request.getPassword()));
        account.setRole("EMPLOYEE");
        account.setStatus("ACTIVE");
        AppUser savedAccount = appUserRepository.save(account);

        employee.setUserId(savedAccount.getId());
        employeeRepository.save(employee);

        writeAuditLog(companyId, actorEmail, "EMPLOYEE_ACCOUNT_PROVISIONED", "APP_USER",
                savedAccount.getId(), "Provisioned login account for employee: " + employee.getEmployeeCode());

        return new EmployeeAccountResponse(savedAccount.getId(), employeeId, email,
                savedAccount.getRole(), savedAccount.getStatus());
    }

    @Transactional
    public EmployeeResponse createEmployee(CreateEmployeeRequest request, String actorEmail, UUID companyId) {
        if (request.getJoiningDate() == null) {
            throw new IllegalArgumentException("Joining date is required");
        }
        String employeeCode = request.getEmployeeCode() != null ? request.getEmployeeCode().trim() : "";

        if (employeeRepository.existsByCompanyIdAndEmployeeCode(companyId, employeeCode)) {
            throw new EmployeeCodeAlreadyExistsException("Employee code already exists: " + employeeCode);
        }

        Company company = companyRepository.findByIdForUpdate(companyId)
                .orElseThrow(() -> new EmployeeNotFoundException("Company not found: " + companyId));

        long activeCount = employeeRepository.countByCompanyIdAndStatus(companyId, "ACTIVE");
        if (activeCount >= maxActiveEmployees) {
            throw new ActiveEmployeeLimitReachedException(
                    "Maximum " + maxActiveEmployees + " active employees reached for company"
            );
        }

        Employee employee = new Employee();
        employee.setCompanyId(companyId);
        employee.setEmployeeCode(employeeCode);
        employee.setFullName(request.getFullName());
        employee.setDepartment(request.getDepartment());
        employee.setDesignation(request.getDesignation());
        employee.setJoiningDate(request.getJoiningDate());
        employee.setInitialPaidThrough(request.getJoiningDate().minusDays(1));
        EmployeeRateService.apply(employee, request.getRateType(), request.getRateAmount());
        employee.setStatus("ACTIVE");

        Employee saved = employeeRepository.save(employee);

        writeAuditLog(companyId, actorEmail, "EMPLOYEE_CREATED", "EMPLOYEE", saved.getId(),
                "Created employee: " + employeeCode);

        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public Page<EmployeeSummaryResponse> listEmployees(int page, int size, String sort, Boolean active, UUID companyId) {
        if (page < 0) {
            throw new IllegalArgumentException("Page must not be negative");
        }
        if (size <= 0) {
            throw new IllegalArgumentException("Size must be positive");
        }
        if (size > MAX_PAGE_SIZE) {
            size = MAX_PAGE_SIZE;
        }

        Sort sortObj = Sort.unsorted();
        if (sort != null && !sort.isBlank()) {
            String[] parts = sort.split(",", 2);
            String field = parts[0].trim();
            if (!ALLOWED_SORT_FIELDS.contains(field)) {
                throw new IllegalArgumentException("Invalid sort field: " + field);
            }
            Sort.Direction direction = parts.length > 1 && parts[1].trim().equalsIgnoreCase("desc")
                    ? Sort.Direction.DESC : Sort.Direction.ASC;
            sortObj = Sort.by(direction, field);
        }

        Pageable pageable = PageRequest.of(page, size, sortObj);

        Page<Employee> employeePage;
        if (active != null) {
            String status = active ? "ACTIVE" : "INACTIVE";
            employeePage = employeeRepository.findByCompanyIdAndStatusOrderByCreatedAtDesc(
                    companyId, status, pageable
            );
        } else {
            employeePage = employeeRepository.findByCompanyId(companyId, pageable);
        }

        return employeePage.map(this::toSummaryResponse);
    }

    @Transactional(readOnly = true)
    public EmployeeResponse getEmployee(UUID employeeId, UUID companyId) {
        Employee employee = employeeRepository.findByIdAndCompanyId(employeeId, companyId)
                .orElseThrow(() -> new EmployeeNotFoundException("Employee not found: " + employeeId));
        return toResponse(employee);
    }

    @Transactional
    public EmployeeResponse updateEmployee(UUID employeeId, UpdateEmployeeRequest request,
                                           String actorEmail, UUID companyId) {
        Employee employee = employeeRepository.findByIdAndCompanyId(employeeId, companyId)
                .orElseThrow(() -> new EmployeeNotFoundException("Employee not found: " + employeeId));

        employee.setFullName(request.getFullName());
        employee.setDepartment(request.getDepartment());
        employee.setDesignation(request.getDesignation());
        if (request.getJoiningDate() != null && !request.getJoiningDate().equals(employee.getJoiningDate())) {
            Integer payments = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM employee_payments WHERE company_id=? AND employee_id=?",
                    Integer.class, companyId, employeeId);
            employee.setJoiningDate(request.getJoiningDate());
            if (payments != null && payments == 0) {
                employee.setInitialPaidThrough(request.getJoiningDate().minusDays(1));
            }
        }

        Employee saved = employeeRepository.save(employee);

        writeAuditLog(companyId, actorEmail, "EMPLOYEE_UPDATED", "EMPLOYEE", employeeId,
                "Updated employee: " + employee.getEmployeeCode());

        return toResponse(saved);
    }

    @Transactional
    public EmployeeResponse deactivateEmployee(UUID employeeId, String actorEmail, UUID companyId) {
        Employee employee = employeeRepository.findByIdAndCompanyId(employeeId, companyId)
                .orElseThrow(() -> new EmployeeNotFoundException("Employee not found: " + employeeId));

        if ("INACTIVE".equals(employee.getStatus())) {
            return toResponse(employee);
        }

        employee.setStatus("INACTIVE");

        if (employee.getUserId() != null) {
            AppUser appUser = appUserRepository.findById(employee.getUserId())
                    .orElse(null);
            if (appUser != null) {
                appUser.setStatus("INACTIVE");
                appUserRepository.save(appUser);
            }
        }

        Employee saved = employeeRepository.save(employee);

        writeAuditLog(companyId, actorEmail, "EMPLOYEE_DEACTIVATED", "EMPLOYEE", employeeId,
                "Deactivated employee: " + employee.getEmployeeCode());

        return toResponse(saved);
    }

    @Transactional
    public EmployeeResponse activateEmployee(UUID employeeId, String actorEmail, UUID companyId) {
        Employee employee = employeeRepository.findByIdAndCompanyId(employeeId, companyId)
                .orElseThrow(() -> new EmployeeNotFoundException("Employee not found: " + employeeId));

        if ("ACTIVE".equals(employee.getStatus())) {
            return toResponse(employee);
        }

        Company company = companyRepository.findByIdForUpdate(companyId)
                .orElseThrow(() -> new EmployeeNotFoundException("Company not found: " + companyId));

        long activeCount = employeeRepository.countByCompanyIdAndStatus(companyId, "ACTIVE");
        if (activeCount >= maxActiveEmployees) {
            throw new ActiveEmployeeLimitReachedException(
                    "Maximum " + maxActiveEmployees + " active employees reached for company"
            );
        }

        employee.setStatus("ACTIVE");

        if (employee.getUserId() != null) {
            AppUser appUser = appUserRepository.findById(employee.getUserId())
                    .orElse(null);
            if (appUser != null) {
                appUser.setStatus("ACTIVE");
                appUserRepository.save(appUser);
            }
        }

        Employee saved = employeeRepository.save(employee);

        writeAuditLog(companyId, actorEmail, "EMPLOYEE_ACTIVATED", "EMPLOYEE", employeeId,
                "Activated employee: " + employee.getEmployeeCode());

        return toResponse(saved);
    }

    private EmployeeResponse toResponse(Employee employee) {
        EmployeeResponse response = new EmployeeResponse();
        response.setId(employee.getId());
        response.setEmployeeCode(employee.getEmployeeCode());
        response.setFullName(employee.getFullName());
        response.setDepartment(employee.getDepartment());
        response.setDesignation(employee.getDesignation());
        response.setJoiningDate(employee.getJoiningDate());
        response.setStatus(employee.getStatus());
        response.setActive("ACTIVE".equals(employee.getStatus()));
        response.setCreatedAt(employee.getCreatedAt());
        response.setUpdatedAt(employee.getUpdatedAt());
        return response;
    }

    private EmployeeSummaryResponse toSummaryResponse(Employee employee) {
        EmployeeSummaryResponse response = new EmployeeSummaryResponse();
        response.setId(employee.getId());
        response.setEmployeeCode(employee.getEmployeeCode());
        response.setFullName(employee.getFullName());
        response.setStatus(employee.getStatus());
        response.setActive("ACTIVE".equals(employee.getStatus()));
        response.setUpdatedAt(employee.getUpdatedAt());
        return response;
    }

    private void writeAuditLog(UUID companyId, String actorEmail, String action,
                               String entityType, UUID entityId, String reason) {
        UUID actorUserId = null;
        if (actorEmail != null) {
            AppUser actor = appUserRepository.findByCompanyIdAndEmail(companyId, actorEmail.toLowerCase().trim())
                    .orElse(null);
            if (actor != null) {
                actorUserId = actor.getId();
            }
        }
        jdbcTemplate.update(
                "INSERT INTO audit_logs (id, company_id, actor_user_id, action, entity_type, entity_id, reason, metadata) " +
                        "VALUES (gen_random_uuid(), ?, ?, ?, ?, ?, ?, ?::jsonb)",
                companyId, actorUserId, action, entityType, entityId, reason, "{}"
        );
    }
}
