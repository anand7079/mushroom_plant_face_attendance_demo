ALTER TABLE payroll_records
    ADD COLUMN daily_rate NUMERIC(10,2) NOT NULL DEFAULT 0,
    ADD COLUMN days_worked INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN daily_amount NUMERIC(12,2) NOT NULL DEFAULT 0;

CREATE TABLE employee_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES companies(id),
    employee_id UUID NOT NULL,
    paid_from DATE NOT NULL,
    paid_through DATE NOT NULL,
    amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
    hourly_rate NUMERIC(10,2) NOT NULL CHECK (hourly_rate >= 0),
    daily_rate NUMERIC(10,2) NOT NULL CHECK (daily_rate >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (employee_id, company_id) REFERENCES employees(id, company_id) ON DELETE CASCADE,
    CHECK (paid_through >= paid_from)
);
CREATE INDEX idx_employee_payments_company_employee
    ON employee_payments(company_id, employee_id, paid_through DESC, created_at DESC);
