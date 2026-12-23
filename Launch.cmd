@echo off
setlocal
chcp 65001 >nul
set "entry=%~dp0launcher.mjs"
if not exist "%entry%" set "entry=%~dp0dist\desktop\launcher.mjs"
if not exist "%entry%" (
 echo Extract the full XTools ZIP or run npm ci and npm run build in this repository.
 pause
 exit /b 1
)
where.exe node.exe >nul 2>&1
if errorlevel 1 (
 echo Install Node.js 24 LTS, then restart this launcher.
 pause
 exit /b 1
)
node.exe --disable-warning=ExperimentalWarning "%entry%"
if errorlevel 1 (
 pause
 exit /b 1
)
