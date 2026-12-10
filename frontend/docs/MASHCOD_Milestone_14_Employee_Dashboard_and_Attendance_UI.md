# MASHCOD Face Attendance
# Milestone 14 – Employee Dashboard and Attendance UI Implementation Plan

## 1. Milestone objective

Build the Employee-facing dashboard and attendance interface in the existing React application.

An authenticated Employee should be able to:
- View their own dashboard.
- See their current/today attendance status when the backend provides it.
- See attendance history returned by the backend.
- Start a check-in or check-out workflow where the Java backend supports it.
- Understand whether an attendance action succeeded, failed, or needs another step.
- View useful validation messages when location, face verification, enrollment, or attendance rules prevent an action.

This milestone builds the Employee UI and connects it to the existing Java backend. The detailed browser camera/GPS capture experience and related integration are covered in **Milestone 15**. Do not build a fake attendance success flow in this milestone.

## 2. Project structure and assumptions

The frontend is nested inside the existing Java repository:

```text
mashcod-face-attendance/
├── src/                         # Spring Boot backend
├── frontend/                    # React + Vite + TypeScript
│   ├── src/
│   ├── public/
│   ├── package.json
│   └── ...
├── pom.xml
└── ...
```

Run frontend commands from the `frontend` directory:

```powershell
cd frontend
npm run dev
```

Do not create a separate React project or Git repository.

This milestone assumes:
- Milestone 11 (React foundation) is complete.
- Milestone 12 (authentication and authorization) is complete.
- Milestone 13 (Admin Dashboard) is complete or its shared layout/routing changes are safely integrated.
- Employee login works against the real Spring Boot backend.
- The application can identify the Employee role and authenticated employee identity.
- The centralized API client and token handling from Milestone 12 are available.
- Employee-specific backend APIs have been inspected and verified in Postman.

If a prerequisite is incomplete, resolve it before proceeding.

## 3. Important rule: verify the backend contract first

Do not invent endpoint paths, HTTP methods, request fields, response fields, attendance status names, or business rules.

Before implementing a screen or action:
1. Inspect the relevant Spring Boot controller, service, DTOs, entities, and security configuration.
2. Record the exact API method and path.
3. Record request parameters/body and response JSON.
4. Confirm which authenticated role can call the endpoint.
5. Verify the endpoint in Postman.
6. Implement the frontend service and TypeScript types to match the verified contract.

If an endpoint is not available, mark the feature as **blocked by backend API**. Do not simulate successful check-in/check-out or use hardcoded attendance records as real data.

Maintain or update:

```text
frontend/
└── docs/
    └── employee-api-contract.md
```

Document:
- Feature name
- HTTP method and exact path
- Authentication/role requirement
- Request shape
- Response shape
- Error response shape
- Postman verification result

The route examples later in this document are frontend routes only; they are not backend API paths.

## 4. Employee dashboard scope

### 4.1 Employee application layout

Create or reuse a responsive Employee layout with:
- Header/navigation.
- Employee identity information, if supplied by the backend.
- Main content area.
- Logout action using the Milestone 12 authentication flow.
- Mobile-friendly navigation.

Suggested Employee navigation:
- Dashboard
- Mark Attendance
- Attendance History
- Profile (only if a suitable backend API exists)
- Logout

Do not show Admin-only navigation to Employee users.

Reuse shared components where appropriate, but keep Admin and Employee navigation and route authorization distinct.

### 4.2 Employee dashboard overview

Build a simple landing page with data returned by verified backend APIs.

Potential information, only if available:
- Employee name or employee code.
- Today's attendance state.
- Latest check-in time.
- Latest check-out time.
- Attendance summary for a defined period.
- Face enrollment status, if the backend exposes it and the Employee is allowed to see it.

Rules:
- Display only values returned by the Java backend.
- Do not infer a final attendance state from browser time or local state.
- Do not calculate attendance totals from a partial history response.
- Do not expose another employee's information.
- If a summary API is not available, show a simple welcome page with links to supported functions rather than invented metrics.
- Include loading, empty and error states.

### 4.3 Today's attendance status

