@echo off
setlocal
chcp 65001 >nul
title Esmeh Local Brain - Boyka and Esmeh Sofa Guardian
echo ============================================================
echo   Esmeh Local Brain - Asus PC Server (Boyka ^& Esmeh)
echo ============================================================
echo.

cd /d "%~dp0"

echo [0/5] Checking for latest updates from GitHub...
where git >nul 2>nul
if errorlevel 1 goto no_git
git pull --ff-only
goto check_python

:no_git
echo [SKIP] git not found. Using the local files as they are.

:check_python
where python >nul 2>nul
if errorlevel 1 goto install_python
goto make_venv

:install_python
echo [INFO] Python not found. Installing Python 3.12 with winget...
winget install -e --id Python.Python.3.12 --accept-package-agreements --accept-source-agreements
echo [INFO] Close this window and run start-brain.bat again.
pause
exit /b 1

:make_venv
if exist "brain\.venv\Scripts\python.exe" goto deps
echo [1/5] Creating Python virtual environment...
python -m venv brain\.venv
if exist "brain\.venv\Scripts\python.exe" goto deps
echo [ERROR] Could not create the Python environment in brain\.venv
pause
exit /b 1

:deps
echo [2/5] Installing / verifying Python AI dependencies. This can take a few minutes...
"brain\.venv\Scripts\python.exe" -m pip install --upgrade pip
"brain\.venv\Scripts\python.exe" -m pip install -r "brain\requirements.txt"
if errorlevel 1 goto deps_fail
goto tunnel

:deps_fail
echo [ERROR] Python dependency install failed. Read the messages above.
pause
exit /b 1

:tunnel
if exist "brain\bin\cloudflared.exe" goto ffmpeg
where cloudflared >nul 2>nul
if not errorlevel 1 goto ffmpeg
echo [3/5] Downloading Cloudflare Tunnel binary for HTTPS phone access...
if not exist "brain\bin" mkdir "brain\bin"
powershell -NoProfile -Command "Invoke-WebRequest -Uri 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile 'brain\bin\cloudflared.exe'"

:ffmpeg
where ffmpeg >nul 2>nul
if not errorlevel 1 goto build
echo [INFO] Installing ffmpeg for compressed video clips...
winget install -e --id Gyan.FFmpeg --accept-package-agreements --accept-source-agreements >nul 2>nul

:build
if not exist "dist\index.html" goto do_build
set "HEAD="
set "BUILT="
for /f %%h in ('git rev-parse HEAD') do set "HEAD=%%h"
if not defined HEAD goto start
if exist "dist\.build-commit" set /p BUILT=<"dist\.build-commit"
if "%BUILT%"=="%HEAD%" goto start

echo [4/5] Source code changed. Rebuilding the Esmeh web app...
goto do_build_now

:do_build
echo [4/5] Building the Esmeh web app...
:do_build_now
where npm >nul 2>nul
if errorlevel 1 goto install_node
call npm install
call npm run build
set "HEAD="
for /f %%h in ('git rev-parse HEAD') do set "HEAD=%%h"
if defined HEAD >"dist\.build-commit" echo %HEAD%
goto start

:install_node
echo [INFO] Node.js not found. Installing Node.js LTS with winget...
winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
echo [INFO] Close this window and run start-brain.bat again to build the web app.
pause
exit /b 1

:start
set ESMEH_TUNNEL=1
set ESMEH_PORT=
for /f %%p in ('powershell -NoProfile -Command "$c=[Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port; $p=8000; while ($c -contains $p) { $p++ }; $p"') do set "ESMEH_PORT=%%p"
if not defined ESMEH_PORT set ESMEH_PORT=8000
echo.
echo [5/5] Starting Esmeh Local Brain on http://127.0.0.1:%ESMEH_PORT%/brain-pc
echo       Listening on 127.0.0.1 ONLY (remote access via Cloudflare Named Tunnel + Access).
echo.
start "" http://127.0.0.1:%ESMEH_PORT%/brain-pc
"brain\.venv\Scripts\python.exe" -m uvicorn brain.server:app --host 127.0.0.1 --port %ESMEH_PORT%
echo.
echo [ERROR] The Esmeh Brain stopped. Read the messages above.
pause
