# ReellllLocaL desktop app

The studio in its own window on Windows (Electron).

- Install / repair: `powershell -NoProfile -ExecutionPolicy Bypass -File desktop\install.ps1` — installs Electron once, builds the studio, and adds «ReellllLocaL» shortcuts to the Desktop and the Start menu.
- On start: uses the studio server on port 3100 if one is running (e.g. the dev server), otherwise starts a production build (`node --env-file=.env dist/index.js`), rebuilding first when the code changed since the last build.
- Closing the window keeps the studio in the tray (renders continue). Tray menu: open, update from GitHub (pull + build + switch), restart the server, output folder, app log (`%TEMP%\reellllocal-app.log`), start with Windows, quit (stops the server it started).
- Links outside the studio open in the default browser. Sign in once inside the app; the session is kept in `%APPDATA%\ReellllLocaL`.
