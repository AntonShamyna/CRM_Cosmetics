@echo off
setlocal
cd /d "%~dp0"

echo === Cosmetics CRM full start ===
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

set "MARIADB_EXE=C:\Program Files\MariaDB 12.2\bin\mariadbd.exe"
set "MARIADB_INI=C:\Program Files\MariaDB 12.2\data\my.ini"

if not exist "%MARIADB_EXE%" (
  echo MariaDB executable not found:
  echo %MARIADB_EXE%
  pause
  exit /b 1
)

if not exist "%MARIADB_INI%" (
  echo MariaDB config not found:
  echo %MARIADB_INI%
  pause
  exit /b 1
)

echo Starting MariaDB...
start "MariaDB" "%MARIADB_EXE%" --defaults-file="%MARIADB_INI%" --console

echo Waiting for MariaDB to accept connections...
node -e "const net=require('net'); let attempts=0; (function check(){ attempts++; const s=net.connect(3306,'127.0.0.1'); s.on('connect',()=>{console.log('MariaDB is ready'); s.end(); process.exit(0);}); s.on('error',()=>{ if(attempts>=20){ console.error('MariaDB did not start in time'); process.exit(1);} setTimeout(check, 1000);}); })();"
if errorlevel 1 (
  echo MariaDB failed to start.
  pause
  exit /b 1
)

echo Syncing database...
call npm run db:sync
if errorlevel 1 (
  echo Database sync failed.
  pause
  exit /b 1
)

start "" http://127.0.0.1:3000

echo Starting CRM server...
call npm run start
