# Makes out\release\BloodTray-<version>-setup.exe from the folder that tools\package.ps1 made, so that the zip
# and the setup hold the same files. Needs NSIS 3 (https://nsis.sourceforge.io): `winget install NSIS.NSIS`,
# or its path in MAKENSIS.
# Run: powershell -ExecutionPolicy Bypass -File tools\installer.ps1 0.1.0-preview
param([Parameter(Mandatory)][ValidatePattern('^\d+\.\d+\.\d+(-[a-z0-9.]+)?$')][string]$Version)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$release = Join-Path $root 'out\release'
$source = Join-Path $release "BloodTray-$Version-x64"
$output = Join-Path $release "BloodTray-$Version-setup.exe"
if (-not (Test-Path (Join-Path $source 'BloodTray.exe'))) { throw "Run tools\package.ps1 $Version first." }
$makensis = @($env:MAKENSIS, "${env:ProgramFiles(x86)}\NSIS\makensis.exe", "$env:LOCALAPPDATA\tauri\NSIS\makensis.exe") |
    Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $makensis) { throw 'NSIS is missing. Run: winget install NSIS.NSIS' }

# The same list installs and removes, so that neither can forget a file.
$files = Get-ChildItem $source -Recurse -File | ForEach-Object { $_.FullName.Substring($source.Length + 1) }
$folders = $files | ForEach-Object { Split-Path $_ } | Where-Object { $_ } | Sort-Object -Unique -Descending
$lines = @('!ifdef INSTALL')
foreach ($file in $files) {
    $lines += "SetOutPath `"`$INSTDIR\$(Split-Path $file)`"".Replace('\"', '"')
    $lines += "File `"$source\$file`""
}
$lines += '!else'
foreach ($file in $files) { $lines += "Delete `"`$INSTDIR\$file`"" }
foreach ($folder in $folders) { $lines += "RMDir `"`$INSTDIR\$folder`"" }
$lines += '!endif'
$list = Join-Path $release "BloodTray-$Version-files.nsh"
Set-Content $list $lines -Encoding utf8

$numbers = ($Version -replace '-.*') + '.0'
& $makensis /V2 /WX /INPUTCHARSET UTF8 "/DVERSION=$Version" "/DNUMBERS=$numbers" "/DSOURCE=$source" "/DFILES=$list" "/DOUTPUT=$output" (Join-Path $PSScriptRoot 'installer.nsi')
if ($LASTEXITCODE -ne 0) { throw 'The setup could not be made.' }
Remove-Item $list
[pscustomobject]@{ setup = $output; bytes = (Get-Item $output).Length; sha256 = (Get-FileHash $output -Algorithm SHA256).Hash.ToLower() } | ConvertTo-Json
