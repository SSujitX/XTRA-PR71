@echo off
cd /d "%~dp0"
python -m pip show pyserial >nul 2>&1 || python -m pip install pyserial
python pr71.py install
pause
