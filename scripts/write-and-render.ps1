# Writes an episode from an outline, then renders it — one detached run that survives the Claude app restarting.
# Usage: powershell -ExecutionPolicy Bypass -File scripts\write-and-render.ps1 -Outline tools\cinema\episodes\<x>.outline.json -Script tools\cinema\episodes\<x>.json [-Series story]
param([string]$Outline, [string]$Script, [string]$Series = "story")
Set-Location (Split-Path $PSScriptRoot -Parent)
. (Join-Path $PSScriptRoot "user-env.ps1")
$name = [IO.Path]::GetFileNameWithoutExtension($Script)
$log = "output\$name.run.log"
"$(Get-Date -Format s) write start" | Out-File $log -Encoding utf8
cmd /c "npx tsx scripts/write-episode.ts `"$Outline`" `"$Script`" $Series > output\$name.write.log 2>&1"
"$(Get-Date -Format s) write exit $LASTEXITCODE" | Out-File $log -Append -Encoding utf8
if (-not (Test-Path $Script)) { "$(Get-Date -Format s) no script written" | Out-File $log -Append -Encoding utf8; exit 1 }
cmd /c "npx tsx scripts/check-episode.ts `"$Script`" > output\$name.check.log 2>&1"
"$(Get-Date -Format s) check exit $LASTEXITCODE" | Out-File $log -Append -Encoding utf8
cmd /c "npx tsx scripts/run-cinema.ts `"$Script`" $Series > output\$name.render.log 2>&1"
"$(Get-Date -Format s) render exit $LASTEXITCODE" | Out-File $log -Append -Encoding utf8
