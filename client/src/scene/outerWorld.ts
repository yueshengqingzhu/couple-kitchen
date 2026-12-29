import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { LevelDefinition } from '@couple-kitchen/shared';
import { clayMat, glossyMat, metalMat, type Theme3DPalette } from './materials.js';
import { kenneyAssets, type KenneyAssetName } from './kenneyAssets.js';

function tryWorldGlb(
  name: KenneyAssetName,
  targetHeight: number,
  x: number,
  y: number,
  z: number,
  rotY = 0,
  opts?: { tintHex?: number; tintMix?: number; emissiveHex?: number; emissiveIntensity?: number }
): THREE.Group | null {
  const m = kenneyAssets.cloneNormalized(name, targetHeight, opts);
  if (!m) return null;
  m.position.set(x, y, z);
  m.rotation.y = rotY;
  return m;
}

const G_BOX = new THREE.BoxGeometry(1, 1, 1);
const G_CYL = new THREE.CylinderGeometry(1, 1, 1, 14);
const G_SPHERE = new THREE.SphereGeometry(1, 12, 10);
const G_CONE = new THREE.ConeGeometry(1, 1, 12);
const G_TORUS = new THREE.TorusGeometry(1, 0.2, 8, 18);
const G_OCTA = new THREE.OctahedronGeometry(1, 0);

export interface OuterWorldRig {
  group: THREE.Group;
  update: (dt: number, nowSec: number, celebrating: boolean) => void;
}

interface AnimEntry {
  obj: THREE.Object3D;
  kind: 'sway' | 'bob' | 'spin_float' | 'penguin' | 'diner' | 'car' | 'flame' | 'balloon';
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  speed: number;
}

function makeMiniDiner(
  shirtCol: number,
  hatCol: number | null,
  facingAngle: number
): THREE.Group {
  const g = new THREE.Group();
  g.rotation.y = facingAngle;
  const body = new THREE.Mesh(G_CYL, clayMat(shirtCol, { roughness: 0.55 }));
  body.scale.set(0.24, 0.42, 0.24);
  body.position.y = 0.46;
  body.castShadow = true;
  const head = new THREE.Mesh(G_SPHERE, clayMat(0xffe1c6, { roughness: 0.48 }));
  head.scale.setScalar(0.27);
  head.position.y = 0.88;
  head.castShadow = true;
  g.add(body, head);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(G_SPHERE, glossyMat(0x231917, 0.1));
    eye.scale.setScalar(0.036);
    eye.position.set(s * 0.085, 0.9, 0.23);
    const cheek = new THREE.Mesh(G_SPHERE, clayMat(0xff7597));
    cheek.scale.set(0.048, 0.026, 0.022);
    cheek.position.set(s * 0.145, 0.83, 0.21);
    g.add(eye, cheek);
  }
  if (hatCol !== null) {
    const hat = new THREE.Mesh(G_SPHERE, glossyMat(hatCol, 0.35));
    hat.scale.set(0.28, 0.12, 0.28);
    hat.position.set(0, 1.1, 0);
    g.add(hat);
  }
  return g;
}

function makeBistroUmbrella(x: number, z: number, colA: number, colB: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, -0.22, z);
  const pole = new THREE.Mesh(G_CYL, metalMat(0xdbe2ea, 0.25, 0.8));
  pole.scale.set(0.045, 2.35, 0.045);
  pole.position.y = 1.18;
  g.add(pole);

  const canopy = new THREE.Group();
  canopy.position.y = 2.25;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const slice = new THREE.Mesh(
      G_CONE,
      clayMat(i % 2 === 0 ? colA : colB, { roughness: 0.55 })
    );
    slice.scale.set(0.54, 0.42, 0.54);
    slice.position.set(Math.cos(a) * 0.48, 0, Math.sin(a) * 0.48);
    slice.rotation.z = -Math.cos(a) * 0.26;
    slice.rotation.x = Math.sin(a) * 0.26;
    slice.castShadow = true;
    canopy.add(slice);
  }
  const topCap = new THREE.Mesh(G_SPHERE, clayMat(0xffd166, { roughness: 0.35 }));
  topCap.scale.setScalar(0.11);
  topCap.position.y = 0.22;
  canopy.add(topCap);
  g.add(canopy);
  return g;
}

function makeStreetLamp(x: number, z: number, glowCol = 0xffe066): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, -0.22, z);
  const post = new THREE.Mesh(G_CYL, metalMat(0x2b2d42, 0.4, 0.72));
  post.scale.set(0.075, 2.6, 0.075);
  post.position.y = 1.3;
  post.castShadow = true;
  const base = new THREE.Mesh(G_CYL, metalMat(0x2b2d42, 0.4, 0.72));
  base.scale.set(0.22, 0.22, 0.22);
  base.position.y = 0.11;
  const bulb = new THREE.Mesh(
    G_SPHERE,
    clayMat(glowCol, { emissive: glowCol, emissiveIntensity: 1.5, roughness: 0.18 })
  );
  bulb.scale.setScalar(0.22);
  bulb.position.y = 2.68;
  const cap = new THREE.Mesh(G_CONE, metalMat(0x2b2d42, 0.35, 0.75));
  cap.scale.set(0.28, 0.18, 0.28);
  cap.position.y = 2.9;
  g.add(post, base, bulb, cap);
  return g;
}

