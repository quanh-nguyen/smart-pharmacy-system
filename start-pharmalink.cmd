@echo off
setlocal
cd /d "%~dp0backend" || exit /b 1
where node.exe >nul 2>&1 || goto missing
where ngrok.exe >nul 2>&1 || goto missing
if not exist node_modules\.pharmalink-ready (
  call npm ci --omit=dev --no-audit --no-fund
  if errorlevel 1 goto failed
  echo ok>node_modules\.pharmalink-ready
)
node scripts/pharmalink.cjs "%~1"
if errorlevel 1 goto failed
exit /b 0
:missing
echo Can cai Node.js 22 va ngrok tren Windows.
:failed
pause
exit /b 1
