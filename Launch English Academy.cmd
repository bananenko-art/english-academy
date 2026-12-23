@echo off
setlocal
cd /d "%~dp0"
set "PYDIR=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\python"
if exist "%~dp0.runtime\Scripts\pythonw.exe" set "PYDIR=%~dp0.runtime\Scripts"
if exist "%~dp0app\runtime\pythonw.exe" set "PYDIR=%~dp0app\runtime"
if /i "%~1"=="--check" (
  cd /d "%~dp0app"
  "%PYDIR%\python.exe" -B -c "import academy, office, ssl; ssl.create_default_context(); print('English Academy',academy.VERSION,academy.BUILD)"
  exit /b
)
if exist "%PYDIR%\pythonw.exe" (
  start "" "%PYDIR%\pythonw.exe" -B "%~dp0app\academy.py" --open
  exit /b
)
echo Python runtime missing. Extract the full English Academy portable ZIP before launching.
pause
