@echo off
cd /d "%~dp0"
echo Rebuilding and starting DataPulse Docker services...
docker compose up -d --build backend ai-agent frontend
echo.
echo Rebuild complete. Open:
echo http://127.0.0.1:4200/dashboard
pause
