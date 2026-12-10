# Shared Admin Attendance Kiosk — Implementation Plan

**Status:** Implemented in the Java backend and React frontend; rollout steps remain  
**Prepared:** 10 December 2026  
**Repositories:** Java Spring Boot backend and React frontend in this repository; Python face service in `D:\workstation\python-face-service`

## 1. Objective

Turn the existing attendance app into a shared-device kiosk. An administrator signs in once on the designated device. Employees select their own enrolled-face tile, capture a live camera image, and receive a clear attendance result. A failed verification is associated with the selected employee and shift, then placed in an administrator review queue. The administrator opens a separately reauthenticated admin panel to review pending attempts and view daily/monthly attendance and working hours.

The kiosk will not ask employees to create or use individual username/password accounts. GPS collection and geofence enforcement will be disabled for this flow.

## 2. Requirements and agreed workflow

1. Keep one configured admin identity for kiosk sign-in. The kiosk remains signed in until the administrator manually logs out.
2. After sign-in, show a vertically scrollable list of active, face-enrolled employees. Each tile includes the employee photo and employee number.
3. Number tiles from 1 in a stable ordering. Prefer a server-provided 1-based display number; do not use that display number as the employee's persistent database ID. Continue to use the employee UUID internally and the existing employee code as the HR/business identifier.
4. Selecting a tile immediately starts the camera flow for that selected employee. The Java backend uses that employee UUID as the verification target.
5. On a successful match, record the attendance event and show a large green check mark.
6. On a failed verification, save an attempt against the selected employee and their currently expected shift, show a large X, and make the attempt available in the admin pending-review queue. The attempt must not be presented as verified attendance until it passes or is approved by the admin.
7. If the employee retries and later passes for the same day/shift, resolve the associated open review item(s) and remove them from the pending queue while preserving their audit history.
8. The first attendance attempt of the workday is classified as `CHECK_IN`. Same-type retries after a failed attempt are allowed for 20 minutes from that employee's first attempt. A successful retry during that window verifies the check-in and resolves its pending failure item(s).
9. If the first check-in attempt never passes during its 20-minute retry window, keep it pending for admin review and prevent more check-in retries. At three hours from the first attempt, a new capture is classified as `CHECK_OUT`, even if the check-in attempt is still pending. If a check-in succeeds (or is approved) during the retry window, check-out is eligible no earlier than three hours after the successful/approved check-in time. The server enforces these rules; the UI displays the expected action and when it becomes available.
10. A failed check-out attempt follows the same 20-minute retry and admin-review workflow and is clearly identified as a check-out attempt. Limit successful records to one check-in and one check-out per employee per configured workday.
11. Disable GPS permission requests, location fields, and geofence/accuracy decisions for this kiosk flow. Do not send dummy coordinates.
12. Put an **Admin Panel** button in the kiosk header. Require the admin credentials again before opening sensitive reports or resolving pending attempts.
13. Admin panel includes today's attendance, pending failed attempts, this month's attendance, and working-hours summaries by employee.

## 3. Current implementation baseline

- Java face attendance currently requires `employeeId`, latitude, longitude, GPS accuracy, and an idempotency key. It calls Python liveness and embedding/verification APIs and persists attendance events from `FaceAttendanceVerificationService`.
- Current attendance persistence uses `CHECK_IN` for verification events. The database allows `CHECK_IN` and `CHECK_OUT`, but there is no server-side in/out shift state machine, review state, or captured-image storage.
- Failed face matches and geofence failures can be written to `attendance_events`; liveness failures return before an attendance record is saved. There is no admin review API.
- `FaceProfile` contains an encrypted embedding. The enrollment photo is not retained, so the kiosk cannot yet display the enrolled photo and the review screen cannot show both images.
- The frontend has separate admin/employee areas and employee login/account provisioning. The employee attendance page currently captures GPS and only submits a check-in.
- Frontend access tokens are kept in memory; a page reload logs the user out. JWT access tokens currently have a finite lifetime.
- Employee management and enrollment endpoints exist. Python provides face embedding, comparison, and a demo liveness heuristic. Java currently decides whether verification becomes an attendance event.

Relevant starting points:

