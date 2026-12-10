# MASHCOD Face Attendance — Milestone 17
## Production Deployment of React Frontend on Vercel

**Milestone:** 17 of 17  
**Previous milestone:** 16 — Frontend Integration and End-to-End Testing  
**Frontend location:** `frontend/` inside the existing shared Java project repository  
**Hosting:** Vercel for React; retain the existing hosting choices for Java, Python, and Neon.

## 1. Objective

Deploy the tested React application to Vercel and connect it to the production Java backend. Verify the complete Admin and Employee workflows over HTTPS.

This milestone covers GitHub preparation, Vercel configuration, production environment variables, Java CORS, Java-to-Python connectivity, Neon connectivity, production smoke tests, troubleshooting, and rollback.

**Prerequisite:** Complete Milestone 16 first. Do not deploy a build with known critical defects.

## 2. Production architecture

```text
Admin / Employee browser
        |
        | HTTPS
        v
React application (Vercel)
        |
        | HTTPS API requests
        v
Java Spring Boot backend
        |
        +------> Neon PostgreSQL
        |
        +------> Python face-verification service
                 (server-to-server only)
```

Rules:
- Browser calls Java only. It must not connect directly to Neon or privileged Python endpoints.
- Java owns authentication, authorization, employees, offices, enrollment state, attendance rules, geofence validation, and attendance records.
- Python performs face-processing tasks and returns results to Java.
- Java makes final business decisions and persists results.
- Production traffic must use HTTPS.
- Never expose database credentials, JWT signing secrets, or Python service credentials in frontend code or Vite variables.

## 3. Repository layout

Keep the shared repository. React remains in `frontend/`.

```text
mashcod-face-attendance/
├── src/                         # Java Spring Boot source
├── pom.xml
├── frontend/                    # React + Vite + TypeScript
│   ├── package.json
│   ├── package-lock.json
│   └── src/
├── python-face-service/         # Keep actual existing location/name
└── ...
```

This is illustrative; preserve the actual project layout. The Vercel project **Root Directory must be `frontend`**. Do not move `package.json` to the repository root.

## 4. Pre-deployment checklist

- [ ] Milestone 16 Definition of Done is satisfied.
- [ ] Frontend production build succeeds locally.
- [ ] Admin and Employee login/authorization are tested.
- [ ] Enrollment, check-in, and check-out are tested against real services.
- [ ] No critical/high-severity defects remain open.
- [ ] GitHub repository contains the shared project.
- [ ] Java backend, Python service, and Neon production database are available or have a confirmed deployment plan.
- [ ] Production URLs and environment values are known.
- [ ] No secrets are committed to Git.
- [ ] CORS will allow only intended frontend origins.
- [ ] Biometric consent/legal basis, retention, deletion, encryption, and manual fallback have been reviewed before real employee biometric use.

## 5. Step 1 — Prepare the shared Git repository

Run commands from the repository root (the directory containing `pom.xml` and `frontend/`):

```powershell
git status
git status --short
```

Review the existing `.gitignore`. Ensure generated files and secrets are excluded. Review these patterns and preserve any existing project-specific entries:

```gitignore
target/
frontend/node_modules/
frontend/dist/
.env
.env.*
!.env.example
frontend/.env
frontend/.env.*
!frontend/.env.example
__pycache__/
.venv/
venv/
.pytest_cache/
.idea/
.vscode/
```

Do not overwrite `.gitignore` blindly. Confirm no real secret is staged or committed. If a credential was exposed, rotate it; deleting it from the latest commit does not make it safe again.

Build the frontend:

```powershell
cd frontend
npm install
npm run build
cd ..
```

Use scripts that actually exist in `frontend/package.json`. Review the changes, then commit and push using your normal branch/PR process. Example commands, only if appropriate:

```powershell
git add .
git status
git commit -m "Prepare MASHCOD frontend for deployment"
git push
```

Never commit real `.env` credentials.

## 6. Step 2 — Record production URLs

Record actual service URLs before configuring Vercel. Do not copy example URLs.

| Item | Actual value |
|---|---|
| Vercel frontend URL | |
| Java backend base URL | |
| Python service URL (Java server-side only) | |
| Neon production database/environment | |
| Exact allowed frontend origin | |