function makeSakuraTree(x: number, z: number, scale = 1.0): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, -0.22, z);
  g.scale.setScalar(scale);
  const trunk = new THREE.Mesh(G_CYL, clayMat(0x5c3a2a, { roughness: 0.78 }));
  trunk.scale.set(0.18, 1.5, 0.18);
  trunk.position.y = 0.75;
  trunk.rotation.z = 0.08;
  trunk.castShadow = true;
  g.add(trunk);

  const pinks = [0xffb3c6, 0xffccd5, 0xff8fab, 0xffe5ec];
  for (const [ox, oy, oz, r, ci] of [
    [0, 1.85, 0, 0.78, 0],
    [-0.58, 1.62, 0.24, 0.56, 1],
    [0.56, 1.68, -0.18, 0.6, 2],
    [0.12, 2.22, 0.18, 0.48, 3],
    [-0.22, 1.58, -0.45, 0.46, 0],
  ] as const) {
    const puff = new THREE.Mesh(G_SPHERE, clayMat(pinks[ci], { roughness: 0.6 }));
    puff.scale.set(r, r * 0.78, r);
    puff.position.set(ox, oy, oz);
    puff.castShadow = true;
    g.add(puff);
  }
  return g;
}

function makeToriiGate(x: number, z: number, rotY = 0): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, -0.22, z);
  g.rotation.y = rotY;
  const red = clayMat(0xd62828, { roughness: 0.45 });
  const dark = clayMat(0x1f1d24, { roughness: 0.5 });
  for (const sx of [-0.95, 0.95]) {
    const col = new THREE.Mesh(G_CYL, red);
    col.scale.set(0.13, 2.55, 0.13);
    col.position.set(sx, 1.28, 0);
    col.castShadow = true;
    const foot = new THREE.Mesh(G_CYL, dark);
    foot.scale.set(0.18, 0.3, 0.18);
    foot.position.set(sx, 0.15, 0);
    g.add(col, foot);
  }
  const lowerBar = new THREE.Mesh(G_BOX, red);
  lowerBar.scale.set(2.35, 0.16, 0.18);
  lowerBar.position.y = 2.02;
  const upperBar = new THREE.Mesh(G_BOX, red);
  upperBar.scale.set(2.85, 0.2, 0.28);
  upperBar.position.y = 2.52;
  const roofCap = new THREE.Mesh(G_BOX, dark);
  roofCap.scale.set(3.0, 0.12, 0.34);
  roofCap.position.y = 2.66;
  const plaque = new THREE.Mesh(G_BOX, clayMat(0xffd166, { roughness: 0.35 }));
  plaque.scale.set(0.32, 0.4, 0.08);
  plaque.position.set(0, 2.26, 0.08);
  g.add(lowerBar, upperBar, roofCap, plaque);
  return g;
}

function makeBambooCluster(x: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, -0.22, z);
  const stalkMat = clayMat(0x52b788, { roughness: 0.45 });
  const leafMat = clayMat(0x2d6a4f, { roughness: 0.55 });
  for (const [ox, oz, h, lean] of [
    [-0.22, -0.1, 2.7, 0.05],
    [0.18, 0.14, 3.1, -0.06],
    [0.02, -0.25, 2.3, 0.04],
  ] as const) {
    const stalk = new THREE.Mesh(G_CYL, stalkMat);
    stalk.scale.set(0.08, h, 0.08);
    stalk.position.set(ox, h * 0.5, oz);
    stalk.rotation.z = lean;
    stalk.castShadow = true;
    g.add(stalk);
    const tuft = new THREE.Mesh(G_SPHERE, leafMat);
    tuft.scale.set(0.42, 0.22, 0.42);
    tuft.position.set(ox - lean * h * 0.5, h, oz);
    g.add(tuft);
  }
  return g;
}

function makeSnowman(x: number, z: number, facingY = 0): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, -0.22, z);
  g.rotation.y = facingY;
  const snow = clayMat(0xf8fbff, { roughness: 0.65 });
  const b1 = new THREE.Mesh(G_SPHERE, snow);
  b1.scale.setScalar(0.42);
  b1.position.y = 0.36;
  b1.castShadow = true;
  const b2 = new THREE.Mesh(G_SPHERE, snow);
  b2.scale.setScalar(0.31);
  b2.position.y = 0.86;
  b2.castShadow = true;
  const b3 = new THREE.Mesh(G_SPHERE, snow);
  b3.scale.setScalar(0.23);
  b3.position.y = 1.28;
  b3.castShadow = true;
  const scarf = new THREE.Mesh(G_TORUS, clayMat(0xe63946, { roughness: 0.5 }));
  scarf.rotation.x = Math.PI / 2;
  scarf.scale.set(0.23, 0.23, 0.1);
  scarf.position.y = 1.09;
  const nose = new THREE.Mesh(G_CONE, clayMat(0xff7b00, { roughness: 0.45 }));
  nose.rotation.x = Math.PI / 2;
  nose.scale.set(0.055, 0.2, 0.055);
  nose.position.set(0, 1.28, 0.26);
  const hatBrim = new THREE.Mesh(G_CYL, clayMat(0x22223b, { roughness: 0.6 }));
  hatBrim.scale.set(0.26, 0.04, 0.26);
  hatBrim.position.y = 1.48;
  const hatTop = new THREE.Mesh(G_CYL, clayMat(0x22223b, { roughness: 0.6 }));
  hatTop.scale.set(0.17, 0.24, 0.17);
  hatTop.position.y = 1.62;
  g.add(b1, b2, b3, scarf, nose, hatBrim, hatTop);
  return g;
}

