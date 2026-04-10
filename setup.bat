@echo off
setlocal
cd /d "%~dp0"

echo === Cosmetics CRM setup ===
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed or not added to PATH.
  echo Install Node.js from https://nodejs.org/ and run this file again.
  pause
  exit /b 1
)

if not exist ".env" (
  copy ".env.example" ".env" >nul
  echo Created .env from .env.example
) else (
  echo .env already exists
)

echo Installing npm dependencies...
call npm install
if errorlevel 1 (
  echo npm install failed.
  pause
  exit /b 1
)

echo.
echo Setup completed.
echo 1. Make sure MariaDB is installed and running.
echo 2. Create the database from README instructions.
echo 3. Check the .env file if your database password is different.
echo 4. Then run start.bat
pause
