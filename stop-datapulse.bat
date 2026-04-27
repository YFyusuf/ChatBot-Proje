@echo off
cd /d "%~dp0"
echo Stopping DataPulse Docker services...
docker compose down
echo.
echo Stopped. Docker database data is kept.
pause