function makeSnowPine(x: number, z: number, scale = 1.0): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, -0.22, z);
  g.scale.setScalar(scale);
  const trunk = new THREE.Mesh(G_CYL, clayMat(0x5c3a21, { roughness: 0.8 }));
  trunk.scale.set(0.14, 0.6, 0.14);
  trunk.position.y = 0.3;
  g.add(trunk);
  for (const [y, r, h] of [
    [0.85, 0.72, 0.85],
    [1.42, 0.56, 0.78],
    [1.92, 0.38, 0.68],
  ] as const) {
    const tier = new THREE.Mesh(G_CONE, clayMat(0x2b6e5a, { roughness: 0.6 }));
    tier.scale.set(r, h, r);
    tier.position.y = y;
    tier.castShadow = true;
    const snowCap = new THREE.Mesh(G_CONE, clayMat(0xf4fbff, { roughness: 0.5 }));
    snowCap.scale.set(r * 0.72, h * 0.45, r * 0.72);
    snowCap.position.y = y + h * 0.28;
    g.add(tier, snowCap);
  }
  return g;
}

function makeBystanderPenguin(x: number, z: number, facingY: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, -0.22, z);
  g.rotation.y = facingY;
  const dark = clayMat(0x1f2a44, { roughness: 0.45 });
  const white = clayMat(0xf8fbff, { roughness: 0.5 });
  const orange = clayMat(0xff9f1c, { roughness: 0.4 });
  const body = new THREE.Mesh(G_SPHERE, dark);
  body.scale.set(0.26, 0.38, 0.24);
  body.position.y = 0.42;
  body.castShadow = true;
  const belly = new THREE.Mesh(G_SPHERE, white);
  belly.scale.set(0.19, 0.3, 0.14);
  belly.position.set(0, 0.38, 0.13);
  const head = new THREE.Mesh(G_SPHERE, dark);
  head.scale.setScalar(0.2);
  head.position.y = 0.84;
  const beak = new THREE.Mesh(G_CONE, orange);
  beak.rotation.x = Math.PI / 2;
  beak.scale.set(0.06, 0.14, 0.05);
  beak.position.set(0, 0.82, 0.21);
  g.add(body, belly, head, beak);
  return g;
}

function makeSampanBoat(x: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, -0.14, z);
  const wood = clayMat(0x7f4f24, { roughness: 0.72 });
  const hull = new THREE.Mesh(new RoundedBoxGeometry(1.15, 0.26, 2.15, 3, 0.1), wood);
  hull.castShadow = true;
  const canopy = new THREE.Mesh(G_CYL, clayMat(0xddb892, { roughness: 0.65 }));
  canopy.rotation.x = Math.PI / 2;
  canopy.scale.set(0.5, 0.95, 0.42);
  canopy.position.set(0, 0.28, 0.1);
  const bowLamp = new THREE.Mesh(
    G_SPHERE,
    clayMat(0xffd166, { emissive: 0xffb703, emissiveIntensity: 1.4, roughness: 0.2 })
  );
  bowLamp.scale.setScalar(0.14);
  bowLamp.position.set(0, 0.32, -0.88);
  g.add(hull, canopy, bowLamp);
  return g;
}

function makeHighwayCar(x: number, z: number, bodyCol: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, -0.18, z);
  const body = new THREE.Mesh(
    new RoundedBoxGeometry(1.35, 0.44, 2.4, 3, 0.1),
    glossyMat(bodyCol, 0.25)
  );
  body.position.y = 0.34;
  body.castShadow = true;
  const cabin = new THREE.Mesh(
    new RoundedBoxGeometry(1.12, 0.38, 1.28, 2, 0.08),
    glossyMat(0xe0f2fe, 0.12)
  );
  cabin.position.set(0, 0.7, 0.05);
  const hlMat = clayMat(0xfff3b0, { emissive: 0xffe066, emissiveIntensity: 1.8 });
  const tlMat = clayMat(0xff4d5a, { emissive: 0xff2a2a, emissiveIntensity: 1.6 });
  for (const sx of [-0.44, 0.44]) {
    const hl = new THREE.Mesh(G_SPHERE, hlMat);
    hl.scale.set(0.14, 0.1, 0.08);
    hl.position.set(sx, 0.36, -1.2);
    const tl = new THREE.Mesh(G_SPHERE, tlMat);
    tl.scale.set(0.14, 0.1, 0.08);
    tl.position.set(sx, 0.36, 1.2);
    g.add(hl, tl);
  }
  g.add(body, cabin);
  return g;
}

