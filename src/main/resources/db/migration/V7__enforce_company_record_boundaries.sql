-- Prevent records from referencing employees or offices owned by a different company.
ALTER TABLE employees ADD CONSTRAINT uk_employees_id_company UNIQUE (id, company_id);
ALTER TABLE offices ADD CONSTRAINT uk_offices_id_company UNIQUE (id, company_id);
ALTER TABLE app_users ADD CONSTRAINT uk_app_users_id_company UNIQUE (id, company_id);
ALTER TABLE employees
    ADD CONSTRAINT fk_employees_company_user
    FOREIGN KEY (user_id, company_id) REFERENCES app_users (id, company_id);

ALTER TABLE face_profiles
    ADD CONSTRAINT fk_face_profiles_company_employee
    FOREIGN KEY (employee_id, company_id) REFERENCES employees (id, company_id);

ALTER TABLE attendance_events
    ADD CONSTRAINT fk_attendance_events_company_employee
    FOREIGN KEY (employee_id, company_id) REFERENCES employees (id, company_id),
    ADD CONSTRAINT fk_attendance_events_company_office
    FOREIGN KEY (office_id, company_id) REFERENCES offices (id, company_id);

ALTER TABLE attendance_attempts
    ADD CONSTRAINT fk_attendance_attempts_company_employee
    FOREIGN KEY (employee_id, company_id) REFERENCES employees (id, company_id),
    ADD CONSTRAINT fk_attendance_attempts_company_reviewer
    FOREIGN KEY (reviewed_by_user_id, company_id) REFERENCES app_users (id, company_id);

ALTER TABLE audit_logs
    ADD CONSTRAINT fk_audit_logs_company_actor
    FOREIGN KEY (actor_user_id, company_id) REFERENCES app_users (id, company_id);
