# One-off chain for the Iran episode (11 Dec 2026): re-render the reels that failed (disk full / ffmpeg option),
# lay the re-recorded stretches over the episode, then run its check and publish package again.
param([int]$WaitPid = 0, [string]$Reels = "03,04,14,15")
Set-Location (Split-Path $PSScriptRoot -Parent)
. (Join-Path $PSScriptRoot "user-env.ps1")
if ($WaitPid) { while (Get-Process -Id $WaitPid -ErrorAction SilentlyContinue) { Start-Sleep 30 } }
$log = "output\after-reels.log"
foreach ($n in $Reels.Split(",")) {
  "$(Get-Date -Format s) reel-$n" | Out-File $log -Append -Encoding utf8
  cmd /c "npx tsx scripts/run-cinema.ts tools/cinema/episodes/iran-reels/reel-$n.json story > output\render-reel-$n.log 2>&1"
  "$(Get-Date -Format s) reel-$n exit $LASTEXITCODE" | Out-File $log -Append -Encoding utf8
}
"$(Get-Date -Format s) patch" | Out-File $log -Append -Encoding utf8
cmd /c "npx tsx scripts/patch-cinema.ts 2026-12-11-1778ke output/cinema/2026-12-11-1778ke/patch-ranges.txt > output\patch-iran-hour.log 2>&1"
"$(Get-Date -Format s) patch exit $LASTEXITCODE" | Out-File $log -Append -Encoding utf8
cmd /c "npx tsx scripts/finish-cinema.ts 2026-12-11-1778ke > output\finish-iran-hour.log 2>&1"
"$(Get-Date -Format s) finish exit $LASTEXITCODE" | Out-File $log -Append -Encoding utf8
