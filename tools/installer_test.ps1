# Installs, updates and removes BloodTray with the setup that tools\installer.ps1 made, and checks each step.
# With the setup of Traylit 0.1.0-preview in out\release it also checks that BloodTray takes its place.
# The app takes over %APPDATA%\Traylit at its first start: this puts that folder back where it was.
# It works in a folder of its own, and stops at once if BloodTray is installed or running here.
# Run: powershell -ExecutionPolicy Bypass -File tools\installer_test.ps1 0.1.0-preview
param([Parameter(Mandatory)][string]$Version)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$setup = Join-Path $root "out\release\BloodTray-$Version-setup.exe"
$source = Join-Path $root "out\release\BloodTray-$Version-x64"
$key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\BloodTray'
$start = Join-Path ([Environment]::GetFolderPath('Programs')) 'BloodTray.lnk'
$desktop = Join-Path ([Environment]::GetFolderPath('Desktop')) 'BloodTray.lnk'
$settings = Join-Path $env:APPDATA 'BloodTray'
$settingsBefore = Join-Path $env:APPDATA 'Traylit'
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$keyBefore = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Traylit'
$setupBefore = Join-Path $root 'out\release\Traylit-0.1.0-preview-setup.exe'
if (Get-Process Traylit -ErrorAction SilentlyContinue) { throw 'Traylit is running. Quit it first.' }
if (Test-Path $keyBefore) { throw 'Traylit is installed here. This test would remove it.' }
if (Get-Process BloodTray -ErrorAction SilentlyContinue) { throw 'BloodTray is running. Quit it first.' }
if (Test-Path $key) { throw 'BloodTray is installed here. This test would remove it.' }
if ((Test-Path $start) -or (Test-Path $desktop)) { throw 'There is a shortcut called BloodTray already.' }
function Get-Autostart { (Get-ItemProperty $run -ErrorAction SilentlyContinue).BloodTray }
if (Get-Autostart) { throw 'BloodTray starts with Windows here already.' }

$script:failed = 0
function Confirm-That([string]$What, [bool]$Holds) {
    if ($Holds) { "ok    $What" } else { "FAIL  $What"; $script:failed++ }
}
function Invoke-Setup([string]$Program, [string]$Arguments) {
    $run = Start-Process $Program $Arguments -PassThru
    if (-not $run.WaitForExit(60000)) { $run.Kill(); throw "$Program did not end." }
    $run.ExitCode
}
# A file that is just being deleted refuses even to be looked for, and is still there.
function Test-Gone([string]$Path) {
    try { -not (Test-Path -LiteralPath $Path -ErrorAction Stop) } catch { $false }
}
# The uninstaller goes on from a copy of itself, so its end is seen by what it leaves.
function Wait-Until([scriptblock]$Test, [int]$Seconds = 20) {
    for ($i = 0; $i -lt $Seconds * 5; $i++) { if (& $Test) { return $true }; Start-Sleep -Milliseconds 200 }
    $false
}
function Test-Same([string]$Folder) {
    foreach ($file in Get-ChildItem $source -Recurse -File) {
        $there = Join-Path $Folder $file.FullName.Substring($source.Length + 1)
        if (-not (Test-Path -LiteralPath $there)) { return $false }
        if ((Get-FileHash -LiteralPath $there).Hash -ne (Get-FileHash -LiteralPath $file.FullName).Hash) { return $false }
    }
    $true
}

