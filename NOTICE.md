# License & third-party components

This project is distributed under the **GNU General Public License, version 3**
(see `LICENSE`). It ships the Stockfish engine as part of a combined work, and
Stockfish is GPL-3.0, so the whole project carries the same license.

Copyright (c) 2026 m0rtadelo

## Bundled engine

- **Stockfish 19** — the CPU engine. Copyright (c) T. Romstad, M. Costalba,
  J. Kiiski, G. Linscott and other contributors. GPL-3.0.
  Upstream source: <https://github.com/official-stockfish/Stockfish>
- **Stockfish.js 19 wrapper** — Copyright (c) 2026, Chess.com, LLC. GPLv3.
  Wrapper source: <https://github.com/nmrugg/stockfish.js>

The vendored build (`public/stockfish-19-lite-single.js` + `.wasm`) is an
unmodified lite single-thread WASM build taken from the `stockfish.js`
package; the license text ships next to it in `public/stockfish-LICENSE.txt`.
As the corresponding source for the bundled engine, the two repositories
above are authoritative.

## Other dependencies

| Component | License | Role |
|---|---|---|
| [three.js](https://threejs.org) | MIT | 3D rendering |
| [chess.js](https://github.com/jhlywa/chess.js) | BSD-2-Clause | rules / move validation |
| [Vite](https://vite.dev) | MIT | dev server & bundler (build-time only) |
| Playfair Display / Inter fonts | SIL Open Font License 1.1 | loaded from Google Fonts CDN, not vendored |

All of these are permissive and compatible with redistribution under GPL-3.0
as part of the combined work.
