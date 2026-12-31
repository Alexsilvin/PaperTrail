# Development Setup

## Prerequisites

- Node.js 20 or newer
- npm 10 or newer
- Docker Desktop or Docker Engine
- Optional: kubectl and a local Kubernetes cluster

## Install

```powershell
Copy-Item .env.example .env
npm install
docker compose --env-file .env -f infra/docker/compose.yaml up --build
```

The stack is four services: `papertrail-web` (port 3000), `api-gateway` (8080), `auth-service` (8081) and `postgres` (5432). Gmail settings in the root `.env` are passed to the auth service automatically.

To run only the backend and test it with Postman: `docker compose --env-file .env -f infra/docker/compose.yaml up --build postgres auth-service api-gateway`. See `backend/postman/README.md`.

### VS Code Ports tab

Open the folder in VS Code, run **Dev Containers: Reopen in Container** (needs the Dev Containers extension). VS Code starts the four services and lists them, named, in the **Ports** tab: PaperTrail web, API gateway, Auth service, PostgreSQL. Plain `docker compose up` in a terminal does not fill the Ports tab; use Docker Desktop or the Docker extension to see ports there.

Before using the portal, replace `JWT_SECRET` in `.env` with a random value of at least 32 characters. To create the first administrator, set `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` before starting the API for the first time. The bootstrap password must be at least 12 characters and include uppercase, lowercase, and a number. The administrator then creates agent/office users and additional office sites through the API.

The citizen app is at `http://localhost:3000`. Use the one-time administrator credentials for staff setup; citizens can register from the portal.

## Local endpoints

- PaperTrail web: `http://localhost:3000`
- Auth service: `http://localhost:8081/health`
- API health: `http://localhost:8080/health` (also proxied via the web app)
- API readiness: `http://localhost:8080/ready`
- API contract: `backend/contracts/openapi/openapi.yaml`
- PostgreSQL: `localhost:5432`

The prototype routes requests through a human agent. Office review messages and estimates appear in the citizen's in-app timeline after an agent relays them. If an office asks for more information, the citizen can reply and attach another checklist document; the request returns to the agent before being forwarded back. Verification codes are emailed through Gmail when `GMAIL_USER` and `GMAIL_APP_PASSWORD` are set in `.env` (see the auth-service README). Other SMS/email delivery is not configured.

Run the code checks with:

```powershell
npm test
npm run lint
npm run build
```

## Kubernetes preview

```powershell
kubectl apply -k infra/kubernetes/overlays/dev
kubectl get all -n papertrail
```

Do not apply `secrets.example.yaml` as production configuration. Create secrets through the target environment's secret-management process.