function makeNightMarketStall(x: number, z: number, rotY: number, stripeA: number, stripeB: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, -0.22, z);
  g.rotation.y = rotY;
  const counter = new THREE.Mesh(
    new RoundedBoxGeometry(2.1, 0.92, 0.95, 2, 0.04),
    clayMat(0x5c3419, { roughness: 0.65 })
  );
  counter.position.y = 0.46;
  counter.castShadow = true;
  g.add(counter);

  for (const sx of [-0.92, 0.92]) {
    const pole = new THREE.Mesh(G_CYL, metalMat(0x495057, 0.4, 0.75));
    pole.scale.set(0.05, 2.2, 0.05);
    pole.position.set(sx, 1.1, -0.35);
    g.add(pole);
  }

  for (let i = 0; i < 6; i++) {
    const stripe = new THREE.Mesh(
      G_BOX,
      clayMat(i % 2 === 0 ? stripeA : stripeB, { roughness: 0.5 })
    );
    stripe.scale.set(0.36, 0.14, 1.25);
    stripe.position.set(-0.9 + i * 0.36, 2.15, 0.05);
    stripe.rotation.x = 0.22;
    stripe.castShadow = true;
    g.add(stripe);
  }

  const neon = new THREE.Mesh(
    G_BOX,
    clayMat(0x00f5d4, { emissive: 0x00f5d4, emissiveIntensity: 1.5, roughness: 0.2 })
  );
  neon.scale.set(1.3, 0.22, 0.06);
  neon.position.set(0, 2.45, -0.1);
  g.add(neon);
  return g;
}

function makeVolcanoBrazier(x: number, z: number): { group: THREE.Group; flame: THREE.Mesh } {
  const g = new THREE.Group();
  g.position.set(x, -0.22, z);
  const iron = metalMat(0x2a2427, 0.5, 0.8);
  const bowl = new THREE.Mesh(G_CYL, iron);
  bowl.scale.set(0.42, 0.38, 0.42);
  bowl.position.y = 0.85;
  bowl.castShadow = true;
  const stand = new THREE.Mesh(G_CYL, iron);
  stand.scale.set(0.14, 0.72, 0.14);
  stand.position.y = 0.36;
  const flame = new THREE.Mesh(
    G_CONE,
    clayMat(0xff6b00, { emissive: 0xff5400, emissiveIntensity: 1.8, roughness: 0.2 })
  );
  flame.scale.set(0.3, 0.65, 0.3);
  flame.position.y = 1.28;
  g.add(stand, bowl, flame);
  return { group: g, flame };
}

function makePartyBalloon(x: number, z: number, color: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 1.8, z);
  const orb = new THREE.Mesh(G_SPHERE, glossyMat(color, 0.18));
  orb.scale.set(0.44, 0.54, 0.44);
  orb.position.y = 0.65;
  orb.castShadow = true;
  const basket = new THREE.Mesh(G_BOX, clayMat(0xb07d4f, { roughness: 0.7 }));
  basket.scale.set(0.24, 0.2, 0.24);
  basket.position.y = -0.1;
  const string = new THREE.Mesh(G_CYL, clayMat(0xfff3d6, { roughness: 0.8 }));
  string.scale.set(0.018, 0.48, 0.018);
  string.position.y = 0.18;
  g.add(orb, basket, string);
  return g;
}

/**
 * Builds rich, animated, Overcooked! 2-style custom outer-world diorama scenery
 * tailored to each of the 12 levels' themes!
 */
