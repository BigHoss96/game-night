# Game Night

Free card and tile games that run entirely in the browser. No accounts, no server, no ads.

| Folder | What it is |
|---|---|
| `games/flip7/` | Flip 7: rules engine (`engine.js`), UI (`src.html`), simulation tests (`test.js`) |
| `games/tap4/` | Tap 4: rules engine, UI (`app.js`, `src.html`), simulation tests |
| `games/mahj/` | Mahj: American-style mahjong vs 3 bots (single file) |
| `games/tally/` | Tally: scorekeeper for real-life games (single file) |
| `games/doomlings/` | Doomlings: engine + UI sources (`src/`), card data (`data/all_cards.csv`), `build.js` → generated `index.html`, rules tests (`test.js`). Base game plus the Overlush expansion (a setup toggle). Edit `src/`, then run `node games/doomlings/build.js` |
| `games/paydirt/` | Paydirt: rules engine (`engine.js`), team charts (`teams.js`, built by `tools/make_charts.py` from nflverse play-by-play), UI (`src.html`), simulation tests (`test.js`) |
| `games/bananagrams/` | Bananagrams: rules engine + bots (`engine.js`), word lists (`words.js`, built by `tools/make_words.py` from the public-domain ENABLE list), UI (`src.html`), rules and bot self-play tests (`test.js`) |
| `games/qwixx/` | Qwixx: rules engine + bots (`engine.js`), UI (`src.html`, uses the shared dice tray and table kit), rules and bot self-play tests (`test.js`) |
| `games/azul/` | Azul (testing): rules engine + bots (`engine.js`), UI (`src.html`), rules and bot self-play tests (`test.js`) |
| `games/monopolydeal/` | Monopoly Deal (testing): rules engine + bots (`engine.js`), UI (`src.html`), rules, fairness and bot self-play tests (`test.js`) |
| `games/sagrada/` | Sagrada: rules engine + bots (`engine.js`, generated windows, 9 tools), UI (`src.html`), rules and bot self-play tests (`test.js`) |
| `games/cantstop/` | Can't Stop (testing): rules engine + bots (`engine.js`), UI (`src.html`), rules and bot self-play tests (`test.js`) |
| `games/clever/` | That's Pretty Clever (testing): rules engine + bots (`engine.js`), UI (`src.html`), rules and bot self-play tests (`test.js`) |
| `games/kingoftokyo/` | King of Tokyo (testing): rules engine + bots (`engine.js`), UI (`src.html`), rules and bot self-play tests (`test.js`) |
| `games/pinball/` | Pinball (testing): "Gridiron" football table — physics, table layout and rules (`engine.js`), canvas renderer with lights, dot-matrix display and synth sound (`src.html`), physics and rules tests plus bot play (`test.js`) |
| `games/rockdrift/` | Rock Drift (testing, arcade): original vector rock shooter — wraparound physics, splitting rocks, scavenger drones, waves (`engine.js`), glowing vector renderer, touch pad, sound, initials high scores (`src.html`), engine tests plus autopilot games (`test.js`) |
| `games/starswarm/` | Star Swarm (testing, arcade): original formation shooter — entry paths, swaying formation, dives, wingman pods, bonus stages (`engine.js`), neon renderer with drag controls (`src.html`), tests plus autopilot games (`test.js`) |
| `games/hedgehog/` | Hedge Hog (testing, arcade): original maze chase — grid movement with buffered turns, four foxes with their own hunting styles, acorns, treats, levels (`engine.js`), hedge-maze renderer with swipe controls (`src.html`), tests plus autopilot games (`test.js`) |
| `games/rollball/` `games/gopher/` `games/canslam/` | Midway games in the arcade (testing): alley roller, gopher bopping and can knockdown. Each awards tickets (`gn.tickets.v1`) shown in the arcade |
| `site/arcade3d.js` | Bundled three.js + cannon-es (built by `scripts/vendor/build-arcade3d.mjs`) for the 3D midway games |
| `site/shot-<id>.jpg` | Stills of the 3D midway games, shown on the arcade room cabinets (captured from the games in a headless browser) |
| `BRAND=cc npm run build` | Builds the Cardboard & Copper site (cardboardandcopper.com, on Cloudflare) instead of the Game Night beta. Not indexed by search engines until `LAUNCHED=1` is also set |
| `shared/arcadekit.js` | Shared by the newer arcade games: screen layout, synth sound, initials high scores, pause menu, tickets, swipe helper |
| `site/arcade.html` | The arcade room, reached through the doorway on the home page: cabinets with attract screens, the pinball table, a high-score board |
| `site/` | Home page, testing area (`testing.html`) and offline support (`sw.js`) |
| `icons/` | App icons for each game |
| `scripts/build-site.js` | Assembles everything into `_site/` |
| `worker/` | Bug-report relay (Cloudflare Worker) + tests + setup steps |
| `report.config.json` | Address of the bug-report relay |

