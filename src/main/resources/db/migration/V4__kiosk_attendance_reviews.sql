ALTER TABLE face_profiles
    ADD COLUMN enrollment_photo_ciphertext TEXT,
    ADD COLUMN enrollment_photo_content_type VARCHAR(100) NOT NULL DEFAULT 'image/jpeg';

CREATE TABLE attendance_attempts
(
    id                         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id                 UUID NOT NULL REFERENCES companies(id),
    employee_id                UUID NOT NULL REFERENCES employees(id),
    event_type                 VARCHAR(20) NOT NULL CHECK (event_type IN ('CHECK_IN', 'CHECK_OUT')),
    work_date                  DATE NOT NULL,
    event_time                 TIMESTAMPTZ NOT NULL,
    status                     VARCHAR(30) NOT NULL CHECK (status IN
                                  ('PENDING_REVIEW', 'RETRY_SUPERSEDED', 'APPROVED', 'REJECTED')),
    face_match                 BOOLEAN,
    face_match_score           NUMERIC(8,5),
    reason_code                VARCHAR(100),
    captured_photo_ciphertext  TEXT NOT NULL,
    captured_photo_content_type VARCHAR(100) NOT NULL DEFAULT 'image/jpeg',
    idempotency_key            VARCHAR(100) NOT NULL,
    reviewed_by_user_id        UUID REFERENCES app_users(id),
    reviewed_at                TIMESTAMPTZ,
    review_reason              VARCHAR(500),
    created_at                 TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_attendance_attempt_idempotency UNIQUE (company_id, employee_id, idempotency_key)
);

CREATE INDEX idx_attendance_attempts_pending
    ON attendance_attempts (company_id, status, event_time DESC);
CREATE INDEX idx_attendance_attempts_employee_day
    ON attendance_attempts (company_id, employee_id, work_date, event_type, event_time);
