# Bro Ball

A from-scratch, NBA Jam style 2-on-2 arcade basketball game that runs in the browser.
Up to 4 players on one screen (keyboard or controllers), CPU players in every empty slot.
No art files for the players: bodies, faces, hair and kits are drawn in code, so it's easy to put your own crew in.

It ships with one friend group's roster, teams and court logo. Fork it and make it yours: see [Make it yours](#make-it-yours).

![Tip-off between two teams](renders/tip-off.png)

## Screenshots

<img src="renders/home.png" alt="Home menu" width="32%"> <img src="renders/player-select.png" alt="Player select with four join cards" width="32%"> <img src="renders/edit-player-ratings.png" alt="Edit player screen on the ratings tab" width="32%">

<img src="renders/team-shot-1-rick-naptime-vs-felsy-fluff.png" alt="2v2 matchup: Ricky Rick and Naptime vs Felsy and Fluff" width="49%"> <img src="renders/team-shot-2-hoss-gob-vs-tank-rocky.png" alt="2v2 matchup: Hoss and Gob vs Tank and Rocky" width="49%">

Every dunk has its own animation. The Windmill and the Sky Glide:

<img src="renders/windmill-1.png" alt="Windmill dunk" width="49%"> <img src="renders/sky-glide-1.png" alt="Sky Glide dunk" width="49%">

## Play

```
npm install
npm run dev        # http://localhost:5173
npm run build      # dist/index.html (one self-contained file) plus dist/sounds/
npm test           # headless CPU games and scripted checks
```

### Controls

