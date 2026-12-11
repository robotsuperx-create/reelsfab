# Dot-source in a process started detached (WMI, Task Scheduler): restores the user's PATH and profile folders.
# Started detached (WMI, Task Scheduler) a process may lack the user's PATH, where Python and ffmpeg live.
$env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
# ...and the profile folders: Python's user packages (edge-tts) live under APPDATA, Playwright's browsers under LOCALAPPDATA.
$env:APPDATA = [Environment]::GetFolderPath("ApplicationData")
$env:LOCALAPPDATA = [Environment]::GetFolderPath("LocalApplicationData")
$env:USERPROFILE = [Environment]::GetFolderPath("UserProfile")
foreach ($k in [Environment]::GetEnvironmentVariables("User").Keys) { if ($k -ne "Path") { Set-Item "env:$k" ([Environment]::GetEnvironmentVariable($k, "User")) } }
if (-not $env:TEMP) { $env:TEMP = Join-Path $env:LOCALAPPDATA "Temp"; $env:TMP = $env:TEMP }
