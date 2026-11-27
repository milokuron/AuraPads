@echo off
setlocal
cd /d "%~dp0" || exit /b 1
set "NODE_EXE=%~dp0runtime\node.exe"
if not exist "%NODE_EXE%" set "NODE_EXE=node.exe"
if not exist "dist\index.html" (
  echo Falta la compilacion. Consulta README.md.
  pause
  exit /b 1
)
"%NODE_EXE%" scripts\serve.mjs --open
if errorlevel 1 (
  pause
  exit /b 1
)
