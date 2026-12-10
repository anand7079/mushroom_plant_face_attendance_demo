CREATE TABLE payroll_records
(
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id            UUID NOT NULL REFERENCES companies(id),
    employee_id           UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    date_from             DATE NOT NULL,
    date_to               DATE NOT NULL,
    hours_worked          NUMERIC(10,2) NOT NULL,
    hourly_rate           NUMERIC(10,2) NOT NULL,
    total_amount          NUMERIC(12,2) NOT NULL,
    generated_by_user_id  UUID REFERENCES app_users(id),
    created_at            TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_payroll_date_range CHECK (date_to >= date_from),
    CONSTRAINT ck_payroll_nonnegative CHECK (hours_worked >= 0 AND hourly_rate >= 0 AND total_amount >= 0)
);

CREATE INDEX idx_payroll_records_company_created
    ON payroll_records (company_id, created_at DESC);
