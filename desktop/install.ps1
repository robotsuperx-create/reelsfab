# Installs the ReellllLocaL desktop app on this computer: Electron (once), then shortcuts on the Desktop and in the
# Start menu. Run again any time; it is safe to repeat.
#   powershell -NoProfile -ExecutionPolicy Bypass -File desktop\install.ps1
$ErrorActionPreference = "Stop"
$app = $PSScriptRoot
$repo = Split-Path $app -Parent
Set-Location $app
$exe = Join-Path $app "node_modules\electron\dist\electron.exe"
if (-not (Test-Path $exe)) {
  "Installing Electron (one time, ~100 MB)..."
  npm install --no-audit --no-fund --loglevel=error
  if (-not (Test-Path $exe)) { throw "Electron did not install" }
}
# A fresh build of the studio now, so the first start of the app is quick.
$head = (git -C $repo rev-parse HEAD).Trim()
$stamp = Join-Path $repo "dist\.build-commit"
if (-not (Test-Path (Join-Path $repo "dist\index.js")) -or -not (Test-Path $stamp) -or (Get-Content $stamp -Raw).Trim() -ne $head) {
  "Building the studio..."
  Push-Location $repo
  cmd /c "pnpm build"
  if ($LASTEXITCODE -ne 0) { Pop-Location; throw "pnpm build failed" }
  Set-Content -Path $stamp -Value $head -NoNewline
  Pop-Location
}
$shell = New-Object -ComObject WScript.Shell
$places = @([Environment]::GetFolderPath("Desktop"), [Environment]::GetFolderPath("Programs"))
foreach ($dir in $places) {
  $lnk = $shell.CreateShortcut((Join-Path $dir "ReellllLocaL.lnk"))
  $lnk.TargetPath = $exe
  $lnk.Arguments = "`"$app`""
  $lnk.WorkingDirectory = $app
  $lnk.IconLocation = (Join-Path $app "icon.ico") + ",0"
  $lnk.Description = "ReellllLocaL studio"
  $lnk.Save()
  "Shortcut: $(Join-Path $dir 'ReellllLocaL.lnk')"
}
"Done. Open ReellllLocaL from the Desktop or the Start menu."
