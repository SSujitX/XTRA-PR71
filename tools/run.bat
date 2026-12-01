@echo off
rem Finds Python, makes sure pyserial is there, then runs pr71.py with the given command.
cd /d "%~dp0.."
if not exist "firmware\user_original.bin" goto notextracted
set "PY="
py -3 -c "import sys; sys.exit(sys.version_info<(3,9))" >nul 2>&1 && set "PY=py -3"
if not defined PY python -c "import sys; sys.exit(sys.version_info<(3,9))" >nul 2>&1 && set "PY=python"
if not defined PY goto nopython
%PY% -c "import serial.tools.list_ports" >nul 2>&1 || %PY% -m pip install pyserial
%PY% -c "import serial.tools.list_ports" >nul 2>&1 || goto noserial
%PY% pr71.py %1
set "RC=%ERRORLEVEL%"
pause
exit /b %RC%

:notextracted
echo Files are missing. Extract the whole zip to a folder first, then run this from there.
pause
exit /b 1

:nopython
echo Python 3.9 or newer was not found.
echo Install it from https://www.python.org/downloads/ and tick "Add python.exe to PATH".
pause
exit /b 1

:noserial
echo Could not install pyserial. Connect this PC to the internet and run this again.
pause
exit /b 1