export function buildOuterWorldForLevel(level: LevelDefinition, pal: Theme3DPalette): OuterWorldRig {
  const group = new THREE.Group();
  const anims: AnimEntry[] = [];
  const w = level.width;
  const h = level.height;

  const addAnim = (
    obj: THREE.Object3D,
    kind: AnimEntry['kind'],
    phase = Math.random() * Math.PI * 2,
    speed = 1.0
  ) => {
    anims.push({
      obj,
      kind,
      baseX: obj.position.x,
      baseY: obj.position.y,
      baseZ: obj.position.z,
      phase,
      speed,
    });
  };

  switch (level.theme) {
    case 'burger': {
      // Romantic outdoor American Bistro Courtyard: striped umbrellas, real 3D diners, picket fence, lamps, bushes & real delivery van!
      const umbL = makeBistroUmbrella(-2.7, h * 0.5, 0xe63946, 0xfffdf8);
      const umbR = makeBistroUmbrella(w + 2.7, h * 0.5, 0x2ec4b6, 0xfffdf8);
      group.add(umbL, umbR);

      const d1 =
        tryWorldGlb('char_male', 1.15, -3.65, -0.22, h * 0.5, Math.PI / 2) ??
        (() => {
          const m = makeMiniDiner(0x4cc9f0, 0xffd166, Math.PI / 2);
          m.position.set(-3.65, -0.22, h * 0.5);
          return m;
        })();
      const d2 =
        tryWorldGlb('char_female', 1.15, w + 3.65, -0.22, h * 0.5, -Math.PI / 2) ??
        (() => {
          const m = makeMiniDiner(0xff7597, 0x95d5b2, -Math.PI / 2);
          m.position.set(w + 3.65, -0.22, h * 0.5);
          return m;
        })();
      group.add(d1, d2);
      addAnim(d1, 'diner', 0.4);
      addAnim(d2, 'diner', 2.1);

      // Warm vintage park streetlamps + sculpted trees framing the patio
      group.add(makeStreetLamp(-4.2, 0.5), makeStreetLamp(w + 4.2, 0.5));
      for (const [tx, tz] of [
        [-4.1, -1.3],
        [w + 4.1, -1.3],
      ]) {
        const tree = tryWorldGlb('tree_detailed', 2.9, tx, -0.22, tz, tx);
        if (tree) {
          group.add(tree);
          addAnim(tree, 'sway', tx, 0.7);
        }
      }

      // White garden picket fence flanking left & right outer patio borders
      for (const fx of [-4.6, w + 4.6]) {
        for (let fz = 0.0; fz <= h + 0.4; fz += 1.55) {
          const fGlb = tryWorldGlb('fence_planks', 0.78, fx, -0.22, fz, Math.PI / 2, {
            tintHex: 0xfffdf8,
            tintMix: 0.75,
          });
          if (fGlb) {
            group.add(fGlb);
          }
        }
      }

      // Sculpted bushes & blooming red flowers along outer corners
      for (const [bx, bz] of [
        [-2.8, -1.3],
        [w + 2.8, -1.3],
        [-3.2, h + 1.1],
        [w + 3.2, h + 1.1],
      ]) {
        const bush = tryWorldGlb('bush', 0.75, bx, -0.22, bz, bx);
        const flw = tryWorldGlb('flower_red', 0.45, bx + 0.35, -0.22, bz + 0.2, bz);
        if (bush) group.add(bush);
        if (flw) group.add(flw);
        if (!bush) {
          const fb = new THREE.Mesh(G_SPHERE, clayMat(0x2d6a4f, { roughness: 0.6 }));
          fb.scale.set(0.68, 0.42, 0.55);
          fb.position.set(bx, 0.05, bz);
          group.add(fb);
        }
      }

      // Real sculpted Kenney Delivery Van parked neatly in the upper-left courtyard (clear of emote bar!)
      const van = tryWorldGlb('delivery_van', 1.32, -3.1, -0.22, 1.4, 0.55);
      if (van) {
        group.add(van);
      } else {
        const vespa = new THREE.Group();
        vespa.position.set(-2.5, -0.22, 6.7);
        vespa.rotation.y = 0.5;
        const vBody = new THREE.Mesh(new RoundedBoxGeometry(0.45, 0.42, 1.15, 2, 0.08), glossyMat(0xe63946, 0.22));
        vBody.position.y = 0.42;
        vespa.add(vBody);
        group.add(vespa);
      }
      break;
    }

    case 'river': {
      // Jiangnan Water-Town Riverbank: extended river + 2 real sculpted boats + oak trees + glowing lanterns!
      const waterExt = new THREE.Mesh(
        new THREE.PlaneGeometry(2.6, 26),
        glossyMat(0x2ca6a4, 0.16)
      );
      waterExt.rotation.x = -Math.PI / 2;
      waterExt.position.set(6.5, -0.2, h / 2);
      group.add(waterExt);

      const boatNorth =
        tryWorldGlb('boat_fishing', 1.05, 6.5, -0.2, -2.1, 0.12) ?? makeSampanBoat(6.5, -2.1);
      const boatSouth =
        tryWorldGlb('boat_row', 0.88, 6.5, -0.2, h + 1.85, Math.PI - 0.15) ??
        (() => {
          const b = makeSampanBoat(6.5, h + 1.85);
          b.rotation.y = Math.PI;
          return b;
        })();
      group.add(boatNorth, boatSouth);
      addAnim(boatNorth, 'bob', 0.2, 1.2);
      addAnim(boatSouth, 'bob', 2.4, 1.0);

      for (const [tx, tz] of [
        [-2.8, 1.2],
        [-3.2, 5.8],
        [w + 2.8, 1.2],
        [w + 3.2, 5.8],
      ]) {
        const tree = tryWorldGlb('tree_oak', 2.6, tx, -0.22, tz, tx);
        if (tree) {
          group.add(tree);
          addAnim(tree, 'sway', tx + tz, 0.8);
        }
      }
      const l1 = tryWorldGlb('lantern', 0.72, 4.8, -0.22, -1.1, 0, { emissiveHex: 0xffb703, emissiveIntensity: 0.7 });
      const l2 = tryWorldGlb('lantern', 0.72, 8.2, -0.22, h + 0.9, 0, { emissiveHex: 0xffb703, emissiveIntensity: 0.7 });
      group.add(l1 ?? makeStreetLamp(4.8, -1.2, 0xffd166), l2 ?? makeStreetLamp(8.2, h + 0.9, 0xffd166));
      break;
    }

    case 'sushi': {
      // Japanese Sakura Zen Courtyard: Torii gate, real sculpted Oak trees tinted pastel Sakura pink & glowing lanterns!
      const torii = makeToriiGate(-3.5, 1.6, Math.PI / 2);
      group.add(torii);

      for (const [tx, tz, sc] of [
        [-2.9, -0.8, 2.75],
        [-3.1, 6.2, 2.5],
        [w + 3.0, -0.5, 2.85],
        [w + 3.1, 6.3, 2.5],
      ] as const) {
        const sakura =
          tryWorldGlb('tree_oak_fall', sc, tx, -0.22, tz, tx * 1.3, {
            tintHex: 0xff9eb5,
            tintMix: 0.72,
          }) ?? makeSakuraTree(tx, tz, sc / 2.5);
        group.add(sakura);
        addAnim(sakura, 'sway', tx * 0.7, 0.75);
      }

      for (const [lx, lz] of [
        [-2.1, 3.8],
        [w + 2.1, 5.2],
      ]) {
        const lantern = tryWorldGlb('lantern', 0.85, lx, -0.22, lz, 0, {
          emissiveHex: 0xffbe0b,
          emissiveIntensity: 0.85,
        });
        if (lantern) {
          group.add(lantern);
        }
      }
      break;
    }

    case 'hotpot':
    case 'tea_house': {
      // Oriental Bamboo & Crimson Lantern Courtyard with real sculpted bamboo clusters!
      for (const [bx, bz] of [
        [-2.8, 0.6],
        [-3.2, 6.2],
        [w + 2.8, 0.6],
        [w + 3.2, 6.2],
        [-4.2, 3.5],
        [w + 4.2, 3.5],
      ]) {
        const bam = tryWorldGlb('bamboo', 2.85, bx, -0.22, bz, bx) ?? makeBambooCluster(bx, bz);
        group.add(bam);
        addAnim(bam, 'sway', bx + bz, 0.9);
      }

      for (const [px, pz] of [
        [-2.3, 3.5],
        [w + 2.3, 5.2],
      ]) {
        const arch = new THREE.Group();
        arch.position.set(px, -0.22, pz);
        const pillar = new THREE.Mesh(G_CYL, clayMat(0xb51736, { roughness: 0.45 }));
        pillar.scale.set(0.14, 2.5, 0.14);
        pillar.position.y = 1.25;
        const arm = new THREE.Mesh(G_BOX, clayMat(0x5c2b1c));
        arm.scale.set(0.65, 0.1, 0.1);
        arm.position.set(px < 0 ? 0.28 : -0.28, 2.38, 0);
        const lantern = new THREE.Mesh(
          G_SPHERE,
          clayMat(0xff4d5a, { emissive: 0xff3b30, emissiveIntensity: 1.45 })
        );
        lantern.scale.set(0.26, 0.34, 0.26);
        lantern.position.set(px < 0 ? 0.52 : -0.52, 2.02, 0);
        arch.add(pillar, arm, lantern);
        group.add(arch);
        addAnim(lantern, 'sway', px, 1.3);
      }
      break;
    }

    case 'nightmarket': {
      // Bustling Neon Night Market Food Street with real sculpted street tents & foodies!
      const stallL =
        tryWorldGlb('tent_open', 2.15, -3.2, -0.22, 3.6, Math.PI / 2, {
          tintHex: 0xff6b6b,
          tintMix: 0.4,
        }) ?? makeNightMarketStall(-3.1, 3.6, Math.PI / 2, 0xff4d5a, 0xffd166);
      const stallR =
        tryWorldGlb('tent_open', 2.15, w + 3.2, -0.22, 4.4, -Math.PI / 2, {
          tintHex: 0x4cc9f0,
          tintMix: 0.4,
        }) ?? makeNightMarketStall(w + 3.1, 4.4, -Math.PI / 2, 0x3a86ff, 0xfffdf8);
      group.add(stallL, stallR);

      // Glowing neon strips above both night market tents (Bloom catches these!)
      for (const [nx, nz, col] of [
        [-3.2, 3.6, 0x00f5d4],
        [w + 3.2, 4.4, 0xff4d8d],
      ] as const) {
        const neon = new THREE.Mesh(
          G_BOX,
          clayMat(col, { emissive: col, emissiveIntensity: 2.0, roughness: 0.15 })
        );
        neon.scale.set(0.1, 0.22, 1.6);
        neon.position.set(nx + (nx < 0 ? 0.85 : -0.85), 2.15, nz);
        group.add(neon);
      }

      const foodie =
        tryWorldGlb('char_male', 1.15, -2.0, -0.22, 3.8, Math.PI / 2) ??
        (() => {
          const f = makeMiniDiner(0xffbe0b, 0x3a86ff, Math.PI / 2);
          f.position.set(-2.1, -0.22, 3.8);
          return f;
        })();
      group.add(foodie);
      addAnim(foodie, 'diner', 1.1);
      break;
    }

    case 'highway': {
      // Speeding real glossy sculpted Kenney Taxi & Sports Hatchback + guardrails!
      const railMat = metalMat(0xcbd5e1, 0.35, 0.78);
      for (const rx of [-2.2, w + 2.2]) {
        const rail = new THREE.Mesh(G_BOX, railMat);
        rail.scale.set(0.14, 0.32, 32);
        rail.position.set(rx, 0.04, h / 2);
        group.add(rail);
      }

      const taxi = tryWorldGlb('taxi', 1.18, -3.6, -0.2, -6, 0) ?? makeHighwayCar(-3.6, -6, 0xffbe0b);
      const mintCar =
        tryWorldGlb('hatchback', 1.12, w + 3.6, -0.2, 4, 0) ?? makeHighwayCar(w + 3.6, 4, 0x2ec4b6);
      group.add(taxi, mintCar);
      addAnim(taxi, 'car', 0, 11.5);
      addAnim(mintCar, 'car', 1.5, 14.2);
      break;
    }

    case 'portal': {
      // Floating Cosmic Lab: real sculpted stone pylons + levitating glowing cyan/orange crystal spires!
      const cPositions: Array<[number, number, number]> = [
        [-2.8, 1.2, 0x00d9ff],
        [-3.1, 6.0, 0xff7b00],
        [w + 2.8, 1.2, 0xff7b00],
        [w + 3.1, 6.0, 0x00d9ff],
        [3.5, -2.0, 0x8338ec],
        [10.5, -2.0, 0x00d9ff],
      ];
      for (let i = 0; i < cPositions.length; i++) {
        const [cx, cz, col] = cPositions[i];
        const colBase = tryWorldGlb('statue_column', 1.45, cx, -0.22, cz, i, {
          tintHex: 0x3b2f63,
          tintMix: 0.65,
        });
        if (colBase) group.add(colBase);
        const spire = new THREE.Group();
        spire.position.set(cx, 1.45, cz);
        const crystal = new THREE.Mesh(
          G_OCTA,
          clayMat(col, { emissive: col, emissiveIntensity: 1.75, roughness: 0.12 })
        );
        crystal.scale.set(0.38, 0.72, 0.38);
        const ring = new THREE.Mesh(
          G_TORUS,
          clayMat(0xffffff, { emissive: col, emissiveIntensity: 1.8, roughness: 0.1 })
        );
        ring.rotation.x = Math.PI / 2;
        ring.scale.set(0.68, 0.68, 0.12);
        spire.add(crystal, ring);
        group.add(spire);
        addAnim(spire, 'spin_float', i * 1.1, 1.0);
      }
      break;
    }

    case 'ice': {
      // Polar Snow Village: real sculpted snow pines, snowman, reindeer, turquoise icebergs & real sculpted penguins!
      for (const [px, pz, sc] of [
        [-3.2, 0.6, 2.7],
        [-3.5, 6.0, 2.35],
        [w + 3.2, 0.6, 2.7],
        [w + 3.5, 6.0, 2.35],
      ] as const) {
        const pine = tryWorldGlb('tree_snow_a', sc, px, -0.22, pz, px) ?? makeSnowPine(px, pz, sc / 2.4);
        group.add(pine);
      }

      const smL = tryWorldGlb('snowman', 1.65, -2.3, -0.22, 3.6, Math.PI / 3) ?? makeSnowman(-2.3, 3.6, Math.PI / 3);
      const smR = tryWorldGlb('reindeer', 1.55, w + 2.45, -0.22, 4.9, -Math.PI / 2.5) ?? makeSnowman(w + 2.4, 4.8, -Math.PI / 3);
      group.add(smL, smR);

      const iceMat = glossyMat(0x72efdd, 0.18);
      for (const [ix, iz, sx, sy] of [
        [6.5, -2.1, 1.1, 0.95],
        [6.5, h + 1.6, 0.95, 0.78],
        [-4.2, 3.2, 0.85, 0.9],
      ] as const) {
        const berg = new THREE.Mesh(G_CONE, iceMat);
        berg.scale.set(sx, sy, sx * 0.85);
        berg.position.set(ix, sy * 0.35 - 0.18, iz);
        berg.castShadow = true;
        group.add(berg);
      }

      const pg1 =
        tryWorldGlb('animal_penguin', 0.95, -2.2, -0.22, 5.4, Math.PI / 2) ??
        makeBystanderPenguin(-2.2, 5.4, Math.PI / 2);
      const pg2 =
        tryWorldGlb('animal_penguin', 0.95, w + 2.2, -0.22, 3.4, -Math.PI / 2) ??
        makeBystanderPenguin(w + 2.2, 3.4, -Math.PI / 2);
      group.add(pg1, pg2);
      addAnim(pg1, 'penguin', 0.3);
      addAnim(pg2, 'penguin', 2.0);
      break;
    }

    case 'volcano': {
      // Obsidian Volcanic Crater: real sculpted basalt spires, glowing outer magma & flickering braziers!
      const magmaOuter = new THREE.Mesh(
        new THREE.PlaneGeometry(2.5, 26),
        clayMat(0xff4500, { emissive: 0xff3b00, emissiveIntensity: 1.5, roughness: 0.25 })
      );
      magmaOuter.rotation.x = -Math.PI / 2;
      magmaOuter.position.set(6.5, -0.2, h / 2);
      group.add(magmaOuter);

      const basalt = clayMat(0x2a242b, { roughness: 0.9 });
      for (const [sx, sz, r, ht] of [
        [-3.2, 0.6, 0.85, 2.5],
        [-3.6, 5.8, 0.95, 2.8],
        [w + 3.2, 0.6, 0.9, 2.6],
        [w + 3.6, 5.8, 0.85, 2.4],
        [2.2, -2.0, 0.75, 2.0],
        [11.8, -2.0, 0.8, 2.1],
      ] as const) {
        const rock = tryWorldGlb('rock_tall', ht, sx, -0.22, sz, sx + sz, {
          tintHex: 0x261d26,
          tintMix: 0.78,
        });
        if (rock) {
          group.add(rock);
        } else {
          const spire = new THREE.Mesh(G_CONE, basalt);
          spire.scale.set(r, ht, r);
          spire.position.set(sx, ht * 0.45 - 0.22, sz);
          group.add(spire);
        }
      }

      for (const [bx, bz] of [
        [-2.2, 2.4],
        [-2.2, 5.6],
        [w + 2.2, 2.4],
        [w + 2.2, 5.6],
      ]) {
        const { group: bGroup, flame } = makeVolcanoBrazier(bx, bz);
        group.add(bGroup);
        addAnim(flame, 'flame', bx + bz, 1.0);
      }
      break;
    }

    case 'finale': {
      // Grand Royal Celebration Floating Plaza: real sculpted triumphal columns, bobbing balloons & VIP diners!
      const carpet = new THREE.Mesh(
        new THREE.PlaneGeometry(3.2, 4.5),
        clayMat(0xc1121f, { roughness: 0.7 })
      );
      carpet.rotation.x = -Math.PI / 2;
      carpet.position.set(w / 2, -0.22, h + 2.2);
      group.add(carpet);

      const goldMat = metalMat(0xffd166, 0.2, 0.88);
      for (const [cx, cz] of [
        [-2.6, 0.8],
        [-2.6, 6.4],
        [w + 2.6, 0.8],
        [w + 2.6, 6.4],
      ]) {
        const col =
          tryWorldGlb('statue_column', 2.35, cx, -0.22, cz, cx, {
            tintHex: 0xfff5e4,
            tintMix: 0.6,
          }) ??
          (() => {
            const c = new THREE.Mesh(G_CYL, clayMat(0xfff5e4, { roughness: 0.4 }));
            c.scale.set(0.28, 2.4, 0.28);
            c.position.set(cx, 0.98, cz);
            return c;
          })();
        const orb = new THREE.Mesh(G_OCTA, goldMat);
        orb.scale.setScalar(0.32);
        orb.position.set(cx, 2.45, cz);
        group.add(col, orb);
        addAnim(orb, 'spin_float', cx + cz, 1.2);
      }

      const bCols = [0xff4d6d, 0xffbe0b, 0x4cc9f0, 0x9b5de5];
      const bCoords: Array<[number, number]> = [
        [-3.9, 2.2],
        [-3.9, 5.2],
        [w + 3.9, 2.2],
        [w + 3.9, 5.2],
      ];
      for (let i = 0; i < bCoords.length; i++) {
        const bln = makePartyBalloon(bCoords[i][0], bCoords[i][1], bCols[i]);
        group.add(bln);
        addAnim(bln, 'balloon', i * 1.4, 1.0);
      }

      const vip = tryWorldGlb('char_female', 1.15, -2.5, -0.22, 3.6, Math.PI / 2);
      if (vip) {
        group.add(vip);
        addAnim(vip, 'diner', 0.6);
      }
      break;
    }
  }

  // Subtle cohesive ambient trim accent around outer ground perimeter
  void pal;

  return {
    group,
    update(dt: number, nowSec: number, celebrating: boolean) {
      for (const a of anims) {
        switch (a.kind) {
          case 'sway':
            a.obj.rotation.z = Math.sin(nowSec * 1.8 * a.speed + a.phase) * 0.055;
            break;
          case 'bob':
            a.obj.position.y = a.baseY + Math.sin(nowSec * 2.1 * a.speed + a.phase) * 0.06;
            a.obj.rotation.z = Math.sin(nowSec * 1.5 + a.phase) * 0.05;
            break;
          case 'spin_float':
            a.obj.rotation.y = nowSec * 1.1 * a.speed + a.phase;
            a.obj.position.y = a.baseY + Math.sin(nowSec * 2.2 + a.phase) * 0.14;
            break;
          case 'penguin':
            a.obj.rotation.z = Math.sin(nowSec * (celebrating ? 12 : 4.5) + a.phase) * 0.16;
            a.obj.position.y = a.baseY + (celebrating ? Math.abs(Math.sin(nowSec * 12 + a.phase)) * 0.22 : 0);
            break;
          case 'diner':
            a.obj.position.y =
              a.baseY + (celebrating ? Math.abs(Math.sin(nowSec * 14 + a.phase)) * 0.24 : Math.sin(nowSec * 2.5 + a.phase) * 0.025);
            break;
          case 'car':
            a.obj.position.z += dt * a.speed;
            if (a.obj.position.z > 16) a.obj.position.z = -12;
            break;
          case 'flame': {
            const flick = 0.85 + Math.sin(nowSec * 18 + a.phase) * 0.22;
            a.obj.scale.set(0.3, 0.65 * flick, 0.3);
            break;
          }
          case 'balloon':
            a.obj.position.y = a.baseY + Math.sin(nowSec * 1.6 + a.phase) * 0.24;
            a.obj.rotation.z = Math.sin(nowSec * 1.2 + a.phase) * 0.06;
            break;
        }
      }
    },
  };
}
