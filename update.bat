@echo off
REM ============================================================
REM  Update sekali klik — Muse Multi Akun
REM  Letakkan file ini di folder LUAR:
REM    Downloads\muse-multi-akun (1)\update.bat
REM  Cara pakai: TUTUP dulu aplikasi Muse Multi Akun,
REM  lalu klik dua kali file ini. Dia akan mengunduh versi
REM  terbaru dari GitHub, menimpa folder aplikasi, lalu
REM  menjalankan lagi. Tidak perlu npm install.
REM ============================================================
setlocal
set "OUTER=%~dp0"
set "APP=%OUTER%muse-multi-akun"
set "ZIP=%TEMP%\muse-multi-akun-main.zip"
set "TMPDIR=%TEMP%\mma-update"
set "URL=https://github.com/icamyahaha-hue/muse-multi-akun/archive/refs/heads/main.zip"

echo.
echo  Muse Multi Akun — update sekali klik
echo  -------------------------------------
echo  Pastikan aplikasi sudah DITUTUP sebelum update.
echo.

echo [1/3] Mengunduh versi terbaru dari GitHub...
powershell -NoProfile -Command "try { Invoke-WebRequest -Uri '%URL%' -OutFile '%ZIP%' -UseBasicParsing } catch { exit 1 }"
if errorlevel 1 (
  echo.
  echo  Gagal mengunduh. Periksa internet, lalu coba lagi.
  pause
  exit /b 1
)

echo [2/3] Mengekstrak dan menimpa folder aplikasi...
if exist "%TMPDIR%" rmdir /S /Q "%TMPDIR%"
powershell -NoProfile -Command "Expand-Archive -Path '%ZIP%' -DestinationPath '%TMPDIR%' -Force"
if errorlevel 1 (
  echo.
  echo  Gagal mengekstrak. Tutup dulu aplikasi Muse Multi Akun, lalu coba lagi.
  pause
  exit /b 1
)
xcopy "%TMPDIR%\muse-multi-akun-main\*" "%APP%\" /E /Y /Q
if errorlevel 1 (
  echo.
  echo  Gagal menyalin file — kemungkinan aplikasi masih jalan.
  echo  Tutup aplikasi Muse Multi Akun, lalu jalankan update.bat lagi.
  pause
  exit /b 1
)
rmdir /S /Q "%TMPDIR%"
del "%ZIP%"

for /f "tokens=*" %%v in ('powershell -NoProfile -Command "(Get-Content '%APP%\package.json' -Raw | ConvertFrom-Json).version"') do set "VER=%%v"
echo.
echo  Berhasil. Versi terpasang sekarang: %VER%
echo.
echo [3/3] Menjalankan aplikasi...
cd /d "%APP%"
npm start
