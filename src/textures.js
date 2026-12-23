import * as THREE from 'three';

/** Build a CanvasTexture with sRGB + repeat wrapping. */
function canvas(fn, size = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  fn(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Wood grain: wavy translucent streaks over a base tone. */
function grain(g, size, base, streak, lines = 90) {
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < lines; i++) {
    g.strokeStyle = streak;
    g.globalAlpha = 0.08 + Math.random() * 0.22;
    g.lineWidth = 0.6 + Math.random() * 2.2;
    g.beginPath();
    const y0 = Math.random() * size;
    const amp = 2 + Math.random() * 6;
    const per = 60 + Math.random() * 120;
    const ph = Math.random() * Math.PI * 2;
    for (let x = 0; x <= size; x += 8) {
      const y = y0 + Math.sin((x / per) * Math.PI * 2 + ph) * amp;
      if (x === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }
  g.globalAlpha = 1;
}

/** One wood tone as a texture. */
export function makeWoodTexture(dark) {
  return canvas((g, s) =>
    grain(g, s, dark ? '#5d3d22' : '#cfa76f', dark ? '#3a2412' : '#a8834f')
  );
}

/** 8x8 checkerboard built from wood squares (random grain offsets). */
export function makeCheckerTexture() {
  const light = makeWoodTexture(false).image;
  const dark = makeWoodTexture(true).image;
  return canvas((g, s) => {
    const cell = s / 8;
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const src = (r + f) % 2 ? dark : light;
        g.drawImage(src, Math.random() * 256, Math.random() * 256, cell, cell, f * cell, r * cell, cell, cell);
      }
    }
  }, 1024);
}

/** Marble: jagged translucent veins over a base tone. */
export function makeMarbleTexture(dark) {
  return canvas((g, s) => {
    g.fillStyle = dark ? '#241d15' : '#efe9dd';
    g.fillRect(0, 0, s, s);
    const veins = (color, width, alpha, n) => {
      g.strokeStyle = color;
      g.globalAlpha = alpha;
      g.lineWidth = width;
      for (let i = 0; i < n; i++) {
        g.beginPath();
        let x = Math.random() * s;
        let y = Math.random() * s;
        g.moveTo(x, y);
        const segs = 5 + ((Math.random() * 6) | 0);
        for (let k = 0; k < segs; k++) {
          x += (Math.random() - 0.5) * s * 0.5;
          y += (Math.random() - 0.5) * s * 0.5;
          g.lineTo(x, y);
        }
        g.stroke();
      }
    };
    veins(dark ? '#6a6257' : '#c9c2b4', 4, 0.25, 6);
    veins(dark ? '#8d8577' : '#a9a294', 2, 0.5, 10);
    veins(dark ? '#5a5348' : '#8f8a80', 0.8, 0.6, 14);
    g.globalAlpha = 1;
  });
}