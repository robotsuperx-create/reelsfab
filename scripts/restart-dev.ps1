$c = Get-NetTCPConnection -LocalPort 3100 -State Listen -ErrorAction SilentlyContinue
if ($c) { Stop-Process -Id $c.OwningProcess -Force; "stopped $($c.OwningProcess)" } else { "none running" }
Start-Sleep 2
Start-Process -WindowStyle Hidden cmd -ArgumentList '/c cd /d C:\Users\HP\Projects\reelsfab && set PORT=3100&& set NODE_ENV=development&& node --env-file=.env --import file:///C:/Users/HP/Projects/reelsfab/node_modules/tsx/dist/esm/index.mjs server/_core/index.ts > C:\Users\HP\AppData\Local\Temp\reelsfab-dev.log 2>&1'
Start-Sleep 15
try { (Invoke-WebRequest -UseBasicParsing http://localhost:3100/ -TimeoutSec 10).StatusCode } catch { "not up: $($_.Exception.Message)" }