$base = Join-Path $env:TEMP "bloodtray setup test $PID"
$folder = Join-Path $base 'BloodTray'
$had = Test-Path $settings
# Only a folder that this test has seen move is moved back.
$moves = (Test-Path $settingsBefore) -and -not $had
# An app that has never been used has no settings to keep.
if (-not $had -and -not $moves) { [void](New-Item -ItemType Directory $settings) }
try {
    Confirm-That 'it installs without a question' ((Invoke-Setup $setup "/S /D=$folder") -eq 0)
    Confirm-That 'every file is there and whole' (Test-Same $folder)
    $entry = Get-ItemProperty $key
    Confirm-That 'Windows lists it, with version and maker' ($entry.DisplayVersion -eq $Version -and $entry.Publisher -eq 'Pranshu Basak' -and $entry.InstallLocation -eq $folder -and $entry.EstimatedSize -gt 20000)
    $link = (New-Object -ComObject WScript.Shell).CreateShortcut($start)
    Confirm-That 'the Start menu opens it' ($link.TargetPath -eq (Join-Path $folder 'BloodTray.exe'))
    Confirm-That 'no desktop shortcut without being asked' (-not (Test-Path $desktop))
    Confirm-That 'it starts with Windows, hidden' ((Get-Autostart) -eq "`"$(Join-Path $folder 'BloodTray.exe')`" --autostart")

    $app = Start-Process (Join-Path $folder 'BloodTray.exe') -PassThru
    Start-Sleep 4
    Confirm-That 'the installed app runs' (-not $app.HasExited)
    if ($moves) { Confirm-That 'the settings of Traylit moved to it' ((Test-Path $settings) -and -not (Test-Path $settingsBefore)) }
    # As the switch in the settings does it. An update must leave that as it is.
    Remove-ItemProperty $run -Name BloodTray
    # As if from an older version: the update must bring it back.
    Set-Content -LiteralPath (Join-Path $folder 'assets\en.json') '{}'
    Confirm-That 'an update over the running app works' ((Invoke-Setup $setup '/S') -eq 0)
    Confirm-That 'the app was closed for it' ($app.WaitForExit(5000) -and $app.ExitCode -eq 0)
    Confirm-That 'the update went to the same folder, whole' (Test-Same $folder)
    Confirm-That 'a start with Windows that was switched off stays off' (-not (Get-Autostart))

    $app = Start-Process (Join-Path $folder 'BloodTray.exe') -PassThru
    Start-Sleep 4
    # As BloodTray starts it for an update: the new version opens by itself, in the same folder.
    Confirm-That 'an update that BloodTray starts works' ((Invoke-Setup $setup "/S /UPDATE /D=$folder") -eq 0)
    Confirm-That 'the app was closed for it, too' ($app.WaitForExit(5000))
    $again = { Get-Process BloodTray -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq (Join-Path $folder 'BloodTray.exe') } }
    Confirm-That 'the new version opened by itself' (Wait-Until { & $again })
    Start-Sleep 4
    $app = & $again
    # What a user added must outlive the app.
    Set-Content -LiteralPath (Join-Path $folder 'tools\ffmpeg.exe') 'mine'
    Set-Content -LiteralPath (Join-Path $folder 'my notes.txt') 'mine'
    [void](Invoke-Setup (Join-Path $folder 'uninstall.exe') '/S')
    Confirm-That 'it is removed, also while it runs' (Wait-Until { (Test-Gone (Join-Path $folder 'BloodTray.exe')) -and -not (Test-Path $key) })
    Confirm-That 'the app was closed for it' ($app.WaitForExit(5000))
    Confirm-That 'Windows no longer lists it, and the shortcut is gone' (-not (Test-Path $key) -and -not (Test-Path $start))
    $left = @(Get-ChildItem $folder -Recurse -File | ForEach-Object { $_.FullName.Substring($folder.Length + 1) } | Sort-Object)
    Confirm-That "only the user's own files are left ($($left -join ', '))" (($left -join '|') -eq 'my notes.txt|tools\ffmpeg.exe')
    Confirm-That 'the settings are kept' (Test-Path $settings)

    Remove-Item -LiteralPath $base -Recurse -Force
    [void](Invoke-Setup $setup "/S /D=$folder")
    [void](Invoke-Setup (Join-Path $folder 'uninstall.exe') '/S')
    Confirm-That 'with nothing added, no folder is left' (Wait-Until { -not (Test-Path $folder) })
    Confirm-That 'nothing starts with Windows any more' (-not (Get-Autostart))

    if (Test-Path $setupBefore) {
        $folderBefore = Join-Path $base 'Traylit'
        [void](Invoke-Setup $setupBefore "/S /D=$folderBefore")
        Confirm-That 'Traylit is installed for the trial' ((Test-Path (Join-Path $folderBefore 'Traylit.exe')) -and (Test-Path $keyBefore))
        Set-Content -LiteralPath (Join-Path $folderBefore 'my notes.txt') 'mine'
        Confirm-That 'BloodTray installs over it' ((Invoke-Setup $setup "/S /D=$folder") -eq 0)
        Confirm-That 'Windows lists BloodTray and no Traylit' ((Test-Path $key) -and -not (Test-Path $keyBefore))
        $left = @(Get-ChildItem $folderBefore -Recurse -File -ErrorAction SilentlyContinue | ForEach-Object Name)
        Confirm-That "of Traylit only the user's own file is left ($($left -join ', '))" (($left -join '|') -eq 'my notes.txt')
        Confirm-That 'its shortcut is gone' (-not (Test-Path (Join-Path ([Environment]::GetFolderPath('Programs')) 'Traylit.lnk')))
        [void](Invoke-Setup (Join-Path $folder 'uninstall.exe') '/S')
        Confirm-That 'and BloodTray goes again' (Wait-Until { -not (Test-Path $key) })
    } else { 'skip  no setup of Traylit in out\release' }
} finally {
    Get-Process BloodTray -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$base*" } | Stop-Process -Force
    if (Test-Path (Join-Path $folder 'uninstall.exe')) { [void](Invoke-Setup (Join-Path $folder 'uninstall.exe') '/S'); [void](Wait-Until { -not (Test-Path $key) }) }
    if (Test-Path $keyBefore) { $there = (Get-ItemProperty $keyBefore).InstallLocation; if ($there -like "$base*") { [void](Invoke-Setup (Join-Path $there 'uninstall.exe') '/S'); [void](Wait-Until { -not (Test-Path $keyBefore) }) } }
    if ((Get-Autostart) -like "*$base*") { Remove-ItemProperty $run -Name BloodTray }
    if ($moves -and (Test-Path $settings) -and -not (Test-Path $settingsBefore)) { Move-Item -LiteralPath $settings $settingsBefore; 'the settings of Traylit are back where they were' }
    if (Test-Path -LiteralPath $base) { Remove-Item -LiteralPath $base -Recurse -Force -ErrorAction SilentlyContinue }
}
"settings folder was there before: $had"
if ($script:failed) { "$script:failed failed"; exit 1 }
'all passed'
