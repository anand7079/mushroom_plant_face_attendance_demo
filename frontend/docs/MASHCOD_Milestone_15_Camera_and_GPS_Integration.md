# MASHCOD Face Attendance
# Milestone 15 – Camera and GPS Integration

## 1. Objective

Integrate browser camera capture and GPS acquisition into the existing React frontend, then connect both to the Java Spring Boot enrollment and attendance workflows.

Architecture:
- React captures the evidence and obtains location with the user's permission.
- React sends requests only to Java.
- Java authenticates/authorizes the user, validates input and business rules, checks the geofence, calls Python server-to-server, makes the final decision and persists records.
- Python FastAPI performs the face-processing operations already implemented in Python Milestones 6–9.
- PostgreSQL is accessed through Java only.

**The browser must never call Python directly or connect to PostgreSQL.** Java remains the source of truth for enrollment, face verification decisions, geofence validation and attendance records.

## Implementation review status (2026-12-09)

The existing frontend now implements the browser camera capture, attendance GPS acquisition, Java face enrollment and Java check-in request flows. Camera access begins only after the user starts capture; captured images are held in component memory and sent to Java. Attendance coordinates are acquired after the user continues from image review. Java/Python remain responsible for validation and final decisions.

The following milestone work still depends on backend/API support or runtime verification:
- **Enrollment state refresh:** no enrollment-status API was found, so the frontend cannot query whether an employee is already enrolled after refresh.
- **Attendance status/history refresh:** the inspected Java face-attendance API exposes verification only; it does not provide authoritative current-day status/history endpoints.
- **Check-out:** the Java verification service persists `CHECK_IN` only and exposes no check-out operation. Frontend must not simulate check-out.
- **Runtime verification:** Postman and browser camera/GPS flows, lint and production build have not been run as part of this implementation review.

The frontend describes the current attendance action as check-in only and does not automatically resubmit a duplicate or ambiguous request. Attendance history is not available in the current API, so duplicate outcomes advise an administrator check.

## 2. Project layout

Continue using the existing repository:

```text
mashcod-face-attendance/
├── src/                  # Spring Boot backend
├── frontend/             # React + Vite + TypeScript
├── python-face-service/  # Existing Python service, if located here
├── pom.xml
└── ...
```

Preserve the actual Python folder location/name already used in the project. Do not create duplicate projects or repositories.

Run frontend commands from `frontend/`:

```powershell
cd frontend
npm run dev
```

## 3. Prerequisites

Before starting, confirm:
- Milestones 11–14 are implemented and tested.
- Employee/Admin login and role-based routing work.
- Employee dashboard, attendance status and history exist.
- Python face service Milestones 6–9 work independently.
- Java/Python integration from Milestone 10 works.
- Java enrollment and attendance APIs exist and have been tested.
- The exact request/response contracts between browser, Java and Python are known.

If a required API or service contract is missing, resolve it first. Do not fake the workflow in React.

## 4. Verify contracts before coding

Do not invent API paths, HTTP methods, payload fields, image formats, frame counts, status names or error codes.

Inspect:
1. Java enrollment and attendance controllers, services and DTOs.
2. Java-to-Python client and DTOs.
3. Python FastAPI routes and schemas.
4. Exact image/frame protocol, MIME types, size limits, resolution and frame requirements.
5. Java request content type and response format.
6. Authentication and role requirements.

Verify the Java APIs in Postman. Document exact contracts in:

```text
frontend/docs/camera-gps-api-contract.md
```

For each operation record method/path, role, request/response shape, evidence format, location fields, possible status values, errors and Postman verification result.

The route and component names in this document are suggestions, not API contracts.

## 5. Camera integration

Use the browser camera API (`navigator.mediaDevices.getUserMedia`) through a reusable React hook/component.

Requirements:
- Explain why camera access is needed before asking permission.
- Request permission only after the user initiates enrollment or attendance.
- Prefer the front-facing camera on mobile where supported.
- Display a live preview and clear capture instructions.
- Handle permission denied, no camera, camera busy and unsupported browser.
- Stop all media tracks on completion, cancel, navigation/unmount and errors.
- Do not keep the camera running when it is not needed.
- Do not capture secretly or in the background.

