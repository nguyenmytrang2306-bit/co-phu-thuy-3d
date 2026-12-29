@echo off
title Co Phu Thuy 3D - Share Online (Cloudflare Tunnel)
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
    echo [LOI] Khong tim thay Node.js! Hay cai Node.js 18+ truoc.
    pause
    exit /b 1
)

if not exist "node_modules\three" (
    echo [SETUP] Dang cai dat dependencies lan dau...
    call npm install --no-audit --no-fund
)

node share-online.mjs
pause
