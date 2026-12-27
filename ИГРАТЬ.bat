@echo off
chcp 65001 >nul
title РАЗРЯД - сервер игры
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Не найден Node.js. Установите версию LTS с сайта nodejs.org и запустите файл снова.
  pause
  exit /b 1
)
if not exist "node_modules\three\package.json" call npm install --no-fund --no-audit
start "" /min cmd /c "ping -n 3 127.0.0.1 >nul & start http://localhost:3000"
node server\index.js
pause