Create a clear status section for the current attendance day, based on the backend response.

Possible display concepts include:
- Not yet checked in.
- Check-in recorded.
- Check-out recorded.
- Verification pending or failed.
- Attendance action unavailable.

These are display concepts only. Use the actual backend status values and map them to friendly labels. Do not add new business statuses in React.

Display date/time using the backend-provided timestamp and an explicitly chosen display timezone consistent with the product requirements. Do not change or reinterpret the authoritative timestamp.

### 4.4 Check-in and check-out interface

Build the Employee attendance action area according to the real backend workflow.

In this milestone:
- Connect any existing attendance status or action APIs that can be safely called without the camera/GPS capture work assigned to Milestone 15.
- If the backend requires face evidence or GPS coordinates, do not submit placeholder evidence or bypass the requirement.
- Where the action requires camera/GPS capture not yet implemented, show a clear next-step state such as "Attendance verification setup will be available in the next implementation milestone" during development, or disable the action with an explanatory message.
- Do not display "Attendance marked successfully" unless the Java backend has confirmed the operation.

If the backend already supports a preflight/status endpoint, it may be used to show whether the employee is eligible to begin the action. Do not treat a preflight result as a completed attendance event.

Prevent duplicate submissions:
- Disable the action while a request is in progress.
- Avoid firing multiple requests from repeated clicks.
- Use the backend response as the final result.
- Refresh today's attendance state after a confirmed success.

The full camera and GPS capture workflow is implemented in Milestone 15.

### 4.5 Attendance history

Build an attendance history page using the actual Java API.

Potential displayed fields, depending on the response DTO:
- Attendance date.
- Check-in timestamp.
- Check-out timestamp.
- Attendance status.
- Verification outcome or a user-friendly reason, if appropriate and exposed by the backend.

Requirements:
- Show only the authenticated employee's own records.
- Use server-side pagination when supported.
- Use date filters only if supported by the API.
- Display empty state when there are no records.
- Display loading and error states.
- Do not fabricate records or calculate official attendance status in the browser.
- Handle incomplete records, such as a check-in without a check-out, according to the backend status.

### 4.6 Employee profile (optional)

Add a read-only profile screen only if the backend provides a suitable employee profile endpoint.

Display only fields required for the application. Do not expose internal Admin-only fields, sensitive data, biometric embeddings, or unnecessary personal information.

Profile editing is out of scope unless a verified backend API and explicit product requirement exist.

## 5. Suggested frontend structure

Adapt this to the existing Milestones 11–13 files. Do not duplicate existing API clients, auth contexts, route guards, or layouts.

```text
frontend/
└── src/
    ├── app/
    │   ├── router/
    │   └── layouts/
    │       └── EmployeeLayout.tsx
    ├── components/
    │   ├── common/
    │   └── feedback/
    ├── features/
    │   ├── employee-dashboard/
    │   │   ├── pages/
    │   │   ├── components/
    │   │   └── services/
    │   ├── attendance/
    │   │   ├── pages/
    │   │   ├── components/
    │   │   ├── services/
    │   │   └── types/
    │   └── employee-profile/
    │       ├── pages/
    │       └── services/
    ├── services/
    │   └── api/
    ├── types/
    └── ...
```

Architecture guidance:
- Reuse the authenticated API client from Milestone 12.
- Keep attendance API functions in the attendance feature.
- Define TypeScript types from verified Java DTOs.
- Keep shared UI components reusable across Admin and Employee screens.
- Avoid duplicating authentication or token logic.
- Keep official attendance decisions in Java, not React.

## 6. Routing and authorization

Add Employee routes using the routing approach already established.

Suggested frontend routes:
- `/employee/dashboard`
- `/employee/attendance`
- `/employee/attendance/history`
- `/employee/profile` (optional)

Requirements:
- Employee routes require authentication and the Employee role.
- Unauthenticated users are redirected to the existing login route.
- Admin users must not accidentally enter Employee-only routes unless the product explicitly permits a shared view.
- Employee users must not access Admin routes.
- Direct URL navigation must be protected.
- Backend APIs must independently enforce employee ownership and role authorization.

