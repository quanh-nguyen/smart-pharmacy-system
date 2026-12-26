@echo off
setlocal
cd /d "%~dp0backend" || exit /b 1
where cloudflared >nul 2>&1 || (
  echo Install cloudflared with winget install --id Cloudflare.cloudflared and reopen PowerShell.
  exit /b 1
)
if not exist node_modules\express (
  call npm ci || exit /b 1
)
if not exist .env (
  call npm run init:local || exit /b 1
)
docker compose up -d --wait mysql || exit /b 1
call npm run migrate || exit /b 1
call npm run tunnel
