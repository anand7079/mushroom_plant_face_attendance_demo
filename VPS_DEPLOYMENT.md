# Hostinger VPS deployment

This deployment runs the React frontend, Spring Boot backend, Python face service and PostgreSQL together using Docker Compose. PostgreSQL starts empty and Flyway creates the schema on the first backend start. No data is copied from Neon.

## Before starting

Use an Ubuntu VPS with Docker Engine and the Docker Compose plugin. Hostinger offers an Ubuntu with Docker template in its VPS operating system selection. Changing an existing VPS operating system can erase its contents, so use a fresh VPS or preserve existing data first.

Choose a domain or subdomain for the application and point its DNS A record to the VPS public IPv4 address. Caddy uses the domain to obtain and renew HTTPS certificates. Ports 80 and 443 must be available to this deployment and reachable from the internet. Camera access on phones requires HTTPS.

The build needs internet access for container images, dependencies and the Python model download. Allow enough disk space and memory for the Java build and OpenCV dependencies. The Python service remains in its own repository. Compose builds it from `PYTHON_SERVICE_PATH`, which defaults to the sibling directory `../mushroom_plant_python_face_service`.

## Deploy

Connect to the VPS using your Hostinger SSH access, then clone both repositories beside each other. Replace the repository URLs below with your own values.

```bash
ssh your-user@VPS_IP
git clone YOUR_REPOSITORY_URL attendance
git clone YOUR_PYTHON_REPOSITORY_URL mushroom_plant_python_face_service
cd attendance
docker --version
docker compose version
```

Create the deployment environment file.

```bash
cp .env.vps.example .env
nano .env
```

Set `APP_DOMAIN` to your domain without `https://` or a path. Adjust `PYTHON_SERVICE_PATH` if the Python repository is elsewhere. Replace every placeholder value. Generate independent random values for `POSTGRES_PASSWORD`, `JWT_SECRET`, `FACE_ENCRYPTION_KEY` and `FACE_SERVICE_API_KEY`. For example, run `openssl rand -hex 32` once per value. Keep the environment file private and retain a backup of the face encryption key. Existing encrypted photos and embeddings depend on that key.

`MAX_ACTIVE_EMPLOYEES` controls the active employee limit per company and defaults to 50. Set it to the intended limit before starting the backend. The Java service uses `http://python:8000` and the database hostname `database` inside Compose. The Python service uses its existing model defaults.

Start the stack.

```bash
docker compose up -d --build
docker compose ps
docker compose logs -f backend python frontend
```

The first build can take several minutes. Open `https://YOUR_DOMAIN` after Caddy obtains its certificate and the backend finishes Flyway migrations. The login page includes service status for Java and Python.

## Create the first company and administrator

The application has no public company registration page. Use the SQL template after the backend has completed its first startup. Copy it to a temporary file, replace the example company name, code, email and password, then run it against the new database.

```bash
cp docs/sqlScripts/registerCompanyAndAdmin.sql /tmp/attendance-company.sql
nano /tmp/attendance-company.sql
docker compose exec -T database sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < /tmp/attendance-company.sql
```

The temporary SQL file contains the initial password. Remove it once provisioning succeeds. Repeat the template with a different company code for each additional company. The administrator signs in with the email and password created for that company.

## Operations

View service logs and status.

```bash
docker compose ps
docker compose logs --tail=100 backend python frontend database
```

After updating the repository, rebuild and start the services. Flyway applies new migrations at backend startup.

```bash
git pull
git -C ../mushroom_plant_python_face_service pull
docker compose up -d --build
```

Create a database backup before updates and keep a copy off the VPS. The dump includes attendance and biometric records, so store it privately.

```bash
mkdir -p backups
docker compose exec -T database sh -c 'pg_dump -Fc -U "$POSTGRES_USER" "$POSTGRES_DB"' > backups/attendance.dump
```

Use a distinct filename for each backup. The `postgres_data` volume persists across container restarts and normal `docker compose down` operations. Avoid `docker compose down -v` when you want to keep the database, since it deletes the volumes.

If the site does not open, check DNS, port availability and `docker compose logs frontend`. If Java does not start, check `docker compose logs database backend`. If Python fails during the image build, check the build output for dependency or model download errors.
