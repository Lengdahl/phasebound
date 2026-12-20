PHASEBOUND RETRO v0.4.7 — Orb absorption and boss crashes

Double-click standalone.html to play offline. The Windows launcher and the public folder are optional.

BOSS FIGHTS
Solid orbs match your current color and deal damage. Opposite-color orbs carry a +. Catch one to store +3 damage for your next successful hit on an open boss. Only one charge fits. Missing, switching guns or hitting closed armor preserves it. Death or a restart clears it. Beams of the opposite color pass through you without granting charge. The Gatekeeper uses orange attacks and Prism Warden uses beams. To try the orb mechanic immediately, select Admin and The Archivist.

After the final hit, the boss crashes and explodes. Your clock stops for this sequence. In a full stage the exit then opens. Boss practice goes directly to results after the animation. Reduced motion replaces the crash with a shorter smoke effect. Other game effects remain.

PRACTICE
Open Admin from Chapters or Pause, or press T. Each row has three stage numbers and a named Boss button. Stage 3 plays the entire stage. Boss takes you straight to the fight with full health. T or Escape closes the picker without replacing a live run. Choosing a target ends the previous run.

Use Q or GUN to cycle through all six weapons. Press R or use Pause and Restart to retry with your selected weapon. Dash is available from chapter 2 and double jump from chapter 3. Beating a boss in direct practice offers an immediate retry or the next boss. Chapters returns to the campaign.

Anyone with this copy can use practice. The gold TEST indicator marks temporary runs. No saves, deaths, weapons, achievements, times or collectibles are banked during practice. Admin only controls game practice and grants no operating system or server access.

PLAY
A/D or arrows move, Space jumps, Z fires, X changes phase, C dashes and Esc pauses. Touch controls appear on supported devices. Bright metal bridges are solid. Dotted lights show where the other phase will build a bridge. Matching colors hurt. Press X or tap PHASE to swap blue and pink. The Gatekeeper's orange attacks hurt in either phase. Shoot when the boss opens its core. In campaign stages, reach the exit to finish.

Local PWA: extract the ZIP, then run START-WINDOWS.bat (requires Python 3.9+). The local server binds only 127.0.0.1:8000, opens http://localhost:8000 after binding, and stops with Ctrl+C. Do not expose it to the internet. Use a dedicated HTTPS origin and deploy ONLY public/ for phone installation. The public/_headers file is for hosts supporting that syntax; otherwise configure equivalent HTTP headers (headers.json). Do not host other apps on the same origin. On HTTPS, Android Chrome and iOS Safari can offer home-screen installation. Physical device installation is unverified.

The same save key is used. Browser file URL, origin and browser changes may result in different storage. Invalid saved records are sanitized or replaced in memory, and future saves may overwrite the corrupted data; export/back up progress first if important. Saves contain game progress only, are not tamper-proof, and are not authenticated. No account, telemetry, external runtime packages or network API is used by the game. The PWA worker only retrieves its listed same-origin assets. Old app versions may remain cached until the new worker activates; if necessary, use your browser's site settings to unregister the old worker (clearing site data can erase progress).

Editing: CSP script/style hashes and worker asset hashes are deliberately pinned. After changing HTML/CSS/JS or PWA assets, run `python refresh_integrity.py` before testing. Edit standalone.html and public/index.html consistently; the latter contains PWA registration and manifest links. Do not disable CSP to make edits work. Deploy the new public files together, and keep a trusted backup. Hashes detect inconsistent or corrupted assets; they are not publisher signatures.

DEVELOPER CHECKS
These tools are optional. Run the commands from the extracted project directory.

  node tests/test_practice.cjs
  node tests/test_worker.cjs
  python tests/test_game.py --http-only

The two Node tests use Node.js 20+ and simulate game inputs and service-worker APIs. The Python check uses a real loopback server and needs a free port 8000. For the extended browser suite, install Playwright with python -m pip install playwright and python -m playwright install chromium. Then run python tests/test_game.py with the local launcher closed. CHROMIUM_PATH may override the browser path.

See test-results.txt for this build's coverage and limitations.

The game is fast moving and contains flashes and fictional shooting. Reduced-motion mode disables camera shake and player invulnerability blinking, but not every visual effect. Sound is off by default. No promise of photosensitivity compliance.
