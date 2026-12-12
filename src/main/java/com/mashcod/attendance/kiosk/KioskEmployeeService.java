package com.mashcod.attendance.kiosk;

import com.mashcod.attendance.face.exception.EmployeeNotEnrolledException;
import com.mashcod.attendance.face.service.FaceEncryptionService;
import com.mashcod.attendance.face.service.EmployeeFaceEnrollmentService;
import com.mashcod.attendance.employee.EmployeeService;
import com.mashcod.attendance.employee.dto.CreateEmployeeRequest;
import com.mashcod.attendance.employee.dto.EmployeeResponse;
import com.mashcod.attendance.persistence.entity.Employee;
import com.mashcod.attendance.persistence.entity.FaceProfile;
import com.mashcod.attendance.persistence.repository.EmployeeRepository;
import com.mashcod.attendance.persistence.repository.FaceProfileRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
public class KioskEmployeeService {
    private final EmployeeRepository employeeRepository;
    private final FaceProfileRepository faceProfileRepository;
    private final FaceEncryptionService encryptionService;
    private final KioskAttendanceService attendanceService;
    private final EmployeeService employeeService;
    private final EmployeeFaceEnrollmentService enrollmentService;

    public KioskEmployeeService(EmployeeRepository employeeRepository,
                                FaceProfileRepository faceProfileRepository,
                                FaceEncryptionService encryptionService,
                                KioskAttendanceService attendanceService,
                                EmployeeService employeeService,
                                EmployeeFaceEnrollmentService enrollmentService) {
        this.employeeRepository = employeeRepository;
        this.faceProfileRepository = faceProfileRepository;
        this.encryptionService = encryptionService;
        this.attendanceService = attendanceService;
        this.employeeService = employeeService;
        this.enrollmentService = enrollmentService;
    }

    @Transactional(readOnly = true)
    public List<KioskEmployeeResponse> list(UUID companyId) {
        List<KioskEmployeeResponse> result = new ArrayList<>();
        for (Employee employee : employeeRepository.findByCompanyIdAndStatusOrderByEmployeeCodeAsc(companyId, "ACTIVE")) {
            FaceProfile profile = faceProfileRepository.findByEmployeeIdAndStatus(employee.getId(), "ACTIVE").orElse(null);
            if (profile == null || profile.getEnrollmentPhotoCiphertext() == null) continue;
            KioskAttendanceService.KioskState state = attendanceService.state(employee.getId(), companyId);
            result.add(new KioskEmployeeResponse(employee.getId(), employee.getEmployeeCode(), employee.getFullName(),
                    result.size() + 1, "/api/v1/admin/kiosk/employees/" + employee.getId() + "/photo",
                    state.nextEventType(), state.eligibleAt(), state.checkInTime(), state.checkOutTime(),
                    "DAY_COMPLETE".equals(state.state()), state.captureAllowed(), state.state()));
        }
        return result;
    }

    @Transactional(readOnly = true)
    public List<EmployeeOption> options(UUID companyId) {
        return employeeRepository.findByCompanyIdAndStatusOrderByEmployeeCodeAsc(companyId, "ACTIVE").stream()
                .map(employee -> new EmployeeOption(employee.getId(), employee.getEmployeeCode(), employee.getFullName()))
                .toList();
    }

    @Transactional
    public EmployeeCreation create(CreateEmployeeRequest request, UUID companyId, String actorEmail,
                                   byte[] photo, String filename, String contentType) {
        EmployeeResponse employee = employeeService.createEmployee(request, actorEmail, companyId);
        boolean faceEnrolled = photo != null && photo.length > 0;
        if (faceEnrolled) {
            enrollmentService.enrollFace(employee.getId(), companyId, photo, filename, contentType, actorEmail);
        }
        return new EmployeeCreation(employee, faceEnrolled);
    }

    @Transactional
    public EmployeeFaceEnrollmentService.EnrollmentResult replacePhoto(UUID employeeId, UUID companyId,
            String actorEmail, byte[] photo, String filename, String contentType) {
        if (photo == null || photo.length == 0) throw new IllegalArgumentException("A new face photo is required");
        if (employeeRepository.findByIdAndCompanyId(employeeId, companyId).isEmpty())
            throw new IllegalArgumentException("Employee not found");
        return enrollmentService.enrollFace(employeeId, companyId, photo, filename, contentType, actorEmail);
    }

    @Transactional(readOnly = true)
    public byte[] photo(UUID employeeId, UUID companyId) {
        FaceProfile profile = faceProfileRepository.findByEmployeeIdAndStatus(employeeId, "ACTIVE")
                .orElseThrow(() -> new EmployeeNotEnrolledException(employeeId));
        if (profile.getCompanyId() == null || !profile.getCompanyId().equals(companyId)
                || profile.getEnrollmentPhotoCiphertext() == null) {
            throw new EmployeeNotEnrolledException(employeeId);
        }
        return encryptionService.decryptBytes(profile.getEnrollmentPhotoCiphertext());
    }

    @Transactional(readOnly = true)
    public String photoContentType(UUID employeeId, UUID companyId) {
        FaceProfile profile = faceProfileRepository.findByEmployeeIdAndStatus(employeeId, "ACTIVE")
                .filter(p -> companyId.equals(p.getCompanyId()))
                .orElseThrow(() -> new EmployeeNotEnrolledException(employeeId));
        return profile.getEnrollmentPhotoContentType();
    }

    public record EmployeeOption(UUID id, String employeeCode, String fullName) {}
    public record EmployeeCreation(EmployeeResponse employee, boolean faceEnrolled) {}
}
