# MASHCOD Face Attendance — Milestone 16
## Frontend Integration and End-to-End Testing

**Milestone:** 16 of 17  
**Frontend location:** `frontend/` inside the existing Java project repository  
**Previous milestone:** 15 — Camera and GPS Integration  
**Next milestone:** 17 — Vercel Deployment

## 1. Objective

Integrate and validate the React frontend implemented in Milestones 11–15. Confirm that Admin and Employee workflows work against the real Java backend and Python face-verification service, and that expected failure scenarios are handled safely.

This is an integration, defect-fixing, and testing milestone—not a new feature milestone.

## Implementation and verification status (2026-12-09)

The frontend integration now uses the verified Java contracts for login, employee management, employee account provisioning, office configuration, face enrollment, and face check-in. Admins can create an employee, open its record, provision its separate `EMPLOYEE` login, and start face enrollment with the employee UUID prefilled. A missing office (`GET /api/v1/admin/office` returns 404) opens the create-office form.

Known Java API dependencies remain: no employee enrollment-status read endpoint, no employee attendance status/history endpoint, and no check-out operation. The frontend documents these limits and does not call fabricated endpoints. Face enrollment is ADMIN-only, as enforced by the existing Java controller; it is not an employee self-enrollment operation.

The frontend keeps access tokens in memory. A hard page reload returns to sign-in; a 401 clears the current client authentication state. The login screen displays safe backend/network errors and routes users based on the role returned by Java.

Runtime checks against the local Java service and frontend static checks are recorded after execution below. Camera/GPS permission flows and employee-role authorization still require a browser/device and an employee test account for full manual verification.

At completion:
- Admin and Employee authentication and authorization work end to end.
- Admin and Employee screens use real backend data.
- Enrollment, check-in, check-out, and attendance history work with the real services.
- Camera and GPS permission, capture, submission, and cleanup behave correctly.
- Network, API, validation, and session failures are handled safely.
- The frontend is ready for Milestone 17 deployment.

## 2. Repository layout

The React application remains inside the existing Java project repository:

```text
mashcod-face-attendance/
├── src/                 # Java Spring Boot source
├── pom.xml
├── frontend/            # React + Vite + TypeScript
├── python-face-service/ # Keep the actual existing location/name
└── ...
```

This is illustrative. Do not move or rename existing folders. The known requirement is that React is in `frontend/`.

Run frontend commands from that directory:

```powershell
cd frontend
npm install
npm run dev
```

## 3. Mandatory implementation rules

### Verify real API contracts first

Before changing or testing API calls, verify the actual Java endpoint, HTTP method, request DTO, response DTO, authentication requirement, role, status codes, validation format, and pagination format.

For Python integration, verify the actual Java-to-Python request and response contracts.

**Do not invent endpoint paths, DTO fields, status values, or response structures.** If an endpoint is missing, document it as a backend dependency rather than implementing a fictional API.

### Keep Java as the source of truth

- Java owns users, roles, employees, offices, attendance rules, enrollment state, and attendance records.
- Python performs face-processing tasks and returns results/evidence to Java.
- Java makes final enrollment and attendance decisions and persists them.
- React calls Java only. The browser must not call privileged Python endpoints directly.
- Java validates GPS/geofence and attendance rules server-side. Never trust a browser-side distance calculation as authoritative.

Do not disable authentication, authorization, CORS protections, TLS, or backend validation to make tests pass.

## 4. Pre-testing checklist

### Frontend
- [ ] Milestones 11–15 implementation is present in `frontend/`.
- [ ] Dependencies install successfully.
- [ ] `npm run dev` starts without errors.
- [ ] Frontend API base URL points to the intended Java backend.
- [ ] No production secrets or privileged credentials are embedded in frontend code.
- [ ] Important screens have loading, empty, success, and error states.

### Java backend
- [ ] Application starts successfully.
- [ ] Database connection and Flyway migrations succeed.
- [ ] Test Admin and Employee logins work.
- [ ] Required APIs match the frontend's actual contracts.
- [ ] Backend enforces roles and permissions.
- [ ] Java can reach Python using the configured server-side URL.
- [ ] Java validates geofence and attendance evidence.

### Python service
- [ ] Python service starts and its configured health endpoint responds.
- [ ] Java-to-Python connectivity works.
- [ ] Request schema and media format match the agreed contract.
- [ ] Invalid or poor-quality input produces controlled errors.

### Test data and devices
- [ ] One Admin test account.
- [ ] At least two Employee test accounts.
- [ ] One employee with enrollment completed.
- [ ] One employee without enrollment.
- [ ] Test office/employee data as required by the backend.
- [ ] Camera-enabled laptop/desktop and a location-enabled device.
- [ ] A way to test denied camera and location permissions.

