@echo off
rem Builds out\bench\bench.exe, the BloodTray side of the speed test. See bench\README.md.
setlocal
for %%i in ("%~dp0..") do set "ROOT=%%~fi"
if not exist "%ROOT%\out\bench" mkdir "%ROOT%\out\bench"
pushd "%ROOT%" || exit /b 1
call "%ROOT%\tools\b.cmd" blood build bloodtray.bench.main --release -o out\bench\bench.exe
set "CODE=%ERRORLEVEL%"
popd
exit /b %CODE%
