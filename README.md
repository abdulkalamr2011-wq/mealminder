# MealMinder

MealMinder is an accessible canteen dashboard for reviewing daily preparation and sales, estimating demand from recent records, monitoring ingredient stock, and understanding surplus.

The interface is split into plain HTML, CSS, and JavaScript files. The optional local HTTP server and CSV persistence are written in C. When the interface runs without the C server, entries are saved in the current browser with `localStorage`; that mode is used by the GitHub Pages preview.

## Open the preview

Open `index.html` in a browser, or enable GitHub Pages for this repository. The sample dashboard appears immediately. Use **Record today** and **Add ingredient** to add entries. In browser-only mode, saved data stays in that browser on that device.

## Run the C server in VS Code (Windows)

1. Open this folder in VS Code.
2. Ensure GCC is installed. If GCC is in `C:\msys64\ucrt64\bin`, the included `run.bat` detects it automatically.
3. Run `run.bat`, or build and run in the VS Code terminal:

   ```powershell
   gcc -std=c11 -O2 server.c -o mealminder.exe -lws2_32
   .\mealminder.exe
   ```

4. Visit <http://127.0.0.1:8080>. Keep the server open while using the app; press **Ctrl+C** in its terminal to stop it.

When the C server is running, new records are stored in CSV files under `data/`. The server and browser-only data are separate storage modes.

## Files

- `server.c` — C HTTP server, data endpoints, sample data, and CSV persistence
- `index.html` — accessible dashboard structure and forms
- `styles.css` — responsive visual design, keyboard focus, and reduced-motion support
- `app.js` — forecasts, summaries, alerts, validation, and browser storage fallback
- `run.bat` — Windows GCC launcher

## Forecast and prototype scope

The demand estimate uses up to three service records per menu item, weighted 20%, 30%, and 50% from oldest to newest. The sample entries are illustrative planning data. Check estimates against attendance, special events, and your team’s experience. This single-user prototype does not include accounts, multi-user sync, recipe-level ingredient use, or donation tracking.