Important: Never trust an employee ID supplied by the browser to decide whose attendance history or profile is returned. Prefer backend endpoints that derive the authenticated employee identity from the security context. If an API accepts an employee identifier, the backend must verify that the authenticated user is allowed to access it.

Frontend route guards are for user experience, not a substitute for Spring Security.

## 7. API integration and data handling

Use the centralized API client from Milestone 12.

For each API:
- Create a typed service function.
- Match the verified HTTP method/path.
- Match query parameters and request body exactly.
- Handle the actual response envelope.
- Handle the backend's error format.
- Avoid duplicating base URLs or token injection.
- Do not log tokens or sensitive employee information.

After a successful attendance action:
1. Read the Java backend's confirmed response.
2. Display the confirmed outcome.
3. Refresh the attendance status using the appropriate read API.
4. Refresh history if the new event should appear there.

Do not update the UI optimistically in a way that implies an attendance event was recorded before the backend confirms it.

## 8. Error handling and user feedback

Handle at least:
- HTTP 400: validation or business-rule rejection.
- HTTP 401: unauthenticated or expired session.
- HTTP 403: authenticated user is not permitted.
- HTTP 404: requested record or resource not found.
- HTTP 409: duplicate/conflicting attendance action, if used by the backend.
- HTTP 5xx: server-side failure.
- Network timeout/offline condition.

Use the exact backend response contract to present a friendly message. Do not show raw stack traces or internal exception details.

For attendance action failures:
- Explain the reason when the backend provides a safe, user-facing reason.
- Do not claim the action was recorded.
- Allow retry only when appropriate.
- Do not automatically retry non-idempotent attendance submissions unless the backend contract explicitly supports safe idempotency.

## 9. Security and privacy requirements

- Do not put access tokens in source code or commit secrets.
- Reuse the Milestone 12 token strategy.
- Do not store face images, face embeddings, or sensitive biometric payloads in localStorage/sessionStorage.
- Do not log tokens, passwords, biometric data, or sensitive personal data.
- Do not allow the browser to choose another employee's identity for attendance actions.
- Java must enforce employee ownership, attendance rules, verification requirements and authorization.
- React must not make final GPS/geofence or face-match decisions.
- Do not call the Python face service directly from the browser.
- Show only information needed by the Employee.
- Maintain a clear manual/support fallback for employees unable to complete biometric verification, as defined by the product's backend/business process.

## 10. Implementation sequence

### Step 1 – Review Milestones 11–13 and backend APIs
- Run the frontend.
- Confirm Employee login and role detection.
- Confirm Employee route protection.
- Inspect Java APIs for employee dashboard, attendance status, attendance history and profile.
- Verify APIs in Postman.
- Document exact contracts in `frontend/docs/employee-api-contract.md`.

**Checkpoint:** Do not implement API-connected screens until their contracts are verified.

### Step 2 – Build Employee layout and navigation
- Create or reuse Employee layout.
- Add navigation links for supported screens.
- Add employee identity area if supported.
- Add logout through the existing authentication flow.
- Confirm Admin and Employee navigation remain separate.

**Checkpoint:** Employee can access Employee routes; Admin-only routes remain protected.

### Step 3 – Build Employee dashboard
- Integrate the available employee summary/status APIs.
- Display only backend-provided data.
- Add loading, empty and error states.
- Add navigation to attendance history and attendance action screen.

**Checkpoint:** Dashboard shows accurate backend data or a clear unavailable state.

### Step 4 – Build today's attendance view
- Integrate the current attendance status API.
- Display backend-provided timestamps and status.
- Add check-in/check-out controls only to the extent supported by the current backend workflow.
- Disable actions that require the Milestone 15 camera/GPS workflow until it exists.

**Checkpoint:** No fake attendance success or placeholder evidence is submitted.

### Step 5 – Build attendance history
- Integrate the history endpoint.
- Add pagination and filters only if supported.
- Display incomplete or rejected records according to the real backend response.
- Verify employee data isolation.

**Checkpoint:** The Employee sees only their own attendance records.

