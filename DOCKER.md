# DataPulse Docker Runbook

## Quick start without VS Code

Open Docker Desktop first, then double-click:

```text
start-datapulse.bat
```

Open the app:

```text
http://127.0.0.1:4200/dashboard
```

Use these helper files from the project folder:

```text
start-datapulse.bat
rebuild-datapulse.bat
load-data-datapulse.bat
stop-datapulse.bat
```

## 1. Local secret files

Create a root `.env` file for backend secrets:

```powershell
Copy-Item .env.example .env
```

Then edit `.env` and set:

```env
JWT_SECRET=change_this_to_a_long_random_value
STRIPE_SECRET_KEY=sk_test_...
STRIPE_PUBLISHABLE_KEY=pk_test_...
```

The AI agent reads `ai-agent/.env`. Keep `GOOGLE_API_KEY` there and do not commit it.

## 2. Build and start the database

```powershell
docker compose up -d --build db
```

Docker maps PostgreSQL to `localhost:5433` on your computer. Inside Docker, backend and AI use `db:5432`.

## 3. Load the datasets into Docker PostgreSQL

The compose file mounts this local folder into the ETL container:

```text
C:\Users\yusuf\OneDrive\Desktop\temiz dataset
```

Run the ETL once after the DB is healthy:

```powershell
docker compose --profile etl run --rm etl
```

Use this again whenever you want to reset and reload Docker DB data.

## 4. Start the app

```powershell
docker compose up -d --build backend ai-agent frontend
```

Open:

```text
http://localhost:4200
```

Backend:

```text
http://localhost:8081
```

AI agent:

```text
http://localhost:8000
```

## 5. Useful commands

See running containers:

```powershell
docker compose ps
```

Watch logs:

```powershell
docker compose logs -f backend
docker compose logs -f ai-agent
docker compose logs -f frontend
```

Stop containers without deleting DB data:

```powershell
docker compose down
```

Delete Docker DB data and start from zero:

```powershell
docker compose down -v
```

After code changes, rebuild the affected service:

```powershell
docker compose up -d --build backend
docker compose up -d --build ai-agent
docker compose up -d --build frontend
```

## 6. Sharing with someone else

This is not a static-only website. It needs PostgreSQL, Spring Boot, the Python AI agent, Stripe keys, and a Gemini key.

For a friend to run it locally, send the project folder without real `.env` files. They need Docker Desktop, then they create their own `.env` files and run:

```powershell
docker compose up -d --build backend ai-agent frontend
```

For a friend to view it from the internet without installing Docker, deploy it to a real host or use a tunnel setup that exposes frontend, backend, and AI together. A frontend-only link will not work because the browser must also reach the backend and AI services.
