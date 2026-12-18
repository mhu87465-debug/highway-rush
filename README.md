# Highway Rush

3D highway racer (three.js) — endless traffic runs and AI races, coins, garage, events. Built for iPad (landscape) and desktop.

## Play / host
Static site, no build step. Enable **GitHub Pages** (Settings → Pages → Deploy from branch → `main` / root).
Your game will be at `https://<user>.github.io/<repo>/`.

## Embed in Google Sites
Insert → **Embed** → **By URL** → paste the GitHub Pages URL → Insert, then resize the box as large as the page allows.
Tip: use a full-width section and the "Full page" layout so the game fills the iPad screen.

## Files
- `index.html`, `js/game.js` – game
- `vendor/three-bundle.js` – three.js + GLTFLoader (bundled)
- `models/*.txt` – optimized car models (base64 GLB)

## Controls
Touch: left/right pads, brake, nitro. Keyboard: arrows / WASD, Space brake, Shift/W nitro, Esc pause.

## Embed in Google Sites (works on school iPads)
1. Open `embed.html` in this repo and copy everything.
2. In Google Sites: **Insert → Embed → Embed code**, paste, then make the box full width and tall.
3. Publish the site. On iPad, tap the game once to start audio.

The embed loads the game from jsDelivr (`cdn.jsdelivr.net`), pinned to a commit so it never changes under you. If a school network blocks that host, an admin needs to allow `cdn.jsdelivr.net`.

### Never re-paste: GitHub Pages
Repo **Settings → Pages → Deploy from a branch → `main` / `(root)` → Save**. Then in Google Sites use **Insert → Embed → By URL** with `https://mhu87465-debug.github.io/highway-rush/`. Every push to `main` updates the game by itself (about a minute), with no code to copy again.

## Home-screen icon
Open the game's own URL in Safari (not inside Google Sites), tap **Share → Add to Home Screen**. The Highway Rush icon (`icons/`) and fullscreen launch come from `manifest.webmanifest` and the Apple touch icon.
