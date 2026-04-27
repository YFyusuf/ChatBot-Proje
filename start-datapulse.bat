@echo off
cd /d "%~dp0"
echo Starting DataPulse Docker services...
docker compose up -d backend ai-agent frontend
echo.
echo DataPulse is starting. Open:
echo http://127.0.0.1:4200/dashboard
echo.
echo If this is the first setup, run load-data-datapulse.bat once.
pause