Use test identities and images only where you have authorization. Do not use another person's face data without consent/authorization.

## 5. Test order

Perform tests in this order:

1. Frontend build and lint.
2. Authentication and authorization.
3. Admin workflows.
4. Employee dashboard and attendance history.
5. Face enrollment.
6. Check-in and check-out.
7. Failure and security scenarios.
8. Responsive layout and browser checks.
9. Regression testing.

For every failure, record reproduction steps, timestamp, sanitized browser/network details, and relevant Java/Python log references. Identify the responsible layer before changing code. Never include passwords, JWTs, face images, embeddings, or other sensitive data in issue reports.

## 6. Test A — Build and runtime

From the repository root:

```powershell
cd frontend
npm install
npm run build
```

If a lint script exists in `package.json`, run:

```powershell
npm run lint
```

Use only scripts actually defined in `package.json`.

- [ ] Dependency installation succeeds.
- [x] Production build succeeds without TypeScript errors (local run: `npm run build`).
- [x] Lint succeeds, if configured (local run: `npm run lint`).
- [ ] Development server starts and the application loads.
- [ ] Browser console has no unexplained critical errors.
- [ ] Refreshing a page does not cause an unexplained blank screen.
- [ ] Built assets do not expose secrets.

## 7. Test B — Authentication and authorization

### Admin
- [ ] Valid Admin login succeeds against Java.
- [ ] Invalid credentials show a safe error.
- [ ] Admin is routed to the correct landing page.
- [ ] Token response is parsed using the actual backend response format.
- [ ] Authenticated requests send the expected Bearer token.
- [ ] Logout clears active client-side authentication state.
- [ ] Protected pages cannot be accessed after logout.

### Employee
- [ ] Valid Employee login succeeds.
- [ ] Employee sees only Employee navigation/pages.
- [ ] Employee cannot access Admin screens by typing their URLs.
- [ ] Employee cannot successfully call Admin APIs by manipulating frontend routes or requests.

### Session handling
- [ ] Expired/invalid token is handled consistently.
- [ ] Unauthorized responses do not leave a misleading authenticated UI.
- [ ] Repeated failures do not create an infinite redirect loop.
- [ ] Logout/login does not leave stale user details visible.

React route protection is not a security boundary. Java must enforce permissions for every protected API.

## 8. Test C — Admin workflows

Test only features and endpoints that actually exist.

### Dashboard
- [ ] Dashboard uses real API data.
- [ ] Counts and summary values match backend data.
- [ ] Loading, empty, and error states work.
- [ ] Backend failure does not crash the page.

### Employee management
Where supported:
- [ ] Employee list loads.
- [ ] Search/filter works according to the implemented API or documented client-side behavior.
- [ ] Employee details show the correct employee.
- [ ] Create employee works with valid data.
- [ ] Required-field and backend validation errors are displayed.
- [ ] Duplicate/conflicting data is handled using the backend response.
- [ ] Update works, if supported.
- [ ] Refresh reflects authoritative backend state.

### Office/geofence
Where supported:
- [ ] Office details load correctly.
- [ ] Location and radius are displayed accurately.
- [ ] UI does not imply browser-side geofence calculation is authoritative.
- [ ] Admin-only actions are unavailable to Employee users.

Do not present hardcoded metrics or sample records as live data.

## 9. Test D — Employee workflows

### Dashboard and history
- [ ] Dashboard loads the logged-in employee's own data.
- [ ] Today's attendance state is accurate.
- [ ] Enrollment status comes from Java.
- [ ] Loading, empty, and error states work.
- [ ] Employee A cannot access Employee B's information by changing a URL or request parameter.
- [ ] Attendance history uses the actual backend API.
- [ ] Dates/times use the intended timezone and consistent formatting.
- [ ] Pagination/filtering works if supported.
- [ ] Failed requests do not display stale data as current.

If profile functionality exists, verify employees can edit only fields permitted by the backend.

## 10. Test E — Camera and face enrollment

Follow the actual capture protocol and Python service contract. Do not change single-image capture to video/frame capture, or multipart to Base64, without updating and verifying both sides of the contract.

### Camera lifecycle
- [ ] Camera starts only after an explicit user action.
- [ ] Permission prompt is handled.
- [ ] Preview appears when access is granted.
- [ ] Denied permission and missing camera produce clear messages.
- [ ] Camera tracks stop after completion, cancellation, and component unmount.
- [ ] Reopening the screen does not leave multiple active streams.

### Enrollment
1. Log in as an Admin.
2. Open an active employee record and choose Enroll / Re-enroll Face.
3. Start camera and capture using the agreed protocol.
4. Review capture if the UI supports review.
5. Submit through Java.
6. Wait for Java's final response.
7. Confirm the displayed enrollment status matches backend state.

