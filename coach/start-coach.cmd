@echo off
rem Panda Coach - odbiornik z petla restartu (D-003). Uruchamiany ze skrotu w Autostart.
rem Odbiornik sam konczy sie po zmianie plikow coach\*.mjs albo .env, a petla podnosi nowa wersje.
title Panda Coach
set "DATA=%USERPROFILE%\.panda-coach"
:loop
node --env-file="%DATA%\.env" "%~dp0server.mjs"
if "%ERRORLEVEL%"=="78" (
  echo Blad konfiguracji - uruchom: node coach\gen-key.mjs
  pause
  exit /b 78
)
timeout /t 3 /nobreak >nul
goto loop
