param([string]$id, [int]$wait = 0)
Start-Sleep $wait
$j = Get-Content -Raw -Encoding UTF8 "C:\Users\HP\Projects\reelsfab\output\cinema\$id\job.json" | ConvertFrom-Json
"$($j.status) $($j.progress)%"
$j.log | Select-Object -Last 5 | Out-File -Encoding utf8 "$env:TEMP\cinema-status.txt"
if ($j.error) { "error: $($j.error)" }
