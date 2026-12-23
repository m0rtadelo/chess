import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeMarbleTexture } from './textures.js';

// Staunton marble set (classic).
import stauntonPawnUrl from '../pieces/staunton/pawn.glb?url';
import stauntonKnightUrl from '../pieces/staunton/knight.glb?url';
import stauntonBishopUrl from '../pieces/staunton/bishop.glb?url';
import stauntonRookUrl from '../pieces/staunton/rook.glb?url';
import stauntonQueenUrl from '../pieces/staunton/queen.glb?url';
import stauntonKingUrl from '../pieces/staunton/king.glb?url';
// Modern geometric set (faceted lacquer).
import modernPawnUrl from '../pieces/modern/pawn.glb?url';
import modernKnightUrl from '../pieces/modern/knight.glb?url';
import modernBishopUrl from '../pieces/modern/bishop.glb?url';
import modernRookUrl from '../pieces/modern/rook.glb?url';
import modernQueenUrl from '../pieces/modern/queen.glb?url';
import modernKingUrl from '../pieces/modern/king.glb?url';

/** Style id -> piece type -> asset URL (Vite serves/hashes the glb from pieces/). */
const URLS = {
  staunton: {
    pawn: stauntonPawnUrl,
    knight: stauntonKnightUrl,
    bishop: stauntonBishopUrl,
    rook: stauntonRookUrl,
    queen: stauntonQueenUrl,
    king: stauntonKingUrl,
  },
  modern: {
    pawn: modernPawnUrl,
    knight: modernKnightUrl,
    bishop: modernBishopUrl,
    rook: modernRookUrl,
    queen: modernQueenUrl,
    king: modernKingUrl,
  },
};

/** All selectable piece styles (geometry). */
export const STYLE_IDS = Object.keys(URLS);

/** Uniform scale so glb metres map to board units (57 mm square = 1 unit). */
export const PIECE_SCALE = 1000 / 57;

const TYPES = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];

const marbleW = makeMarbleTexture(false);
const marbleB = makeMarbleTexture(true);
marbleW.repeat.set(2, 1);
marbleB.repeat.set(2, 1);

// --- Palettes: color schemes orthogonal to the geometry style. ---

// The classic scheme keeps the original per-style looks (marble / lacquer).
const CLASSIC_MATS = {
  staunton: {
    w: new THREE.MeshPhysicalMaterial({
      map: marbleW,
      roughness: 0.24,
      metalness: 0.02,
      clearcoat: 0.85,
      clearcoatRoughness: 0.28,
      sheen: 0.25,
      sheenColor: 0xfff3dd,
      envMapIntensity: 0.75,
    }),
    b: new THREE.MeshPhysicalMaterial({
      map: marbleB,
      roughness: 0.42,
      metalness: 0.05,
      clearcoat: 0.4,
      clearcoatRoughness: 0.4,
      sheen: 0.2,
      sheenColor: 0xbca172,
      envMapIntensity: 0.5,
    }),
  },
  modern: {
    // Glossy lacquer: warm ivory vs near-black walnut.
    w: new THREE.MeshPhysicalMaterial({
      color: 0xe9dfcb,
      roughness: 0.22,
      metalness: 0.0,
      clearcoat: 0.9,
      clearcoatRoughness: 0.2,
      envMapIntensity: 0.9,
    }),
    b: new THREE.MeshPhysicalMaterial({
      color: 0x26201a,
      roughness: 0.3,
      metalness: 0.08,
      clearcoat: 0.55,
      clearcoatRoughness: 0.28,
      sheen: 0.18,
      sheenColor: 0x8a7a5a,
      envMapIntensity: 0.65,
    }),
  },
};

