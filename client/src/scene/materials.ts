import * as THREE from 'three';
import type { LevelTheme } from '@couple-kitchen/shared';

export interface Theme3DPalette {
  sky: number;
  ambient: number;
  floorA: string;
  floorB: string;
  butcherA: string;
  butcherB: string;
  cabinetBase: string;
  cabinetDark: string;
  wallTile: string;
  wallWainscot: string;
  trim: number;
  accent: number;
  awningA: string;
  awningB: string;
  surroundA: string;
  surroundB: string;
  windowGlow: number;
  signText: string;
}

// Rich, saturated, high-contrast Overcooked 2 color palettes (no washed-out white-on-white!)
export const THEME_PALETTES: Record<LevelTheme, Theme3DPalette> = {
  burger: {
    sky: 0x2a1813,
    ambient: 0xffebd2,
    floorA: '#e8c49a',
    floorB: '#d6ab7e',
    butcherA: '#c9823e',
    butcherB: '#b56e2d',
    cabinetBase: '#3c7a67', // Classic diner sage-teal cabinets!
    cabinetDark: '#265345',
    wallTile: '#f5e6cc',
    wallWainscot: '#8f4f28',
    trim: 0x5c3018,
    accent: 0xff595e,
    awningA: '#e63946',
    awningB: '#fff8eb',
    surroundA: '#6e3f26',
    surroundB: '#5c331d',
    windowGlow: 0xffe8a3,
    signText: '恋爱汉堡屋',
  },
  river: {
    sky: 0x163140,
    ambient: 0xeaf8ff,
    floorA: '#e4d0aa',
    floorB: '#d1b98e',
    butcherA: '#c48341',
    butcherB: '#ae6d2e',
    cabinetBase: '#3b7ea1',
    cabinetDark: '#255570',
    wallTile: '#edf6f9',
    wallWainscot: '#7d5230',
    trim: 0x4f3119,
    accent: 0x2ec4b6,
    awningA: '#2a9d8f',
    awningB: '#fff8eb',
    surroundA: '#4e7d40',
    surroundB: '#426b35',
    windowGlow: 0xcaf0f8,
    signText: '隔岸传菜摊',
  },
  sushi: {
    sky: 0x19202b,
    ambient: 0xffeede,
    floorA: '#dec79b',
    floorB: '#ccb180',
    butcherA: '#b87e46',
    butcherB: '#9e6733',
    cabinetBase: '#8c3b32', // Warm Japanese lacquer red-brown
    cabinetDark: '#5e231d',
    wallTile: '#f3e7d1',
    wallWainscot: '#5c3a24',
    trim: 0x422818,
    accent: 0xff7b54,
    awningA: '#c1121f',
    awningB: '#fdf0d5',
    surroundA: '#4a3125',
    surroundB: '#3d271d',
    windowGlow: 0xffd6a5,
    signText: '回转寿司屋',
  },
  hotpot: {
    sky: 0x260f0e,
    ambient: 0xffe0cc,
    floorA: '#e0b795',
    floorB: '#cc9c76',
    butcherA: '#bd7636',
    butcherB: '#a36026',
    cabinetBase: '#9b2226',
    cabinetDark: '#691417',
    wallTile: '#f7dec3',
    wallWainscot: '#66201a',
    trim: 0x4a1410,
    accent: 0xffbe0b,
    awningA: '#9b2226',
    awningB: '#ffd166',
    surroundA: '#4d1b18',
    surroundB: '#3f1512',
    windowGlow: 0xffc870,
    signText: '狭窄鸳鸯锅',
  },
  nightmarket: {
    sky: 0x101324,
    ambient: 0xffe4c4,
    floorA: '#d9bc98',
    floorB: '#c4a47e',
    butcherA: '#bd7a39',
    butcherB: '#a16328',
    cabinetBase: '#3d5a80',
    cabinetDark: '#263a54',
    wallTile: '#e8d7c3',
    wallWainscot: '#4f321e',
    trim: 0x3b2212,
    accent: 0xffd166,
    awningA: '#ff7b00',
    awningB: '#fff3b0',
    surroundA: '#262942',
    surroundB: '#1d2036',
    windowGlow: 0xffd166,
    signText: '夜市大排档',
  },
  highway: {
    sky: 0x1d2d44,
    ambient: 0xfff0d8,
    floorA: '#d9d9d9',
    floorB: '#c5c9d1',
    butcherA: '#c98842',
    butcherB: '#b2722e',
    cabinetBase: '#d62828',
    cabinetDark: '#9d1b1b',
    wallTile: '#eef2f7',
    wallWainscot: '#495057',
    trim: 0x2b2d42,
    accent: 0xffbe0b,
    awningA: '#f77f00',
    awningB: '#fff8eb',
    surroundA: '#3a404d',
    surroundB: '#2d323e',
    windowGlow: 0xffe066,
    signText: '极速双卡车',
  },
  portal: {
    sky: 0x14132b,
    ambient: 0xe6f0ff,
    floorA: '#e3e8f8',
    floorB: '#cfd8f0',
    butcherA: '#6c7ae0',
    butcherB: '#5865c9',
    cabinetBase: '#3a3269',
    cabinetDark: '#261f4a',
    wallTile: '#e8ecfc',
    wallWainscot: '#312b5e',
    trim: 0x1d193d,
    accent: 0x00d9ff,
    awningA: '#00b4d8',
    awningB: '#ff9f1c',
    surroundA: '#1d1b38',
    surroundB: '#16142c',
    windowGlow: 0x90e0ef,
    signText: '量子传送门厨房',
  },
  ice: {
    sky: 0x16324f,
    ambient: 0xe2f4ff,
    floorA: '#d9effa',
    floorB: '#bfe2f5',
    butcherA: '#8ecae6',
    butcherB: '#6eb7db',
    cabinetBase: '#219ebc',
    cabinetDark: '#126782',
    wallTile: '#edf8ff',
    wallWainscot: '#3d6b8e',
    trim: 0x1d4e6f,
    accent: 0x90e0ef,
    awningA: '#0096c7',
    awningB: '#ffffff',
    surroundA: '#c4e4f7',
    surroundB: '#a6d4f0',
    windowGlow: 0xcaf0f8,
    signText: '冰川滑冰厨房',
  },
  volcano: {
    sky: 0x240b09,
    ambient: 0xffd5b8,
    floorA: '#594a47',
    floorB: '#4a3d3a',
    butcherA: '#a35629',
    butcherB: '#85431c',
    cabinetBase: '#9b2226',
    cabinetDark: '#5e1114',
    wallTile: '#5c4b47',
    wallWainscot: '#3b2420',
    trim: 0x291512,
    accent: 0xff5400,
    awningA: '#e85d04',
    awningB: '#ffba08',
    surroundA: '#2e1613',
    surroundB: '#210e0c',
    windowGlow: 0xff9f1c,
    signText: '熔岩火山烤房',
  },
  tea_house: {
    sky: 0x142620,
    ambient: 0xfff0d9,
    floorA: '#e5d4b3',
    floorB: '#d4be96',
    butcherA: '#c48a47',
    butcherB: '#a87032',
    cabinetBase: '#2d6a4f',
    cabinetDark: '#1b4332',
    wallTile: '#f6eedc',
    wallWainscot: '#5c3c24',
    trim: 0x3b2414,
    accent: 0xffd166,
    awningA: '#2d6a4f',
    awningB: '#ffd166',
    surroundA: '#2f4f3c',
    surroundB: '#233d2e',
    windowGlow: 0xffe599,
    signText: '迷宫点心茶楼',
  },
  finale: {
    sky: 0x1a1230,
    ambient: 0xfff3d1,
    floorA: '#ede0c8',
    floorB: '#dbc8a8',
    butcherA: '#d4943f',
    butcherB: '#ba7a29',
    cabinetBase: '#6a2c70',
    cabinetDark: '#471a4c',
    wallTile: '#f7eedd',
    wallWainscot: '#6b3b24',
    trim: 0x3e1e10,
    accent: 0xffd166,
    awningA: '#e63946',
    awningB: '#ffd166',
    surroundA: '#2b1d45',
    surroundB: '#201436',
    windowGlow: 0xffe066,
    signText: '终极分手大乱斗',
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
    envMapIntensity?: number;
  } = {}
): THREE.MeshStandardMaterial {
  const env = opts.envMapIntensity ?? 0.42;
  const key = `clay:${color}_${opts.roughness ?? 0.58}_${opts.metalness ?? 0.05}_${opts.emissive ?? 0}_${opts.emissiveIntensity ?? 0}_${opts.opacity ?? 1}_${env}`;
  const cached = matCache.get(key);
  if (cached) return cached;
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.58,
    metalness: opts.metalness ?? 0.05,
    emissive: opts.emissive !== undefined ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    envMapIntensity: env,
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
    envMapIntensity: 1.05,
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
    envMapIntensity: 1.35,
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
      ctx.fillStyle = (x + y) % 2 === 0 ? colorA : colorB;
      ctx.fillRect(bx, by, half, half);

      const grad = ctx.createLinearGradient(bx, by, bx + half, by + half);
      grad.addColorStop(0, 'rgba(255,248,235,0.14)');
      grad.addColorStop(0.55, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(74,40,18,0.16)');
      ctx.fillStyle = grad;
      ctx.fillRect(bx + 6, by + 6, half - 12, half - 12);

      // Rich warm grout lines so tile grid pops crisply
      ctx.strokeStyle = 'rgba(84, 48, 24, 0.34)';
      ctx.lineWidth = 10;
      ctx.strokeRect(bx + 5, by + 5, half - 10, half - 10);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

export function createButcherBlockTexture(colorA: string, colorB: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const strips = 6;
  const sh = 256 / strips;

  for (let i = 0; i < strips; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
    ctx.fillRect(0, i * sh, 256, sh);
    // Warm wood grain
    ctx.strokeStyle = 'rgba(65, 32, 12, 0.14)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, i * sh + sh * 0.45);
    ctx.quadraticCurveTo(128, i * sh + sh * (i % 2 === 0 ? 0.65 : 0.25), 256, i * sh + sh * 0.5);
    ctx.stroke();
    // Strip glue seam
    ctx.fillStyle = 'rgba(74, 38, 16, 0.24)';
    ctx.fillRect(0, i * sh, 256, 3);
  }
  // Crisp outer wood edge bevel
  ctx.strokeStyle = 'rgba(74, 38, 16, 0.35)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 246);
  ctx.strokeStyle = 'rgba(255, 236, 200, 0.26)';
  ctx.lineWidth = 4;
  ctx.strokeRect(12, 12, 232, 232);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSubwayWallTexture(tileColor: string, wainscot: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Upper glossy ceramic subway bricks (top 62%)
  ctx.fillStyle = tileColor;
  ctx.fillRect(0, 0, 512, 320);
  const bw = 64;
  const bh = 32;
  ctx.strokeStyle = 'rgba(110, 82, 58, 0.25)';
  ctx.lineWidth = 3;
  for (let row = 0; row < 10; row++) {
    const offset = (row % 2) * (bw / 2);
    for (let col = -1; col < 9; col++) {
      ctx.strokeRect(col * bw + offset, row * bh, bw, bh);
    }
  }

  // Warm wood molding strip
  ctx.fillStyle = '#5c3018';
  ctx.fillRect(0, 316, 512, 18);

  // Lower vertical wood wainscoting paneling
  ctx.fillStyle = wainscot;
  ctx.fillRect(0, 334, 512, 178);
  for (let x = 0; x < 512; x += 32) {
    ctx.fillStyle = 'rgba(30, 14, 6, 0.26)';
    ctx.fillRect(x, 334, 4, 178);
    ctx.fillStyle = 'rgba(255, 225, 190, 0.1)';
    ctx.fillRect(x + 4, 334, 4, 178);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createChalkboardTexture(title: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Dark green-slate chalkboard
  ctx.fillStyle = '#24362e';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle chalk smudge
  const grad = ctx.createRadialGradient(256, 128, 20, 256, 128, 240);
  grad.addColorStop(0, 'rgba(255,255,255,0.08)');
  grad.addColorStop(1, 'rgba(0,0,0,0.2)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Hand-drawn dashed chalk border
  ctx.strokeStyle = 'rgba(255, 244, 214, 0.65)';
  ctx.lineWidth = 4;
  ctx.setLineDash([12, 8]);
  ctx.strokeRect(18, 18, 476, 220);
  ctx.setLineDash([]);

  ctx.fillStyle = '#ffd166';
  ctx.font = '900 42px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`★ ${title} ★`, 256, 92);

  ctx.fillStyle = '#fff5e4';
  ctx.font = '700 28px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText('今日特供 · 现切现做 · 双人特惠', 256, 168);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createAwningTexture(colorA: string, colorB: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const stripes = 8;
  const sw = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
    ctx.fillRect(i * sw, 0, sw, 128);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.fillRect(0, 108, 256, 20);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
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

    ctx.strokeStyle = 'rgba(35, 18, 8, 0.16)';
    ctx.lineWidth = 3;
    for (let g = 0; g < 6; g++) {
      const gy = i * h + 14 + g * 19;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(170, gy + ((g % 2) * 8 - 4), 340, gy - ((g % 2) * 8 - 4), 512, gy);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(24, 12, 6, 0.36)';
    ctx.fillRect(0, i * h, 512, 5);
    const jx = ((i * 170 + 90) % 440) + 36;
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

  // Outer trim shadow
  ctx.strokeStyle = dark;
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 242, 242);

  // Recessed Shaker-style cabinet door frame with crisp cartoon depth
  ctx.fillStyle = 'rgba(20, 10, 6, 0.22)';
  ctx.beginPath();
  ctx.roundRect(28, 32, 200, 180, 14);
  ctx.fill();

  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.roundRect(38, 42, 180, 160, 10);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(40, 44, 176, 156, 9);
  ctx.stroke();

  // Dark recessed toe-kick strip
  ctx.fillStyle = 'rgba(18, 10, 6, 0.5)';
  ctx.fillRect(0, 224, 256, 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCrateTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ba783b';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 4; i++) {
    const y = i * 64;
    ctx.fillStyle = i % 2 === 0 ? '#cc8847' : '#b87539';
    ctx.fillRect(18, y + 4, 220, 56);
    ctx.fillStyle = '#6b3b16';
    ctx.fillRect(18, y, 220, 7);
  }
  ctx.fillStyle = '#995c27';
  ctx.fillRect(0, 0, 28, 256);
  ctx.fillRect(228, 0, 28, 256);
  ctx.fillStyle = '#3b2414';
  for (const ny of [22, 88, 168, 234]) {
    ctx.beginPath();
    ctx.arc(14, ny, 5.5, 0, Math.PI * 2);
    ctx.arc(242, ny, 5.5, 0, Math.PI * 2);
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
      ctx.fillStyle = (x + y) % 2 === 0 ? '#fff6e8' : '#d62828';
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

  ctx.fillStyle = '#282c3d';
  ctx.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = '#1c1f2b';
    ctx.fillRect(x, 0, 10, 256);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(x + 10, 0, 4, 256);
  }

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
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#e85d04';
  for (let i = -256; i < 512; i += 48) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 24, 0);
    ctx.lineTo(i - 96, 256);
    ctx.lineTo(i - 120, 256);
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
  grad.addColorStop(0, '#168aad');
  grad.addColorStop(0.5, '#34a0a4');
  grad.addColorStop(1, '#1a759f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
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

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createTextBadgeTexture(
  text: string,
  bg = '#fffdf6',
  border = '#ff595e',
  fg = '#382218'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 280;
  canvas.height = 104;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 280, 104);

  ctx.shadowColor = 'rgba(30, 16, 10, 0.28)';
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

export function createCrateLabelTexture(label: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#232f29';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#e9c46a';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 240, 112);
  ctx.fillStyle = '#fff8e7';
  ctx.font = '900 54px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createChoppingBoardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f2dcb8';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(148, 98, 52, 0.14)';
  ctx.lineWidth = 3;
  for (let y = 16; y < 256; y += 20) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.quadraticCurveTo(128, y + (y % 40 ? 5 : -5), 256, y);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(130, 82, 42, 0.42)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.roundRect(18, 18, 220, 220, 16);
  ctx.stroke();

  // Authentic faint knife-cut score marks!
  ctx.strokeStyle = 'rgba(120, 74, 34, 0.25)';
  ctx.lineWidth = 2;
  for (const [x1, y1, x2, y2] of [
    [68, 95, 165, 125],
    [82, 138, 185, 118],
    [76, 154, 158, 168],
    [95, 86, 148, 162],
  ]) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  ctx.fillStyle = '#8d5524';
  ctx.beginPath();
  ctx.roundRect(30, 32, 34, 14, 7);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRunnerRugTexture(primary: string, stripe: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.roundRect(8, 8, 496, 176, 22);
  ctx.fill();

  ctx.fillStyle = stripe;
  ctx.fillRect(24, 24, 464, 14);
  ctx.fillRect(24, 154, 464, 14);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  for (let x = 24; x < 488; x += 14) {
    ctx.beginPath();
    ctx.moveTo(x, 46);
    ctx.lineTo(x, 146);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(56, 30, 16, 0.35)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(10, 10, 492, 172, 20);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createNeonSignTexture(title: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#18142b';
  ctx.fillRect(0, 0, 512, 192);

  ctx.strokeStyle = '#ff4d8d';
  ctx.lineWidth = 10;
  ctx.shadowColor = '#ff4d8d';
  ctx.shadowBlur = 18;
  ctx.strokeRect(16, 16, 480, 160);

  ctx.fillStyle = '#ffe066';
  ctx.shadowColor = '#ffbe0b';
  ctx.shadowBlur = 20;
  ctx.font = '900 52px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`★ ${title} ★`, 256, 98);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createHighwayTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#363b47';
  ctx.fillRect(0, 0, 256, 512);

  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let i = 0; i < 400; i++) {
    ctx.fillRect((i * 73) % 256, (i * 137) % 512, 3, 3);
  }

  ctx.fillStyle = '#e9ecef';
  ctx.fillRect(10, 0, 8, 512);
  ctx.fillRect(238, 0, 8, 512);

  ctx.fillStyle = '#ffbe0b';
  for (let y = 16; y < 512; y += 96) {
    ctx.fillRect(120, y, 16, 56);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLavaTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#c1121f');
  grad.addColorStop(0.5, '#ff5400');
  grad.addColorStop(1, '#dc2f02');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Glowing golden magma veins
  ctx.strokeStyle = 'rgba(255, 214, 102, 0.85)';
  ctx.lineWidth = 10;
  for (let y = 24; y < 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(64, y - 18, 128, y + 22, 256, y);
    ctx.stroke();
  }

  // Dark cooled volcanic crust islands
  ctx.fillStyle = 'rgba(42, 16, 12, 0.45)';
  for (const [cx, cy, r] of [[52, 60, 22], [180, 130, 26], [96, 200, 18], [210, 40, 16]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createIceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#caf0f8');
  grad.addColorStop(0.5, '#90e0ef');
  grad.addColorStop(1, '#ade8f4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Crisp glossy specular ice streaks
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(20, 210);
  ctx.lineTo(210, 20);
  ctx.moveTo(95, 240);
  ctx.lineTo(240, 95);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(72, 202, 228, 0.45)';
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 248, 248);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