Camera access requires a secure context. `localhost` is generally permitted for local development; deployed environments must use HTTPS.

### Capture protocol

Follow the actual Java/Python contract. Do not assume one image, multiple frames, video, base64, JPEG, a particular resolution or quality setting.

If the service expects a still image, capture and encode it in the exact accepted format. If it expects multiple frames or video, implement the required number, sequence, timing and encoding. Do not send duplicated frames as independent samples. Enforce documented size limits before submission.

Provide preview/retake controls only where compatible with the backend workflow. Do not report success until Java confirms it.

### Biometric privacy

- Capture only what the operation requires.
- Do not persist face images or embeddings in localStorage/sessionStorage.
- Do not log image data, embeddings or biometric payloads.
- Clear temporary capture references after completion/cancel where practical.
- Follow approved consent, retention, deletion and access-control rules before production.
- Maintain a manual/support fallback for users unable to complete face verification.

## 6. GPS integration

Use the browser Geolocation API (`navigator.geolocation`) only after the employee initiates an attendance action and understands why location is required.

Collect only fields required by the Java contract, typically latitude, longitude, accuracy in meters and possibly timestamp. Do not assume altitude, heading or speed are needed.

Handle:
- Permission denied.
- Position unavailable.
- Timeout.
- Location services disabled.
- Accuracy outside backend requirements.
- Unsupported browser.

Use backend-defined accuracy and timeout rules. Do not invent a universal threshold.

### Geofence trust boundary

React must not make the final attendance eligibility decision. Java must:
- Validate coordinate ranges and request fields.
- Determine the applicable office for the authenticated employee.
- Calculate distance server-side.
- Apply configured radius and accuracy/business rules.
- Reject invalid or out-of-radius requests.
- Avoid trusting client-provided distance or office identity as proof.

GPS can be spoofed. It is one signal, not proof of physical presence. Do not continuously track employees or collect location in the background. Request it only for the attendance operation and avoid unnecessary coordinate logging/retention.

## 7. Enrollment workflow

Implement the existing Java enrollment workflow; do not invent a new one.

Typical sequence, subject to the actual API:
1. Admin/eligible employee opens enrollment screen.
2. Frontend retrieves enrollment status from Java.
3. Frontend explains capture purpose and obtains required confirmation.
4. User starts camera and captures the required evidence.
5. Frontend submits evidence to Java using the verified endpoint.
6. Java checks authentication, employee ownership, eligibility and enrollment rules.
7. Java calls Python for face processing.
8. Java makes the final decision and persists enrollment.
9. Frontend displays Java's confirmed result and refreshes status.

**Current limitation:** The Java API has no enrollment-status read endpoint. The implemented admin screen accepts an employee UUID and submits it to Java; Java enforces employee/company eligibility. The UI cannot show or refresh the existing enrollment state until a read endpoint is added.

Respect the actual enrollment ownership model. Do not let an employee enroll another employee by changing a browser-supplied ID. Do not expose embeddings or internal diagnostics. Do not overwrite an existing enrollment unless the backend explicitly supports an authorized re-enrollment workflow.

## 8. Check-in and check-out workflow

Typical sequence, subject to the actual Java design:
1. Employee retrieves authoritative attendance status from Java.
2. Employee initiates check-in or check-out.
3. Frontend obtains required GPS evidence.
4. Frontend obtains required camera evidence.
5. Frontend submits the verified request to Java.
6. Java authenticates/authorizes the employee and validates attendance state, location and business rules.
7. Java calls Python server-to-server for face/liveness verification.
8. Java makes the final decision and persists the attendance event.
9. Frontend displays the confirmed result and refreshes status/history.

**Current limitation:** The available Java face attendance route directly verifies and records `CHECK_IN`; it has no attendance-state read or check-out route. The implemented flow therefore captures face and GPS for check-in only and cannot refresh an authoritative status/history view.

Follow the actual backend's required order of camera/location capture.

