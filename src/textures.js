import * as THREE from 'three';

/** Build a CanvasTexture with sRGB + repeat wrapping. */
function canvas(fn, size = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  fn(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 16;
  return t;
}

/** Deterministic pseudo-random for stable-looking grain (not time-dependent). */
let seed = 7;
function rand() {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}

/** Wood grain: wavy translucent streaks over a base tone + fine speckle. */
function grain(g, size, base, streak, lines = 110) {
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < lines; i++) {
    g.strokeStyle = streak;
    g.globalAlpha = 0.06 + rand() * 0.2;
    g.lineWidth = 0.5 + rand() * 2.4;
    g.beginPath();
    const y0 = rand() * size;
    const amp = 2 + rand() * 7;
    const per = 50 + rand() * 130;
    const ph = rand() * Math.PI * 2;
    for (let x = 0; x <= size; x += 8) {
      const y = y0 + Math.sin((x / per) * Math.PI * 2 + ph) * amp;
      if (x === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }
  // Fine speckle noise
  for (let i = 0; i < 900; i++) {
    g.globalAlpha = 0.04 + rand() * 0.05;
    g.fillStyle = rand() > 0.5 ? '#000000' : '#ffffff';
    g.fillRect(rand() * size, rand() * size, 1 + rand() * 2, 1);
  }
  g.globalAlpha = 1;
}

/** One wood tone as a texture. */
export function makeWoodTexture(dark) {
  seed = dark ? 31 : 77;
  return canvas((g, s) =>
    grain(g, s, dark ? '#46291a' : '#c49a66', dark ? '#2e1a0e' : '#8a6538')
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
        g.drawImage(
          src,
          rand() * 300,
          rand() * 300,
          cell,
          cell,
          f * cell,
          r * cell,
          cell,
          cell
        );
      }
    }
    // Subtle center glow on each light square so the board reads "lit".
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        if ((r + f) % 2 === 0) continue;
        const grd = g.createRadialGradient(
          (f + 0.5) * cell,
          (r + 0.5) * cell,
          0,
          (f + 0.5) * cell,
          (r + 0.5) * cell,
          cell * 0.72
        );
        grd.addColorStop(0, 'rgba(255,240,214,0.10)');
        grd.addColorStop(1, 'rgba(255,240,214,0)');
        g.fillStyle = grd;
        g.fillRect(f * cell, r * cell, cell, cell);
      }
    }
  }, 1024);
}

/** Marble: jagged translucent veins over a base tone. */
export function makeMarbleTexture(dark) {
  seed = dark ? 913 : 517;
  return canvas((g, s) => {
    g.fillStyle = dark ? '#14100c' : '#f2ead9';
    g.fillRect(0, 0, s, s);
    // Soft broad cloudy patches
    for (let i = 0; i < 14; i++) {
      const x = rand() * s;
      const y = rand() * s;
      const r = s * (0.18 + rand() * 0.3);
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      const col = dark ? 'rgba(96,86,72,' : 'rgba(190,178,158,';
      grd.addColorStop(0, col + '0.16)');
      grd.addColorStop(1, col + '0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, s, s);
    }
    const veins = (color, width, alpha, n) => {
      g.strokeStyle = color;
      g.globalAlpha = alpha;
      g.lineWidth = width;
      for (let i = 0; i < n; i++) {
        g.beginPath();
        let x = rand() * s;
        let y = rand() * s;
        g.moveTo(x, y);
        const segs = 5 + ((rand() * 6) | 0);
        for (let k = 0; k < segs; k++) {
          x += (rand() - 0.5) * s * 0.55;
          y += (rand() - 0.5) * s * 0.55;
          g.lineTo(x, y);
        }
        g.stroke();
      }
    };
    veins(dark ? '#8a7d6a' : '#b5a992', 5, 0.22, 5);
    veins(dark ? '#a89a83' : '#8f8672', 2.4, 0.45, 11);
    veins(dark ? '#6b6051' : '#6e675c', 0.9, 0.6, 16);
    // Golden micro-veins for a luxe inlay feel
    veins(dark ? '#c9a227' : '#a8803c', 1.2, 0.5, 4);
    g.globalAlpha = 1;
  });
}

/** Warm vertical backdrop: near-black top, amber ember glow low-center. */
export function makeBackgroundTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const g = c.getContext('2d');
  const base = g.createLinearGradient(0, 0, 0, 1024);
  base.addColorStop(0, '#060403');
  base.addColorStop(0.45, '#0d0805');
  base.addColorStop(0.78, '#1c1109');
  base.addColorStop(1, '#2b1a0d');
  g.fillStyle = base;
  g.fillRect(0, 0, 1024, 1024);
  // Warm ember glow behind the board (lower center)
  const glow = g.createRadialGradient(512, 780, 40, 512, 780, 560);
  glow.addColorStop(0, 'rgba(214,148,74,0.34)');
  glow.addColorStop(0.45, 'rgba(160,100,48,0.16)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 1024, 1024);
  // Subtle top vignette
  const top = g.createLinearGradient(0, 0, 0, 420);
  top.addColorStop(0, 'rgba(0,0,0,0.55)');
  top.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = top;
  g.fillRect(0, 0, 1024, 420);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Radial floor: warm pool of light at center fading to black. */
export function makeFloorTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(512, 512, 30, 512, 512, 512);
  grd.addColorStop(0, '#3a2413');
  grd.addColorStop(0.35, '#241609');
  grd.addColorStop(0.72, '#100a05');
  grd.addColorStop(1, '#070402');
  g.fillStyle = grd;
  g.fillRect(0, 0, 1024, 1024);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Soft round particle sprite (for dust motes). */
export function makeSoftDotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  return t;
}
