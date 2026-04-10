@echo off
setlocal
cd /d "%~dp0"

echo === Cosmetics CRM start ===
if not exist ".env" (
  echo .env file not found. Run setup.bat first.
  pause
  exit /b 1
)

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed or not added to PATH.
  pause
  exit /b 1
)

echo Checking database connection and syncing tables...
call npm run db:sync
if errorlevel 1 (
  echo Database sync failed.
  echo Make sure MariaDB is running and your .env settings are correct.
  pause
  exit /b 1
)

start "" http://127.0.0.1:3000

echo Starting CRM server...
call npm run start
