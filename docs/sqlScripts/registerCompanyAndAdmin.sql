-- Run only by an authorized database operator. There is intentionally no public
-- company-registration endpoint. Replace the three values before execution.
-- pgcrypto bcrypt hashes are compatible with Spring's BCryptPasswordEncoder.
BEGIN;

WITH created_company AS (
    INSERT INTO companies (name, code, status)
    VALUES ('Example Company', 'EXAMPLE', 'ACTIVE')
    RETURNING id
)
INSERT INTO app_users (company_id, email, password_hash, role, status)
SELECT id, lower('admin@example.com'), crypt('ReplaceWithStrongPassword', gen_salt('bf', 12)), 'ADMIN', 'ACTIVE'
FROM created_company;

COMMIT;
