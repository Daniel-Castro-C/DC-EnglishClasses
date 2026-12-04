@echo off
setlocal
cd /d "%~dp0"
set "DC_HOME=%LOCALAPPDATA%\DCClassroomAssistant\selftest"
if not exist "%DC_HOME%" mkdir "%DC_HOME%"
set "VENV=%DC_HOME%\venv"
if not exist "%VENV%\Scripts\python.exe" (
  where py >nul 2>nul
  if errorlevel 1 (
    python -m venv "%VENV%"
  ) else (
    py -3 -m venv "%VENV%"
  )
  if errorlevel 1 goto :failed
)
"%VENV%\Scripts\python.exe" -c "import sys; assert (3,10)<=sys.version_info[:2]<=(3,12), 'Python 3.10 a 3.12 necessario'"
if errorlevel 1 goto :failed
"%VENV%\Scripts\python.exe" -c "import faster_whisper; import av"
if errorlevel 1 (
  echo Instalando bibliotecas gratuitas. Nenhum audio sera enviado.
  "%VENV%\Scripts\python.exe" -m pip install --disable-pip-version-check -r "%~dp0requirements.txt"
  if errorlevel 1 goto :failed
)
"%VENV%\Scripts\python.exe" "%~dp0transcribe.py"
if errorlevel 1 goto :failed
exit /b 0
:failed
echo.
echo Nao foi possivel executar o teste. Envie um print desta janela.
pause
exit /b 1
