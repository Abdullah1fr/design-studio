@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
echo ================================================
echo        Design Studio - First Time Setup
echo ================================================
where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js 20 or newer is required.
  echo Download: https://nodejs.org/
  pause
  exit /b 1
)
for /f "tokens=1 delims=." %%v in ('node -p "process.versions.node.split('.')[0]"') do set NODE_MAJOR=%%v
if %NODE_MAJOR% LSS 20 (
  echo [ERROR] Found Node.js %NODE_MAJOR%. Install Node.js 20 or newer.
  echo Download: https://nodejs.org/
  pause
  exit /b 1
)
where npm >nul 2>nul
if errorlevel 1 (
  echo [ERROR] npm was not found. Reinstall Node.js with npm included.
  pause
  exit /b 1
)
where docker >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Docker Desktop is required for the included local database.
  echo Download: https://www.docker.com/products/docker-desktop/
  echo Alternatively configure a remote PostgreSQL database in .env.
  pause
  exit /b 1
)
if not exist .env copy .env.example .env >nul
echo [1/4] Installing app dependencies...
call npm ci
if errorlevel 1 goto fail
echo [2/4] Starting the local database...
call docker compose up -d
if errorlevel 1 goto fail
echo [3/4] Preparing database and loading templates...
call npm run db:setup
if errorlevel 1 goto fail
echo [4/4] Starting Design Studio...
echo Open http://localhost:3000 in your browser.
call npm run dev
goto end
:fail
echo.
echo Setup stopped because a command failed. Read the error above.
pause
exit /b 1
:end
