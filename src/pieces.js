import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeMarbleTexture } from './textures.js';
import pawnUrl from '../pieces/pawn.glb?url';
import knightUrl from '../pieces/knight.glb?url';
import bishopUrl from '../pieces/bishop.glb?url';
import rookUrl from '../pieces/rook.glb?url';
import queenUrl from '../pieces/queen.glb?url';
import kingUrl from '../pieces/king.glb?url';

/** Piece type -> asset URL (Vite serves/hashes the glb from pieces/). */
const URLS = {
  pawn: pawnUrl,
  knight: knightUrl,
  bishop: bishopUrl,
  rook: rookUrl,
  queen: queenUrl,
  king: kingUrl,
};

/** Uniform scale so glb metres map to board units (57 mm square = 1 unit). */
export const PIECE_SCALE = 1000 / 57;

const TYPES = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];

const marbleW = makeMarbleTexture(false);
const marbleB = makeMarbleTexture(true);
marbleW.repeat.set(2, 1);
marbleB.repeat.set(2, 1);

const MATS = {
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
};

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
 * Load the six piece templates from the pieces/*.glb asset imports.
 * @returns {Promise<Record<string, THREE.Object3D>>}
 */
export function loadTemplates() {
  const loader = new GLTFLoader();
  return Promise.all(
    TYPES.map(
      (t) =>
        new Promise((resolve, reject) =>
          loader.load(
            URLS[t],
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
 * @returns {THREE.Group}
 */
export function spawnPiece(templates, type, color) {
  const obj = templates[type].clone(true);
  obj.traverse((o) => {
    if (o.isMesh) {
      o.material = MATS[color];
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  obj.scale.setScalar(PIECE_SCALE);
  // Knights face the opponent: model +X rotated to -Z (white) / +Z (black).
  if (type === 'knight') obj.rotation.y = color === 'w' ? Math.PI / 2 : -Math.PI / 2;
  return obj;
}