import * as THREE from 'three';
import type { LevelTheme } from '@couple-kitchen/shared';

export interface Theme3DPalette {
  sky: number;
  ambient: number;
  floorA: string;
  floorB: string;
  counterTop: number;
  counterBody: number;
  trim: number;
  accent: number;
  surround: number;
}

export const THEME_PALETTES: Record<LevelTheme, Theme3DPalette> = {
  burger: {
    sky: 0x3b231e,
    ambient: 0xfff1dc,
    floorA: '#f9e3c6',
    floorB: '#ecd0aa',
    counterTop: 0xf4d7b0,
    counterBody: 0xc27c48,
    trim: 0x8d4f25,
    accent: 0xff6b6b,
    surround: 0x6b3e2e,
  },
  river: {
    sky: 0x1e3c4c,
    ambient: 0xf2fbff,
    floorA: '#f5ecd7',
    floorB: '#e6d8b9',
    counterTop: 0xebd1a7,
    counterBody: 0xa67346,
    trim: 0x6d4727,
    accent: 0x38d9a9,
    surround: 0x4f772d,
  },
  sushi: {
    sky: 0x202c39,
    ambient: 0xfff4e6,
    floorA: '#f2e8cf',
    floorB: '#e4d5b7',
    counterTop: 0xe6d5b8,
    counterBody: 0x9c7a54,
    trim: 0x5c4033,
    accent: 0xff7b54,
    surround: 0x3d2c2e,
  },
  hotpot: {
    sky: 0x381715,
    ambient: 0xffe6d4,
    floorA: '#f8dfc9',
    floorB: '#ecc5a8',
    counterTop: 0xe9b896,
    counterBody: 0x9e3f35,
    trim: 0x641e16,
    accent: 0xffb703,
    surround: 0x541e1b,
  },
  nightmarket: {
    sky: 0x16192b,
    ambient: 0xffecd1,
    floorA: '#eedbc5',
    floorB: '#dfc6a8',
    counterTop: 0xe5be92,
    counterBody: 0x7f4f24,
    trim: 0x4a2c11,
    accent: 0xffd166,
    surround: 0x25283d,
  },
};

const matCache = new Map<string, THREE.MeshStandardMaterial>();

export function clayMat(
  color: number | string,
  opts: { roughness?: number; metalness?: number; emissive?: number; emissiveIntensity?: number; transparent?: boolean; opacity?: number } = {}
): THREE.MeshStandardMaterial {
  const key = `${color}_${opts.roughness ?? 0.62}_${opts.metalness ?? 0.05}_${opts.emissive ?? 0}_${opts.emissiveIntensity ?? 0}_${opts.opacity ?? 1}`;
  const cached = matCache.get(key);
  if (cached) return cached;
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.62,
    metalness: opts.metalness ?? 0.05,
    emissive: opts.emissive !== undefined ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
  });
  matCache.set(key, m);
  return m;
}

export function createFloorTexture(colorA: string, colorB: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const half = 128;

  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 2; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? colorA : colorB;
      ctx.fillRect(x * half, y * half, half, half);
      // Subtle wood/tile grain & grout border
      ctx.strokeStyle = 'rgba(110, 72, 42, 0.14)';
      ctx.lineWidth = 4;
      ctx.strokeRect(x * half + 2, y * half + 2, half - 4, half - 4);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(x * half + 8, y * half + 8, half - 16, 12);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createConveyorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#33364d';
  ctx.fillRect(0, 0, 128, 128);

  // Rubber tread ridges
  ctx.fillStyle = '#25273a';
  for (let y = 0; y < 128; y += 32) {
    ctx.fillRect(0, y, 128, 8);
  }

  // Bright Overcooked yellow chevrons pointing +X (right)
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const cx of [36, 100]) {
    ctx.beginPath();
    ctx.moveTo(cx - 18, 34);
    ctx.lineTo(cx + 12, 64);
    ctx.lineTo(cx - 18, 94);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createServingStripeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#f59f00';
  for (let i = -128; i < 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 16, 0);
    ctx.lineTo(i - 48, 128);
    ctx.lineTo(i - 64, 128);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createWaterTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#2ab7ca');
  grad.addColorStop(0.5, '#48cae4');
  grad.addColorStop(1, '#22a6b3');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  for (let y = 24; y < 256; y += 48) {
    for (let x = 16; x < 256; x += 84) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 22, y - 10, x + 44, y);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createTextBadgeTexture(text: string, bg = '#ffffff', border = '#ff6b6b', fg = '#3b2f2f'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 96);

  ctx.beginPath();
  ctx.roundRect(10, 12, 236, 62, 30);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = border;
  ctx.stroke();

  // Speech bubble tail
  ctx.beginPath();
  ctx.moveTo(114, 72);
  ctx.lineTo(128, 90);
  ctx.lineTo(142, 72);
  ctx.closePath();
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.fillStyle = fg;
  ctx.font = 'bold 30px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 44);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
