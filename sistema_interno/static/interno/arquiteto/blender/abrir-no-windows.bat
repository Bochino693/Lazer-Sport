@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
title Lazer e Sport - Projeto no Blender
cd /d "%~dp0"
if not exist "projeto.glb" (
  echo.
  echo  Primeiro tire os arquivos do .zip: botao direito no pacote, "Extrair tudo".
  echo  Depois abra este arquivo de novo, na pasta extraida.
  echo.
  pause
  exit /b 1
)
set "BL="
for /d %%D in ("%ProgramFiles%\Blender Foundation\Blender*") do if exist "%%D\blender.exe" set "BL=%%D\blender.exe"
if not defined BL if exist "%ProgramFiles(x86)%\Steam\steamapps\common\Blender\blender.exe" set "BL=%ProgramFiles(x86)%\Steam\steamapps\common\Blender\blender.exe"
if not defined BL for /f "delims=" %%P in ('where blender 2^>nul') do if not defined BL set "BL=%%P"
if not defined BL (
  echo.
  echo  O Blender nao esta instalado neste computador. Ele e gratis:
  echo  https://www.blender.org/download/
  echo  Instale e abra este arquivo de novo.
  echo.
  pause
  exit /b 1
)
echo.
echo  Blender: !BL!
echo.
echo  1 = Abrir o projeto no Blender
echo  2 = Tirar as fotos realistas
echo  3 = Fotos e filme do passeio (demora bastante)
echo.
choice /c 123 /n /m " Escolha 1, 2 ou 3: "
if errorlevel 3 ( "!BL!" -b --python montar_no_blender.py -- --fotos --filme & goto fim )
if errorlevel 2 ( "!BL!" -b --python montar_no_blender.py -- --fotos & goto fim )
start "" "!BL!" --python montar_no_blender.py
exit /b 0
:fim
if exist "pronto" explorer "pronto"
pause
