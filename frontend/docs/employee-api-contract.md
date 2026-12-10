# Employee API Contract

Reviewed against the Spring Boot source. Postman/runtime verification remains pending. All listed employee endpoints require `Authorization: Bearer <token>` and the `EMPLOYEE` role unless noted.

## Authentication (from Milestone 12)

| Feature | Method | Path | Request | Response | Role |
|---------|--------|------|---------|----------|------|
| Login | POST | `/api/v1/auth/login` | `{ email, password }` | `{ accessToken, tokenType, expiresIn, user }` | Public |
| Current user | GET | `/api/v1/auth/me` | none | `{ id, email, role, companyId }` | Authenticated |

## Face Attendance Verification

| Feature | Method | Path | Request | Response | Role |
|---------|--------|------|---------|----------|------|
| Verify attendance | POST | `/api/v1/attendance/face/verify` | multipart `file` + `latitude`, `longitude`, `gpsAccuracyMeters`, `idempotencyKey` | `VerificationResult` | EMPLOYEE |

### VerificationResult
```json
{
  "status": "VERIFIED" | "REJECTED" | "DUPLICATE",
  "faceMatch": boolean | null,
  "similarity": number | null,
  "distanceFromOfficeMeters": number | null,
  "reasonCode": string | null
}
```

### Request Parameters
- `file` (multipart): Face image file (required)
- `latitude` (BigDecimal, required): GPS latitude
- `longitude` (BigDecimal, required): GPS longitude  
- `gpsAccuracyMeters` (BigDecimal, optional): GPS accuracy in meters
- `idempotencyKey` (string, required): Unique key to prevent duplicate submissions

### Status Values
- `VERIFIED` - Attendance recorded successfully
- `REJECTED` - Failed (see `reasonCode` for details)
- `DUPLICATE` - Idempotency key already used

### Reason Codes (when `status` = `REJECTED`)
- `IDENTITY_MISMATCH` - Face verification failed
- `OUTSIDE_GEOFENCE` - GPS location outside permitted radius
- `LIVENESS_CHECK_FAILED` - Liveness check failed
- `NO_OFFICE_CONFIGURED` - No office configuration for company
- `EMPTY_EMBEDDING` - Face service returned empty embedding
- `Employee is not active` - Employee status not ACTIVE

## Employee Dashboard / History / Profile

**NO DEDICATED ENDPOINTS EXIST** in the current backend milestone.

The following features are **blocked by missing backend APIs**:
- Employee dashboard summary (total/active counts, today's status)
- Today's attendance status endpoint
- Attendance history listing endpoint
- Employee profile endpoint (other than `/auth/me`)

### Available via `/api/v1/auth/me`
- `id` (UUID) - User account ID
- `email` (string)
- `role` (string) - "EMPLOYEE"
- `companyId` (string)

### Available via Employee entity (Admin endpoints only)
- Employee details are only accessible via `/api/v1/admin/employees/{employeeId}` (ADMIN role required)
- No self-service endpoint for employee to view their own employee record

## Error Responses
- 400: validation failure / business rule rejection
- 401: missing/invalid/expired token
- 403: insufficient role/permission
- 404: resource not found
- 409: duplicate idempotency key
- 503: face service unavailable
- 5xx: server-side failure

## Postman Verification
Pending against running backend.

## Implementation Notes
1. Attendance verification requires camera capture (face image) and GPS coordinates - the frontend capture flow is implemented; runtime verification is pending
2. No "check-in" vs "check-out" distinction - all events are `eventType: "CHECK_IN"` in backend
3. Employee cannot query their own attendance history - no API
4. Employee cannot view their enrollment status - no API
5. Employee profile information limited to `/auth/me` response
