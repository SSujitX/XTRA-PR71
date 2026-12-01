@echo off
cd /d "%~dp0"
pnputil /add-driver "driver\*.inf" /install
pause
