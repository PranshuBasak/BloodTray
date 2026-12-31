@echo off
rem Builds out\BloodTray.exe, a release without a console window, with its assets and models beside it.
rem Run tools\setup.ps1 once first. A tools\ folder beside the exe, if there is one, gives ffmpeg;
rem else it comes from PATH.
setlocal
for %%i in ("%~dp0..") do set "ROOT=%%~fi"
pushd "%ROOT%" || exit /b 1
if not exist out\assets mkdir out\assets
if not exist out\models mkdir out\models
call "%ROOT%\tools\b.cmd" blood build bloodtray.app.main --release -o out\BloodTray.exe
if errorlevel 1 goto :failed
for %%f in (assets\*.json assets\*.cjs assets\*.html assets\mark.png assets\icon.ico) do (
    copy /y "%%f" out\assets\ >nul || goto :failed
)
copy /y .toolchain\models\u2netp.onnx out\models\ >nul || goto :failed
popd
exit /b 0

:failed
popd
exit /b 1
