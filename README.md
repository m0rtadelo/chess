# Chess 3D

A classic Staunton chess game in three.js with a luxurious "grand salon" look:
warm chandelier lighting, marble pieces, a gold-inlaid polished board, floating
dust motes, film grain and a cinematic vignette. All audio is synthesized live
with WebAudio — no assets. Pieces are watertight solids modeled with
[Sculta](https://github.com/wrong-nebula/sculta) and exported as `.glb`;
rules are handled by [chess.js](https://github.com/jhlywa/chess.js).

## Run

```sh
npm install
npm run dev        # http://localhost:5173
```

Controls: drag to orbit, scroll to zoom, click a piece to see legal moves
(green dots; red rings = captures), click a dot to move. Knights face the
opponent; pawn promotion opens a piece selector (Esc or clicking outside
cancels). In 2-player mode the camera glides to the side to move after each
move (a drag cancels the glide); in vs-CPU mode it stays on your side.

## Details

- **Menu** — an animated start panel (mode, side, difficulty) with soft
  hover sounds; the scene drifts slowly behind it until you play.
- **Entrance** — pieces drop in with a staggered cascade, landing with a wooden clack.
- **Moves** — pieces slide with a small hop; castling slides both pieces.
- **Captures** — the captured piece sinks and shrinks away with an expanding
  gold shockwave ring and a heavier sound.
- **Check** — the checked king gets a pulsing red ring plus a warm red flood-light.
- **Game over** — a gold banner (Checkmate / Stalemate / Draw) with a New game button.
- **Sounds** — all synthesized: move clack, capture thud, castling double-clack,
  check chime, promotion arpeggio, game-over swell, menu blips, plus a low
  ambient drone. The Sound button (top right) mutes everything and persists.
- **Atmosphere** — radial warm backdrop, fog, dust motes that drift through
  the air, vignette + animated film grain overlays.

## Modes

The start menu offers **2 Players** or **vs CPU**. Against the CPU you pick
your side (White / Black / Random — the camera flips for black) and the
difficulty:

- **Easy** — random legal move
- **Medium** — negamax depth 2 + capture quiescence
- **Hard** — iterative deepening 2→3 with a 2.5 s time budget

The search runs in a Web Worker (`src/ai/`) so the UI never freezes; the HUD
shows "CPU thinking…" while it searches. Material + piece-square tables with
MVV-LVA move ordering and alpha-beta pruning (`src/ai/search.js`).

## Layout

- `pieces/*.sculta` — parametric Sculta sources (one per piece type)
- `pieces/*.glb` — exported meshes, loaded by Vite as `?url` assets (no copy step)
- `src/scene.js` — renderer, camera, lights, checkerboard
- `src/pieces.js` — glb template loading, per-side material override, scaling
- `src/game.js` — chess.js state, raycast picking, move hints, animation
- `src/main.js` — bootstrap + render loop

## Scale convention

Sculta models in mm; `.glb` exports in metres. The board square is 57 mm
(tournament standard), so in three.js a square = 1 unit and pieces are scaled
by `1000 / 57` (see `PIECE_SCALE`).

Piece heights: pawn 49.5, rook 47.2, knight 53.2, bishop 68.7, queen 77.5,
king 91.0 mm.

## Regenerating pieces

```sh
sculta eval --strict --out pieces/pawn.glb --render pieces/pawn-preview.png pieces/pawn.sculta
```

Vite picks the new glb up on reload (dev server), no copy needed.

Note: Sculta is Z-up; its glb export converts to glTF Y-up, which is why the
knight silhouette is rotated `rot(90,0,0)` inside the Sculta script.