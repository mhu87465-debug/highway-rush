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
