# Checks the installed build tools, then fetches what BloodTray needs besides them:
# the Windows SDK (into .toolchain) and the QUANT source (into .reference).
# Windows PowerShell 5.1. Safe to run again: finished work is not repeated.

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'  # the progress bar makes downloads very slow
Add-Type -AssemblyName System.IO.Compression.FileSystem

$root = Split-Path -Parent $PSScriptRoot
$toolchain = Join-Path $root '.toolchain'
$cache = Join-Path $toolchain 'cache'

$sdkVersion = '10.0.26100.9457'
$sdkPackages = @(
    @{
        Id     = 'microsoft.windows.sdk.cpp'
        Sha256 = '1c8b332abba402808880ddba4d70e663f834ded44cf4771a2c191e9485e7cdcd'
        Folder = 'sdk'
        Unpack = '^c/Include/'
    }
    @{
        Id     = 'microsoft.windows.sdk.cpp.x64'
        Sha256 = '52bd17c63d3b6d268f385c358f34d0eb595b9c1deb3273855abd2ec5c095d132'
        Folder = 'sdk-x64'
        Unpack = '^c/(um|ucrt)/x64/'
    }
)
# Single files, as they are.
$files = @(
    @{
        # U-2-Net (small), which finds what a photo is of. The one QUANT ships.
        Url    = 'https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx'
        Sha256 = '309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8'
        Path   = 'models\u2netp.onnx'
    }
)
$quantRepo = 'https://github.com/PranshuBasak/QUANT'
$quantCommit = '4d9a823c13bc51b5db1326f2fc35e24f56b58af8'

function Stop-Setup([string]$Message) {
    [Console]::Error.WriteLine("setup: $Message")
    exit 1
}

function Assert-Blood {
    # Look where b.cmd looks: the per-user install first, then PATH.
    $blood = Join-Path $env:USERPROFILE '.blood\bin\blood.exe'
    if (-not (Test-Path $blood)) { $blood = 'blood' }
    $version = $null
    if (Get-Command $blood -ErrorAction SilentlyContinue) { $version = "$(& $blood --version)" }
    if ($version -notmatch '^blood 0\.0\.29(\s|$)') {
        Stop-Setup @'
Blood 0.0.29 is required. Install it with:
  Invoke-WebRequest -UseBasicParsing https://raw.githubusercontent.com/anomalyco/blood/HEAD/tools/install/install.ps1 -OutFile "$env:TEMP\install-blood.ps1"
  powershell -ExecutionPolicy Bypass -File "$env:TEMP\install-blood.ps1" -Version 0.0.29 -InstallRoot "$env:USERPROFILE\.blood"
'@
    }
}

function Assert-Clang {
    $clang = Join-Path $env:ProgramFiles 'LLVM\bin\clang.exe'
    $major = 0
    if ((Test-Path $clang) -and "$(& $clang --version)" -match 'clang version (\d+)') {
        $major = [int]$Matches[1]
    }
    if ($major -lt 19) {
        Stop-Setup "clang 19 or newer is required at $clang. Install it with:`n  winget install LLVM.LLVM"
    }
}

function Assert-MsvcTools {
    $vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
    $found = $null
    if (Test-Path $vswhere) {
        $found = & $vswhere -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -latest -property installationPath
    }
    if (-not $found) {
        Stop-Setup @'
The MSVC C++ build tools are required. Install them with:
  winget install Microsoft.VisualStudio.2022.BuildTools --override "--quiet --wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
'@
    }
}

function Assert-Git {
    if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
        Stop-Setup "git is required. Install it with:`n  winget install Git.Git"
    }
}

