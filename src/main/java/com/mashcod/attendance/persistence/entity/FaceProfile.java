package com.mashcod.attendance.persistence.entity;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.OffsetDateTime;
import java.util.UUID;

@Entity
@Table(name = "face_profiles")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class FaceProfile {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "company_id", nullable = false)
    private UUID companyId;

    @Column(name = "employee_id", nullable = false, unique = true)
    private UUID employeeId;

    @Column(name = "model_name", length = 100, nullable = false)
    private String modelName;

    @Column(name = "model_version", length = 80, nullable = false)
    private String modelVersion;

    @Column(name = "embedding_ciphertext", length = 4000)
    private String embeddingCiphertext;

    @Column(name = "enrollment_photo_ciphertext", columnDefinition = "TEXT")
    private String enrollmentPhotoCiphertext;

    @Column(name = "enrollment_photo_content_type", length = 100, nullable = false)
    private String enrollmentPhotoContentType;

    @Column(name = "encryption_key_version", length = 40, nullable = false)
    private String encryptionKeyVersion;

    @Column(name = "status", length = 20, nullable = false)
    private String status;

    @Column(name = "enrolled_at", nullable = false, insertable = false, updatable = false)
    private OffsetDateTime enrolledAt;

    @Column(name = "updated_at", nullable = false, insertable = false, updatable = false)
    private OffsetDateTime updatedAt;
}
