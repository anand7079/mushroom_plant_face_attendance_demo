# Company Setup

This application serves multiple companies from one Java application and one shared PostgreSQL database. Company and initial-admin creation are controlled database operations. There is no public company-registration page and the application does not create companies or admins at startup.

## How company login works

Admins sign in with their email and password. The application finds the single active admin account whose credentials match and sets that account's company as the active tenant. There is no company-code field on the login page.

Email addresses are unique within a company, so different companies may use the same email with different passwords. If the same email and password match admin accounts in more than one company, sign-in is rejected as ambiguous; use distinct credentials for each company's admins.

## Requirements

- Run SQL using an authorized Neon/PostgreSQL operator account.
- Flyway applies the database schema and migrations when the Java service starts. Do not manually edit or truncate `flyway_schema_history`.
- The database needs the `pgcrypto` extension for BCrypt-compatible password hashes. Migration V1 creates it.
- Use unique uppercase company codes and store emails in lowercase.
- Keep admin passwords out of Git and application logs. Replace all example credentials before using real company data.

## Add one new company and its first admin

Replace the example company name, company code, email, and password before running. Execute this transaction once per new company:

```sql
BEGIN;

WITH new_company AS (
    INSERT INTO companies (name, code, status)
    VALUES ('Example Company', 'EXAMPLE', 'ACTIVE')
    RETURNING id
)
INSERT INTO app_users (company_id, email, password_hash, role, status)
SELECT
    id,
    lower('admin@example.com'),
    crypt('ReplaceWithStrongPassword', gen_salt('bf', 12)),
    'ADMIN',
    'ACTIVE'
FROM new_company;

COMMIT;
```

If the statement fails, PostgreSQL leaves the transaction uncommitted; run `ROLLBACK;` before retrying. Company codes are unique. Admin emails are unique per company. Use a long, unique password and change the example plaintext in the SQL editor before execution.

For an existing company, create another admin without creating a company:

```sql
INSERT INTO app_users (company_id, email, password_hash, role, status)
SELECT
    id,
    lower('another-admin@example.com'),
    crypt('ReplaceWithStrongPassword', gen_salt('bf', 12)),
    'ADMIN',
    'ACTIVE'
FROM companies
WHERE code = 'EXAMPLE'
  AND status = 'ACTIVE';
```

Check that exactly one row was inserted. If no row was inserted, confirm the company code and status. If the insert reports a unique-constraint violation, that company already has an account with the email.

## Create the two sample companies and admins

This is the complete seed script for the demo accounts requested:

- Company 1 — `admin1@test.com` / `admin123`
- Company 2 — `admin2@test.com` / `admin2123`

The sample passwords are for testing only. Do not reuse them for production data.

```sql
BEGIN;

WITH created_companies AS (
    INSERT INTO companies (name, code, status)
    VALUES
        ('Company 1', 'COMPANY1', 'ACTIVE'),
        ('Company 2', 'COMPANY2', 'ACTIVE')
    RETURNING id, code
)
INSERT INTO app_users (company_id, email, password_hash, role, status)
SELECT
    id,
    CASE code
        WHEN 'COMPANY1' THEN 'admin1@test.com'
        WHEN 'COMPANY2' THEN 'admin2@test.com'
    END,
    CASE code
        WHEN 'COMPANY1' THEN crypt('admin123', gen_salt('bf', 12))
        WHEN 'COMPANY2' THEN crypt('admin2123', gen_salt('bf', 12))
    END,
    'ADMIN',
    'ACTIVE'
FROM created_companies;

COMMIT;
```

Run this seed only in an empty/new database. Company codes are unique, so running it again in the same database fails rather than adding duplicate companies.

## Optional: wipe public application tables, then seed the two demo companies

**Destructive:** this permanently deletes rows from every table in the `public` schema except `flyway_schema_history`, including employee records, face embeddings and photos, attendance, users, companies, offices, audit logs, payroll, and sessions. Stop the Java service first. Do not run this on a database containing data you need.

The script truncates and seeds in one transaction. Flyway migration history remains intact, so the database schema is preserved:

```sql
BEGIN;

DO $$
DECLARE
    tables_to_truncate TEXT;
BEGIN
    SELECT string_agg(format('%I.%I', schemaname, tablename), ', ')
    INTO tables_to_truncate
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename <> 'flyway_schema_history';

    IF tables_to_truncate IS NOT NULL THEN
        EXECUTE format(
            'TRUNCATE TABLE %s RESTART IDENTITY CASCADE',
            tables_to_truncate
        );
    END IF;
END $$;

WITH created_companies AS (
    INSERT INTO companies (name, code, status)
    VALUES
        ('Company 1', 'COMPANY1', 'ACTIVE'),
        ('Company 2', 'COMPANY2', 'ACTIVE')
    RETURNING id, code
)
INSERT INTO app_users (company_id, email, password_hash, role, status)
SELECT
    id,
    CASE code
        WHEN 'COMPANY1' THEN 'admin1@test.com'
        WHEN 'COMPANY2' THEN 'admin2@test.com'
    END,
    CASE code
        WHEN 'COMPANY1' THEN crypt('admin123', gen_salt('bf', 12))
        WHEN 'COMPANY2' THEN crypt('admin2123', gen_salt('bf', 12))
    END,
    'ADMIN',
    'ACTIVE'
FROM created_companies;

COMMIT;
```

## Company data isolation

Employee records, user accounts, offices, face profiles and enrollment photos, attendance, payroll, and audit records carry a `company_id`. Java APIs derive the company from the authenticated admin account and scope queries by that company. Database constraints also prevent employees, offices, face profiles, attendance, and audit records from referencing records belonging to another company. The Python face service remains company-agnostic: Java sends it the image or embedding work, while company-specific records and encrypted photos stay in PostgreSQL.

## Deployment notes

- Keep one shared `DB_URL`, `DB_USERNAME`, and `DB_PASSWORD` configured for the Java service. New companies are rows in the same database.
- Keep `JWT_SECRET` and `FACE_ENCRYPTION_KEY` stable across Java restarts.
- Set `FACE_ENCRYPTION_KEY_VERSION=v2` with the deterministic encryption implementation. Existing face data encrypted by the previous random-derived key may require re-enrollment because the old process key cannot be recovered after a restart.
- The Python service URL and API key are server-side settings. Do not add company-specific logic or tenant data storage to Python.
