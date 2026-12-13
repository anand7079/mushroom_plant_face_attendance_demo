package com.mashcod.attendance.face.service;

import com.mashcod.attendance.face.client.FaceVerificationClient;
import com.mashcod.attendance.face.client.dto.EmbeddingResponse;
import com.mashcod.attendance.face.client.dto.LivenessCheckResponse;
import com.mashcod.attendance.face.client.dto.VerifyRequest;
import com.mashcod.attendance.face.client.dto.VerifyResponse;
import com.mashcod.attendance.face.exception.EmployeeNotEnrolledException;
import com.mashcod.attendance.face.exception.FaceServiceException;
import com.mashcod.attendance.face.exception.FaceVerificationFailedException;
import com.mashcod.attendance.employee.EmployeeNotFoundException;
import com.mashcod.attendance.persistence.entity.AppUser;
import com.mashcod.attendance.persistence.entity.AttendanceEvent;
import com.mashcod.attendance.persistence.entity.Employee;
import com.mashcod.attendance.persistence.entity.FaceProfile;
import com.mashcod.attendance.persistence.entity.Office;
import com.mashcod.attendance.persistence.repository.AppUserRepository;
import com.mashcod.attendance.persistence.repository.AttendanceEventRepository;
import com.mashcod.attendance.persistence.repository.EmployeeRepository;
import com.mashcod.attendance.persistence.repository.FaceProfileRepository;
import com.mashcod.attendance.persistence.repository.OfficeRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.util.UUID;

@Service
public class FaceAttendanceVerificationService {

    private static final double EARTH_RADIUS_METERS = 6371000.0;

    private final EmployeeRepository employeeRepository;
    private final FaceProfileRepository faceProfileRepository;
    private final OfficeRepository officeRepository;
    private final AttendanceEventRepository attendanceEventRepository;
    private final AppUserRepository appUserRepository;
    private final FaceVerificationClient faceVerificationClient;
    private final FaceEncryptionService faceEncryptionService;
    private final JdbcTemplate jdbcTemplate;

