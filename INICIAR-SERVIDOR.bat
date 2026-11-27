@echo off
chcp 65001 >nul
title Vida de Streamer Online - Servidor
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 goto semnode

if exist "node_modules\ws\package.json" goto iniciar
echo.
echo  Instalando o que o servidor precisa - so na primeira vez...
call npm install --omit=dev
if errorlevel 1 goto erroinstalar

:iniciar
node server\index.js --abrir
echo.
echo  O servidor foi desligado.
pause
exit /b 0

:semnode
echo.
echo  [ERRO] O Node.js nao esta instalado neste computador.
echo  Baixe e instale a versao LTS em: https://nodejs.org
echo  Depois abra este arquivo de novo.
echo.
pause
exit /b 1

:erroinstalar
echo.
echo  [ERRO] Nao consegui instalar. Verifique sua internet e tente de novo.
pause
exit /b 1
