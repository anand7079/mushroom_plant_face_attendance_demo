# Admin API Contract

Verified against the Spring Boot backend (Java). All endpoints require `Authorization: Bearer <token>` and the `ADMIN` role unless noted.

## Authentication

| Feature | Method | Path | Request | Response | Role |
|---------|--------|------|---------|----------|------|
| Login | POST | `/api/v1/auth/login` | `{ email, password }` | `{ accessToken, tokenType, expiresIn, user }` | Public |
| Refresh kiosk session | POST | `/api/v1/auth/refresh` | HttpOnly kiosk cookie | new access token and rotated cookie | Public |
| Manual logout | POST | `/api/v1/auth/logout` | HttpOnly kiosk cookie | 204 and revoked session | Public |
| Admin panel reauthentication | POST | `/api/v1/auth/reauth` | `{ email, password }` | `{ token, expiresInSeconds }` | ADMIN |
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

Employees do not receive individual login accounts in the shared-device kiosk flow. The configured admin account signs in and remains active until manual logout.

## Shared Attendance Kiosk

All paths below require the signed-in ADMIN access token. Admin report/review paths also require the short-lived `X-Admin-Panel-Token` returned by `/api/v1/auth/reauth`.

| Feature | Method | Path | Request / Response |
|---------|--------|------|--------------------|
| Kiosk employees | GET | `/api/v1/admin/kiosk/employees` | Employees with enrolled photo URL and today's action state |
| Enrolled employee photo | GET | `/api/v1/admin/kiosk/employees/{employeeId}/photo` | Encrypted-at-rest image bytes |
| Attendance state | GET | `/api/v1/attendance/kiosk/{employeeId}/state` | Check-in/out eligibility and times |
| Submit attendance photo | POST | `/api/v1/attendance/kiosk/{employeeId}/capture` | multipart `file`, `idempotencyKey`; GPS is not used |
| Today's attendance | GET | `/api/v1/attendance/kiosk/today` | Per-employee check-in and check-out summary |
| Pending failed attempts | GET | `/api/v1/attendance/kiosk/reviews` | One grouped record per employee/workday/event type, with first attempt time, retry count, and both photo URLs |
| Captured review photo | GET | `/api/v1/attendance/kiosk/reviews/{attemptId}/captured-photo` | Requires `X-Admin-Panel-Token` |
| Accept/reject attempt | POST | `/api/v1/attendance/kiosk/reviews/{attemptId}/decision` | `{ accept, reason }`; requires panel token |
| Monthly attendance | GET | `/api/v1/attendance/kiosk/month?year=YYYY&month=MM` | Check-in/out days and paired working hours; requires panel token |
| Employee dropdown options | GET | `/api/v1/admin/kiosk/employee-options` | Active employee IDs, codes, and names; requires panel token |
| Create employee and enroll photo | POST | `/api/v1/admin/kiosk/employees` | multipart `employee` JSON part and optional `file`; requires panel token |
| Manual attendance | POST | `/api/v1/attendance/kiosk/manual` | `{ employeeId, workDate, checkInTime, checkOutTime }`; requires panel token |
| Generate payroll | POST | `/api/v1/attendance/kiosk/payroll` | `{ employeeId, dateFrom, dateTo }`; saves payroll at 40 per completed work hour |
| Recent payroll records | GET | `/api/v1/attendance/kiosk/payroll` | Latest 50 saved payroll calculations; requires panel token |

Demo timing currently allows a failed check-in retry for 2 minutes. After that, a new attempt is classified as check-out; after a successful check-in, check-out is available 2 minutes later. Failed check-outs retain a 20-minute retry window. These short values are intended for demo validation and should be reviewed before production. Accepting or rejecting a grouped review resolves every pending retry in that employee/workday/event group; approval records the first attempt's timestamp.

Manual attendance rejects a day that already has both check-in and check-out. If only one event exists, the admin entry replaces that incomplete day with both supplied times. Payroll totals only completed same-day pairs; an incomplete day contributes zero hours until it is corrected. Attendance state rolls over at midnight in the configured office timezone, allowing a new attendance day.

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
- No dedicated employee dashboard count endpoint exists. Total/active employee counts are derived from paginated list `totalElements` and the `active` filter.
- No enrollment status listing endpoint exists in this backend milestone.
- All browser requests go to the Java backend; no direct calls to the Python face service.

## Postman Verification
Pending against running backend.
