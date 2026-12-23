# Chess 3D

A classic Staunton/Modern chess game in three.js with a luxurious "grand salon" look:
warm chandelier lighting, marble pieces, a gold-inlaid polished board, floating
dust motes, film grain and a cinematic vignette. All audio is synthesized live
with WebAudio — no assets. Pieces are watertight solids modeled with
[Sculta](https://github.com/wrong-nebula/sculta) and exported as `.glb`;
rules are handled by [chess.js](https://github.com/jhlywa/chess.js); the CPU
opponent is [Stockfish](https://github.com/official-stockfish/Stockfish).

[![Buy Me A Coffee](https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png)](https://www.buymeacoffee.com/m0rtadelo)

## Run

```sh
npm install
npm run dev        # http://localhost:5173
```

A prebuilt copy of `main` is published on GitHub Pages:
<https://m0rtadelo.github.io/chess/> (deployed by `.github/workflows/deploy.yml`).

Controls: drag to orbit, scroll to zoom, click a piece to see legal moves
(green dots; red rings = captures), click a dot to move. Knights face the
opponent; pawn promotion opens a piece selector (Esc or clicking outside
cancels). In 2-player mode the camera glides to the side to move after each
move (a drag cancels the glide); in vs-CPU mode it stays on your side.

## Piece styles

The menu offers a **Piece style** picker (Staunton / Modern) and a **Piece
colors** picker. Both sets are preloaded at boot, so the backdrop behind the
menu swaps live as you pick. The chosen style and palette are used for the
whole game, including promotion pieces.

- **Staunton** — classic marble pieces (rounded, lathe-turned profiles).
- **Modern** — faceted geometric pieces with glossy lacquer (ivory white vs
  near-black walnut). Flat-shaded 10-sided lathe profiles, angular knight
  silhouette, pyramidal bishop mitre with a rectangular slit, crenellated
  rook with straight-edged notches, octagonal queen crown, stepped king
  crown.

Piece colors (orthogonal to the style — any palette works with either geometry):

- **Classic** — ivory & onyx (the original marble / lacquer looks per style)
- **Gold & Obsidian** — brushed gold vs polished volcanic glass
- **Emerald & Pearl** — luminous pearl vs deep lacquered green
- **Sapphire & Amber** — warm amber honey vs deep lapis blue
- **Crimson & Ivory** — soft ivory vs deep wine-red lacquer

Piece heights: pawn ~48, rook ~47, knight ~53, bishop ~66, queen ~71, king ~84 mm
(Staunton: 49.5, 47.2, 53.2, 68.7, 77.5, 91.0 mm).

## Details

- **Menu** — an animated start panel (mode, side, difficulty, piece
  appearance) with soft hover sounds; the scene drifts slowly behind it
  until you play. The appearance picker is compact: small style pills plus
  two-tone swatch dots for the palette, with a caption naming the current
  pick.
- **Entrance** — pieces drop in with a staggered cascade, landing with a wooden clack.
- **Moves** — pieces slide with a small hop; castling slides both pieces.
- **Captures** — the captured piece sinks and shrinks away with an expanding
  gold shockwave ring and a heavier sound.
- **Check** — the checked king gets a pulsing red ring plus a warm red flood-light.
- **Game over** — a gold banner (Checkmate / Stalemate / Draw) with a New game button.
- **Sounds** — all synthesized: move clack, capture thud, castling double-clack,
  check chime, promotion arpeggio, game-over swell, menu blips, plus a low
  ambient drone. The Sound button (top left) mutes everything and persists;
  the Fullscreen button next to it toggles fullscreen, and Reset (top right)
  returns to the menu.
- **Atmosphere** — radial warm backdrop, fog, dust motes that drift through
  the air, vignette + animated film grain overlays.

## Modes

The start menu offers **2 Players** or **vs CPU**. Against the CPU you pick
your side (White / Black / Random — the camera flips for black) and the
difficulty:

- **Easy** — Stockfish at UCI Skill Level 2, 250 ms per move
- **Medium** — Skill Level 9, 600 ms per move
- **Hard** — Skill Level 18, 1.2 s per move

The engine is Stockfish 19 (lite single-thread WASM build from the
[stockfish.js](https://github.com/nmrugg/stockfish.js) package, vendored in
`public/`; GPL-3.0 — license text in `public/stockfish-LICENSE.txt`). A bridge
worker (`src/ai/worker.js`) drives it over UCI in its own thread so the UI
never freezes; the HUD shows "CPU thinking…" while it searches. Should the
engine ever fail to start, the CPU falls back to random legal moves.

## Layout

- `pieces/staunton/*.sculta` — Staunton Sculta sources (one per piece type)
- `pieces/staunton/*.glb` — Staunton exported meshes, loaded by Vite as `?url` assets (no copy step)
- `pieces/modern/*.sculta` — Modern Sculta sources (one per piece type)
- `pieces/modern/*.glb` — Modern exported meshes, loaded the same way
- `src/scene.js` — renderer, camera, lights, checkerboard
- `src/pieces.js` — style-aware glb template loading (`loadTemplates(style)`),
  color palettes, per-side material override, scaling
- `src/game.js` — chess.js state, raycast picking, move hints, animation
- `src/ai/` — CPU opponent: request client + Stockfish UCI bridge worker
- `public/stockfish-19-lite-single.*` — vendored Stockfish engine (GPL-3.0)
- `src/main.js` — bootstrap + render loop

## Scale convention

Sculta models in mm; `.glb` exports in metres. The board square is 57 mm
(tournament standard), so in three.js a square = 1 unit and pieces are scaled
by `1000 / 57` (see `PIECE_SCALE`).

Piece heights: pawn 49.5, rook 47.2, knight 53.2, bishop 68.7, queen 77.5,
king 91.0 mm.

## Regenerating pieces

```sh
sculta eval --strict --out pieces/staunton/pawn.glb --render pieces/staunton/pawn-preview.png pieces/staunton/pawn.sculta
sculta eval --strict --out pieces/modern/pawn.glb --render pieces/modern/pawn-preview.png pieces/modern/pawn.sculta
```

Vite picks the new glb up on reload (dev server), no copy needed.

Note: Sculta is Z-up; its glb export converts to glTF Y-up, which is why the
knight silhouette is rotated `rot(90,0,0)` inside the Sculta script.
## License

GPL-3.0-only. The game bundles the Stockfish engine (GPL-3.0) as part of a
combined work, so the whole project is distributed under the same license —
see `LICENSE` (full text) and `NOTICE.md` (third-party components: three.js
MIT, chess.js BSD-2-Clause, Stockfish/Stockfish.js GPL-3.0, fonts OFL-1.1).