### Duplicate submissions and uncertain network outcomes

- Disable the action while a request is in progress.
- Use an idempotency mechanism only if the backend contract supports it; do not invent headers or fields.
- Do not automatically retry a non-idempotent attendance submission after a timeout.
- If a response is ambiguous, query authoritative attendance state before allowing another attempt where the API supports this.
- Show success only after Java confirms the event.

## 9. Suggested frontend organization

Adapt to the existing Milestones 11–14 structure. Do not duplicate API clients, authentication, routing or existing features.

```text
frontend/src/
├── features/
│   ├── enrollment/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   └── types/
│   └── attendance/
│       ├── components/
│       ├── pages/
│       ├── services/
│       └── types/
├── hooks/
│   ├── useCamera.ts
│   └── useGeolocation.ts
└── ...
```

Possible reusable components:
- `CameraPreview`
- `CaptureInstructions`
- `CaptureReview`
- `LocationStatus`
- `VerificationProgress`

Keep camera/location access in focused hooks/components and API calls in feature services. Reuse the authenticated Java API client from Milestone 12.

## 10. UI states and error handling

Support:
- Instructions/initial state.
- Permission request.
- Camera/location ready.
- Capture.
- Preview/retake, if supported.
- Upload/submission.
- Verification in progress.
- Confirmed success.
- Rejected/failed result.
- Retry or support guidance.

Test and handle:
- Camera permission denied/no device/busy.
- Invalid or empty capture.
- GPS permission denied/unavailable/timeout/poor accuracy.
- Outside-geofence rejection.
- No face, multiple faces where one is required, poor quality.
- Liveness failure or face mismatch.
- Employee not enrolled or already enrolled.
- Python unavailable/timeout.
- Attendance rule rejection.
- 400, 401, 403, 404, 409 (if used), 5xx and network failure.

Use the actual Java response contract and safe user-facing messages. Do not expose raw stack traces, internal Python diagnostics or sensitive biometric details.

## 11. Security and privacy

- Browser calls Java only.
- Python remains private/server-to-server.
- Never expose Python service credentials/internal URLs in Vite variables or browser code.
- Never store images, embeddings, tokens or biometric payloads in browser storage.
- Never log camera frames, precise coordinates, tokens or biometric data.
- Stop camera tracks when no longer needed.
- Request location only for attendance.
- Java revalidates evidence, coordinates, role, ownership and business rules.
- Java makes final face, geofence and attendance decisions.
- Apply backend request-size limits, timeouts and rate limits as appropriate.
- Configure production CORS for intended frontend origins only.
- Use HTTPS in production.
- Complete privacy/consent, retention, deletion and manual-fallback decisions before production use.

## 12. Implementation sequence and checkpoints

### Step 1 – Contract verification
Inspect Java APIs, Java/Python integration and Python schemas. Verify Postman requests and document the exact contracts.

**Checkpoint:** Browser-facing Java contracts and capture protocol are documented and verified.

### Step 2 – Camera access
Build camera hook/component, permission explanation, preview, capture and cleanup. Implement the exact capture format required by the backend.

**Checkpoint:** Camera capture works locally and all tracks stop after leaving the screen.

### Step 3 – GPS access
Build geolocation hook/component, permission flow, required coordinate fields and error states. Do not implement authoritative geofence decisions in React.

**Checkpoint:** Location acquisition works and data is not persisted/logged unnecessarily.

### Step 4 – Enrollment integration
Connect capture UI to Java enrollment API. Show progress and only Java-confirmed results. Test first enrollment, duplicate enrollment and failure cases.

**Checkpoint:** Enrollment state remains correct after page refresh.

### Step 5 – Check-in integration
Retrieve status, collect required evidence, submit to Java and refresh state/history. Test face and geofence rejection.

**Checkpoint:** Successful check-in is persisted by Java; rejected requests do not create attendance records.

### Step 6 – Check-out integration
Follow backend rules, submit required evidence, handle duplicates/incomplete sessions and refresh state/history.

**Status:** Blocked by the current Java API. No check-out operation or authoritative attendance-state endpoint exists; implement this after backend support is added.