| Action | Keys (P1) | Keys (P2) | Controller |
| --- | --- | --- | --- |
| Move | W A S D | Arrow keys | Left stick or D-pad |
| Turbo (hold) | Space | Right Shift | RT / RB |
| Pass / steal | K | . | X / Square |
| Shove | Turbo + K | Turbo + . | Turbo + X |
| Shoot / jump / block | L (hold, release in the green at the top of the shot meter) | / | A / Cross |
| Pause | Esc or P | | Start |
| Show / hide the key help bar (this screen's keys + your controls) | = | | |
| Mute / unmute | M on the menus, or click the speaker (top right, off during play) | | |

After every made basket play resets: the team that was scored on is walked into place, one player under the basket
(a person if the team has one) and the other at the free throw line, while the defenders wait halfway between half court
and the 3-point arc, one high and one low. The clock stops until the inbounder presses pass (it goes in on its own after 5 s).

With the ball near the rim, L dunks (Turbo extends your dunk range). When your CPU teammate has the ball,
K asks for the pass and L tells them to shoot. Hold L while a pass arrives near the rim for an alley-oop.

**Dev mode:** press D in the lobby to practice alone with no clock. R resets the ball, F toggles fire, [ shows the rating and CPU sliders, ] shows the shot math under the court.

**Lobby:** press L, `/` or A on a controller to join. Up/down picks an archetype, A (or stick left/right) picks a team,
pass leaves. M toggles sound. Space, Enter or Start tips off.
Quarter length, CPU difficulty, 4-pointers and the rest are in Settings.

## Make it yours

Everything below is plain TypeScript. Run `npm run dev` and the page reloads as you save.

### Players

- **The 8 players** are in `src/client/roster/seeds.ts`: id, name, archetype, height (1-3), build, skin and hair colors, hair style and
  the eight 1-5 ratings (SPD PAS STL DNK BLK 3PT REB POW). Rename them, recolor them, swap them out. The select screen shows 8.
- **Faces** (drawn hair style, beard, eye color, face width) are in `src/client/roster/faces.ts`, keyed by player id.
  An entry there overrides that player's skin, hair, height and build from `seeds.ts`. Delete an entry to fall back to the seed.
- **Select-screen headshots** are `src/client/roster/renders/<id>.jpg`, wired up in `src/client/roster/portraits.ts`.
  Drop in a square-ish JPG per player and add an import line; a player with no headshot shows their in-game sprite's head and shoulders.
- **In game:** Edit Player on the main menu changes name, looks, gear, ratings and special dunk. Edits save in the browser
  (localStorage), so each person's changes stay on their machine.
- **Shipped edits:** to bake edits into the build for everyone, put them in `defaults` for the league in `src/client/league.ts`.
- **Rocky** is the dog, and he always sits last on the select screen (`src/client/roster/index.ts`). Keep him, or give the slot to someone else.
- Optional: `npm run roster -- <dir>` imports players from a folder of `<id>/player.json` files (see `scripts/sync-roster.mjs`).

### Leagues

`src/client/league.ts` lists leagues: a name, a PIN, which players it uses and its starting edits. By default `AUTO_LOGIN`
in `src/client/main.ts` signs straight into the first one. To run several groups from one build, add leagues with PINs
and set `AUTO_LOGIN = false` to get the league picker. PINs are a light gate for friends, not security: they're in the page source.

### Teams, court and crowd

- **Team names and kit colors:** `TEAMS` at the top of `src/client/render.ts` (two teams: main, shorts, trim, dark and the scorebug text color).
- **Center-court logo:** replace `src/client/assets/unc-logo.png` (a transparent PNG works best) and update the import in `render.ts`.
  `MARK_HALF_X` sets how wide it draws. The bundled logo is a university trademark used for fun; swap it for your own if you publish your fork.
- **Crowd signs:** `SIGN_TEXTS` in `src/client/render.ts`. Short and all caps reads best.
- **Call-outs** ("SLAMMA JAMMA!", "FROM DOWNTOWN!", ...): `onEvent()` in `src/client/main.ts`.
- **Title wordmark:** the "BRO BALL" letters in `src/client/logo.ts`, plus the title text in `main.ts` and the page title in `index.html`.

### Sounds and music

Put mp3s in `public/sounds/`. A file named after an effect replaces its built-in synth sound, and a missing file just
falls back to the synth (missing music is silent). `public/sounds/README.txt` lists the names. Per-sound volume is the `GAINS` table in `src/client/audio.ts`.

### Gameplay

Balance numbers live in `src/sim/tuning.ts` and the ratings in `src/sim/archetypes.ts`. Run `npm test` after changes;
it plays CPU-only games headlessly and checks dunks, shots and passes still behave.

### Hosting

`npm run build` writes `dist/index.html` and `dist/sounds/`. Upload both, keeping the folder layout, to any static host
(GitHub Pages, Netlify, an Apache folder). Opening `dist/index.html` straight from disk works too, without the mp3s.

## Layout

- `src/sim/` is the game rules: pure TypeScript with no browser code, deterministic, fixed 60 Hz tick.
  The same code can run on a room server later for online play.
  - `tuning.ts`: every balance number. `archetypes.ts`: the seven ratings (SPD PAS STL DNK BLK 3PT CLU), what each means, and the default rating sets. The CPU in `ai.ts` plays from ratings, not archetype.
  - `sim.ts`: movement, shooting, dunks, blocks, steals, shoves, fire, clocks.
  - `ai.ts`: CPU players. They only produce button presses, like a person would.
- `src/client/`: drawing (`render.ts`), keyboard and controllers (`input.ts`), sound (`audio.ts`), lobby and loop (`main.ts`).
- `npm test` plays a batch of CPU-only games headlessly and runs scripted checks on dunks, shots and passes.

## How a jump shot's chance is worked out

`shotBreakdown()` in `src/sim/sim.ts`, numbers in `src/sim/tuning.ts`. Dev mode shows every factor live.

```
chance = (base × rating × deep × defense × moving × meter + fire) × clutch, kept between 3% and 96%
```

| Factor | What sets it |
| --- | --- |
| base | Distance: layup under 6 ft 70%, mid-range 58% falling to 44% at 23 ft, three 36% |
| rating | DNK for layups (x0.88 to x1.15), 3PT for everything else (mid x0.75 to x1.2, three x0.58 to x1.25) |
| deep | Past 30 ft, minus 7% per foot |
| defense | Closest defender within 5 ft: x0.5 when touching, x1.0 at 5 ft; x0.8 more if they are in the air |
| moving | Floor speed when you jump: standing x1.0, full run (15 ft/s) x0.76, turbo sprint bottoms out at x0.6 |
| meter | Green release x1.25; outside green drops 2.2% per 1% of meter you miss by, down to x0.55 |
| fire | +30 points while on fire |
| clutch | Last 15 s of a 4th quarter within 6 points: CLU 10 x1.18, CLU 2 x0.9 |

Green zone size: 6% of the meter + 1.2% per 3PT point + up to 9% for close shots (fades out by 24 ft) + 5% on fire.
Dunks are separate: 94% unless blocked.

## License

MIT, see [LICENSE](LICENSE). The bundled center-court logo is a university trademark and is not covered by the license; replace it with your own if you publish a fork.