The Python URL and any service-to-service secret belong in Java's server-side configuration, not in public frontend variables.

## 7. Step 3 — Configure and verify Java production deployment

Use the existing Spring Boot configuration and hosting setup. Configure production values through the backend host's environment/secret settings.

Review the actual names used by the project. Typical configuration categories are:
- Active Spring profile.
- Neon JDBC URL, username, and password.
- JWT signing secret/key and token settings.
- Python service base URL and service authentication, if used.
- Allowed frontend origin(s).
- Production-safe logging and error handling.

**Do not assume or invent environment variable names.** Inspect the existing `application.yml`, `application.properties`, configuration classes, and deployment setup. Add new names only if the application is updated to read them.

### Neon and Flyway

- [ ] Java connects to the intended Neon production database.
- [ ] Credentials exist only in backend-host secrets/configuration.
- [ ] Flyway migrations complete successfully.
- [ ] Expected schema/version is present.
- [ ] No local development database is configured accidentally.
- [ ] Database and migration errors are checked in backend logs.

Do not manually alter the production schema to bypass Flyway. Confirm backup/recovery arrangements before schema changes.

### Java service checks

- [ ] Java service starts successfully.
- [ ] Existing health endpoint reports healthy.
- [ ] Login and protected APIs work with their actual contracts.
- [ ] Backend enforces Admin/Employee permissions.
- [ ] Java can reach Python from its production runtime.
- [ ] Java can read/write required Neon records.

Use the health endpoint already implemented; do not invent a new route for this milestone.

## 8. Step 4 — Configure Java CORS

Configure CORS in the existing Spring Security/CORS configuration after inspecting the actual project code.

Requirements:
- Allow the exact production Vercel origin or configured custom-domain origin.
- Allow only methods required by the actual frontend API.
- Allow required headers such as `Authorization` and `Content-Type`, plus any other headers genuinely used.
- Handle preflight `OPTIONS` requests.
- Do not use wildcard origin as a shortcut for an authenticated production app.
- If cookies/credentials are used, configure credentialed CORS correctly; do not combine credentials with wildcard origin.
- Keep local development origins separate from production.

Restart/redeploy Java if needed. Then inspect the browser Network panel:
- [ ] Preflight requests succeed where required.
- [ ] Requests reach Java.
- [ ] CORS response headers contain the intended origin.
- [ ] Authorization headers are accepted.
- [ ] No CORS errors appear.

CORS is not authentication. Java must still validate tokens and permissions.

## 9. Step 5 — Verify Java-to-Python connectivity

The browser must not call Python. Java calls Python using the server-side URL and credentials configured on the Java host.

- [ ] Python service is deployed and healthy.
- [ ] Java's Python base URL is correct and reachable from its runtime.
- [ ] Service-to-service authentication is configured if required.
- [ ] Python endpoints are not unnecessarily exposed as public browser APIs.
- [ ] Request/response schema matches the tested contract.
- [ ] Timeouts are configured sensibly.
- [ ] Python failures become controlled Java errors.
- [ ] Logs do not contain images, embeddings, credentials, or sensitive payloads.

Do not put a privileged Python URL or secret in a `VITE_` variable.

## 10. Step 6 — Create/configure the Vercel project

1. Sign in to Vercel.
2. Select **Add New → Project**.
3. Import the existing MASHCOD GitHub repository.
4. Select the correct repository and production branch.
5. Set **Root Directory** to:

   ```text
   frontend
   ```

6. Confirm Vercel detects the React/Vite project.
7. Review build settings.

Typical Vite settings:

| Setting | Typical value |
|---|---|
| Framework Preset | Vite |
| Root Directory | `frontend` |
| Install Command | `npm install` or Vercel's lockfile-aware default |
| Build Command | `npm run build` |
| Output Directory | `dist` |

Use the actual scripts and output directory configured by this project. Do not override correct auto-detected settings unnecessarily.

Confirm the build log runs the frontend package scripts from `frontend/`.

## 11. Step 7 — Configure Vercel environment variables

Inspect the frontend code to identify the exact variable used for the Java API base URL. For example, a Vite project may use a variable shaped like `VITE_API_BASE_URL`; this is only an example. **Use the exact name referenced in the existing source code.**

