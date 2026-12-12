@echo off
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 (
  where python >nul 2>nul
  if errorlevel 1 (echo Install Python 3 or open public\index.html for browser-only play. & pause & exit /b 1)
  python -I serve.py
) else (
  py -3 -I serve.py
)
pause
