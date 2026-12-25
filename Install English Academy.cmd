@echo off
setlocal
cd /d "%~dp0"
set "PYDIR=%~dp0app\runtime"
if exist "%PYDIR%\pythonw.exe" goto ready
if exist "%~dp0.runtime\Scripts\pythonw.exe" (
  set "PYDIR=%~dp0.runtime\Scripts"
  goto ready
)
if not exist "app\runtime-win-x64.zip" goto failed
echo Preparing English Academy for first use...
set "PSModulePath=%SystemRoot%\System32\WindowsPowerShell\v1.0\Modules"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "$ErrorActionPreference='Stop'; $zip=(Resolve-Path -LiteralPath 'app\runtime-win-x64.zip').Path; if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne '6563d19a7689c3d9b048d217345ad8b353d8735001fe8aec49d964d4baaccd5d') { throw 'Runtime archive checksum mismatch.' }; Add-Type -AssemblyName System.IO.Compression.FileSystem; $tmp=$env:PYDIR+'.'+[guid]::NewGuid(); [IO.Compression.ZipFile]::ExtractToDirectory($zip,$tmp); [IO.Directory]::Move($tmp,$env:PYDIR)"
if errorlevel 1 goto failed
:ready
if /i "%~1"=="--check" goto check
echo Creating the English Academy icon on the desktop and in the Start menu...
"%PYDIR%\python.exe" -B "%~dp0app\desktop.py"
start "" "%PYDIR%\pythonw.exe" -B "%~dp0app\academy.py" --open
exit /b
:check
cd /d "%~dp0app"
"%PYDIR%\python.exe" -B -c "import academy, office, ssl; ssl.create_default_context(); print('English Academy',academy.VERSION,academy.BUILD)"
exit /b %errorlevel%
:failed
echo Cannot prepare Python. Extract the complete English Academy ZIP into a new writable folder and try again.
if /i not "%~1"=="--check" pause
exit /b 1
