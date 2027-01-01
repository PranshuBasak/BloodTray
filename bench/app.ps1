# Measures the programs themselves: how long until the window is there, and what they take while nothing
# is done with them. Each has settings of its own in a temporary folder where that is possible.
#   powershell -ExecutionPolicy Bypass -File bench\app.ps1 -Quant <folder with QUANT.exe> [-Out file]
# It opens and closes the two windows a few times. Close both programs first.
param([Parameter(Mandatory)][string]$Quant, [string]$BloodTray = '', [int]$Starts = 5, [int]$Rest = 12, [string]$Out = '')
$ErrorActionPreference = 'Stop'
if (!$BloodTray) { $BloodTray = Join-Path $PSScriptRoot '..\out\BloodTray.exe' }
if (!$Out) { $Out = Join-Path $PSScriptRoot 'app-results.json' }
Add-Type @'
using System; using System.Runtime.InteropServices; using System.Text;
public static class Win {
  delegate bool Each(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each f, IntPtr p);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out R r);
  [DllImport("user32.dll")] public static extern bool PostMessageW(IntPtr h, uint m, IntPtr w, IntPtr l);
  struct R { public int a, b, c, d; }
  // The large window of the process that can be seen, or 0.
  public static IntPtr Of(int pid) {
    IntPtr found = IntPtr.Zero;
    EnumWindows((h, p) => { uint o; R r; GetWindowThreadProcessId(h, out o);
      if (o == pid && IsWindowVisible(h) && GetWindowRect(h, out r) && r.c - r.a > 250 && r.d - r.b > 200) { found = h; return false; }
      return true; }, IntPtr.Zero);
    return found;
  }
}
'@
if (Get-Process QUANT, BloodTray -ErrorAction SilentlyContinue) { throw 'Close QUANT and BloodTray first.' }
$Quant = Join-Path (Resolve-Path $Quant) 'QUANT.exe'
$BloodTray = (Resolve-Path $BloodTray).Path
$data = Join-Path $env:TEMP "bloodtray-bench-$PID"
New-Item -ItemType Directory -Force "$data\QUANT" | Out-Null
# Without the clips that QUANT records in the background from its first start on, which BloodTray does not do.
[IO.File]::WriteAllText("$data\QUANT\preferences.json", '{"en":true,"compact":false,"resume":[false,false],"check_updates":false,"toured":true,"greeting":false}')

function Start-One([string]$path, [string[]]$with) {
    $info = New-Object Diagnostics.ProcessStartInfo $path
    $info.UseShellExecute = $false
    $info.Arguments = $with -join ' '
    $info.EnvironmentVariables['APPDATA'] = $data
    [Diagnostics.Process]::Start($info)
}
function Stop-One($p) {
    # Only the process that was started here, and what it started.
    & taskkill /PID $p.Id /T /F 2>$null | Out-Null
    $p.WaitForExit(5000) | Out-Null
    Start-Sleep -Milliseconds 700
}
function Middle($list) { $s = @($list | Sort-Object); $s[[int][Math]::Floor($s.Count / 2)] }
function Idle($p, [int]$seconds) {
    $p.Refresh(); $before = $p.TotalProcessorTime
    Start-Sleep -Seconds $seconds
    $p.Refresh()
    [Math]::Round(($p.TotalProcessorTime - $before).TotalSeconds / $seconds * 100, 2)
}

$programs = [ordered]@{ bloodtray = $BloodTray; quant = $Quant }
$result = [ordered]@{}
$times = @{ bloodtray = @(); quant = @() }
for ($i = 0; $i -le $Starts; $i++) {
    foreach ($name in $programs.Keys) {
        $clock = [Diagnostics.Stopwatch]::StartNew()
        $p = Start-One $programs[$name] @()
        while ([Win]::Of($p.Id) -eq [IntPtr]::Zero) {
            if ($clock.ElapsedMilliseconds -gt 20000 -or $p.HasExited) { throw "$name did not open" }
            Start-Sleep -Milliseconds 2
        }
        # The first start of each reads the program from the disk and is not counted.
        if ($i -gt 0) { $times[$name] += $clock.ElapsedMilliseconds }
        if ($i -eq $Starts) {
            Start-Sleep -Seconds 6
            $p.Refresh()
            $result[$name] = [ordered]@{
                openMs = Middle $times[$name]; openAll = $times[$name]
                workingSetMb = [Math]::Round($p.WorkingSet64 / 1MB); privateMb = [Math]::Round($p.PrivateMemorySize64 / 1MB)
                threads = $p.Threads.Count; handles = $p.HandleCount
                idleOpenPercent = Idle $p $Rest
                programMb = [Math]::Round((Get-Item $programs[$name]).Length / 1MB, 1)
            }
        }
        Stop-One $p
    }
}
foreach ($name in $programs.Keys) {
    # As Windows starts them at sign-in: hidden beside the clock.
    $p = Start-One $programs[$name] @('--autostart')
    Start-Sleep -Seconds 6
    $p.Refresh()
    $result[$name].hiddenWorkingSetMb = [Math]::Round($p.WorkingSet64 / 1MB)
    $result[$name].hiddenPrivateMb = [Math]::Round($p.PrivateMemorySize64 / 1MB)
    $result[$name].idleHiddenPercent = Idle $p $Rest
    Stop-One $p
}
Remove-Item -Recurse -Force $data
$json = $result | ConvertTo-Json -Depth 4
[IO.File]::WriteAllText($Out, $json + "`n")
$json