# Returns the path of the package archive, downloading it unless the cached one is intact.
function Get-SdkArchive($Package) {
    $name = "$($Package.Id).$sdkVersion.nupkg"
    $archive = Join-Path $cache $name
    if ((Test-Path $archive) -and (Get-FileHash $archive -Algorithm SHA256).Hash -eq $Package.Sha256) {
        return $archive
    }
    $url = "https://api.nuget.org/v3-flatcontainer/$($Package.Id)/$sdkVersion/$name"
    Write-Host "Downloading $url"
    [void][IO.Directory]::CreateDirectory($cache)
    $partial = "$archive.part"
    Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $partial
    $hash = (Get-FileHash $partial -Algorithm SHA256).Hash
    if ($hash -ne $Package.Sha256) {
        Remove-Item $partial
        Stop-Setup "wrong SHA-256 for $url`n  expected $($Package.Sha256)`n  got      $hash"
    }
    Move-Item -Force $partial $archive
    return $archive
}

# Unpacks into a temporary folder and renames it at the end, so an interrupted run
# is never mistaken for a finished one. The stamp file says what was unpacked, so a
# changed hash or filter unpacks again.
function Install-SdkPackage($Package) {
    $target = Join-Path $toolchain $Package.Folder
    $wanted = "$($Package.Sha256) $($Package.Unpack)"
    $stamp = Join-Path $target 'unpacked.txt'
    if ((Test-Path $stamp) -and (Get-Content $stamp) -eq $wanted) { return }

    $archive = Get-SdkArchive $Package
    $partial = "$target.tmp"
    if (Test-Path $partial) { Remove-Item -Recurse -Force $partial }
    Write-Host "Unpacking into $target"
    $zip = [IO.Compression.ZipFile]::OpenRead($archive)
    try {
        foreach ($entry in $zip.Entries) {
            if (-not $entry.Name -or $entry.FullName -notmatch $Package.Unpack) { continue }
            $file = Join-Path $partial $entry.FullName
            [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($file))
            [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $file)
        }
    } finally {
        $zip.Dispose()
    }
    Set-Content -Path (Join-Path $partial 'unpacked.txt') -Value $wanted -Encoding ASCII
    if (Test-Path $target) { Remove-Item -Recurse -Force $target }
    [IO.Directory]::Move($partial, $target)
}

function Install-File($File) {
    $target = Join-Path $toolchain $File.Path
    if ((Test-Path $target) -and (Get-FileHash $target -Algorithm SHA256).Hash -eq $File.Sha256) { return }
    Write-Host "Downloading $($File.Url)"
    [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target))
    $partial = "$target.part"
    Invoke-WebRequest -UseBasicParsing -Uri $File.Url -OutFile $partial
    $hash = (Get-FileHash $partial -Algorithm SHA256).Hash
    if ($hash -ne $File.Sha256) {
        Remove-Item $partial
        Stop-Setup "wrong SHA-256 for $($File.Url)`n  expected $($File.Sha256)`n  got      $hash"
    }
    Move-Item -Force $partial $target
}
# git writes progress to stderr, so success is judged by the exit code alone.
function Install-Reference {
    $target = Join-Path $root '.reference\quant'
    if (-not (Test-Path (Join-Path $target '.git'))) {
        $partial = "$target.tmp"
        if (Test-Path $partial) { Remove-Item -Recurse -Force $partial }
        Write-Host "Cloning $quantRepo"
        # LF endings, so files copied into assets match the repository byte for byte.
        git clone --quiet -c core.autocrlf=false -c core.eol=lf $quantRepo $partial
        if ($LASTEXITCODE -ne 0) { Stop-Setup "git clone of $quantRepo failed" }
        [IO.Directory]::Move($partial, $target)
    }
    if ((git -C $target rev-parse HEAD) -ne $quantCommit) {
        git -C $target checkout --quiet --detach $quantCommit
        if ($LASTEXITCODE -ne 0) { Stop-Setup "cannot check out $quantCommit in $target" }
    }
}

Assert-Blood
Assert-Clang
Assert-MsvcTools
Assert-Git
foreach ($package in $sdkPackages) { Install-SdkPackage $package }
foreach ($file in $files) { Install-File $file }
Install-Reference
Write-Host 'setup: ready. Try: tools\b.cmd blood test'