- [ ] Valid capture is processed successfully (requires an authorized camera capture).
- [ ] Poor-quality/no-face/multiple-face cases follow backend rules.
- [ ] Unsupported or oversized input is handled safely.
- [ ] Python unavailable produces a controlled error.
- [ ] Java timeout/business error is handled.
- [ ] Repeated submission does not create duplicate enrollment.
- [ ] Cancel does not submit data.
- [ ] Enrollment is not shown as complete until Java confirms it.

## 11. Test F — GPS and attendance

### Location permission
- [ ] Location is requested only after the employee initiates the attendance action.
- [ ] Permission denied, unavailable location, and timeout are handled.
- [ ] Accuracy is handled according to backend requirements.
- [ ] UI does not claim the location is valid before Java validates it.

### Check-in
1. Log in as an enrolled Employee.
2. Initiate Check-in.
3. Complete the required camera capture.
4. Obtain location through browser geolocation.
5. Submit using the actual Java endpoint and DTO.
6. Display Java's final response.

- [ ] Valid evidence is accepted when backend rules pass.
- [ ] Outside-geofence location is rejected by Java.
- [ ] Poor GPS accuracy follows backend policy.
- [ ] Face rejection/mismatch is displayed safely.
- [ ] Employee lacking required enrollment is blocked by Java.
- [ ] Python/Java failures are handled.
- [ ] Successful check-in updates dashboard and history.
- [ ] UI never shows success before Java confirms it.

### Check-out
- [ ] Check-out is available only when backend state permits it.
- [ ] Required face/location evidence is collected.
- [ ] Java validates and persists the result.
- [ ] Dashboard/history update after success.
- [ ] Repeated or out-of-sequence requests follow backend rules.

### Duplicate and uncertain submissions
- [ ] UI prevents accidental repeated clicks while a request is pending.
- [ ] Double-click does not create duplicate records.
- [ ] A timeout after submission does not trigger a blind retry of a non-idempotent operation.
- [ ] UI reconciles with authoritative attendance state before allowing another attempt, according to backend capabilities.

Do not invent client-side idempotency. If Java supports an idempotency key, use its documented contract. Otherwise document the limitation and avoid automatic retries.

## 12. Test G — Failure scenarios

| Scenario | Expected behavior |
|---|---|
| Java unavailable | Show network/service error; no fake success |
| Python unavailable | Show controlled verification failure from Java |
| Database unavailable | Safe backend error; no stack trace |
| Invalid/expired JWT | Handle authentication state consistently |
| Insufficient role | Access denied or appropriate redirect |
| Camera permission denied | Explain permission requirement; block capture |
| Camera unavailable | Clear device-unavailable message |
| GPS permission denied | Explain location requirement |
| GPS timeout | User-initiated safe retry |
| Poor face image | Request a new capture with useful guidance |
| Face mismatch | Neutral verification failure |
| Outside geofence | Display backend rejection reason |
| Slow API | Show progress and prevent repeated submission |
| Empty API response | Appropriate empty state |
| Unexpected response | Fail safely with sanitized diagnostic |
| Browser refresh mid-workflow | Do not assume an unconfirmed operation succeeded or failed |

Do not expose Python stack traces, biometric scores, embeddings, tokens, or sensitive verification internals.

## 13. Test H — Responsive and browser checks

Test desktop/laptop, tablet-sized, and mobile-sized viewports.

- [ ] Navigation remains usable.
- [ ] Forms and tables do not overflow unexpectedly.
- [ ] Buttons remain reachable.
- [ ] Camera preview fits the viewport.
- [ ] Attendance actions are usable on target mobile devices.
- [ ] Loading/error messages remain visible.
- [ ] Text is readable without unintended horizontal scrolling.

Test the browsers/devices intended for support. Camera and geolocation require a secure context in production. Localhost is generally suitable for local development; production must use HTTPS.

## 14. Privacy and security review

- [ ] No passwords or JWTs are hardcoded.
- [ ] No privileged Python credentials or secret keys are placed in Vite environment variables.
- [ ] Only non-secret configuration is exposed through `VITE_` variables.
- [ ] Face images/embeddings are not stored in localStorage/sessionStorage.
- [ ] Face images, embeddings, JWTs, and passwords are not logged.
- [ ] Camera tracks stop when no longer needed.
- [ ] Location is requested only for the attendance action.
- [ ] User-facing errors do not expose sensitive verification internals.
- [ ] Java enforces authentication, authorization, validation, geofence, and attendance rules.
- [ ] Consent/legal basis, retention, deletion, encryption, and manual fallback have been considered before real biometric deployment.

