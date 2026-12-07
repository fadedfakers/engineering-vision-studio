@echo off
setlocal
where pwsh >nul 2>nul
if %errorlevel%==0 goto :usepwsh
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1" %*
goto :done
:usepwsh
pwsh -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1" %*
:done
if errorlevel 1 pause
endlocal