### Step 7 – Hardening/regression
Test slow/unavailable Python service, camera/GPS errors, ambiguous network failures, repeated clicks, Admin/Employee roles, mobile browsers and cleanup.

**Checkpoint:** Success and failure scenarios behave safely.

## 13. Testing checklist

### Camera
- [ ] Permission requested only after user action.
- [ ] Preview and capture work.
- [ ] Capture follows verified backend protocol.
- [ ] Permission/no-camera errors are handled.
- [ ] Tracks stop on completion, cancel and unmount.
- [ ] No biometric data in browser storage/logs.

### GPS
- [ ] Location requested only for attendance.
- [ ] Fields match Java contract.
- [ ] Permission, timeout and accuracy errors handled.
- [ ] Java makes final geofence decision.
- [ ] No continuous/background tracking.

### Enrollment and attendance
- [ ] Enrollment uses Java API and Java-confirmed result.
- [ ] Check-in uses Java orchestration and check-out uses Java orchestration. (Check-in is implemented; check-out awaits backend support.)
- [ ] Java calls Python server-to-server.
- [ ] Face/geofence/business-rule failures are handled.
- [ ] Duplicate submissions are prevented.
- [ ] Ambiguous network outcomes are handled safely.
- [ ] Confirmed events appear after refresh.

### Quality/security
- [ ] No browser-to-Python or browser-to-database calls.
- [ ] No secrets or biometric data in browser storage/logs.
- [ ] Java enforces authorization, ownership and rules.
- [ ] Existing Admin/Employee screens still work.
- [ ] ESLint reports no new errors.
- [ ] Production build succeeds.
- [ ] HTTPS requirement is documented.

## 14. Commands

Run from the existing `frontend/` folder:

```powershell
cd frontend
npm run lint
npm run build
npm run dev
```

Use scripts actually defined in `frontend/package.json`. Test camera/GPS in a supported browser. `localhost` is generally suitable for local permission testing; deployed environments must use HTTPS. Use Postman to test Java APIs independently.

## 15. Definition of done

Milestone 15 is complete when:
1. Browser requests camera permission after clear user action.
2. Capture follows the verified backend protocol.
3. Browser obtains required GPS fields with permission.
4. Java independently validates location and attendance rules.
5. Enrollment uses Java orchestration and displays Java-confirmed results.
6. Check-in uses Java orchestration and persists confirmed events; check-out remains pending backend support.
7. Java calls Python server-to-server and makes final decisions.
8. Errors, verification failures and ambiguous network outcomes are handled safely.
9. No browser-to-Python/database access exists.
10. Privacy/security and manual fallback requirements are documented.
11. Lint and production build succeed.

## 16. Out of scope

- New face-recognition algorithms or model pipeline changes (Python Milestones 6–9).
- Unrelated new Java attendance business rules.
- Payroll, leave, shifts, billing, subscriptions or multi-tenancy.
- Production deployment (Milestone 17).
- Formal penetration testing, large-scale load testing or compliance certification.

## 17. What remains after Milestone 15

### Milestone 16 – Frontend Integration and Testing
- Test complete Admin and Employee workflows together.
- Regression-test login, roles, employee management, enrollment, check-in, check-out and history.
- Test API failures, session expiry, slow responses and responsive/mobile behaviour.
- Fix integration defects and verify build quality.

### Milestone 17 – Vercel Deployment
- Push the shared repository to GitHub.
- Configure Vercel Root Directory as `frontend`.
- Configure production frontend environment variables.
- Configure Spring Boot CORS for the deployed frontend origin.
- Confirm production backend/Python URLs and server-to-server connectivity.
- Deploy and test camera/GPS over HTTPS.
- Verify production login, enrollment and attendance.
- Document rollback procedure.

After Milestone 17, the main planned application feature coding and initial deployment should be complete. A separate production-readiness phase is still recommended for monitoring, backups, security review, privacy/legal review, load testing, operational support and pilot rollout.

**Next: Milestone 16 – Frontend Integration and Testing.**