Passing this milestone does not itself establish legal or operational readiness for real employee biometric data.

## 15. Defect log

Maintain a defect log:

| ID | Area | Steps/condition | Actual result | Expected result | Owner | Status |
|---|---|---|---|---|---|---|
| F-001 | Login | Invalid password |  | Safe validation message | Frontend/Backend | Open |
| F-002 | Enrollment | Camera denied |  | Capture blocked with guidance | Frontend | Open |
| F-003 | Check-in | Outside geofence |  | Java rejection shown | Backend/Frontend | Open |

For each defect, record reproduction steps, environment/browser, timestamp, sanitized request/response details, relevant log reference, root cause, fix, and retest result. Never include real biometric data, passwords, or tokens.

## 16. Recommended execution order

1. Run frontend build and lint; fix static issues.
2. Start Java and Python; verify service connectivity and React-to-Java configuration.
3. Test login, roles, token handling, and logout.
4. Test Admin dashboard, employee management, and office information.
5. Test Employee dashboard and attendance history.
6. Test enrollment end to end.
7. Test check-in and check-out end to end.
8. Test permission denial, service downtime, invalid tokens, repeated submissions, and privacy/security.
9. Test responsive layouts and repeat critical workflows after fixes.

Debug one layer at a time. Check browser network/console, Java logs, Python logs, and database state as applicable.

## 17. Definition of Done

- [ ] Frontend production build succeeds.
- [ ] Lint/static checks pass, if configured.
- [ ] Admin and Employee login work against Java.
- [ ] Role restrictions work in React and Java.
- [ ] Admin and Employee screens use real backend data.
- [ ] Enrollment works end to end, or missing backend dependencies are documented.
- [ ] Check-in and check-out work end to end, or missing backend dependencies are documented.
- [ ] Java remains final authority for enrollment and attendance.
- [ ] Camera and GPS permission/error paths are tested.
- [ ] Duplicate/uncertain submissions are handled safely.
- [ ] No critical console errors remain.
- [ ] No known critical/high-severity defects remain open.
- [ ] Responsive layouts are checked on target sizes.
- [ ] Privacy/security checklist is reviewed.
- [ ] Test results and known limitations are recorded.

A workflow is not passed if it was tested only with mocked frontend data.

## 18. Execution results and remaining manual checks (2026-12-09)

Automated/local checks completed:
- `npm run lint` — passed.
- `npm run build` — passed (`tsc -b` and Vite production bundle).
- Existing Vite server on `http://localhost:5173/` — root request returned HTTP 200 and included the React root and Vite entry module. A second dev server was not started because Vite reported an existing process; that process was left running.
- Java `GET /api/v1/health` — HTTP 200; application and database reported `UP`.
- Python `GET /health` — HTTP 200; service reported `UP`.
- Local Admin login and authenticated `/api/v1/auth/me` — succeeded and returned `ADMIN`; admin employee list and office APIs returned successfully. No password, JWT, employee names, or location values were recorded here.

Not completed in this run:
- Employee login and role-denial checks, because no employee test credentials were provided or created.
- Visual browser and viewport checks; the Windows browser accessibility capture failed during automation recovery.
- Camera permission, face enrollment, GPS permission, attendance check-in and biometric failure scenarios; these require a user-authorized camera/device capture and an employee test account.
- Check-out, attendance history/current status, and enrollment-status refresh remain blocked by missing Java read/write endpoints documented above.

Use the manual test sequences below after preparing authorized test accounts and a camera/location-enabled device. Do not treat the face/GPS flows as passed based on the build or health checks.

## 19. Record these details for Milestone 17

Do not put secrets in this document or commit them to Git.

| Item | Value |
|---|---|
| Git repository URL | |
| Frontend root directory | `frontend` |
| Java backend production URL | |
| Python service production URL (Java server-side configuration) | |
| Frontend API base URL | |
| Java CORS allowed frontend origin(s) | |
| Neon database environment | |
| Supported browser/device list | |
| Outstanding defects/limitations | |
| Production test account/process | |

Keep passwords, database credentials, JWT signing secrets, API keys, and service-to-service credentials in the hosting provider's secret/environment configuration.

## 20. Next milestone

**Milestone 17 — Vercel Deployment**

It will cover:
- Deploying the React application from the shared repository with Vercel Root Directory set to `frontend`.
- Configuring frontend environment variables.
- Configuring Java and Python services using the existing hosting plan.
- Production API URLs and CORS.
- HTTPS camera and GPS verification.
- Production smoke tests and rollback steps.

Milestone 16 makes the integrated application reliable; Milestone 17 deploys that tested application.