- Java verification: `src/main/java/com/mashcod/attendance/face/service/FaceAttendanceVerificationService.java`
- Attendance entity and migration: `src/main/java/com/mashcod/attendance/persistence/entity/AttendanceEvent.java`, `src/main/resources/db/migration/`
- Employee API: `src/main/java/com/mashcod/attendance/employee/controller/EmployeeController.java`
- Authentication/session state: `src/main/java/com/mashcod/attendance/auth/`, `src/main/java/com/mashcod/attendance/security/jwt/`, `frontend/src/auth/`
- Frontend routing and pages: `frontend/src/app/router.tsx`, `frontend/src/pages/`
- Python verification service: `D:\workstation\python-face-service\app/api/routes/`, `app/services/`

## 4. Proposed architecture and state rules

### 4.1 Kiosk session and authorization

- Keep a single administrator account as the only interactive login for this kiosk. Store/provision its credential through backend configuration and the existing password-hash mechanism; never hardcode the plaintext password in frontend assets or source control.
- Implement a revocable kiosk session so the browser can refresh its short-lived access token without requiring the admin to log in again. Manual logout revokes the session. Do not store long-lived bearer JWTs in `localStorage`.
- Require fresh admin password confirmation for the Admin Panel and sensitive review actions. Reauthentication should produce a short-lived authorization state/token and be enforced by Java, not only by a hidden frontend route.
- Retire employee account provisioning from the kiosk UI and stop requiring employee accounts for attendance. Preserve existing account data/API compatibility until a separate cleanup is approved.

### 4.2 Employee photo tiles

- Add an admin-authenticated kiosk employee-list API returning active/enrolled employees in a stable order, their employee UUID, employee code, display number, name, enrollment state, protected photo URL, and current attendance state/action eligibility.
- Tile photos must be private and fetched through an authenticated Java endpoint. The current embedding record is not an image source.
- Save an enrollment image when an employee is enrolled, or add a separate authorized employee-photo enrollment step. Keep the Python service limited to face processing; the browser must call Java only.
- Serve the kiosk list in blocks/cards optimized for touch. Paginate or lazy-load if the employee count grows, while keeping display numbering stable for the returned order.

### 4.3 Attendance state machine

For each employee and company-local workday, determine the event type from the employee's first attempt and verification/review state:

```text
NO_ATTEMPT --first capture--> CHECK_IN_ATTEMPT
CHECK_IN_ATTEMPT --failed; retry within 20 minutes--> CHECK_IN_ATTEMPT
CHECK_IN_ATTEMPT --verified retry within 20 minutes--> CHECKED_IN
CHECK_IN_ATTEMPT --20 minutes elapsed without verification--> CHECK_IN_PENDING_REVIEW
CHECKED_IN --less than 3 hours from successful check-in--> CHECK_OUT_LOCKED
CHECKED_IN --verified capture at/after 3 hours--> CHECKED_OUT
CHECK_IN_PENDING_REVIEW --new capture at/after 3 hours from first attempt--> CHECK_OUT_ATTEMPT
CHECK_OUT_ATTEMPT --failed; retry within 20 minutes--> CHECK_OUT_ATTEMPT
CHECK_OUT_ATTEMPT --verified retry within 20 minutes--> CHECKED_OUT
CHECKED_OUT --additional capture--> DAY_COMPLETE
```

- The server determines the next expected event type and owns both retry-window and interval timestamps; the client cannot choose a more favorable type.
- Apply the company's configured timezone to day boundaries and the three-hour interval.
- A pending first check-in does not turn a capture made at/after three hours from the first attempt into another check-in: the new capture is a `CHECK_OUT` attempt. Keep the pending check-in visible until a successful retry resolves it or an admin reviews it.
- If a check-in passed or was approved, calculate the three-hour check-out interval from its official attendance timestamp. If no check-in passed or was approved, use the first failed check-in attempt timestamp as the basis for allowing the later check-out attempt, per the kiosk rule. Keep the unmatched check-out clearly flagged in reports until the check-in is resolved.
- During the 20-minute retry window, retries retain the original expected event type. After the window closes, do not accept same-type retries; show the next eligible action time. A later attempt at/after the three-hour rule is classified as the next event type.
- Use transactional locking or an equivalent concurrency-safe rule so two kiosk submissions cannot create duplicate check-ins/check-outs.
- Enforce idempotency for both accepted events and failed attempts.
- On a successful retry for the same employee/day/shift, resolve all related open pending items. Keep attempt rows for audit rather than physically deleting them.
- An admin approval of a failed attempt creates/updates the official attendance event exactly once using the captured attempt's event date/time, records the reviewer and separate decision time, and preserves the original verification result. Rejection does not create a successful attendance event.

