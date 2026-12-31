@echo off
rem Runs a command in BloodTray's build environment, for example: tools\b.cmd blood test
rem Run tools\setup.ps1 once first.
setlocal
for %%i in ("%~dp0..") do set "ROOT=%%~fi"
set "SDK=%ROOT%\.toolchain\sdk\c"
set "SDKLIB=%ROOT%\.toolchain\sdk-x64\c"
set "SDKVER=10.0.26100.0"
if not exist "%SDK%\Include\%SDKVER%" goto :nosetup
if not exist "%SDKLIB%\um\x64" goto :nosetup

rem `for /f` cannot run a quoted path with parentheses, so run vswhere from its own folder.
set "VSDIR="
pushd "%ProgramFiles(x86)%\Microsoft Visual Studio\Installer" 2>nul || goto :nosetup
for /f "usebackq delims=" %%i in (`.\vswhere.exe -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -latest -property installationPath`) do set "VSDIR=%%i"
popd
if not defined VSDIR goto :nosetup

rem vcvars64 moves to VSCMD_START_DIR if that is set, so point it at the current folder.
set "VSCMD_START_DIR=%CD%"
call "%VSDIR%\VC\Auxiliary\Build\vcvars64.bat" >nul 2>nul
if not defined VCToolsInstallDir goto :nosetup

set "K=%SDK%\Include\%SDKVER%"
set "INCLUDE=%VCToolsInstallDir%include;%K%\ucrt;%K%\um;%K%\shared;%K%\winrt;%K%\cppwinrt"
set "LIB=%VCToolsInstallDir%lib\x64;%SDKLIB%\ucrt\x64;%SDKLIB%\um\x64"
set "WindowsSdkDir=%SDK%\"
set "WindowsSDKVersion=%SDKVER%\"
set "BLOOD_CACHE_DIR=%USERPROFILE%\.blood\cache"
set "PATH=%USERPROFILE%\.blood\bin;%ProgramFiles%\LLVM\bin;%PATH%"

rem Clear any error left by the steps above, so the exit code is the command's own.
ver >nul
%*
exit /b %ERRORLEVEL%

:nosetup
echo b.cmd: build tools are missing. Run: powershell -ExecutionPolicy Bypass -File tools\setup.ps1 1>&2
exit /b 1
