@echo off
rem Liga o painel em uma janela minimizada e religa sozinho se ele cair. Fechar a janela desliga de vez.
if "%~1"=="laco" goto inicio
start "Painel do tablet" /min cmd /c ""%~f0" laco"
exit /b 0

:inicio
set abrir=--abrir
set espera=10
:laco
node "%~dp0coletor\servidor.mjs" %abrir%
set saida=%errorlevel%
rem 3: outra copia ja esta ligada
if %saida%==3 exit 0
rem 2: configuracao com erro, a mensagem esta logo acima
if %saida%==2 pause & exit 2
rem religado depois de uma queda, nao abre o app por cima do que estiver no tablet
set abrir=
echo O painel caiu. Religando em %espera% s.
timeout /t %espera% /nobreak >nul
set /a espera*=2
if %espera% gtr 60 set espera=60
goto laco
