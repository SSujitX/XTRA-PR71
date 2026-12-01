@echo off
if not exist "%~dp0tools\run.bat" goto notextracted
call "%~dp0tools\run.bat" restore
exit /b %ERRORLEVEL%

:notextracted
echo Extract the whole zip to a folder first, then run this from there.
pause
exit /b 1
