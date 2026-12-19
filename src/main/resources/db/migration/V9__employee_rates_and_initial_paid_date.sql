ALTER TABLE employees
    ADD COLUMN hourly_rate NUMERIC(10,2) NOT NULL DEFAULT 0,
    ADD COLUMN daily_rate NUMERIC(10,2) NOT NULL DEFAULT 0,
    ADD COLUMN rate_type VARCHAR(10) NOT NULL DEFAULT 'HOURLY',
    ADD COLUMN initial_paid_through DATE;

UPDATE employees SET initial_paid_through = joining_date - 1 WHERE joining_date IS NOT NULL;

ALTER TABLE employees ADD CONSTRAINT ck_employee_rate
    CHECK (hourly_rate >= 0 AND daily_rate >= 0 AND
        ((rate_type = 'HOURLY' AND daily_rate = 0) OR (rate_type = 'DAILY' AND hourly_rate = 0)));