    public FaceAttendanceVerificationService(EmployeeRepository employeeRepository,
                                             FaceProfileRepository faceProfileRepository,
                                             OfficeRepository officeRepository,
                                             AttendanceEventRepository attendanceEventRepository,
                                             AppUserRepository appUserRepository,
                                             FaceVerificationClient faceVerificationClient,
                                             FaceEncryptionService faceEncryptionService,
                                             JdbcTemplate jdbcTemplate) {
        this.employeeRepository = employeeRepository;
        this.faceProfileRepository = faceProfileRepository;
        this.officeRepository = officeRepository;
        this.attendanceEventRepository = attendanceEventRepository;
        this.appUserRepository = appUserRepository;
        this.faceVerificationClient = faceVerificationClient;
        this.faceEncryptionService = faceEncryptionService;
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional
    public VerificationResult verifyAttendance(UUID employeeId, UUID companyId,
                                               byte[] imageBytes, String filename, String contentType,
                                               BigDecimal latitude, BigDecimal longitude,
                                               BigDecimal gpsAccuracyMeters, String idempotencyKey,
                                               String actorEmail) {
        // Idempotency check
        if (attendanceEventRepository.findByIdempotencyKey(idempotencyKey).isPresent()) {
            return new VerificationResult("DUPLICATE", null, null, null, "Duplicate attendance submission");
        }

        // 1. Validate employee
        Employee employee = employeeRepository.findByIdAndCompanyId(employeeId, companyId)
                .orElseThrow(() -> new EmployeeNotFoundException("Employee not found: " + employeeId));

        if (!"ACTIVE".equals(employee.getStatus())) {
            return new VerificationResult("REJECTED", null, null, null, "Employee is not active");
        }

        // 2. Check face enrollment
        FaceProfile profile = faceProfileRepository.findByEmployeeIdAndStatus(employeeId, "ACTIVE")
                .orElseThrow(() -> new EmployeeNotEnrolledException(employeeId));

        // 3. Validate GPS/geofence against office
        Office office = officeRepository.findFirstByCompanyId(companyId)
                .orElseThrow(() -> new FaceServiceException("No office configured for company", "NO_OFFICE_CONFIGURED"));

        GpsResult gpsResult = validateGps(latitude, longitude, gpsAccuracyMeters, office);

        // 4. Run liveness check
        LivenessCheckResponse liveness = faceVerificationClient.checkLiveness(
                imageBytes, filename, contentType);

        if (liveness.getLiveness() == null || !"PASS".equals(liveness.getLiveness().getStatus())) {
            String reason = liveness.getLiveness() != null
                    ? liveness.getLiveness().getReasonCode()
                    : "LIVENESS_CHECK_FAILED";
            return new VerificationResult("REJECTED", null, null, null, reason);
        }

        // 5. Generate probe embedding
        EmbeddingResponse probeEmbedding = faceVerificationClient.generateEmbedding(
                imageBytes, filename, contentType);

        if (probeEmbedding.getEmbedding() == null || probeEmbedding.getEmbedding().isEmpty()) {
            throw new FaceServiceException("Face service returned empty embedding", "EMPTY_EMBEDDING");
        }

        // 6. Decrypt enrolled embedding
        String enrolledJson = faceEncryptionService.decrypt(profile.getEmbeddingCiphertext());

        // 7. Compare embeddings
        VerifyRequest verifyRequest = new VerifyRequest();
        verifyRequest.setModel(profile.getModelName());
        verifyRequest.setModelVersion(profile.getModelVersion());
        verifyRequest.setEmbeddingVersion(1);
        verifyRequest.setEnrolledEmbedding(parseEmbedding(enrolledJson));
        verifyRequest.setProbeEmbedding(probeEmbedding.getEmbedding());

        VerifyResponse verifyResponse = faceVerificationClient.verifyEmbeddings(verifyRequest);

        // 8. Apply attendance policy
        boolean faceMatch = verifyResponse.isMatch();
        Double similarity = verifyResponse.getSimilarity();

        if (!faceMatch) {
            persistAttendance(employeeId, companyId, office.getId(), latitude, longitude,
                    gpsAccuracyMeters, BigDecimal.valueOf(gpsResult.distanceMeters()), false, similarity,
                    idempotencyKey, "MOBILE_WEB", "IDENTITY_MISMATCH");
            return new VerificationResult("REJECTED", faceMatch, similarity, BigDecimal.valueOf(gpsResult.distanceMeters()),
                    "Identity mismatch");
        }

        if (!gpsResult.withinRadius()) {
            persistAttendance(employeeId, companyId, office.getId(), latitude, longitude,
                    gpsAccuracyMeters, BigDecimal.valueOf(gpsResult.distanceMeters()), true, similarity,
                    idempotencyKey, "MOBILE_WEB", "OUTSIDE_GEOFENCE");
            return new VerificationResult("REJECTED", faceMatch, similarity, BigDecimal.valueOf(gpsResult.distanceMeters()),
                    "OUTSIDE_GEOFENCE");
        }

        // All checks passed
        persistAttendance(employeeId, companyId, office.getId(), latitude, longitude,
                gpsAccuracyMeters, BigDecimal.valueOf(gpsResult.distanceMeters()), true, similarity,
                idempotencyKey, "MOBILE_WEB", null);

        writeAuditLog(companyId, actorEmail, "ATTENDANCE_VERIFIED", "ATTENDANCE_EVENT", null,
                "Face verified for employee: " + employee.getEmployeeCode());

        return new VerificationResult("VERIFIED", faceMatch, similarity, BigDecimal.valueOf(gpsResult.distanceMeters()), null);
    }

    private GpsResult validateGps(BigDecimal latitude, BigDecimal longitude,
                                  BigDecimal gpsAccuracyMeters, Office office) {
        double distanceMeters = haversineDistance(
                latitude.doubleValue(), longitude.doubleValue(),
                office.getLatitude().doubleValue(), office.getLongitude().doubleValue());

        boolean withinRadius = distanceMeters <= office.getAllowedRadiusMeters();

        boolean accuracyValid = gpsAccuracyMeters == null
                || gpsAccuracyMeters.doubleValue() <= office.getMaxGpsAccuracyMeters();

        return new GpsResult(distanceMeters, withinRadius && accuracyValid);
    }

    private double haversineDistance(double lat1, double lon1, double lat2, double lon2) {
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        double c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return EARTH_RADIUS_METERS * c;
    }

    private java.util.List<Double> parseEmbedding(String json) {
        // Parse JSON array string like "[0.1, 0.2, ...]"
        String trimmed = json.trim();
        if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
            trimmed = trimmed.substring(1, trimmed.length() - 1);
        }
        if (trimmed.isBlank()) {
            return java.util.List.of();
        }
        String[] parts = trimmed.split(",");
        java.util.List<Double> result = new java.util.ArrayList<>(parts.length);
        for (String part : parts) {
            result.add(Double.parseDouble(part.trim()));
        }
        return result;
    }

    private void persistAttendance(UUID employeeId, UUID companyId, UUID officeId,
                                   BigDecimal latitude, BigDecimal longitude,
                                   BigDecimal gpsAccuracyMeters, BigDecimal distanceMeters,
                                   boolean faceMatch, Double faceMatchScore,
                                   String idempotencyKey, String source, String reasonCode) {
        AttendanceEvent event = new AttendanceEvent();
        event.setCompanyId(companyId);
        event.setEmployeeId(employeeId);
        event.setOfficeId(officeId);
        event.setEventType("CHECK_IN");
        event.setEventTime(OffsetDateTime.now());
        event.setLatitude(latitude);
        event.setLongitude(longitude);
        event.setGpsAccuracyMeters(gpsAccuracyMeters);
        event.setDistanceFromOfficeMeters(distanceMeters);
        event.setFaceMatch(faceMatch);
        event.setFaceMatchScore(faceMatchScore != null
                ? BigDecimal.valueOf(faceMatchScore).setScale(5, RoundingMode.HALF_UP)
                : null);
        event.setVerificationReference(reasonCode);
        event.setIdempotencyKey(idempotencyKey);
        event.setSource(source);

        attendanceEventRepository.save(event);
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

    public record VerificationResult(
            String status,
            Boolean faceMatch,
            Double similarity,
            BigDecimal distanceFromOfficeMeters,
            String reasonCode
    ) {}

    private record GpsResult(double distanceMeters, boolean withinRadius) {}
}