In Vercel:
1. Open the project.
2. Go to **Settings → Environment Variables**.
3. Add the frontend's Java API base URL variable.
4. Set its Production value.
5. Add Preview/Development values only if those environments are intentionally configured.
6. Save and redeploy.

Vite security rules:
- Variables prefixed with `VITE_` are exposed in browser-visible assets.
- Only public, non-secret configuration belongs there.
- Never put database credentials, JWT signing keys, service-to-service secrets, or privileged Python credentials in frontend variables.
- Changing a Vercel variable does not update an already-built deployment; redeploy.

After deployment, confirm browser requests use the production Java URL, not localhost or a development server.

## 12. Step 8 — SPA routing and refresh

If React uses client-side routing, test direct navigation and refresh on nested routes.

- [ ] Application root opens.
- [ ] Protected route works after login.
- [ ] Refreshing a nested route does not produce an unexpected Vercel 404.
- [ ] Logout and browser back navigation do not reveal protected content.

If a nested route refresh fails, reproduce it and then consult the current Vercel behavior for the framework. Add a suitable SPA fallback/rewrite only if required. If adding `vercel.json`, place it in the Vercel project root (`frontend/`) and ensure API calls are not rewritten to the React app.

## 13. Step 9 — Deploy and inspect build output

Before deploying, confirm:
- [ ] Correct GitHub repository and production branch.
- [ ] Root Directory is `frontend`.
- [ ] Build command/output directory are correct.
- [ ] Production environment variables are configured.

Inspect the Vercel build log:
- [ ] Dependency installation succeeds.
- [ ] Vite build succeeds.
- [ ] No missing-module or TypeScript errors.
- [ ] Deployment completes.
- [ ] Assigned deployment URL opens over HTTPS.

Fix the root cause of build failures. Do not hide errors by weakening type checks or replacing real integration with placeholders.

## 14. Step 10 — Production smoke tests

Use dedicated test accounts. Avoid real employee biometric data until privacy/legal and operational readiness is reviewed.

### Availability and connectivity
- [ ] Vercel URL opens over HTTPS.
- [ ] No mixed-content warnings.
- [ ] Frontend calls production Java URL.
- [ ] No localhost URLs appear in production network requests.
- [ ] Existing Java health endpoint is healthy.
- [ ] Java reaches Neon and Python.

### Authentication and role security
- [ ] Admin login works.
- [ ] Employee login works.
- [ ] Invalid credentials are handled safely.
- [ ] Role-based navigation is correct.
- [ ] Java denies unauthorized API access.
- [ ] Logout and expired-token handling work.

### Admin and Employee screens
- [ ] Admin dashboard and implemented employee/office screens load real data.
- [ ] Employee dashboard and attendance history load correct user data.
- [ ] Employee cannot access another employee's information.
- [ ] Admin-only operations remain protected.

### Camera, GPS, and attendance
- [ ] Camera permission prompt works over HTTPS.
- [ ] Preview and capture work.
- [ ] Camera tracks stop after completion, cancellation, and navigation.
- [ ] Location permission prompt works.
- [ ] GPS evidence is sent to Java using the actual contract.
- [ ] Java validates geofence and attendance rules.
- [ ] Java calls Python for face processing.
- [ ] Java's final result is displayed.
- [ ] Check-in/check-out update authoritative attendance state.

### Failure paths
- [ ] Java/Python unavailable produces safe errors.
- [ ] Camera/GPS permission denial and timeout are handled.
- [ ] Outside-geofence and face rejection are handled.
- [ ] Slow requests do not cause duplicate attendance.
- [ ] Refresh during a workflow does not create false success.

Never display success until Java confirms the operation.

## 15. Step 11 — Production security review

- [ ] All production pages/API calls use HTTPS.
- [ ] No secrets appear in frontend source, built assets, or browser payloads.
- [ ] Browser does not receive database credentials.
- [ ] Browser does not call privileged Python endpoints.
- [ ] CORS allows only intended frontend origins.
- [ ] Java validates JWTs, roles, request data, geofence, and attendance sequence.
- [ ] Biometric material is not logged or stored in browser persistent storage.
- [ ] Camera stops when no longer required.
- [ ] Location is requested only for attendance.
- [ ] Errors do not expose stack traces or sensitive verification internals.
- [ ] Hosting logs and access permissions are appropriately restricted.

