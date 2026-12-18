@echo off
setlocal
set "DASHBOARD_ROOT=%~dp0"
powershell.exe -NoLogo -NoProfile -NonInteractive -Command "$ErrorActionPreference='Stop'; $name=(Get-Item -LiteralPath $env:DASHBOARD_ROOT).Name; $uri='obsidian://note-graph-replay?vault='+[Uri]::EscapeDataString($name); Start-Process -FilePath $uri"
if errorlevel 1 (
  echo Unable to open Obsidian. Check the desktop app and vault registration.
  pause
  exit /b 1
)
endlocal
