@echo off
setlocal
cd /d "%~dp0"

if exist "C:\msys64\ucrt64\bin\gcc.exe" (
  set "PATH=C:\msys64\ucrt64\bin;%PATH%"
  "C:\msys64\ucrt64\bin\gcc.exe" -std=c11 -O2 server.c -o mealminder.exe -lws2_32
) else (
  gcc -std=c11 -O2 server.c -o mealminder.exe -lws2_32
)

if errorlevel 1 (
  echo Build failed. Confirm GCC is installed and available.
  pause
  exit /b 1
)

start "" http://127.0.0.1:8080
mealminder.exe