Review biometric consent/legal basis, retention, deletion, encryption, and manual attendance fallback before onboarding real employees.

## 16. Troubleshooting

| Symptom | Checks |
|---|---|
| Vercel build fails | Root Directory `frontend`, package scripts, lockfile, dependency and TypeScript errors |
| Page opens but API fails | API base URL, Java availability, Network panel, CORS |
| Requests go to localhost | Exact Vite variable name/value; redeploy |
| CORS error | Exact Vercel origin and Java preflight/CORS configuration |
| Login fails | Java URL, login contract, backend logs, database, token response |
| Dashboard empty | Authenticated request, role, backend data, response contract |
| Enrollment fails | Capture, Java request, Java-to-Python connectivity, service logs |
| Camera unavailable | HTTPS, browser permission, device availability, camera use by another app |
| GPS unavailable | HTTPS, browser permission, device location services, accuracy/timeout policy |
| Nested route returns 404 on refresh | SPA fallback and Vercel configuration |
| Java cannot reach Python | Production URL, network reachability, authentication, service logs |
| Java cannot reach Neon | JDBC URL, credentials, SSL/connection settings, network restrictions, Flyway logs |

Never paste tokens, passwords, credential-bearing database URLs, or biometric data into shared support messages.

## 17. Rollback and recovery

Before replacing a working production deployment:
1. Identify the last known-good Vercel deployment.
2. Record its URL and Git commit.
3. Record current Java/Python configuration.
4. Avoid coupling a frontend rollback with unreviewed database schema changes.

If the new frontend has a critical issue:
- Use Vercel deployment controls to restore/promote the last known-good deployment, following the current Vercel UI.
- If needed, revert the faulty Git commit and deploy again.
- Confirm the restored frontend is compatible with the currently deployed Java API.
- Repeat login and core workflow smoke tests.

A frontend rollback does not roll back Java, Python, or Neon schema changes. Handle those components independently.

## 18. Deployment record

Complete after deployment. Do not record secrets.

| Item | Deployed value |
|---|---|
| GitHub repository | |
| Production branch | |
| Vercel project name | |
| Production frontend URL | |
| Vercel Root Directory | `frontend` |
| Deployment commit | |
| Java backend URL | |
| Python service status (server-side) | |
| Neon database/migration status | |
| CORS production origin | |
| Smoke test date | |
| Known limitations | |
| Last known-good deployment | |

Store secrets only in the relevant hosting provider's secret/environment configuration.

## 19. Definition of Done

- [ ] Vercel is connected to the correct shared GitHub repository.
- [ ] Root Directory is `frontend`.
- [ ] Production build succeeds.
- [ ] Frontend is accessible over HTTPS.
- [ ] Frontend uses the production Java API URL.
- [ ] Java CORS allows only intended frontend origin(s).
- [ ] Java connects to Neon and migrations are in the expected state.
- [ ] Java reaches Python server-to-server.
- [ ] Browser never calls Neon or privileged Python endpoints.
- [ ] Admin and Employee login and role restrictions work.
- [ ] Dashboards load real data.
- [ ] Enrollment, check-in, and check-out pass authorized production smoke tests.
- [ ] Camera and GPS work in the HTTPS deployment.
- [ ] Critical failure paths are tested.
- [ ] Rollback procedure and last known-good deployment are recorded.
- [ ] No critical deployment issue remains open.

## 20. What remains after Milestone 17?

The planned feature implementation and initial deployment sequence (Milestones 1–17) will be complete. That does not automatically mean the application is ready for unrestricted real-world use.

Plan a separate production-readiness and pilot phase:
1. Security review and appropriate penetration testing.
2. Biometric privacy/legal review, consent, retention, deletion, and encryption.
3. Database backup and tested restore procedure.
4. Monitoring, alerting, and log-retention policies.
5. Load/concurrency testing for simultaneous attendance activity.
6. Operational support and incident-response process.
7. Controlled pilot with a small authorized group.
8. Fix pilot feedback and expand gradually.

**Milestone 17 completes the planned build-and-deploy sequence. Production readiness, privacy approval, and pilot validation remain operational responsibilities.**
