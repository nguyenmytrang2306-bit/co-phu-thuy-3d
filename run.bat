@echo off
title Co Phu Thuy 3D - Wizard Chess Server (Port 8766)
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

echo.
echo Dang khoi dong server Co Phu Thuy 3D tren 0.0.0.0:8766 (ho tro Radmin VPN / LAN)...
start "" "http://localhost:8766/"
node serve.mjs
pause
