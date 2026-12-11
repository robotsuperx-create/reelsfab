# One-off chain for the Iran episode (11 Dec 2026): after the reel queues, re-render the reel that hit a full disk,
# lay the re-recorded stretches over the episode, then run its check and publish package again.
param([int]$WaitPid = 0)
Set-Location (Split-Path $PSScriptRoot -Parent)
. (Join-Path $PSScriptRoot "user-env.ps1")
if ($WaitPid) { while (Get-Process -Id $WaitPid -ErrorAction SilentlyContinue) { Start-Sleep 30 } }
$log = "output\after-reels.log"
"$(Get-Date -Format s) reel-14" | Out-File $log -Append -Encoding utf8
cmd /c "npx tsx scripts/run-cinema.ts tools/cinema/episodes/iran-reels/reel-14.json story > output\render-reel-14.log 2>&1"
"$(Get-Date -Format s) patch" | Out-File $log -Append -Encoding utf8
cmd /c "npx tsx scripts/patch-cinema.ts 2026-12-11-1778ke output/cinema/2026-12-11-1778ke/patch-ranges.txt > output\patch-iran-hour.log 2>&1"
"$(Get-Date -Format s) finish exit $LASTEXITCODE" | Out-File $log -Append -Encoding utf8
cmd /c "npx tsx scripts/finish-cinema.ts 2026-12-11-1778ke > output\finish-iran-hour.log 2>&1"
"$(Get-Date -Format s) done exit $LASTEXITCODE" | Out-File $log -Append -Encoding utf8