// Non-classic schemes share one pair of materials across both styles:
// the geometry differs, the color story stays the same.
const OTHER_MATS = {
  // Gold & Obsidian: brushed gold vs polished volcanic glass.
  gold: {
    w: new THREE.MeshPhysicalMaterial({
      color: 0xd9a94f,
      metalness: 0.85,
      roughness: 0.32,
      clearcoat: 0.3,
      clearcoatRoughness: 0.4,
      envMapIntensity: 1.0,
    }),
    b: new THREE.MeshPhysicalMaterial({
      color: 0x151009,
      metalness: 0.1,
      roughness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 0.9,
    }),
  },
  // Emerald & Pearl: luminous pearl vs deep lacquered green.
  emerald: {
    w: new THREE.MeshPhysicalMaterial({
      color: 0xf3eee1,
      roughness: 0.18,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
      sheen: 0.6,
      sheenColor: 0xfff6e0,
      envMapIntensity: 0.95,
    }),
    b: new THREE.MeshPhysicalMaterial({
      color: 0x0e5c3e,
      roughness: 0.22,
      metalness: 0.05,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
      envMapIntensity: 0.8,
    }),
  },
  // Sapphire & Amber: warm amber honey vs deep lapis blue.
  sapphire: {
    w: new THREE.MeshPhysicalMaterial({
      color: 0xe0a444,
      roughness: 0.28,
      metalness: 0.05,
      clearcoat: 0.7,
      clearcoatRoughness: 0.18,
      envMapIntensity: 0.85,
    }),
    b: new THREE.MeshPhysicalMaterial({
      color: 0x24418c,
      roughness: 0.24,
      metalness: 0.08,
      clearcoat: 0.8,
      clearcoatRoughness: 0.16,
      envMapIntensity: 0.85,
    }),
  },
  // Crimson & Ivory: soft ivory vs deep wine-red lacquer.
  crimson: {
    w: new THREE.MeshPhysicalMaterial({
      color: 0xefe6d0,
      roughness: 0.3,
      metalness: 0.0,
      clearcoat: 0.55,
      clearcoatRoughness: 0.25,
      sheen: 0.3,
      sheenColor: 0xfff3dd,
      envMapIntensity: 0.75,
    }),
    b: new THREE.MeshPhysicalMaterial({
      color: 0x8e1f2f,
      roughness: 0.24,
      metalness: 0.05,
      clearcoat: 0.85,
      clearcoatRoughness: 0.15,
      envMapIntensity: 0.8,
    }),
  },
};

/** All selectable color schemes. */
export const PALETTE_IDS = ['classic', ...Object.keys(OTHER_MATS)];

/** Resolve the material pair for a style + palette + side. */
function materialsFor(style, palette) {
  if (palette === 'classic' || !palette) return CLASSIC_MATS[style] ?? CLASSIC_MATS.staunton;
  return OTHER_MATS[palette];
}

/** Sculta glbs ship without UVs: build cylindrical UVs (u around Y, v up Y). */
function ensureUVs(root) {
  root.traverse((o) => {
    if (!o.isMesh || o.geometry.attributes.uv) return;
    const pos = o.geometry.attributes.position;
    o.geometry.computeBoundingBox();
    const bb = o.geometry.boundingBox;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = Math.atan2(pos.getX(i), pos.getZ(i)) / (2 * Math.PI) + 0.5;
      uv[i * 2 + 1] = (pos.getY(i) - bb.min.y) / (bb.max.y - bb.min.y);
    }
    o.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  });
}

/**
 * Load the six piece templates for one style ('staunton' | 'modern').
 * @param {string} [style='staunton']
 * @returns {Promise<Record<string, THREE.Object3D>>}
 */
export function loadTemplates(style = 'staunton') {
  const urls = URLS[style] ?? URLS.staunton;
  const loader = new GLTFLoader();
  return Promise.all(
    TYPES.map(
      (t) =>
        new Promise((resolve, reject) =>
          loader.load(
            urls[t],
            (gltf) => {
              ensureUVs(gltf.scene);
              resolve([t, gltf.scene]);
            },
            undefined,
            reject
          )
        )
    )
  ).then(Object.fromEntries);
}

/**
 * Clone a template into a board piece with side material applied.
 * @param {Record<string, THREE.Object3D>} templates
 * @param {string} type piece type
 * @param {'w'|'b'} color side
 * @param {string} [style='staunton'] geometry style ('staunton' | 'modern')
 * @param {string} [palette='classic'] color scheme id
 * @returns {THREE.Group}
 */
export function spawnPiece(templates, type, color, style = 'staunton', palette = 'classic') {
  const mats = materialsFor(style, palette);
  const obj = templates[type].clone(true);
  obj.traverse((o) => {
    if (o.isMesh) {
      o.material = mats[color];
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  obj.scale.setScalar(PIECE_SCALE);
  // Knights face the opponent: model +X rotated to -Z (white) / +Z (black).
  if (type === 'knight') obj.rotation.y = color === 'w' ? Math.PI / 2 : -Math.PI / 2;
  return obj;
}
