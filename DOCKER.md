# DataPulse Docker Runbook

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
