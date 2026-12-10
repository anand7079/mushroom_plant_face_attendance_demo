# Admin API Contract

Verified against the Spring Boot backend (Java). All endpoints require `Authorization: Bearer <token>` and the `ADMIN` role unless noted.

## Authentication

| Feature | Method | Path | Request | Response | Role |
|---------|--------|------|---------|----------|------|
| Login | POST | `/api/v1/auth/login` | `{ email, password }` | `{ accessToken, tokenType, expiresIn, user }` | Public |
| Current user | GET | `/api/v1/auth/me` | none | `{ id, email, role, companyId }` | Authenticated |
| Health | GET | `/api/v1/health` | none | `{ status, application, database }` | PermitAll |

## Employees

| Feature | Method | Path | Request | Response | Role |
|---------|--------|------|---------|----------|------|
| List employees | GET | `/api/v1/admin/employees` | `?page, size, sort, active` | `Page<EmployeeSummaryResponse>` | ADMIN |
| Get employee | GET | `/api/v1/admin/employees/{employeeId}` | none | `EmployeeResponse` | ADMIN |
| Create employee | POST | `/api/v1/admin/employees` | `CreateEmployeeRequest` | `EmployeeResponse` (201) | ADMIN |
| Update employee | PUT | `/api/v1/admin/employees/{employeeId}` | `UpdateEmployeeRequest` | `EmployeeResponse` | ADMIN |
| Deactivate employee | PATCH | `/api/v1/admin/employees/{employeeId}/deactivate` | none | `EmployeeResponse` | ADMIN |
| Activate employee | PATCH | `/api/v1/admin/employees/{employeeId}/activate` | none | `EmployeeResponse` | ADMIN |
| Provision account | POST | `/api/v1/admin/employees/{employeeId}/account` | `ProvisionEmployeeAccountRequest` | `EmployeeAccountResponse` (201) | ADMIN |

### EmployeeSummaryResponse (list item)
- `id` (UUID)
- `employeeCode` (string)
- `fullName` (string)
- `status` (string, e.g. "ACTIVE")
- `active` (boolean)
- `updatedAt` (OffsetDateTime)

### EmployeeResponse (detail)
- `id` (UUID)
- `employeeCode` (string)
- `fullName` (string)
- `department` (string)
- `designation` (string)
- `joiningDate` (LocalDate)
- `status` (string)
- `active` (boolean)
- `createdAt` (OffsetDateTime)
- `updatedAt` (OffsetDateTime)

### CreateEmployeeRequest
- `employeeCode` (string, required, max 40)
- `fullName` (string, required, max 150)
- `department` (string, optional, max 100)
- `designation` (string, optional, max 100)
- `joiningDate` (date, optional)

### UpdateEmployeeRequest
- `fullName` (string, required, max 150)
- `department` (string, optional, max 100)
- `designation` (string, optional, max 100)
- `joiningDate` (date, optional)

### ProvisionEmployeeAccountRequest
- `email` (string, required, email format, max 180)
- `password` (string, required, 8-72 chars)

### EmployeeAccountResponse (record)
- `accountId` (UUID)
- `employeeId` (UUID)
- `email` (string)
- `role` (string)
- `status` (string)

## Offices

| Feature | Method | Path | Request | Response | Role |
|---------|--------|------|---------|----------|------|
| Get office | GET | `/api/v1/admin/office` | none | `OfficeResponse` | ADMIN |
| Create office | POST | `/api/v1/admin/office` | `OfficeCreateRequest` | `OfficeResponse` (201) | ADMIN |
| Update office | PUT | `/api/v1/admin/office` | `OfficeUpdateRequest` | `OfficeResponse` | ADMIN |

### OfficeResponse
- `id` (UUID)
- `name` (string)
- `address` (string)
- `latitude` (BigDecimal)
- `longitude` (BigDecimal)
- `geofenceRadiusMeters` (integer)
- `maxGpsAccuracyMeters` (integer)
- `timeZone` (string)
- `active` (boolean)
- `createdAt` (OffsetDateTime)
- `updatedAt` (OffsetDateTime)

### OfficeCreateRequest / OfficeUpdateRequest
- `name` (string, required, max 120)
- `address` (string, optional, max 500)
- `latitude` (BigDecimal, required, -90 to 90)
- `longitude` (BigDecimal, required, -180 to 180)
- `geofenceRadiusMeters` (integer, optional, 20-50000)
- `maxGpsAccuracyMeters` (integer, optional, 5-5000)
- `timeZone` (string, optional, max 60)

## Face Enrollment

| Feature | Method | Path | Request | Response | Role |
|---------|--------|------|---------|----------|------|
| Enroll face | POST | `/api/v1/admin/face/enroll/{employeeId}` | multipart `file` | `EnrollmentResult` | ADMIN |
| Deactivate face | DELETE | `/api/v1/admin/face/{employeeId}` | none | 200 | ADMIN |

No enrollment status list endpoint exists. Enrollment status is inferred from the employee's linked face profile via the detail endpoint where available.

## Page Response (Spring `Page`)
- `content` (array)
- `totalElements` (number)
- `totalPages` (number)
- `number` (number, current page)
- `size` (number, page size)

## Error Responses
- 400: validation failure (field-level messages where available)
- 401: missing/invalid/expired token
- 403: insufficient role/permission
- 404: resource not found
- 409: conflict (duplicate code, active limit, etc.)
- 503: face service unavailable

## Notes
- No dedicated dashboard summary/count endpoint exists. Total/active employee counts are derived from paginated list `totalElements` and the `active` filter.
- No enrollment status listing endpoint exists in this backend milestone.
- All browser requests go to the Java backend; no direct calls to the Python face service.

## Postman Verification
Pending against running backend.
