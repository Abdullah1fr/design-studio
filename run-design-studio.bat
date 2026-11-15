@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
if not exist node_modules (
  echo Please run setup-design-studio.bat first.
  pause
  exit /b 1
)
if not exist .env (
  echo .env is missing. Run setup-design-studio.bat first.
  pause
  exit /b 1
)
call docker compose up -d
if errorlevel 1 (
  echo Could not start the database. Is Docker Desktop running?
  pause
  exit /b 1
)
echo Open http://localhost:3000 in your browser.
call npm run dev
