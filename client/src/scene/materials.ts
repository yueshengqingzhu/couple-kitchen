import * as THREE from 'three';
import type { LevelTheme } from '@couple-kitchen/shared';

export interface Theme3DPalette {
  sky: number;
  ambient: number;
  floorA: string;
  floorB: string;
  counterTopA: string;
  counterTopB: string;
  cabinetBase: string;
  cabinetDark: string;
  trim: number;
  accent: number;
  surroundA: string;
  surroundB: string;
}

export const THEME_PALETTES: Record<LevelTheme, Theme3DPalette> = {
  burger: {
    sky: 0x2b1b17,
    ambient: 0xfff2df,
    floorA: '#f7e5ce',
    floorB: '#ebd0b0',
    counterTopA: '#faf0e1',
    counterTopB: '#efe0ca',
    cabinetBase: '#c67d47',
    cabinetDark: '#965629',
    trim: 0x7a411d,
    accent: 0xff6b6b,
    surroundA: '#7a4b32',
    surroundB: '#6b3f28',
  },
  river: {
    sky: 0x1b3746,
    ambient: 0xf4fcff,
    floorA: '#f5ebd6',
    floorB: '#e6d6b5',
    counterTopA: '#f6ead3',
    counterTopB: '#e7d4b3',
    cabinetBase: '#b07a4a',
    cabinetDark: '#82542d',
    trim: 0x623d1e,
    accent: 0x2ec4b6,
    surroundA: '#5f8d4e',
    surroundB: '#537e43',
  },
  sushi: {
    sky: 0x1c2530,
    ambient: 0xfff5e8,
    floorA: '#f1e7cd',
    floorB: '#e2d2b0',
    counterTopA: '#efe2c7',
    counterTopB: '#dfcea9',
    cabinetBase: '#9e7850',
    cabinetDark: '#6e5032',
    trim: 0x523926,
    accent: 0xff7b54,
    surroundA: '#593e30',
    surroundB: '#4c3427',
  },
  hotpot: {
    sky: 0x2e1312,
    ambient: 0xffe9d9,
    floorA: '#f7dec8',
    floorB: '#e8c2a5',
    counterTopA: '#f5dbc4',
    counterTopB: '#e6c1a3',
    cabinetBase: '#a83c32',
    cabinetDark: '#75231c',
    trim: 0x591813,
    accent: 0xffbe0b,
    surroundA: '#5e221e',
    surroundB: '#4f1b17',
  },
  nightmarket: {
    sky: 0x141728,
    ambient: 0xffedd5,
    floorA: '#eddac3',
    floorB: '#ddc2a3',
    counterTopA: '#f2dec5',
    counterTopB: '#e1c6a6',
    cabinetBase: '#8a522a',
    cabinetDark: '#5e3418',
    trim: 0x45240f,
    accent: 0xffd166,
    surroundA: '#323652',
    surroundB: '#292d45',
  },
};

const matCache = new Map<string, THREE.MeshStandardMaterial>();

export function clayMat(
  color: number | string,
  opts: {
    roughness?: number;
    metalness?: number;
    emissive?: number;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
  } = {}
): THREE.MeshStandardMaterial {
  const key = `clay:${color}_${opts.roughness ?? 0.56}_${opts.metalness ?? 0.06}_${opts.emissive ?? 0}_${opts.emissiveIntensity ?? 0}_${opts.opacity ?? 1}`;
  const cached = matCache.get(key);
  if (cached) return cached;
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.56,
    metalness: opts.metalness ?? 0.06,
    emissive: opts.emissive !== undefined ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    envMapIntensity: 0.75,
  });
  matCache.set(key, m);
  return m;
}

export function glossyMat(color: number | string, roughness = 0.2): THREE.MeshStandardMaterial {
  const key = `gloss:${color}_${roughness}`;
  const cached = matCache.get(key);
  if (cached) return cached;
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness: 0.08,
    envMapIntensity: 1.25,
  });
  matCache.set(key, m);
  return m;
}

export function metalMat(color: number | string, roughness = 0.24, metalness = 0.85): THREE.MeshStandardMaterial {
  const key = `metal:${color}_${roughness}_${metalness}`;
  const cached = matCache.get(key);
  if (cached) return cached;
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    envMapIntensity: 1.4,
  });
  matCache.set(key, m);
  return m;
}

