# Makes out\release\BloodTray-<version>-x64.zip from a fresh build, and prints its size and SHA-256.
# The app looks for updates in the releases of -Repository, unless its user names another.
# Run: powershell -ExecutionPolicy Bypass -File tools\package.ps1 0.1.0-preview
param(
    [Parameter(Mandatory)][ValidatePattern('^\d+\.\d+\.\d+(-[a-z0-9.]+)?$')][string]$Version,
    [ValidatePattern('^[A-Za-z0-9-]+/[A-Za-z0-9._-]+$')][string]$Repository = 'PranshuBasak/BloodTray'
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$out = Join-Path $root 'out'
$name = "BloodTray-$Version-x64"
$release = Join-Path $out 'release'
$folder = Join-Path $release $name
$zip = "$folder.zip"

& cmd /c "`"$root\tools\build.cmd`""
if ($LASTEXITCODE -ne 0) { throw 'The build failed.' }

foreach ($old in $folder, $zip) { if (Test-Path $old) { Remove-Item $old -Recurse -Force } }
New-Item -ItemType Directory -Force (Join-Path $folder 'licences') | Out-Null
Copy-Item (Join-Path $out 'BloodTray.exe') $folder
foreach ($part in 'assets', 'models') { Copy-Item (Join-Path $out $part) $folder -Recurse }
# Without a byte order mark, which Windows PowerShell's own way of writing UTF-8 would add.
[IO.File]::WriteAllText((Join-Path $folder 'assets\release.json'), ([ordered]@{ version = $Version; repo = $Repository } | ConvertTo-Json))
Copy-Item (Join-Path $root 'LICENSE') (Join-Path $folder 'LICENSE.txt')
Copy-Item (Join-Path $root 'tools\licences\*') (Join-Path $folder 'licences')

# What Blood asks to be passed on with programs that are made with it.
$blood = Join-Path $env:USERPROFILE '.blood'
Copy-Item (Join-Path $blood 'LICENSE') (Join-Path $folder 'licences\Blood.txt')
Copy-Item (Join-Path $blood 'THIRD-PARTY-NOTICES.md') (Join-Path $folder 'licences\Blood-third-party.md')
Copy-Item (Join-Path $blood 'UNICODE-LICENSE.txt') (Join-Path $folder 'licences\Unicode.txt')
Copy-Item (Join-Path $root '.toolchain\sdk\c\Include\10.0.26100.0\cppwinrt\LICENSE.txt') (Join-Path $folder 'licences\CppWinRT.txt')

# Windows has an ONNX Runtime of its own, but an older Windows has one that is too old.
$runtime = Join-Path $root '.toolchain\onnxruntime'
$signature = Get-AuthenticodeSignature (Join-Path $runtime 'onnxruntime.dll')
if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'O=Microsoft Corporation') {
    throw 'onnxruntime.dll in .toolchain\onnxruntime is missing or not signed by Microsoft. See the README.'
}
New-Item -ItemType Directory -Force (Join-Path $folder 'tools') | Out-Null
Copy-Item (Join-Path $runtime 'onnxruntime.dll') (Join-Path $folder 'tools')
Copy-Item (Join-Path $runtime 'LICENSE') (Join-Path $folder 'licences\ONNX-Runtime.txt')
Copy-Item (Join-Path $runtime 'ThirdPartyNotices.txt') (Join-Path $folder 'licences\ONNX-Runtime-third-party.txt')

$allowed = '^(BloodTray\.exe|LICENSE\.txt|READ ME\.txt|assets\\[\w.-]+|models\\u2netp\.onnx|tools\\onnxruntime\.dll|licences\\[\w.-]+)$'
Copy-Item (Join-Path $root 'tools\licences\READ ME.txt') $folder
Remove-Item (Join-Path $folder 'licences\READ ME.txt')
$files = Get-ChildItem $folder -Recurse -File | ForEach-Object { $_.FullName.Substring($folder.Length + 1) }
$strange = $files | Where-Object { $_ -notmatch $allowed }
if ($strange) { throw "Not meant for the release: $($strange -join ', ')" }

# The tar of Windows, as Compress-Archive writes backslashes into the names, which some programs take
# for a part of them.
& "$env:SystemRoot\System32\tar.exe" -a -c -f $zip -C $release $name
if ($LASTEXITCODE -ne 0) { throw 'The zip could not be made.' }
$files
[pscustomobject]@{ zip = $zip; bytes = (Get-Item $zip).Length; sha256 = (Get-FileHash $zip -Algorithm SHA256).Hash.ToLower() } | ConvertTo-Json
