# Yes App - Personal Training Platform

I built Yes App to track my own workouts, manage fitness programs, and analyze long-term strength and cardio progress without relying on third-party subscriptions. It is a personal project architected as a set of backend microservices with an Angular PWA on top, designed from the ground up to be scalable, secure, observable, and easy to iterate on locally.

## Architecture

[![Architecture Diagram](docs/architecture.png)](https://jsr-mario.github.io/training-app/)

*Click the diagram above to open the [Interactive Architecture Viewer](https://jsr-mario.github.io/training-app/) (route tracing, node focusing, and guided tours) or open [`docs/architecture.html`](docs/architecture.html) locally. The diagram source lives in [`docs/architecture.json`](docs/architecture.json) and is compiled into HTML, GitHub Pages (`docs/index.html`), SVG, and PNG using [Archify](https://archify.si).*

### Architectural Highlights

1. **Edge & Ingress (Zero Trust)**
   - **Cloudflare Tunnel**: Routes incoming HTTPS traffic into Caddy with zero open public ports.
   - **Caddy Proxy**: Internal reverse proxy enforcing strict HTTP security headers (HSTS, CSP, X-Frame-Options) while routing static PWA requests to Nginx and `/api/**` to API Gateway, configured with retry buffering (`lb_try_duration` / `lb_try_interval`) for zero-downtime rollouts.

2. **Microservices Core & Data**
   - **API Gateway (:8080, Actuator :8090)**: Stateless JWT verification, per-route Redis rate-limiting (dedicated limits for `/login`, `/forgot-password`, public auth routes, and protected APIs), and strict CORS.
   - **Auth Service (:8081)**: BCrypt 12 password hashing, short-lived JWT access tokens (15m), HttpOnly refresh cookies (7d), asynchronous email verification, and password reset via email (SHA-256 hashed tokens, 60s per-email cooldown, and automatic session/refresh-token invalidation via `password_changed_at`).
   - **Training Service (:8082)**: Core domain logic covering strength programs, active workout state persistence (in-workout set/rep and exercise edits without mutating the base plan), and cardio tracking (duration, distance, and pace).
   - **Analytics Service (:8083)**: Volume aggregation, linear-regression total volume trends, strict rep-range-matched progression suggestions and PRs, and cardio analytics (sport filters, KPIs, dual-axis duration/distance charts) fed via asynchronous fire-and-forget events.
   - **PostgreSQL 16**: Multi-schema isolation (`auth`, `training`, `analytics`) managed via Flyway migrations.
   - **Redis 7**: API Gateway rate-limiting storage and L2 query caching for `training-service` and `analytics-service`.

3. **Observability Stack (PLG + Host Monitoring & Alerting)**
   - **Node Exporter (:9100)**: Host OS metrics (CPU, RAM, and disk utilization).
   - **Prometheus (:9090)**: Continuous 30s scraping of Spring Boot `/actuator/prometheus` endpoints and `node-exporter` (48h retention within strict memory limits).
   - **Promtail & Grafana Loki (:3100)**: Docker container log scraping attached to `docker.sock` and low-footprint indexed log stream storage.
   - **Grafana (`127.0.0.1:3000`)**: Local-only GitOps-provisioned dashboards (service health, p95 latencies, JVM/host gauges, and Loki logs) plus automated SMTP email alerts (CPU >= 95%, RAM > 80% excl. cache, disk >= 50%/80%, and service down).

4. **Infrastructure & Zero-Downtime CI/CD**
   - **Self-Hosted Linux Server (Debian 12)**: Docker Compose host running production alongside an isolated containerized development/staging replica behind dedicated Cloudflare Tunnels.
   - **GitHub Actions & Self-Hosted Runner**: CI runs Java 21 Maven verification and Node 24 Angular unit tests, build, and lint on PRs (`develop` and `main`). CD uses path filtering (`dorny/paths-filter`) to build and push only modified multi-stage images to GHCR, then deploys locally via a self-hosted runner using container healthchecks (`docker compose up -d --wait`).
   - **Transactional SMTP (Resend / SMTP)**: Delivers account verification links, password reset links, and Grafana infrastructure alerts.
   - **Google Cloud Storage (GCS)**: Daily automated 3:00 AM cron backups (`scripts/backup-gcs.sh`) storing compressed PostgreSQL snapshots (`.sql.gz`), with a 15-day lifecycle rule that deletes older snapshots automatically.

## Tech Stack

**Backend**
- **Java 21 & Spring Boot 3.3:** Core microservices framework taking advantage of modern Java features and virtual threads.
- **Spring Cloud Gateway:** Centralized entry point, per-route Redis rate limiting, and stateless JWT validation.
- **Spring Security & Hibernate / JPA:** Authentication, session invalidation, and ORM.

**Frontend**
- **Angular 21:** Standalone components and modern Angular features.
- **TypeScript & RxJS:** Reactive programming for state and data streams.
- **PWA (Progressive Web App):** Installable, native-like user experience.

**Database, Cache & Observability**
- **PostgreSQL 16:** Relational data storage with per-service isolated schemas.
- **Redis 7:** Rate limiting and L2 query caching.
- **Flyway:** Automated, version-controlled database migrations.
- **Prometheus, Node Exporter, Grafana, Loki & Promtail:** Centralized host/application metrics, log aggregation, GitOps dashboards, and automated SMTP alerting.

**Infrastructure & DevOps**
- **Docker & Docker Compose:** Containerized environments with healthcheck-gated startup (`service_healthy`) for consistent development and production.
- **GitHub Actions (CI/CD) & Self-Hosted Runner:** Automated PR testing, path-filtered multi-stage container builds to GHCR, and zero-downtime local deployment.
- **Self-Hosted Linux Server & Cloudflare Tunnels:** Secure deployment without exposed public ports.

## Key Technical Highlights

- The application is split into independently deployable microservices (Authentication, Training, Analytics) rather than a monolith.
- All external traffic flows through Cloudflare Zero Trust Tunnels, Caddy (with HTTP security headers and rollout retry buffering), and Spring Cloud API Gateway, which validates JWTs statelessly and enforces per-route IP rate limiting via Redis.
- Cross-service communication relies on asynchronous fire-and-forget events; for instance, `training-service` notifies `analytics-service` of completed workouts without blocking the user's flow.
- Security is enforced via short-lived access tokens (15m), HttpOnly refresh cookies (7d), BCrypt 12 hashing, SHA-256 hashed password-reset tokens with 60s cooldowns, automatic refresh-token invalidation on password change, and strict environment-variable configuration.
- Zero-downtime deployments combine path-filtered CD builds (`dorny/paths-filter`), Spring Boot Actuator / Nginx healthchecks (`docker compose up -d --wait`), and Caddy upstream retry buffering on a self-hosted GitHub Actions runner.
- System monitoring collects container logs, Spring Boot p95 latencies, and host CPU/RAM/disk metrics within a tight memory budget using Prometheus, Node Exporter, Loki, and Grafana GitOps alerting.
- Both a hybrid local workflow (Dockerized data stores + native JVM/Node hot-reload) and an isolated containerized dev replica (`docker-compose.override.yml`) are supported for fast iteration.

## Local Development Setup

For standalone local development on a workstation, a **Hybrid Approach** keeps resource usage low: Postgres and Redis run in Docker while the microservices and Angular frontend run natively for immediate hot-reload feedback.

**Prerequisites:** Docker, NodeJS 24+, Java 21+, Maven

1. **Clone the repository:**
   ```bash
   git clone https://github.com/JSR-Mario/training-app.git
   cd training-app
   ```

2. **Configure Environment:**
   Copy `.env.example` to `.env.local` and populate the required development credentials. Ensure `JWT_SECRET` is a valid 64-character hexadecimal string.

3. **Start the Environment:**
   ```bash
   ./scripts/start-local.sh
   ```
   *This launches Postgres/Redis via Docker, waits for initialization, and boots all 4 Spring Boot services and the Angular frontend simultaneously with color-coded logs.*
   *Note: Leave SMTP credentials blank in local dev to log verification/reset links to the console.*

4. **Access the App:**
   - **Frontend (Hot-Reload):** `http://localhost:4200`
   - **API Gateway (Swagger UI):** `http://localhost:8080/swagger-ui.html`

5. **Stop the Environment:**
   Press `Ctrl+C` in the terminal to gracefully shut down the JVM/Node processes and automatically stop the Docker containers. If processes become orphaned, run `./scripts/stop-local.sh` to forcefully clean up the ports.

## Production Replica & Isolated Containerized Dev (Full Docker)

To run the full infrastructure stack (including Caddy, Cloudflare Tunnel, Prometheus, Node Exporter, Loki, Promtail, and Grafana), use the root compose file with a populated `.env` file:

```bash
docker compose up -d --wait
```
- **Frontend (Production Bundle):** Accessible via your configured `DOMAIN_NAME` (routed through Cloudflare Tunnel).
- **Grafana Monitoring:** Bound strictly to `http://127.0.0.1:3000` (access locally or via SSH tunnel).

**Isolated Containerized Dev Replica:**
When running a separate development/staging copy on the same Linux host alongside production, create an unversioned `docker-compose.override.yml` in the dev checkout to:
- Override application services with local image names and `pull_policy: build` so `docker compose up -d --build --wait <service>` rebuilds only the targeted service.
- Attach `prometheus`, `node-exporter`, `loki-init`, `loki`, `promtail`, and `grafana` to a Compose profile (e.g., `profiles: ["observability"]`) so they stay disabled by default and do not conflict with production's `127.0.0.1:3000` Grafana binding.
- Set `MANAGEMENT_HEALTH_MAIL_ENABLED=false` on `auth-service` when SMTP is intentionally disabled in dev, and expose Caddy/Postgres on alternate localhost ports (e.g., `127.0.0.1:8088` and `127.0.0.1:5433`) alongside a dedicated dev Cloudflare Tunnel token.

## Hosting on a New Server

When setting up a fresh Linux server (e.g., a mini PC, dedicated server, or VPS running Debian 12+), here is everything needed to get the stack running.

### 1. Initial Server Dependencies

**Install Docker (Official):** Avoid older OS repositories -- the official script installs Docker Engine and `docker-compose-plugin`.
```bash
curl -fsSL https://get.docker.com -o get-docker.sh && sudo sh get-docker.sh
sudo usermod -aG docker $USER
newgrp docker
```

**Install Google Cloud CLI** (required for GCS backups, installed in the user home so cron can find it without sudo):
```bash
cd /tmp && curl -fsSLO https://dl.google.com/dl/cloudsdk/channels/rapid/downloads/google-cloud-cli-linux-x86_64.tar.gz
mkdir -p ~/.local/bin && tar -xzf google-cloud-cli-linux-x86_64.tar.gz -C ~/.local && rm -f google-cloud-cli-linux-x86_64.tar.gz
~/.local/google-cloud-sdk/install.sh --quiet --usage-reporting=false --path-update=false --command-completion=false
ln -sf ~/.local/google-cloud-sdk/bin/gcloud ~/.local/bin/gcloud
gcloud config set component_manager/disable_update_check true
```

**Allocate 4 GB Swap Space** to protect against OOM errors on constrained hosts:
```bash
sudo fallocate -l 4G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
sudo sysctl vm.swappiness=10
echo 'vm.swappiness=10' | sudo tee -a /etc/sysctl.conf
```

### 2. Application Setup & Self-Hosted CI/CD Runner

1. Generate an SSH keypair on the host (`ssh-keygen -t ed25519`) and register the public key in GitHub so the server and CD pipeline can pull via SSH.
2. Clone the repository and navigate to the project root.
3. Create your `.env` file from `.env.example` and fill in all production values (`chmod 600 .env`).
4. Authenticate the Google Cloud CLI with the backup service account (`roles/storage.objectCreator` and `roles/storage.objectViewer` on the bucket only): `gcloud auth activate-service-account --key-file=/path/to/key.json`, then delete the key file.
5. **Configure the GitHub Actions Self-Hosted Runner:** `.github/workflows/cd.yml` deploys locally via `runs-on: self-hosted` (no public SSH port or server IP secrets are required in GitHub Actions). Register a new self-hosted runner under `Settings -> Actions -> Runners`, install it as a `systemd --user` service, and enable linger so it starts automatically on boot:
   ```bash
   sudo loginctl enable-linger $USER
   systemctl --user enable --now actions-runner-training-app.service
   ```
   *If migrating from an older server, rotate the Cloudflare Tunnel token (or stop the old stack first) and remove the old self-hosted runner entry in GitHub once the new host is active.*

### 3. Database Initialization (Fresh vs Restore)

**Option A: Start Fresh**

If you are starting from scratch:
```bash
docker compose up -d --wait
```
*Flyway automatically creates all required schemas (`auth`, `training`, `analytics`) and tables on first startup.*

**Option B: Restore from a GCS Backup**

If you have an existing backup, do **not** start the full stack yet. If you already ran `docker compose up -d`, wipe the database volumes first (`docker compose down -v`) to prevent Flyway from creating conflicting schemas.

1. Start only the database container and wait until it is healthy:
   ```bash
   docker compose up -d --wait postgres
   ```
2. Restore the dump using either a specific date (`YYYY-MM-DD`) or a full GCS URI:
   ```bash
   # By date (picks the latest snapshot for that day from GCS_BUCKET)
   ./scripts/restore-from-gcs.sh 2026-12-26

   # Or by exact GCS URI
   ./scripts/restore-from-gcs.sh gs://your-bucket-name/db-backup-2026-12-26_03-00-01.sql.gz
   ```
3. Once the restore completes without `already exists` errors, bring up the full stack:
   ```bash
   docker compose up -d --wait
   ```

### 4. Database Backups

**Manual backup:** push a compressed snapshot to your configured `GCS_BUCKET` on demand:
```bash
./scripts/backup-gcs.sh
```

**Retention:** the bucket has a lifecycle rule (`Delete` when `age >= 15` days), so only the last 15 daily snapshots are kept. The backup service account cannot delete or overwrite objects.

**Automated backups via cron** -- run a snapshot every day at 3:00 AM:

1. Open the crontab editor:
   ```bash
   crontab -e
   ```
2. Add the following lines (replace `/path/to/training-app` with your actual project path and ensure `PATH` includes the directory containing `gcloud`, such as `/usr/local/bin` or `$HOME/.local/bin`):
   ```cron
   PATH=/home/your-user/.local/bin:/usr/local/bin:/usr/bin:/bin
   SHELL=/bin/bash
   # Run GCS Database Backup every day at 03:00 AM (bucket lifecycle keeps 15 days)
   0 3 * * * cd /path/to/training-app && ./scripts/backup-gcs.sh >> /path/to/training-app/db-backup.log 2>&1
   ```
   *Ensure the Google Cloud CLI is authenticated with the backup service account for the user running the cron job.*

## Environment Variables

The application relies strictly on environment variables for all secrets and configuration. Copy `.env.example` to `.env` in the project root -- **never commit `.env` to version control.**

### Variable Reference

- **`POSTGRES_HOST` / `POSTGRES_PORT` / `POSTGRES_DB` / `POSTGRES_USER` / `POSTGRES_PASSWORD`**: Database connection details.
- **`REDIS_HOST` / `REDIS_PORT` / `REDIS_PASSWORD`**: Cache and rate-limiting connection parameters.
- **`JWT_SECRET`**: 256-bit random hex string for signing JWT tokens (`openssl rand -hex 32`).
- **`JWT_ACCESS_EXPIRY_MINUTES` / `JWT_REFRESH_EXPIRY_DAYS`**: Token lifetime configuration.
- **`ADMIN_USERNAME` / `ADMIN_EMAIL` / `ADMIN_PASSWORD`**: Initial admin account seeded idempotently on startup.
- **`ALLOWED_ORIGIN`**: Strict CORS origin enforced at the Gateway (typically `https://${DOMAIN_NAME}`).
- **`DOMAIN_NAME`**: Public domain used for Cloudflare routing and proxy rules.
- **`CLOUDFLARE_TUNNEL_TOKEN`**: Tunnel authentication token for secure Zero Trust ingress.
- **`COOKIE_SECURE`**: Set to `true` in production to enforce `Secure` on refresh token cookies.
- **`AUTH_SERVICE_URL` / `TRAINING_SERVICE_URL` / `ANALYTICS_SERVICE_URL`**: Internal service base URLs used by the Gateway and `training-service`.
- **`GCS_BUCKET`**: Target Google Cloud Storage bucket URI (`gs://bucket-name`) for automated database snapshots.
- **`SPRING_MAIL_HOST` / `SPRING_MAIL_PORT` / `SPRING_MAIL_USERNAME` / `SPRING_MAIL_PASSWORD`**: Transactional SMTP credentials (e.g., Resend) shared by `auth-service` (account verification and password reset emails) and Grafana (`GF_SMTP_*` automated infrastructure alerts).
- **`APP_FRONTEND_URL`**: Public-facing web URL included in account verification and password reset links.
- **`GRAFANA_PASSWORD`**: Admin password for the Grafana UI. Defaults to `admin` if not set.

### Example `.env`

The block below shows the expected shape of each variable aligned with `.env.example`. **All values here are placeholders** -- replace every entry with your actual credentials before running the application.

```env
# --- Database -------------------------------------------------
POSTGRES_HOST=postgres
POSTGRES_PORT=5432
POSTGRES_DB=trainingapp
POSTGRES_USER=trainingapp_user
POSTGRES_PASSWORD=<your-postgres-password>

# --- Redis ----------------------------------------------------
REDIS_HOST=redis
REDIS_PORT=6379
REDIS_PASSWORD=<your-redis-password>

# --- Auth / JWT -----------------------------------------------
JWT_SECRET=<64-char-hex-generated-with-openssl-rand-hex-32>
JWT_ACCESS_EXPIRY_MINUTES=15
JWT_REFRESH_EXPIRY_DAYS=7
COOKIE_SECURE=true

# --- Admin seed -----------------------------------------------
ADMIN_USERNAME=admin
ADMIN_EMAIL=admin@yourdomain.example.com
ADMIN_PASSWORD=<your-admin-password>

# --- CORS & Domain --------------------------------------------
DOMAIN_NAME=yourdomain.example.com
ALLOWED_ORIGIN=https://${DOMAIN_NAME}

# --- Internal service routing ---------------------------------
AUTH_SERVICE_URL=http://auth-service:8081
TRAINING_SERVICE_URL=http://training-service:8082
ANALYTICS_SERVICE_URL=http://analytics-service:8083

# --- Cloudflare -----------------------------------------------
CLOUDFLARE_TUNNEL_TOKEN=<from-cloudflare-zero-trust-dashboard>

# --- GCS Backups ----------------------------------------------
GCS_BUCKET=gs://your-bucket-name

# --- Email (Transactional SMTP: Auth & Grafana Alerts) --------
SPRING_MAIL_HOST=smtp.example.com
SPRING_MAIL_PORT=587
SPRING_MAIL_USERNAME=noreply@yourdomain.example.com
SPRING_MAIL_PASSWORD=<your-smtp-password>
APP_FRONTEND_URL=https://yourdomain.example.com

# --- Observability --------------------------------------------
GRAFANA_PASSWORD=<your-grafana-password>
```

## Deployment & Infrastructure

The production environment runs on a self-hosted Debian 12 Linux server, secured behind Cloudflare Tunnels (Zero Trust Access) with zero public application ports exposed.

- **Zero-Downtime Delivery:** Merges to `main` trigger `.github/workflows/cd.yml`, which detects modified services via `dorny/paths-filter`, builds and pushes only affected multi-stage Docker images to GHCR, and deploys locally on a self-hosted GitHub Actions runner using `docker compose up -d --wait` and Caddy upstream retry buffering.
- **Automated Backups & Recovery:** Host-level cron jobs (`scripts/backup-gcs.sh`) push daily compressed PostgreSQL snapshots to Google Cloud Storage (15-day retention via bucket lifecycle), paired with `scripts/restore-from-gcs.sh` for fast disaster recovery or server migration.

### Dev Environment CD (`cd-dev.yml`)

- **Triggers:** Runs automatically on pushes or merges to `develop`, and can be triggered manually on any branch via `workflow_dispatch` (`gh workflow run cd-dev.yml --ref <branch>`). Note that GitHub only enables `workflow_dispatch` once `cd-dev.yml` exists on the default branch (`main`).
- **Image Build & Tags:** Detects modified services with `dorny/paths-filter` (building all 5 only on `workflow_dispatch` or shared Docker/workflow changes), caches Docker layers via Buildx (`type=gha`), and pushes affected images (`api-gateway`, `auth-service`, `training-service`, `analytics-service`, `frontend`) to GHCR with the `:dev` and `:dev-<sha>` tags.
- **Non-Destructive Dev Deploy:** The self-hosted runner deploys to `/home/jsr-mario/training-app-dev` (Compose project `training-app-dev`, served at `https://dev-app.jsr-mario.com`) without running any `git` commands in that working tree. It injects a temporary Compose override file outside the repository that swaps the `:local` image definitions for the GHCR `:dev` images, runs `pull`, and updates containers with `up -d --wait --no-build`.
- **Coexistence with Local Builds:** Last deploy wins. Running a local `docker compose up -d --build <service>` afterwards switches that service back to its `:local` image until the next `CD Dev` run.
