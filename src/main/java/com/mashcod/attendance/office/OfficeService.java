package com.mashcod.attendance.office;

import com.mashcod.attendance.office.dto.OfficeCreateRequest;
import com.mashcod.attendance.office.dto.OfficeResponse;
import com.mashcod.attendance.office.dto.OfficeUpdateRequest;
import com.mashcod.attendance.persistence.entity.AppUser;
import com.mashcod.attendance.persistence.entity.Company;
import com.mashcod.attendance.persistence.entity.Office;
import com.mashcod.attendance.persistence.repository.AppUserRepository;
import com.mashcod.attendance.persistence.repository.CompanyRepository;
import com.mashcod.attendance.persistence.repository.OfficeRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.TimeZone;
import java.util.UUID;

@Service
public class OfficeService {

    private static final int DEFAULT_GEOFENCE_RADIUS_METERS = 100;
    private static final int DEFAULT_MAX_GPS_ACCURACY_METERS = 50;
    private static final String DEFAULT_TIME_ZONE = "Asia/Kolkata";

    private final OfficeRepository officeRepository;
    private final CompanyRepository companyRepository;
    private final AppUserRepository appUserRepository;
    private final JdbcTemplate jdbcTemplate;

    public OfficeService(OfficeRepository officeRepository,
                         CompanyRepository companyRepository,
                         AppUserRepository appUserRepository,
                         JdbcTemplate jdbcTemplate) {
        this.officeRepository = officeRepository;
        this.companyRepository = companyRepository;
        this.appUserRepository = appUserRepository;
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional
    public OfficeResponse createOffice(OfficeCreateRequest request, String actorEmail, UUID companyId) {
        validateOfficeRequest(request);

        if (officeRepository.findFirstByCompanyId(companyId).isPresent()) {
            throw new OfficeAlreadyExistsException("An office already exists for company: " + companyId);
        }

        Company company = companyRepository.findById(companyId)
                .orElseThrow(() -> new OfficeNotFoundException("Company not found: " + companyId));

        Integer radius = request.getGeofenceRadiusMeters() != null
                ? request.getGeofenceRadiusMeters() : DEFAULT_GEOFENCE_RADIUS_METERS;
        Integer accuracy = request.getMaxGpsAccuracyMeters() != null
                ? request.getMaxGpsAccuracyMeters() : DEFAULT_MAX_GPS_ACCURACY_METERS;
        String timeZone = request.getTimeZone() != null && !request.getTimeZone().isBlank()
                ? request.getTimeZone() : DEFAULT_TIME_ZONE;

        validateRadius(radius);
        validateAccuracy(accuracy);
        validateTimeZone(timeZone);

        Office office = new Office();
        office.setCompanyId(companyId);
        office.setOfficeName(request.getName());
        office.setAddress(request.getAddress());
        office.setLatitude(request.getLatitude());
        office.setLongitude(request.getLongitude());
        office.setAllowedRadiusMeters(radius);
        office.setMaxGpsAccuracyMeters(accuracy);
        office.setTimezone(timeZone);
        office.setActive(true);

        Office saved = officeRepository.save(office);

        writeAuditLog(companyId, actorEmail, "OFFICE_CREATED", "OFFICE", saved.getId(),
                "Created office: " + saved.getOfficeName());

        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public OfficeResponse getOffice(UUID companyId) {
        Office office = officeRepository.findFirstByCompanyId(companyId)
                .orElseThrow(() -> new OfficeNotFoundException("Office not found for company: " + companyId));
        return toResponse(office);
    }

    @Transactional
    public OfficeResponse updateOffice(OfficeUpdateRequest request, String actorEmail, UUID companyId) {
        validateOfficeRequest(request);

        Office office = officeRepository.findFirstByCompanyId(companyId)
                .orElseThrow(() -> new OfficeNotFoundException("Office not found for company: " + companyId));

        Integer radius = request.getGeofenceRadiusMeters() != null
                ? request.getGeofenceRadiusMeters() : office.getAllowedRadiusMeters();
        Integer accuracy = request.getMaxGpsAccuracyMeters() != null
                ? request.getMaxGpsAccuracyMeters() : office.getMaxGpsAccuracyMeters();
        String timeZone = request.getTimeZone() != null && !request.getTimeZone().isBlank()
                ? request.getTimeZone() : office.getTimezone();

        validateRadius(radius);
        validateAccuracy(accuracy);
        validateTimeZone(timeZone);

        office.setOfficeName(request.getName());
        office.setAddress(request.getAddress());
        office.setLatitude(request.getLatitude());
        office.setLongitude(request.getLongitude());
        office.setAllowedRadiusMeters(radius);
        office.setMaxGpsAccuracyMeters(accuracy);
        office.setTimezone(timeZone);

        Office saved = officeRepository.save(office);

        writeAuditLog(companyId, actorEmail, "OFFICE_UPDATED", "OFFICE", office.getId(),
                "Updated office: " + saved.getOfficeName());

        return toResponse(saved);
    }

    private void validateOfficeRequest(OfficeCreateRequest request) {
        if (request.getName() == null || request.getName().trim().isBlank()) {
            throw new IllegalArgumentException("Office name is required");
        }
        if (request.getLatitude() == null) {
            throw new IllegalArgumentException("Latitude is required");
        }
        if (request.getLatitude().compareTo(new java.math.BigDecimal("-90")) < 0
                || request.getLatitude().compareTo(new java.math.BigDecimal("90")) > 0) {
            throw new IllegalArgumentException("Latitude must be between -90 and 90");
        }
        if (request.getLongitude() == null) {
            throw new IllegalArgumentException("Longitude is required");
        }
        if (request.getLongitude().compareTo(new java.math.BigDecimal("-180")) < 0
                || request.getLongitude().compareTo(new java.math.BigDecimal("180")) > 0) {
            throw new IllegalArgumentException("Longitude must be between -180 and 180");
        }
    }

    private void validateOfficeRequest(OfficeUpdateRequest request) {
        if (request.getName() == null || request.getName().trim().isBlank()) {
            throw new IllegalArgumentException("Office name is required");
        }
        if (request.getLatitude() == null) {
            throw new IllegalArgumentException("Latitude is required");
        }
        if (request.getLatitude().compareTo(new java.math.BigDecimal("-90")) < 0
                || request.getLatitude().compareTo(new java.math.BigDecimal("90")) > 0) {
            throw new IllegalArgumentException("Latitude must be between -90 and 90");
        }
        if (request.getLongitude() == null) {
            throw new IllegalArgumentException("Longitude is required");
        }
        if (request.getLongitude().compareTo(new java.math.BigDecimal("-180")) < 0
                || request.getLongitude().compareTo(new java.math.BigDecimal("180")) > 0) {
            throw new IllegalArgumentException("Longitude must be between -180 and 180");
        }
    }

    private void validateRadius(Integer radius) {
        if (radius != null && (radius < 20 || radius > 50000)) {
            throw new IllegalArgumentException("Geofence radius must be between 20 and 50000 metres");
        }
    }

    private void validateAccuracy(Integer accuracy) {
        if (accuracy != null && (accuracy < 5 || accuracy > 5000)) {
            throw new IllegalArgumentException("Max GPS accuracy must be between 5 and 5000 metres");
        }
    }

    private void validateTimeZone(String timeZone) {
        if (timeZone != null) {
            boolean valid = false;
            for (String id : TimeZone.getAvailableIDs()) {
                if (id.equals(timeZone)) {
                    valid = true;
                    break;
                }
            }
            if (!valid) {
                throw new IllegalArgumentException("Invalid time zone ID: " + timeZone);
            }
        }
    }

    private OfficeResponse toResponse(Office office) {
        OfficeResponse response = new OfficeResponse();
        response.setId(office.getId());
        response.setName(office.getOfficeName());
        response.setAddress(office.getAddress());
        response.setLatitude(office.getLatitude());
        response.setLongitude(office.getLongitude());
        response.setGeofenceRadiusMeters(office.getAllowedRadiusMeters());
        response.setMaxGpsAccuracyMeters(office.getMaxGpsAccuracyMeters());
        response.setTimeZone(office.getTimezone());
        response.setActive(office.getActive());
        response.setCreatedAt(office.getCreatedAt());
        response.setUpdatedAt(office.getUpdatedAt());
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
