# Renders a folder of cinema scripts one after another, optionally after another render finishes.
# Usage: powershell -ExecutionPolicy Bypass -File scripts\render-queue.ps1 -Dir tools\cinema\episodes\<folder> [-Filter "reel-*.json"] [-Series story] [-WaitPid <pid>]
param([string]$Dir, [string]$Filter = "reel-*.json", [string]$Series = "story", [int]$WaitPid = 0)
Set-Location (Split-Path $PSScriptRoot -Parent)
# Started detached (WMI, Task Scheduler) a process may lack the user's PATH, where Python and ffmpeg live.
$env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
# ...and the profile folders: Python's user packages (edge-tts) live under APPDATA, Playwright's browsers under LOCALAPPDATA.
$env:APPDATA = [Environment]::GetFolderPath("ApplicationData")
$env:LOCALAPPDATA = [Environment]::GetFolderPath("LocalApplicationData")
$env:USERPROFILE = [Environment]::GetFolderPath("UserProfile")
foreach ($k in [Environment]::GetEnvironmentVariables("User").Keys) { if ($k -ne "Path") { Set-Item "env:$k" ([Environment]::GetEnvironmentVariable($k, "User")) } }
if (-not $env:TEMP) { $env:TEMP = Join-Path $env:LOCALAPPDATA "Temp"; $env:TMP = $env:TEMP }
if ($WaitPid) { while (Get-Process -Id $WaitPid -ErrorAction SilentlyContinue) { Start-Sleep 30 } }
$log = "output\render-queue.log"
foreach ($f in Get-ChildItem $Dir -Filter $Filter | Sort-Object Name) {
  "$(Get-Date -Format s) start $($f.Name)" | Out-File $log -Append -Encoding utf8
  cmd /c "npx tsx scripts/run-cinema.ts `"$($f.FullName)`" $Series > output\render-$($f.BaseName).log 2>&1"
  "$(Get-Date -Format s) end $($f.Name) exit $LASTEXITCODE" | Out-File $log -Append -Encoding utf8
}
"$(Get-Date -Format s) queue done" | Out-File $log -Append -Encoding utf8