## How publishing works
Every push to `main` runs the tests, builds `_site/`, and publishes it with GitHub Pages
(`.github/workflows/pages.yml`). Each game installs as its own app from the browser
("Add to Home Screen"), works offline, and saves games in that browser only.

One-time setup: repo **Settings → Pages → Source: GitHub Actions**.

## Bug reports
Every app has a **⚑ Report a bug** button. Reports become GitHub Issues labeled
`bug-report` and `game:<id>`, with the device, recent on-screen events, errors, and
(if the player allows) their saved game attached so the bug can be replayed.
Players can see what's already reported on **Known issues** (`site/issues.html`), and the
report sheet lists this game's open reports (and flags a lookalike as they type) so duplicates
don't get filed. Both read open `bug-report` issues straight from GitHub's public API
(`site/known-issues.js`). Labels shown to players: `fix-planned`, `fix-in-review`, `needs-info`.

## Update notice and "what's fixed"
Every build writes `version.json` (build time + recent entries from `changelog.json`).
`site/update.js` checks it when an app opens, when you return to it, and when you start a
new game. If you're on an old cached copy it shows a splash listing what's been fixed and a
**Refresh now** button; after updating it shows "Fixed since your last visit" once.
**When you fix a player-visible bug, add an entry to `changelog.json`:**
`{ "date": "<ISO UTC now>", "game": "tap4", "issue": 19, "text": "One short, player-friendly sentence." }`
(`npm test` checks the file.)

The relay lives in `worker/`; setup steps are in `worker/SETUP.md`. The buttons
stay hidden until `report.config.json` has the relay's address.

## Local preview
```
npm test && npm run build
python3 -m http.server -d _site 8000
```

## Adding a game
Put it in `games/<id>/` (optionally with a `desktop.css`), add an entry to `GAMES` in `scripts/build-site.js`, add
`icons/<id>-{180,192,512}.png`, and add a card to `site/index.html`.

## Achievements
`site/achievements.js` (loaded into every app next to `report.js`) holds the achievement list and the
🏆 sheet. Each game calls `GNAch.record({ players, winners, facts })` when a game ends (Mahj: each hand)
and `GNAch.moment(id, player, players)` for in-game moments. Only one human vs bots earns achievements;
pass-and-play games are just logged (`gn.stats.v1`) for future scoreboards. A 🏆 button is added next to
every "Report a bug" button automatically; the home page shows the Trophy shelf. `npm test` checks every
game records its results and that every achievement id used in a game exists.
**Adding a game:** add it to `GAMES` in `site/achievements.js` and call `GNAch.record` at game end.

## Desktop vs. phone layout
`shared/layout.js` is inlined into every game at build time. On a computer (mouse or trackpad, and
a window at least 900×560) it adds `gn-desktop` to `<html>`; phones and tablets get `gn-mobile`.
Each game's desktop styles live in `games/<id>/desktop.css`. Flip 7, Tap 4 and Mahj lay their table
out on a virtual landscape screen (`fit` in `GAMES`) and scale it up to fill the window.
To test either layout on any device, add `?layout=desktop` or `?layout=mobile` to the URL; the choice is
remembered until you use `?layout=auto`.

Phone styles: `shared/mobile.css` is inlined into every game (after the game's own styles), then
`games/<id>/mobile.css` if the game has one. Keep every rule scoped to `html.gn-mobile`. Goals: the
setup screen fits one phone screen (iPhone SE, 375×547, is the smallest we check), nothing you need to
read is under ~11px, and the in-game table fits without scrolling. Hand-built setup panels get the
`gn-setup` class (label beside its control); option lists fold into a `<details class="gn-more">`.

## Testing area
Games still in development go on `testing.html` (linked from the home page footer)
instead of the main grid. Mark the `GAMES` entry `testing: true` — that adds a
`noindex` tag so search engines skip it — and put its card in `site/testing.html`.
To graduate a game, drop the flag and move its card to `site/index.html`.

Doomlings is built in its own project; copy the regenerated `doomlings_phone.html`
over `games/doomlings/index.html` to update it (keep the menu hooks near
"Game Night site hooks").

Fan-made versions for friends and family; not affiliated with the original publishers.
