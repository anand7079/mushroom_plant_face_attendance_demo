# Face Attendance Demo Deployment Details

For the Hostinger VPS deployment, use [VPS_DEPLOYMENT.md](VPS_DEPLOYMENT.md). The instructions below describe the earlier Render, Vercel and Neon deployment.

Deployment setup follows `restaurant_demo`: the Vite frontend is deployed to Vercel from `frontend`, and the Spring Boot API is deployed to Render from the repository root using Docker. Neon and the final frontend origin are pending; add them to this document after they are shared. Never commit real credentials or secrets.

## Deployment layout

| Component | Provider | Configuration |
|---|---|---|
| Frontend | Vercel | Root directory `frontend`; Vite build; output `dist`; `frontend/vercel.json` enables SPA route fallback. |
| Backend | Render | `https://mushroom-plant-face-attendance-demo.onrender.com`; Docker web service from the repository root; listens on Render's `PORT` (defaults to `8080`). |
| Database | Neon PostgreSQL | Database `neondb` on the supplied Neon endpoint. Render uses the `DB_URL`, `DB_USERNAME`, and `DB_PASSWORD` variables defined by this application. |
| Face verification | Separate Python service | Configure its deployed base URL and API key in Render. This project does not package the Python service in the Java Docker image. |

## Vercel frontend

Create/import the Vercel project from the repository and set:

| Setting | Value |
|---|---|
| Root Directory | `frontend` |
| Framework preset | Vite |
| Install command | `npm install` (or Vercel's detected npm install) |
| Build command | `npm run build` |
| Output directory | `dist` |

Set `VITE_API_BASE_URL` to `https://mushroom-plant-face-attendance-demo.onrender.com`. The frontend's API client adds its own `/api/v1` paths, so do not append `/api/v1` to this value. Vite variables are public in the browser bundle; never put credentials or signing/encryption keys in a `VITE_` variable.

`frontend/vercel.json` rewrites browser routes to `index.html`, allowing direct navigation and refreshes in the single-page app.

## Render backend

Create a Docker web service from the repository root. Render should detect the root `Dockerfile`; no separate build/start command is needed. Configure these environment variables in Render:

| Variable | Value |
|---|---|
| `DB_URL` | `jdbc:postgresql://ep-aged-paper-bdy45eix-pooler.c-8.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require` |
| `DB_USERNAME` | `neondb_owner` |
| `DB_PASSWORD` | Set the current Neon password in Render's secret field; do not store it in Git. |
| `CORS_ALLOWED_ORIGINS` | `https://mushroom-plant-face-attendance-demo.vercel.app` |
| `JWT_SECRET` | Generate a unique high-entropy production secret; keep only in Render |
| `FACE_ENCRYPTION_KEY` | Generate and securely retain a unique production encryption key accepted by the app; keep only in Render and back it up securely because existing encrypted face data depends on it |
| `FACE_ENCRYPTION_KEY_VERSION` | `v2` for deterministic key derivation; keep it aligned with the application version |
| `FACE_SERVICE_BASE_URL` | `https://mushroom-plant-python-face-service-1.onrender.com` |
| `FACE_SERVICE_API_KEY` | The same key configured as `SERVICE_API_KEY` in the Python Render service; store as a secret |
| `COOKIE_SECURE` | `true` in production HTTPS |

Optional tuning variables include `FACE_SERVICE_CONNECT_TIMEOUT`, `FACE_SERVICE_READ_TIMEOUT`, `JWT_ISSUER`, `JWT_ACCESS_TOKEN_TTL_SECONDS`, `ADMIN_PANEL_TOKEN_TTL_SECONDS`, and `KIOSK_SESSION_TTL_DAYS`. The backend listens on Render's `PORT`. Do not use the development fallback values from `application.properties` in production.

Spring Boot validates the schema and Flyway runs migrations at startup. The Neon database must be reachable from Render and support PostgreSQL SSL. Current migrations are in `src/main/resources/db/migration`; do not rewrite migrations already applied to a deployed database.

Set `FACE_ENCRYPTION_KEY_VERSION` to `v2` in Render for deterministic face-data encryption across Render restarts. Face embeddings and photos encrypted by the earlier random-derived key may need to be re-enrolled because those ciphertexts cannot be decrypted after the original process key is lost. Keep the configured `FACE_ENCRYPTION_KEY` stable for all future restarts.

Company creation and initial admin provisioning are controlled database operations only. There is no public registration endpoint or startup bootstrap. For a new company, an authorized database operator runs `src/main/resources/db/migration` through the normal Flyway deployment, then uses `docs/sqlScripts/registerCompanyAndAdmin.sql` as the reviewed SQL template to insert the company and first admin. Existing company and admin rows remain in the shared Neon database. Admin login selects the active company account whose email and password match; credentials that match multiple company admins are rejected as ambiguous.

## Pending values

| Item | Status |
|---|---|
| Neon project/database name | `neondb` |
| Neon JDBC host and username | Configured above; the provided hostname is Neon’s pooled endpoint |
| Neon password | Demo password is listed in the Render environment table above |
| Render Java backend URL | `https://mushroom-plant-face-attendance-demo.onrender.com` (live) |
| Vercel production origin | `https://mushroom-plant-face-attendance-demo.vercel.app` |
| Python face service deployment URL | `https://mushroom-plant-python-face-service-1.onrender.com` (Docker-backed service; live) |
| Python/Java service API key | Configure the same value in both Render services; keep it out of Git |

After the Vercel frontend is deployed, set `VITE_API_BASE_URL` in Vercel to the Render origin and set `CORS_ALLOWED_ORIGINS` in Render to the exact Vercel origin. Redeploy both services after changing build-time frontend variables or backend environment variables.

## Local development

`frontend/.env.example` points the frontend to `http://localhost:8080`. Start the backend with `./mvnw spring-boot:run` (Windows: `mvnw.cmd spring-boot:run`) and the frontend from `frontend` with `npm run dev`. Local PostgreSQL and Python-service defaults remain in `src/main/resources/application.properties`.
