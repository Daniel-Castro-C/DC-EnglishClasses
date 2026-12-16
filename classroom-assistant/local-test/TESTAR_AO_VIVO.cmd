@echo off
setlocal
cd /d "%~dp0"
title DC Classroom Assistant - Teste de transcricao ao vivo
set "DC_HOME=%LOCALAPPDATA%\DCClassroomAssistant\selftest"
if not exist "%DC_HOME%" mkdir "%DC_HOME%"
rem Leave the old environment untouched; it may have an incompatible Python.
set "VENV=%DC_HOME%\venv-compatible"
set "CHECK=import sys,struct; sys.exit(0 if sys.version_info[:2] in ((3,10),(3,11),(3,12)) and struct.calcsize('P')==8 else 1)"
if not exist "%VENV%\Scripts\python.exe" goto :select
"%VENV%\Scripts\python.exe" -c "%CHECK%" >nul 2>nul
if not errorlevel 1 goto :run
:select
echo Procurando Python 3.12, 3.11 ou 3.10 de 64 bits...
set "PYLAUNCHER_ALLOW_INSTALL="
set "PYTHON_MANAGER_AUTOMATIC_INSTALL=0"
py -3.12 -c "%CHECK%" >nul 2>nul
if not errorlevel 1 (
  set "SELECTOR=py -3.12"
  goto :create
)
py -3.11 -c "%CHECK%" >nul 2>nul
if not errorlevel 1 (
  set "SELECTOR=py -3.11"
  goto :create
)
py -3.10 -c "%CHECK%" >nul 2>nul
if not errorlevel 1 (
  set "SELECTOR=py -3.10"
  goto :create
)
python -c "%CHECK%" >nul 2>nul
if not errorlevel 1 (
  set "SELECTOR=python"
  goto :create
)
echo.
echo Nenhuma versao compativel encontrada. Versoes instaladas:
py -0p 2>nul
echo.
echo Instale o Python 3.12 de 64 bits. Nao desinstale seu Python atual.
echo Em um novo Prompt de Comando, execute:
echo winget install --id Python.Python.3.12 -e
echo Depois feche esta janela e execute novamente este arquivo.
goto :failed

:create
echo Criando ambiente isolado com %SELECTOR%...
%SELECTOR% -m venv --clear "%VENV%"
if errorlevel 1 goto :failed
"%VENV%\Scripts\python.exe" -c "%CHECK%"
if errorlevel 1 goto :failed
:run
"%VENV%\Scripts\python.exe" --version
"%VENV%\Scripts\python.exe" -c "import faster_whisper; import av" >nul 2>nul
if errorlevel 1 (
  echo Instalando bibliotecas gratuitas. Nenhum audio sera enviado.
  "%VENV%\Scripts\python.exe" -m pip install --disable-pip-version-check -r "%~dp0requirements.txt"
  if errorlevel 1 goto :failed
)
"%VENV%\Scripts\python.exe" "%~dp0live.py"
if errorlevel 1 goto :failed
exit /b 0
:failed
echo.
echo Nao foi possivel executar o teste. Envie um print desta janela.
pause
exit /b 1