export function createFloorTexture(colorA: string, colorB: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const half = 256;

  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 2; x++) {
      const bx = x * half;
      const by = y * half;
      const base = (x + y) % 2 === 0 ? colorA : colorB;
      ctx.fillStyle = base;
      ctx.fillRect(bx, by, half, half);

      // Soft bevel highlight & inner shadow for chunky ceramic kitchen tile feel
      const grad = ctx.createLinearGradient(bx, by, bx + half, by + half);
      grad.addColorStop(0, 'rgba(255,255,255,0.16)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0)');
      grad.addColorStop(1, 'rgba(92,58,33,0.12)');
      ctx.fillStyle = grad;
      ctx.fillRect(bx + 6, by + 6, half - 12, half - 12);

      // Subtle warm tile speckles
      ctx.fillStyle = 'rgba(120, 78, 45, 0.06)';
      for (let i = 0; i < 18; i++) {
        const sx = bx + 16 + ((i * 73 + x * 31) % (half - 32));
        const sy = by + 16 + ((i * 47 + y * 59) % (half - 32));
        ctx.fillRect(sx, sy, 5, 5);
      }

      // Crisp warm grout lines
      ctx.strokeStyle = 'rgba(105, 68, 40, 0.24)';
      ctx.lineWidth = 8;
      ctx.strokeRect(bx + 4, by + 4, half - 8, half - 8);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

export function createWoodPlankTexture(colorA: string, colorB: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const planks = 4;
  const h = 512 / planks;

  for (let i = 0; i < planks; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
    ctx.fillRect(0, i * h, 512, h);

    // Painted wood grain streaks
    ctx.strokeStyle = 'rgba(40, 22, 12, 0.14)';
    ctx.lineWidth = 3;
    for (let g = 0; g < 6; g++) {
      const gy = i * h + 14 + g * 19;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(170, gy + ((g % 2) * 8 - 4), 340, gy - ((g % 2) * 8 - 4), 512, gy);
      ctx.stroke();
    }

    // Plank seam
    ctx.fillStyle = 'rgba(28, 15, 8, 0.34)';
    ctx.fillRect(0, i * h, 512, 5);
    // Vertical plank joint staggered
    const jx = (i * 170 + 90) % 440 + 36;
    ctx.fillRect(jx, i * h, 5, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

export function createCabinetPanelTexture(base: string, dark: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle vertical wood grain
  ctx.strokeStyle = 'rgba(45, 22, 10, 0.08)';
  ctx.lineWidth = 4;
  for (let x = 14; x < 256; x += 22) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (x % 3 - 1) * 4, 256);
    ctx.stroke();
  }

  // Outer trim shadow
  ctx.strokeStyle = dark;
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 242, 242);

  // Recessed Shaker-style cabinet door frame
  ctx.fillStyle = 'rgba(40, 18, 8, 0.14)';
  ctx.beginPath();
  ctx.roundRect(30, 34, 196, 178, 14);
  ctx.fill();

  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.roundRect(40, 44, 176, 158, 10);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 245, 225, 0.22)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(42, 46, 172, 154, 9);
  ctx.stroke();

  // Dark toe-kick strip along bottom
  ctx.fillStyle = 'rgba(25, 14, 8, 0.42)';
  ctx.fillRect(0, 228, 256, 28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCounterTopTexture(colorA: string, colorB: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, colorA);
  grad.addColorStop(1, colorB);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Soft terrazzo / warm granite flecks
  for (let i = 0; i < 65; i++) {
    const x = (i * 53) % 240 + 8;
    const y = (i * 97) % 240 + 8;
    const r = 2 + (i % 4);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 92, 60, 0.08)' : 'rgba(255, 255, 255, 0.32)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft glossy highlight bevel along edges
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 246);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCrateTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c98a50';
  ctx.fillRect(0, 0, 256, 256);

  // Horizontal wooden slats
  for (let i = 0; i < 4; i++) {
    const y = i * 64;
    ctx.fillStyle = i % 2 === 0 ? '#d6995d' : '#c48347';
    ctx.fillRect(18, y + 4, 220, 56);
    ctx.fillStyle = '#73421d';
    ctx.fillRect(18, y, 220, 6);
  }
  // Vertical corner braces + nail studs
  ctx.fillStyle = '#a86932';
  ctx.fillRect(0, 0, 26, 256);
  ctx.fillRect(230, 0, 26, 256);
  ctx.fillStyle = '#4a3525';
  for (const ny of [22, 88, 168, 234]) {
    ctx.beginPath();
    ctx.arc(13, ny, 5, 0, Math.PI * 2);
    ctx.arc(243, ny, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTableclothTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const step = 32;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#fffdf8' : '#e63946';
      ctx.fillRect(x * step, y * step, step, step);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createConveyorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2d3142';
  ctx.fillRect(0, 0, 256, 256);

  // Textured rubber belt ribs
  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = '#222533';
    ctx.fillRect(x, 0, 10, 256);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(x + 10, 0, 4, 256);
  }

  // Bright Overcooked amber chevrons pointing +X
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 18;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const cx of [74, 202]) {
    ctx.beginPath();
    ctx.moveTo(cx - 34, 68);
    ctx.lineTo(cx + 24, 128);
    ctx.lineTo(cx - 34, 188);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

export function createServingStripeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffe066';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#f08c00';
  for (let i = -256; i < 512; i += 48) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 24, 0);
    ctx.lineTo(i - 96, 256);
    ctx.lineTo(i - 120, 256);
    ctx.closePath();
    ctx.fill();
  }
  // Subtle brushed gloss
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(0, 0, 256, 42);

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
  grad.addColorStop(0, '#1e96b8');
  grad.addColorStop(0.5, '#3ec6df');
  grad.addColorStop(1, '#1a8ca8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Shimmering water caustics & sparkles
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (let y = 20; y < 256; y += 44) {
    for (let x = 14; x < 256; x += 78) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 20, y - 10, x + 42, y);
      ctx.stroke();
    }
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  for (let i = 0; i < 16; i++) {
    ctx.beginPath();
    ctx.arc((i * 59) % 240 + 8, (i * 83) % 240 + 8, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createTextBadgeTexture(
  text: string,
  bg = '#ffffff',
  border = '#ff6b6b',
  fg = '#382218'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 280;
  canvas.height = 104;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 280, 104);

  ctx.shadowColor = 'rgba(30, 16, 10, 0.25)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;

  ctx.beginPath();
  ctx.roundRect(12, 10, 256, 66, 33);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 7;
  ctx.strokeStyle = border;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(124, 74);
  ctx.lineTo(140, 96);
  ctx.lineTo(156, 74);
  ctx.closePath();
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.fillStyle = fg;
  ctx.font = '900 30px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 140, 44);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
