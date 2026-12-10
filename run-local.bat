@echo off
setlocal
chcp 65001 >nul

echo ========================================================
echo   Video Downloader API - تشغيل المشروع محلياً
echo ========================================================
echo.

:: Add winget paths to current session if needed
set "PATH=%LOCALAPPDATA%\Microsoft\WinGet\Packages\taizod1024.redis-windows-fork_Microsoft.Winget.Source_8wekyb3d8bbwe;%LOCALAPPDATA%\Microsoft\WinGet\Packages\Oven-sh.Bun_Microsoft.Winget.Source_8wekyb3d8bbwe\bun-windows-x64;%PATH%"

:: 1. Check MongoDB
echo [1/3] فحص قاعدة بيانات MongoDB...
sc query MongoDB | find "RUNNING" >nul
if errorlevel 1 (
    echo [!] جاري تشغيل خدمة MongoDB...
    net start MongoDB >nul 2>&1
) else (
    echo [✓] MongoDB تعمل بنجاح.
)

:: 2. Check Redis
echo [2/3] فحص خدمة Redis...
redis-cli ping >nul 2>&1
if errorlevel 1 (
    echo [!] جاري تشغيل خادم Redis في الخلفية...
    start "" /B redis-server --daemonize yes
    timeout /t 2 /nobreak >nul
)
redis-cli ping >nul 2>&1
if errorlevel 1 (
    echo [!] تشغيل خادم Redis...
    start "Redis Server" redis-server
    timeout /t 2 /nobreak >nul
)
echo [✓] خادم Redis يعمل بنجاح.

:: 3. Run Project
echo [3/3] تشغيل الخادم والـ Worker...
echo.
echo ========================================================
echo  - API:      http://localhost:5000
echo  - Health:   http://localhost:5000/health
echo  - Docs:     http://localhost:5000/api-docs
echo ========================================================
echo.

where bun >nul 2>&1
if %errorlevel% equ 0 (
    bun start
) else (
    node start.js
)

pause
