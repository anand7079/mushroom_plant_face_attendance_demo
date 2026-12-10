package com.mashcod.attendance.persistence.entity;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "attendance_attempts", uniqueConstraints = {
        @UniqueConstraint(columnNames = {"company_id", "employee_id", "idempotency_key"})
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class AttendanceAttempt {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "company_id", nullable = false)
    private UUID companyId;

    @Column(name = "employee_id", nullable = false)
    private UUID employeeId;

    @Column(name = "event_type", length = 20, nullable = false)
    private String eventType;

    @Column(name = "work_date", nullable = false)
    private LocalDate workDate;

    @Column(name = "event_time", nullable = false)
    private OffsetDateTime eventTime;

    @Column(name = "status", length = 30, nullable = false)
    private String status;

    @Column(name = "face_match")
    private Boolean faceMatch;

    @Column(name = "face_match_score", precision = 8, scale = 5)
    private BigDecimal faceMatchScore;

    @Column(name = "reason_code", length = 100)
    private String reasonCode;

    @Column(name = "captured_photo_ciphertext", columnDefinition = "TEXT", nullable = false)
    private String capturedPhotoCiphertext;

    @Column(name = "captured_photo_content_type", length = 100, nullable = false)
    private String capturedPhotoContentType;

    @Column(name = "idempotency_key", length = 100, nullable = false)
    private String idempotencyKey;

    @Column(name = "reviewed_by_user_id")
    private UUID reviewedByUserId;

    @Column(name = "reviewed_at")
    private OffsetDateTime reviewedAt;

    @Column(name = "review_reason", length = 500)
    private String reviewReason;

    @Column(name = "created_at", nullable = false, insertable = false, updatable = false)
    private OffsetDateTime createdAt;
}
