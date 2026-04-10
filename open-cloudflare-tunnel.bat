@echo off
setlocal
cd /d "%~dp0"

echo === Cloudflare Tunnel for Cosmetics CRM ===
where cloudflared >nul 2>nul
if errorlevel 1 (
  echo cloudflared is not installed or not added to PATH.
  echo Install it first and then run this file again.
  pause
  exit /b 1
)

echo Checking local CRM on http://127.0.0.1:3000 ...
node -e "fetch('http://127.0.0.1:3000').then((res)=>{console.log('CRM is reachable on localhost:3000'); process.exit(0);}).catch(()=>{console.error('CRM is not reachable on localhost:3000'); process.exit(1);});"
if errorlevel 1 (
  echo Start the CRM first, then run this file again.
  pause
  exit /b 1
)

echo.
echo Starting Cloudflare Quick Tunnel...
echo Keep this window open while your customer uses the link.
echo.
cloudflared tunnel --url http://localhost:3000 --protocol http2 --edge-ip-version 4

echo.
echo Tunnel stopped.
pause
