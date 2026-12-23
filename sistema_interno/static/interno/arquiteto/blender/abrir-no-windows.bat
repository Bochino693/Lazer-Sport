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
if exist "%ProgramFiles%\Blender Foundation" (
  pushd "%ProgramFiles%\Blender Foundation"
  for /d %%D in (Blender*) do if exist "%%~fD\blender.exe" set "BL=%%~fD\blender.exe"
  popd
)
if exist "%LOCALAPPDATA%\LazerSportArquiteto\blender" (
  pushd "%LOCALAPPDATA%\LazerSportArquiteto\blender"
  for /d %%D in (?.*) do if exist "%%~fD\blender.exe" set "BL=%%~fD\blender.exe"
  popd
)
if not defined BL if exist "%ProgramFiles(x86)%\Steam\steamapps\common\Blender\blender.exe" set "BL=%ProgramFiles(x86)%\Steam\steamapps\common\Blender\blender.exe"
if not defined BL for /f "delims=" %%P in ('where blender 2^>nul') do if not defined BL set "BL=%%P"
if not defined BL (
  echo.
  echo  Falta o Blender. O programa do Windows (na tela do projeto) ja vem com ele.
  echo  Ou instale so o Blender, que e gratis:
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
set "OQUE="
set /p "OQUE= Digite 1, 2 ou 3 e tecle Enter: "
if "!OQUE:~0,1!"=="3" ( "!BL!" -b --python montar_no_blender.py -- --fotos --filme & goto fim )
if "!OQUE:~0,1!"=="2" ( "!BL!" -b --python montar_no_blender.py -- --fotos & goto fim )
start "" "!BL!" --python montar_no_blender.py
exit /b 0
:fim
if exist "pronto" explorer "pronto"
pause
