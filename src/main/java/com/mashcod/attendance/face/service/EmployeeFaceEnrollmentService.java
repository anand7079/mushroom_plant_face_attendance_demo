package com.mashcod.attendance.face.service;

import com.mashcod.attendance.face.client.dto.EmbeddingResponse;
import com.mashcod.attendance.face.client.FaceVerificationClient;
import com.mashcod.attendance.face.exception.EmployeeNotEnrolledException;
import com.mashcod.attendance.face.exception.FaceServiceException;
import com.mashcod.attendance.employee.EmployeeNotFoundException;
import com.mashcod.attendance.persistence.entity.AppUser;
import com.mashcod.attendance.persistence.entity.Employee;
import com.mashcod.attendance.persistence.entity.FaceProfile;
import com.mashcod.attendance.persistence.repository.AppUserRepository;
import com.mashcod.attendance.persistence.repository.EmployeeRepository;
import com.mashcod.attendance.persistence.repository.FaceProfileRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
public class EmployeeFaceEnrollmentService {

    private final EmployeeRepository employeeRepository;
    private final FaceProfileRepository faceProfileRepository;
    private final AppUserRepository appUserRepository;
    private final FaceVerificationClient faceVerificationClient;
    private final FaceEncryptionService faceEncryptionService;
    private final JdbcTemplate jdbcTemplate;

    public EmployeeFaceEnrollmentService(EmployeeRepository employeeRepository,
                                         FaceProfileRepository faceProfileRepository,
                                         AppUserRepository appUserRepository,
                                         FaceVerificationClient faceVerificationClient,
                                         FaceEncryptionService faceEncryptionService,
                                         JdbcTemplate jdbcTemplate) {
        this.employeeRepository = employeeRepository;
        this.faceProfileRepository = faceProfileRepository;
        this.appUserRepository = appUserRepository;
        this.faceVerificationClient = faceVerificationClient;
        this.faceEncryptionService = faceEncryptionService;
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional
    public EnrollmentResult enrollFace(UUID employeeId, UUID companyId,
                                       byte[] imageBytes, String filename, String contentType,
                                       String actorEmail) {
        Employee employee = employeeRepository.findByIdAndCompanyId(employeeId, companyId)
                .orElseThrow(() -> new EmployeeNotFoundException("Employee not found: " + employeeId));

        EmbeddingResponse embedding = faceVerificationClient.generateEmbedding(
                imageBytes, filename, contentType);

        if (embedding.getEmbedding() == null || embedding.getEmbedding().isEmpty()) {
            throw new FaceServiceException("Face service returned empty embedding", "EMPTY_EMBEDDING");
        }

        String embeddingJson = embedding.getEmbedding().toString();
        String ciphertext = faceEncryptionService.encrypt(embeddingJson);

        FaceProfile existing = faceProfileRepository.findByEmployeeId(employeeId).orElse(null);

        FaceProfile profile;
        if (existing != null) {
            profile = existing;
            profile.setModelName(embedding.getModel());
            profile.setModelVersion(embedding.getModelVersion());
            profile.setEmbeddingCiphertext(ciphertext);
            profile.setEnrollmentPhotoCiphertext(faceEncryptionService.encryptBytes(imageBytes));
            profile.setEnrollmentPhotoContentType(safeContentType(contentType));
            profile.setEncryptionKeyVersion(faceEncryptionService.getKeyVersion());
            profile.setStatus("ACTIVE");
        } else {
            profile = new FaceProfile();
            profile.setCompanyId(companyId);
            profile.setEmployeeId(employeeId);
            profile.setModelName(embedding.getModel());
            profile.setModelVersion(embedding.getModelVersion());
            profile.setEmbeddingCiphertext(ciphertext);
            profile.setEnrollmentPhotoCiphertext(faceEncryptionService.encryptBytes(imageBytes));
            profile.setEnrollmentPhotoContentType(safeContentType(contentType));
            profile.setEncryptionKeyVersion(faceEncryptionService.getKeyVersion());
            profile.setStatus("ACTIVE");
        }

        FaceProfile saved = faceProfileRepository.save(profile);

        writeAuditLog(companyId, actorEmail, "FACE_ENROLLED", "FACE_PROFILE", saved.getId(),
                "Enrolled face for employee: " + employee.getEmployeeCode());

        return new EnrollmentResult(
                saved.getId(),
                employeeId,
                embedding.getModel(),
                embedding.getModelVersion(),
                embedding.getEmbeddingVersion(),
                embedding.getDimension(),
                "ACTIVE"
        );
    }

    @Transactional(readOnly = true)
    public FaceProfile getActiveFaceProfile(UUID employeeId, UUID companyId) {
        employeeRepository.findByIdAndCompanyId(employeeId, companyId)
                .orElseThrow(() -> new EmployeeNotFoundException("Employee not found: " + employeeId));

        return faceProfileRepository.findByEmployeeIdAndStatus(employeeId, "ACTIVE")
                .orElseThrow(() -> new EmployeeNotEnrolledException(employeeId));
    }

    public String getDecryptedEmbedding(UUID employeeId, UUID companyId) {
        FaceProfile profile = getActiveFaceProfile(employeeId, companyId);
        return faceEncryptionService.decrypt(profile.getEmbeddingCiphertext());
    }

    @Transactional
    public void deactivateFace(UUID employeeId, UUID companyId, String actorEmail) {
        FaceProfile profile = faceProfileRepository.findByEmployeeIdAndStatus(employeeId, "ACTIVE")
                .orElseThrow(() -> new EmployeeNotEnrolledException(employeeId));

        com.mashcod.attendance.persistence.entity.Employee employee =
                employeeRepository.findByIdAndCompanyId(employeeId, companyId)
                        .orElseThrow(() -> new EmployeeNotFoundException("Employee not found: " + employeeId));

        profile.setStatus("INACTIVE");
        faceProfileRepository.save(profile);

        writeAuditLog(companyId, actorEmail, "FACE_DEACTIVATED", "FACE_PROFILE", profile.getId(),
                "Deactivated face for employee: " + employee.getEmployeeCode());
    }

    private void writeAuditLog(UUID companyId, String actorEmail, String action,
                               String entityType, UUID entityId, String reason) {
        UUID actorUserId = null;
        if (actorEmail != null) {
            AppUser actor = appUserRepository.findByCompanyIdAndEmail(companyId, actorEmail.toLowerCase().trim()).orElse(null);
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

    private String safeContentType(String contentType) {
        return contentType != null && (contentType.equals("image/jpeg") || contentType.equals("image/png"))
                ? contentType : "image/jpeg";
    }

    public record EnrollmentResult(
            UUID profileId,
            UUID employeeId,
            String modelName,
            String modelVersion,
            int embeddingVersion,
            int dimension,
            String status
    ) {}
}
