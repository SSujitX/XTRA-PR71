@echo off
cd /d "%~dp0"
if not exist "driver\sprdvcom.inf" goto notextracted
if /i not "%PROCESSOR_ARCHITECTURE%"=="AMD64" goto wrongpc
fltmc >nul 2>&1 || goto notadmin
pnputil /add-driver "driver\sprdvcom.inf" /install
set "RC=%ERRORLEVEL%"
if "%RC%"=="0" goto ok
if "%RC%"=="259" goto ok
if "%RC%"=="3010" goto restart
echo.
echo The driver was NOT installed. Error %RC%.
pause
exit /b %RC%

:ok
echo.
echo Driver ready. Plug the router in and look for SPRD AT in Device Manager, under Ports.
pause
exit /b 0

:restart
echo.
echo Driver installed. Restart this PC before you continue.
pause
exit /b 0

:notadmin
echo Not running as administrator. Right-click this file and choose "Run as administrator".
pause
exit /b 1

:wrongpc
echo This driver needs 64-bit Windows on an Intel or AMD processor.
pause
exit /b 1

:notextracted
echo Extract the whole zip to a folder first, then run this from there.
pause
exit /b 1
