@echo off
cd /d "%~dp0"
echo Loading datasets into Docker PostgreSQL...
docker compose --profile etl run --rm etl
echo.
echo Dataset load finished.
pause
