git config --global user.email "你的邮箱"@echo off
title Campus Textbook DApp Local Demo
cd /d "%~dp0"

echo ============================================
echo   Campus Textbook DApp - Local Demo Launcher
echo ============================================
echo.

echo [1/3] Starting Hardhat local node...
start "Hardhat Node (keep open)" cmd /k "npx hardhat node"
timeout /t 6 /nobreak >nul

echo [2/3] Deploying contracts and seeding demo data...
start "Deploy and Seed" cmd /k "npm run reset:local"
timeout /t 10 /nobreak >nul

echo [3/3] Starting frontend...
start "Frontend" cmd /k "cd frontend && npm run dev"

echo.
echo All started. Open http://localhost:5173/ in your browser when the frontend window is ready.
echo Keep these three command windows open; closing one stops that service.
echo.
pause
