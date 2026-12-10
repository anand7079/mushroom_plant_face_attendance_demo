# Camera & GPS API Contract

Reviewed against the Spring Boot controllers/services and Python milestone documentation. The endpoints below are source-verified; Postman/runtime verification remains pending.

## Architecture

```
Browser (React) → Java Spring Boot → Python FastAPI
```

**Rules:**
- Browser **never** calls Python directly
- Browser **never** connects to PostgreSQL
- Java authenticates/authorizes, validates business rules, checks geofence, calls Python server-to-server
- Python performs face processing (detection, quality, liveness, embedding, matching)
- Java makes final decision and persists records

---

## 1. Enrollment (Admin) — `POST /api/v1/admin/face/enroll/{employeeId}`

### Request
- **Method**: POST
- **Path**: `/api/v1/admin/face/enroll/{employeeId}`
- **Content-Type**: `multipart/form-data`
- **Role**: ADMIN
- **Parameters**:
  - `file` (MultipartFile, required): Single face image file
    - Accepted: JPEG, PNG
    - Spring Boot max file size: 10 MB; max multipart request: 11 MB (`src/main/resources/application.properties`)
    - Must contain exactly **one face** (one-face policy)
    - Must pass the Python service's configured image validation and quality checks (including face detection, blur and brightness; exact thresholds are service configuration)

### Response (200)
```json
{
  "profileId": "uuid",
  "employeeId": "uuid",
  "modelName": "face_recognition_sface_2021dec.onnx",
  "modelVersion": "2021dec",
  "embeddingVersion": 1,
  "dimension": 128,
  "status": "ACTIVE"
}
```

### Error Responses
- 400: Invalid capture, multiple faces, no face, quality failed
- 403: Forbidden (ADMIN required)
- 404: Employee not found
- 503: Face service unavailable

Enrollment uses the authenticated administrator token and an employee UUID in the path. The browser does not send an employee account token.

### Python Contract (Internal)
Java calls `POST /api/v1/face-service/embeddings` with multipart `file`.

---

## 2. Attendance Verification (Employee) — `POST /api/v1/attendance/face/verify`

### Request
- **Method**: POST
- **Path**: `/api/v1/attendance/face/verify`
- **Content-Type**: `multipart/form-data`
- **Role**: EMPLOYEE
- **Parameters**:
  - `file` (MultipartFile, required): Single face image file (same constraints as enrollment)
  - `latitude` (BigDecimal, required): GPS latitude [-90, 90]
  - `longitude` (BigDecimal, required): GPS longitude [-180, 180]
  - `gpsAccuracyMeters` (BigDecimal, optional): GPS accuracy in meters
  - `idempotencyKey` (String, required): Unique key to prevent duplicate submissions

### Response (200 VERIFIED)
```json
{
  "status": "VERIFIED",
  "faceMatch": true,
  "similarity": 0.85,
  "distanceFromOfficeMeters": 12.5,
  "reasonCode": null
}
```

### Response (400 REJECTED)
```json
{
  "status": "REJECTED",
  "faceMatch": true,
  "similarity": 0.74,
  "distanceFromOfficeMeters": 150.0,
  "reasonCode": "OUTSIDE_GEOFENCE"
}
```

### Response (409 DUPLICATE)
```json
{
  "status": "DUPLICATE",
  "faceMatch": null,
  "similarity": null,
  "distanceFromOfficeMeters": null,
  "reasonCode": "Duplicate attendance submission"
}
```

### Status Values
- `VERIFIED` — Attendance recorded successfully
- `REJECTED` — Failed (see reasonCode)
- `DUPLICATE` — Idempotency key already used

The employee is derived from the authenticated employee account; the request does not accept an employee ID. This endpoint currently persists a `CHECK_IN` event only. The Java API inspected here does not expose authoritative today-status or check-out endpoints.

### Common reason codes (when REJECTED)
- `IDENTITY_MISMATCH` — Face verification failed
- `OUTSIDE_GEOFENCE` — GPS location outside permitted radius
- Liveness failure reason from the Python service; current demo liveness is a heuristic and is not a reliable anti-spoofing control
- `NO_OFFICE_CONFIGURED` — No office configuration for company
- `EMPTY_EMBEDDING` — Face service returned empty embedding
- `Employee is not active` — Employee status not ACTIVE

### Python Contract (Internal)
Java orchestrates:
1. `POST /api/v1/face-service/liveness/check` — multipart `file` → liveness state (PASS/FAIL/RETRY/UNAVAILABLE)
2. `POST /api/v1/face-service/embeddings` — multipart `file` → probe embedding vector
3. `POST /api/v1/face-service/verify` — JSON `{enrolledEmbedding, probeEmbedding, model, modelVersion, embeddingVersion}` → match decision

---

## 3. Capture Protocol (Frontend Requirements)

### Image Requirements
- **Format**: Frontend camera capture is encoded as JPEG
- **Exactly one face** — multiple faces rejected
- **Quality checks enforced**:
  - Minimum face size
  - Blur and brightness checks (service configuration)
- **Liveness**: A low-threshold demo heuristic; not proof that the capture is a live person

### Camera
- Prefer **front-facing** camera (`facingMode: "user"`)
- Resolution: Minimum 640x480, prefer 1280x720 or higher
- Capture **single still image** per request (not video/frames)
- Stop all media tracks after capture, cancel, navigation or component unmount

### GPS
- Request **only** for attendance operation
- Fields: `latitude`, `longitude`, `accuracy` (meters)
- Use `navigator.geolocation.getCurrentPosition()` with:
  - `enableHighAccuracy: true`
  - `timeout: 10000` (10 seconds)
  - `maximumAge: 0`
- Handle: permission denied, timeout, position unavailable, location services off

---

## 4. Error Handling

### Frontend
- Camera: permission denied, no device, busy, unsupported browser
- GPS: permission denied, timeout, unavailable, poor accuracy
- Network: timeout, offline, ambiguous outcome
- Duplicate prevention: disable button during request, use idempotency key

### Backend (Java)
- Validates coordinate ranges
- Determines applicable office from company config
- Calculates distance server-side (haversine)
- Applies radius and accuracy rules
- Rejects invalid/out-of-radius requests

---

## 5. Verification status

Postman/runtime verification is pending. Endpoint shapes and authorization above were checked against the Java source; confirm against a running backend before deployment.

The Java application accepts uploads up to 10 MB per file (11 MB total multipart request). Python's own request limit is separately configured and must remain compatible.

---

## 6. Security & Privacy

- No face images/embeddings in localStorage/sessionStorage
- No biometric data in logs
- Camera tracks stopped when not needed
- HTTPS required in production (camera/GPS need secure context)
- Java enforces authorization, ownership, business rules
- Python remains private (server-to-server only)