### Step 6 – Optional profile page
- Add a read-only profile page only if the verified backend API exists.
- Restrict fields to information the Employee is allowed to view.

**Checkpoint:** No unnecessary sensitive data is displayed.

### Step 7 – Error handling and responsive behaviour
- Test API errors and session expiry.
- Test repeated clicks and pending submissions.
- Test desktop and mobile layouts.
- Run lint and production build.

## 11. Testing checklist

### Authentication and authorization
- [ ] Employee can log in.
- [ ] Employee can access Employee dashboard.
- [ ] Unauthenticated user cannot access Employee routes.
- [ ] Employee cannot access Admin routes.
- [ ] Admin/Employee navigation is correctly separated.
- [ ] Logout works using the Milestone 12 flow.
- [ ] Expired token is handled correctly.

### Dashboard and status
- [ ] Dashboard displays only backend-provided data.
- [ ] Today's attendance status matches Java API.
- [ ] Timestamps are displayed consistently.
- [ ] Loading, empty and error states work.
- [ ] No hardcoded metrics or fake attendance records appear.

### Attendance actions
- [ ] Check-in/check-out controls match the actual backend workflow.
- [ ] Actions requiring camera/GPS are not bypassed.
- [ ] Duplicate clicks do not create duplicate requests.
- [ ] Success is displayed only after Java confirms it.
- [ ] Business-rule errors are displayed clearly.
- [ ] No unsafe automatic retry of non-idempotent requests.

### Attendance history
- [ ] History matches the backend response.
- [ ] Only the authenticated Employee's records are visible.
- [ ] Pagination/date filters work if supported.
- [ ] Empty and error states work.
- [ ] Incomplete attendance records display correctly.

### Security and quality
- [ ] No direct browser-to-Python calls.
- [ ] No biometric data or tokens in browser storage/logs.
- [ ] Backend enforces employee data ownership.
- [ ] Existing Admin screens still work.
- [ ] ESLint reports no new errors.
- [ ] Production build succeeds.
- [ ] Responsive layout works on desktop and mobile.

## 12. Commands to verify the frontend

Run from the existing frontend folder:

```powershell
cd frontend
npm run lint
npm run build
npm run dev
```

Use the scripts actually defined in `frontend/package.json`. If script names differ, inspect the file and use the available commands.

Open the local Vite URL printed in the terminal.

Use Postman to verify the backend independently from the browser. Do not interpret a working UI as proof that backend authorization and attendance rules are correct.

## 13. Definition of done

Milestone 14 is complete when:
1. Employee can access a responsive Employee dashboard.
2. Employee routes and navigation are role-protected.
3. Dashboard and attendance status use verified Java APIs.
4. Attendance history shows only the authenticated Employee's records.
5. Check-in/check-out controls reflect the real backend workflow.
6. No fake attendance events or placeholder verification evidence are submitted.
7. Camera/GPS-dependent actions remain gated until Milestone 15.
8. Loading, empty, success and error states are handled.
9. Admin functionality from Milestone 13 continues to work.
10. Lint and production build succeed.

## 14. Out of scope

Do not implement these in Milestone 14:
- Full browser camera capture and face enrollment/verification UI (Milestone 15).
- GPS permission and coordinate capture workflow (Milestone 15).
- Complete end-to-end integration and regression testing across all roles (Milestone 16).
- Vercel production deployment (Milestone 17).
- Payroll, leave, shifts, billing, subscriptions or multi-tenancy.
- Any frontend-only bypass of face, liveness, GPS or attendance rules.

## 15. Information to retain for the next milestone

At the end of Milestone 14, record:
- Actual Employee frontend routes.
- Actual backend API contracts used.
- Dashboard/status/history APIs available.
- Check-in/check-out workflow requirements.
- Any camera/GPS evidence required by Java.
- Features blocked by missing backend APIs.
- Known issues and lint/build/test results.

The next milestone is:

**Milestone 15 – Camera and GPS Integration**

It will implement browser camera capture, GPS permission/location acquisition, and the complete Java-orchestrated face-verification and attendance workflow. The browser will continue to call Java only; Java will communicate with the Python face service.