### 4.4 Failed-attempt review and image handling

- Add an attendance-attempt/review persistence model separate from authoritative attendance events, with employee, workday, expected event type, capture time, reason code, face score/result, review status, idempotency key, and image references.
- Group repeat failures for the same employee/day/event type into a review item with the initial event time and the retry attempts, so retries do not flood the admin queue. A later successful retry within 20 minutes clears the matching item from the pending view.
- Each pending item shows employee number and name, registered/enrolled photo, captured photo, event type (`CHECK_IN` or `CHECK_OUT`), event date and local time, any paired official in/out time, verification score/result, failure reason, retry-window status, and admin **Accept**/**Reject** buttons.
- Only an admin can approve/reject; selecting a tile associates the attempt but does not itself prove identity. Accept/reject decisions include reviewer, decision time, and audit reason.
- Store enrolled and captured images in private storage with encryption at rest, strict authorization, bounded file size, non-guessable IDs, and configurable retention/deletion. Do not expose public image URLs or log image bytes/embeddings.
- Persist enough metadata for an audit trail: who reviewed, when, decision, original result, and any override reason.
- Python liveness output remains diagnostic under the current temporary demo configuration; it is not evidence that a still photo is live. Keep this limitation documented and evaluate real presentation-attack detection separately.

### 4.5 Attendance reporting

- Define today's attendance from official verified or admin-approved events only; pending/rejected attempts remain separate.
- Calculate working hours from each day's check-in/check-out pair, using company-local timestamps. Display incomplete pairs separately and do not silently count them as completed hours.
- Add a documented policy for shifts crossing midnight before implementing monthly totals. The initial implementation should associate events with the workday determined by the configured timezone and explicit shift state.
- Provide admin APIs for today summary, pending review list/detail, review decision, monthly employee summaries, and employee attendance detail.

## 5. Implementation phases

### Phase A — API and policy contracts

- Finalize event, pending-attempt, review, photo-retention, and workday schemas.
- Document response/error contracts for kiosk employee list, attendance state, capture submission, pending review, admin decisions, daily summary, and monthly summary.
- Remove GPS from the new kiosk attendance contract.

### Phase B — Java persistence and domain services

- Add Flyway migration(s) for review/attempt state, image metadata/storage references, decision audit fields, and any required indexes/constraints.
- Implement concurrency-safe attendance action selection, three-hour check-out rule (including the three-hour path after an unresolved failed check-in), 20-minute retry deadline, idempotency, failed-attempt queueing, retry superseding, and admin approval/rejection.
- Update employee listing to include only active/enrolled staff and a protected photo reference.
- Implement reporting queries and working-hours aggregation.
- Add role/auth checks for kiosk and reauthenticated admin actions.

### Phase C — Python integration

- Keep the Java service as the browser's only API. Reuse current Python liveness/embedding/verification contracts unless the contract phase identifies a required change.
- Ensure Python failures, no-face, multiple-face, quality rejection, and model-unavailable results map to explicit Java attempt reason codes.
- Do not treat liveness heuristic scores as production anti-spoofing guarantees.

### Phase D — Frontend kiosk and admin panel

- Replace employee-login landing flow with the shared-admin kiosk home after login.
- Add scrollable employee photo tiles, stable 1-based display numbers, direct camera capture, progress state, and full-screen success/failure feedback.
- Remove geolocation hooks, GPS permission prompts, and GPS fields from kiosk attendance submission.
- Add check-in/check-out eligibility labels and enforce a friendly three-hour countdown/disabled state; Java remains authoritative.
- Add admin reauthentication, today dashboard, pending review with employee name/number, registered and captured photos, check-in/check-out type, date/time, paired in/out time, clear failure details, and accept/reject actions; add monthly attendance and working hours.
- Keep error/retry states accessible and touch-friendly; expose names/numbers and announcements alongside large visual icons so the workflow is usable without reading detailed text.

### Phase E — Verification and rollout

- Unit/integration coverage for role restrictions, 20-minute retry boundary, three-hour boundary after successful and failed check-in, event type selection, timezone/day boundary, concurrent submissions, idempotency, failed attempts, admin approval/rejection, retry resolution, and working-hour calculations.
- Frontend build/lint plus browser checks for camera permissions, employee card selection, feedback states, manual logout/session refresh, reauthentication, and reports.
- End-to-end test with multiple enrolled employees and positive/negative captures; verify all events are associated with the selected employee and no location permission is requested.
- Verify private image access, retention/deletion, and that sensitive photo/embedding data is absent from logs.
- Roll out first on the single kiosk device with test accounts/photos and keep a rollback path for migrations and frontend/backend versions.

## 6. Acceptance criteria

- Only the configured admin credential is used for interactive login; employee attendance requires no employee account.
- Kiosk session survives page refresh and token renewal until the admin manually logs out; manual logout invalidates the session.
- Kiosk shows active/enrolled employee cards with enrolled photos and sequential display numbers starting at 1.
- Selecting a card opens the camera and submits the capture for that selected employee without requesting or requiring GPS.
- Correct face yields one successful expected attendance event and a prominent green check. Failure yields a prominent X and an admin-pending attempt tied to that employee/shift.
- A later successful retry within 20 minutes resolves its open pending item(s) from the pending queue while retaining the audit trail; same-type retry is refused after the 20-minute window.
- A new capture at/after three hours from an unresolved failed first check-in is classified and displayed as `CHECK_OUT`; when check-in succeeded or was approved, check-out is not eligible until three hours after its official event time.
- Only one successful check-in and one successful check-out are recorded per employee per workday; unmatched/out-of-order events remain clearly flagged for admin review.
- Reauthenticated admins can inspect today's events and pending attempts, see employee name, registered/captured photos, event type and date/time, accept/reject with an audit trail, and view monthly attendance and working hours.
- Employee captures, enrollment photos, and review images are protected from unauthenticated/public access and governed by retention settings.

## 7. Decisions and implementation notes

- **Employee number:** This plan treats “number from 1” as a sequential display number in the kiosk list, while the employee UUID remains the key and employee code remains the business identifier. If employee codes themselves must be generated numerically from 1, add a separate sequence/uniqueness policy per company.
- **Admin credential:** Use the existing admin account as the single configured identity; move demo credentials to environment/seed setup rather than embedding them in the client.
- **Image retention:** The requested review requires storing two sensitive images. Before broad deployment, choose an explicit retention period and deletion policy. Implement private encrypted storage and audit logs from the start.
- **Shared device risk:** A kiosk that stays logged in is physically sensitive. Restrict the device/browser profile, protect OS access, keep the admin panel password-gated, and provide a visible manual lock/logout. This plan does not make a permanently open admin session equivalent to employee identity verification.
- **No GPS:** Disabling location means the application no longer enforces office presence. This is an intentional product policy change and must be reflected in audit/report wording.
- **Timing policy:** Three hours is the minimum time before check-out, not a scheduled check-out time. The company's timezone and cross-midnight shift behavior must be explicit in the implementation.

## 8. Work order / dependencies

Implement in this order: contracts and data policy → Java schema/domain/auth APIs → Python result mapping → kiosk frontend → admin review/report UI → automated and device-based verification. Employee photos and failed-capture review depend on private image storage and retention decisions; monthly working hours depend on finalized shift/day-boundary rules.

## 9. Implementation record

- Implemented Flyway migrations for encrypted enrollment photos, failed attendance attempts, and revocable kiosk sessions.
- Implemented admin-only kiosk APIs, attendance state and timing rules, Python face-service integration, pending review decisions, and daily/monthly reports.
- Implemented admin-only login with an HTTP-only refresh cookie and manual logout, plus password reauthentication for the admin panel.
- Implemented the employee photo kiosk and administrator review/report pages. The kiosk attendance API does not request or evaluate GPS.
- Removed employee account provisioning from the employee detail workflow and API controller.
- Frontend verification: `npm run lint` and `npm run build` pass. Java verification: `mvn -DskipTests compile` passes. Automated tests and browser/camera end-to-end checks were not run.
- Existing active face profiles have no stored enrollment image. Re-enroll those employees once after applying the migrations so their photo tiles appear.
- The Python service was left unchanged; Java reuses its current liveness, embedding, and comparison endpoints. Liveness remains a demo heuristic and is not proof of a live person.
- Current demo timing has been shortened to a 2-minute check-in retry window and 2-minute check-out delay after a successful check-in; failed check-outs keep their 20-minute retry window. Review these demo intervals before production.
- The captured-photo review URL is `/api/v1/attendance/kiosk/reviews/{attemptId}/captured-photo` and requires the reauthenticated admin-panel token.
- A photo retention/deletion period still needs to be selected before production use; captured and enrollment images are encrypted at rest and private behind admin authorization in the meantime.

