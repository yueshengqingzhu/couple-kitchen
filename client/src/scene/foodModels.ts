import * as THREE from 'three';
import {
  resolveCookwareResult,
  type CookwareItem,
  type DishComponent,
  type IngredientItem,
  type IngredientType,
  type Item,
  type PlateItem,
} from '@couple-kitchen/shared';
import { clayMat } from './materials.js';

function addMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos: [number, number, number] = [0, 0, 0],
  rot: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1]
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  m.scale.set(scale[0], scale[1], scale[2]);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

// Reusable base geometries for lightweight 60fps mobile rendering
const G_SPHERE = new THREE.SphereGeometry(1, 14, 10);
const G_CYL = new THREE.CylinderGeometry(1, 1, 1, 16);
const G_BOX = new THREE.BoxGeometry(1, 1, 1);
const G_TORUS = new THREE.TorusGeometry(1, 0.24, 10, 18);
const G_CONE = new THREE.ConeGeometry(1, 1, 12);

export function buildIngredient3D(type: IngredientType, state: 'raw' | 'chopped' | 'cooked' | 'burnt'): THREE.Group {
  const g = new THREE.Group();

  if (state === 'chopped') {
    const pieces: Array<[number, number, number, number]> = [
      [-0.12, 0.04, -0.08, 0.3],
      [0.12, 0.04, -0.05, -0.4],
      [0.0, 0.04, 0.11, 0.8],
    ];
    for (const [px, py, pz, ry] of pieces) {
      const sub = buildSingleIngredientPiece(type, true);
      sub.position.set(px, py, pz);
      sub.rotation.y = ry;
      sub.scale.setScalar(0.56);
      g.add(sub);
    }
    return g;
  }

  g.add(buildSingleIngredientPiece(type, false));
  return g;
}

function buildSingleIngredientPiece(type: IngredientType, sliced: boolean): THREE.Group {
  const g = new THREE.Group();

  switch (type) {
    case 'bun': {
      // Toasted sesame burger bun (bottom + domed top + sesame dots)
      addMesh(g, G_CYL, clayMat(0xe9a356), [0, 0.06, 0], [0, 0, 0], [0.24, 0.1, 0.24]);
      addMesh(g, G_SPHERE, clayMat(0xf4a853), [0, 0.11, 0], [0, 0, 0], [0.24, 0.14, 0.24]);
      const sesame = clayMat(0xfff6dd, { roughness: 0.4 });
      for (const [sx, sz] of [
        [-0.08, -0.06],
        [0.09, -0.04],
        [0, 0.08],
        [-0.04, 0.04],
        [0.05, 0.06],
      ]) {
        addMesh(g, G_SPHERE, sesame, [sx, 0.22, sz], [0, 0, 0], [0.025, 0.015, 0.018]);
      }
      break;
    }
    case 'patty': {
      const color = sliced ? 0xd85c54 : 0xc44943;
      addMesh(g, G_CYL, clayMat(color, { roughness: 0.72 }), [0, 0.07, 0], [0, 0, 0], [0.23, 0.12, 0.23]);
      // Little fat marbling specks
      addMesh(g, G_SPHERE, clayMat(0xf7c9c2), [0.07, 0.13, 0.04], [0, 0, 0], [0.04, 0.015, 0.03]);
      addMesh(g, G_SPHERE, clayMat(0xf7c9c2), [-0.08, 0.13, -0.05], [0, 0, 0], [0.035, 0.015, 0.025]);
      break;
    }
    case 'lettuce': {
      const mat = clayMat(0x63d442, { roughness: 0.55 });
      const light = clayMat(0x9ef01a, { roughness: 0.5 });
      addMesh(g, G_SPHERE, mat, [0, 0.12, 0], [0, 0, 0], [0.22, 0.16, 0.22]);
      addMesh(g, G_SPHERE, light, [0.1, 0.15, 0.08], [0, 0, 0], [0.13, 0.1, 0.13]);
      addMesh(g, G_SPHERE, light, [-0.1, 0.14, -0.07], [0, 0, 0], [0.12, 0.09, 0.12]);
      break;
    }
    case 'tomato': {
      if (sliced) {
        addMesh(g, G_CYL, clayMat(0xe63946, { roughness: 0.35 }), [0, 0.05, 0], [0, 0, 0], [0.23, 0.08, 0.23]);
        addMesh(g, G_CYL, clayMat(0xff758f, { roughness: 0.3 }), [0, 0.095, 0], [0, 0, 0], [0.17, 0.015, 0.17]);
      } else {
        addMesh(g, G_SPHERE, clayMat(0xef233c, { roughness: 0.35 }), [0, 0.15, 0], [0, 0, 0], [0.21, 0.18, 0.21]);
        addMesh(g, G_CONE, clayMat(0x38b000), [0, 0.33, 0], [Math.PI, 0, 0], [0.09, 0.07, 0.09]);
      }
      break;
    }
    case 'egg': {
      addMesh(g, G_SPHERE, clayMat(0xfff5e4, { roughness: 0.38 }), [0, 0.15, 0], [0, 0, 0], [0.16, 0.21, 0.16]);
      addMesh(g, G_SPHERE, clayMat(0xf4d3b0, { roughness: 0.4 }), [0.09, 0.13, 0.07], [0, 0, 0], [0.13, 0.17, 0.13]);
      break;
    }
    case 'rice': {
      // Cute burlap/cream rice sack
      addMesh(g, G_BOX, clayMat(0xfaf3e0, { roughness: 0.8 }), [0, 0.12, 0], [0, 0.15, 0], [0.34, 0.22, 0.26]);
      addMesh(g, G_BOX, clayMat(0xe63946), [0, 0.23, 0], [0, 0.15, 0], [0.22, 0.03, 0.14]);
      break;
    }
    case 'salmon': {
      addMesh(g, G_BOX, clayMat(0xff7d54, { roughness: 0.42 }), [0, 0.09, 0], [0, 0.2, 0], [0.38, 0.13, 0.22]);
      const stripe = clayMat(0xffe1d6, { roughness: 0.4 });
      for (const sx of [-0.1, 0, 0.1]) {
        addMesh(g, G_BOX, stripe, [sx, 0.16, 0], [0, 0.45, 0], [0.03, 0.015, 0.21]);
      }
      break;
    }
    case 'cucumber': {
      addMesh(g, G_CYL, clayMat(0x2d6a4f, { roughness: 0.45 }), [0, 0.09, 0], [0, 0, Math.PI / 2], [0.1, 0.42, 0.1]);
      addMesh(g, G_CYL, clayMat(0xb7e4c7), [0.215, 0.09, 0], [0, 0, Math.PI / 2], [0.075, 0.02, 0.075]);
      break;
    }
    case 'nori': {
      addMesh(g, G_BOX, clayMat(0x163829, { roughness: 0.78 }), [0, 0.03, 0], [0, 0.1, 0], [0.4, 0.04, 0.34]);
      break;
    }
    case 'beef': {
      // Rolled marbled hotpot beef slices
      for (const ox of [-0.1, 0.02, 0.13]) {
        addMesh(g, G_CYL, clayMat(0xb51736, { roughness: 0.55 }), [ox, 0.09, 0], [Math.PI / 2, 0, 0.2], [0.08, 0.26, 0.08]);
        addMesh(g, G_CYL, clayMat(0xffd6e0), [ox, 0.09, 0.135], [Math.PI / 2, 0, 0.2], [0.045, 0.01, 0.045]);
      }
      break;
    }
    case 'mushroom': {
      addMesh(g, G_CYL, clayMat(0xefe6dd, { roughness: 0.7 }), [0, 0.08, 0], [0, 0, 0], [0.09, 0.15, 0.09]);
      addMesh(g, G_SPHERE, clayMat(0x8d5b4c, { roughness: 0.6 }), [0, 0.18, 0], [0, 0, 0], [0.2, 0.13, 0.2]);
      break;
    }
    case 'shrimp': {
      addMesh(g, G_TORUS, clayMat(0xff9ebb, { roughness: 0.42 }), [0, 0.09, 0], [Math.PI / 2, 0, 0], [0.16, 0.16, 0.18]);
      addMesh(g, G_SPHERE, clayMat(0xff5c8a), [0.14, 0.09, 0.05], [0, 0, 0], [0.07, 0.07, 0.07]);
      break;
    }
  }
  return g;
}

function buildPlateDishVisual(contents: DishComponent[]): THREE.Group {
  const g = new THREE.Group();
  const has = (c: DishComponent) => contents.includes(c);

  // Burger layered stack (looks mouth-watering!)
  if (has('bun') || has('patty_cooked') || has('lettuce_chopped')) {
    let y = 0.05;
    if (has('bun')) {
      addMesh(g, G_CYL, clayMat(0xe9a356), [0, y, 0], [0, 0, 0], [0.24, 0.07, 0.24]);
      y += 0.06;
    }
    if (has('lettuce_chopped')) {
      addMesh(g, G_CYL, clayMat(0x70e000), [0, y, 0], [0, 0.3, 0], [0.27, 0.045, 0.27]);
      y += 0.04;
    }
    if (has('patty_cooked')) {
      addMesh(g, G_CYL, clayMat(0x5c2c16, { roughness: 0.72 }), [0, y, 0], [0, 0, 0], [0.25, 0.08, 0.25]);
      // Melted cheese corner
      addMesh(g, G_BOX, clayMat(0xffbe0b, { roughness: 0.45 }), [0, y + 0.045, 0], [0, 0.7, 0], [0.34, 0.025, 0.34]);
      y += 0.08;
    }
    if (has('tomato_chopped')) {
      addMesh(g, G_CYL, clayMat(0xef233c, { roughness: 0.35 }), [0, y, 0], [0, 0, 0], [0.22, 0.045, 0.22]);
      y += 0.045;
    }
    if (has('bun')) {
      addMesh(g, G_SPHERE, clayMat(0xf4a853), [0, y, 0], [0, 0, 0], [0.24, 0.13, 0.24]);
      const sesame = clayMat(0xfff6dd, { roughness: 0.4 });
      for (const [sx, sz] of [[-0.08, -0.05], [0.08, -0.04], [0, 0.07], [0.04, 0.02]]) {
        addMesh(g, G_SPHERE, sesame, [sx, y + 0.11, sz], [0, 0, 0], [0.022, 0.012, 0.016]);
      }
    }
    return g;
  }

  // Sushi rolls (3 cute cylindrical maki rolls!)
  if (has('nori') || has('salmon_chopped') || has('cucumber_chopped')) {
    const offsets: Array<[number, number]> = [
      [-0.13, 0.05],
      [0.13, 0.05],
      [0, -0.11],
    ];
    for (const [ox, oz] of offsets) {
      if (has('nori')) {
        addMesh(g, G_CYL, clayMat(0x163829, { roughness: 0.75 }), [ox, 0.09, oz], [0, 0, 0], [0.11, 0.13, 0.11]);
      }
      if (has('rice_cooked')) {
        addMesh(g, G_CYL, clayMat(0xfffdf7, { roughness: 0.55 }), [ox, 0.105, oz], [0, 0, 0], [0.092, 0.115, 0.092]);
      }
      if (has('salmon_chopped')) {
        addMesh(g, G_BOX, clayMat(0xff7d54, { roughness: 0.38 }), [ox, 0.165, oz], [0, 0.25, 0], [0.15, 0.045, 0.1]);
      }
      if (has('cucumber_chopped')) {
        addMesh(g, G_CYL, clayMat(0x52b788), [ox, 0.16, oz], [0, 0, 0], [0.045, 0.05, 0.045]);
      }
    }
    return g;
  }

  // Tomato-egg rice / soup / hotpots (steaming bowls!)
  if (has('tomato_egg_soup') || has('tomato_beef_hotpot') || has('mushroom_shrimp_hotpot') || has('deluxe_hotpot')) {
    const brothColor = has('tomato_egg_soup')
      ? 0xff6b4a
      : has('mushroom_shrimp_hotpot')
        ? 0xe9c46a
        : 0xc1121f;
    // Deep ceramic bowl
    addMesh(g, G_CYL, clayMat(0xf8f9fa, { roughness: 0.3 }), [0, 0.1, 0], [0, 0, 0], [0.27, 0.16, 0.27]);
    // Broth surface
    addMesh(g, G_CYL, clayMat(brothColor, { roughness: 0.22 }), [0, 0.175, 0], [0, 0, 0], [0.24, 0.02, 0.24]);
    // Toppings floating in broth
    if (has('tomato_egg_soup')) {
      addMesh(g, G_SPHERE, clayMat(0xffe66d), [-0.07, 0.19, 0.03], [0, 0, 0], [0.09, 0.03, 0.06]);
      addMesh(g, G_SPHERE, clayMat(0xffe66d), [0.08, 0.19, -0.05], [0, 0, 0], [0.07, 0.03, 0.06]);
      addMesh(g, G_SPHERE, clayMat(0x38b000), [0.02, 0.2, 0.08], [0, 0, 0], [0.035, 0.02, 0.035]);
    } else {
      if (has('tomato_beef_hotpot') || has('deluxe_hotpot')) {
        addMesh(g, G_BOX, clayMat(0x8d2b2b), [-0.08, 0.2, -0.03], [0.2, 0.5, 0], [0.14, 0.04, 0.09]);
        addMesh(g, G_CYL, clayMat(0xef233c), [0.08, 0.195, -0.07], [0, 0, 0], [0.07, 0.03, 0.07]);
      }
      if (has('mushroom_shrimp_hotpot') || has('deluxe_hotpot')) {
        addMesh(g, G_SPHERE, clayMat(0xff9ebb), [0.07, 0.2, 0.07], [0, 0, 0], [0.075, 0.05, 0.075]);
        addMesh(g, G_SPHERE, clayMat(0x8d5b4c), [-0.05, 0.2, 0.09], [0, 0, 0], [0.065, 0.045, 0.065]);
      }
    }
    return g;
  }

  // Tomato-egg rice / plain rice / stir-fry
  if (has('rice_cooked')) {
    addMesh(g, G_SPHERE, clayMat(0xfffdf7, { roughness: 0.55 }), [-0.04, 0.08, 0], [0, 0, 0], [0.21, 0.14, 0.21]);
  }
  if (has('stir_fry_tomato_egg')) {
    addMesh(g, G_SPHERE, clayMat(0xffbe0b, { roughness: 0.35 }), [0.08, 0.13, 0.04], [0, 0, 0], [0.13, 0.08, 0.12]);
    addMesh(g, G_SPHERE, clayMat(0xe63946, { roughness: 0.35 }), [-0.02, 0.14, 0.09], [0, 0, 0], [0.09, 0.06, 0.09]);
    addMesh(g, G_SPHERE, clayMat(0xffbe0b, { roughness: 0.35 }), [0.03, 0.15, -0.07], [0, 0, 0], [0.1, 0.07, 0.1]);
  }
  if (has('tomato_chopped') && !has('stir_fry_tomato_egg')) {
    addMesh(g, G_CYL, clayMat(0xef233c), [0, 0.07, 0], [0, 0, 0], [0.16, 0.05, 0.16]);
  }
  return g;
}

export function buildPlate3D(plate: PlateItem): THREE.Group {
  const g = new THREE.Group();
  const baseMat = clayMat(plate.dirty ? 0xcab89d : 0xffffff, { roughness: plate.dirty ? 0.8 : 0.22 });
  const rimMat = clayMat(plate.dirty ? 0x9c8465 : 0xe9ecef, { roughness: 0.3 });

  addMesh(g, G_CYL, baseMat, [0, 0.035, 0], [0, 0, 0], [0.33, 0.05, 0.33]);
  addMesh(g, G_TORUS, rimMat, [0, 0.06, 0], [Math.PI / 2, 0, 0], [0.3, 0.3, 0.09]);

  if (plate.dirty) {
    const grime = clayMat(0x7f4f24, { roughness: 0.9 });
    addMesh(g, G_SPHERE, grime, [-0.1, 0.06, -0.04], [0, 0, 0], [0.08, 0.015, 0.06]);
    addMesh(g, G_SPHERE, grime, [0.09, 0.06, 0.08], [0, 0, 0], [0.07, 0.015, 0.07]);
  } else if (plate.contents.length > 0) {
    g.add(buildPlateDishVisual(plate.contents));
  }
  return g;
}

export function buildCookware3D(cw: CookwareItem): THREE.Group {
  const g = new THREE.Group();

  if (cw.cookwareType === 'pan') {
    const iron = clayMat(0x2b2d42, { roughness: 0.45, metalness: 0.35 });
    const handle = clayMat(0x4a3525, { roughness: 0.7 });
    addMesh(g, G_CYL, iron, [0, 0.08, 0], [0, 0, 0], [0.33, 0.12, 0.33]);
    addMesh(g, G_CYL, clayMat(0x1a1b26, { roughness: 0.5 }), [0, 0.135, 0], [0, 0, 0], [0.29, 0.02, 0.29]);
    // Long handle
    addMesh(g, G_BOX, handle, [0.44, 0.13, 0], [0, 0, 0.16], [0.34, 0.06, 0.08]);
  } else {
    const steel = clayMat(0x6c757d, { roughness: 0.35, metalness: 0.45 });
    const rim = clayMat(0xadb5bd, { roughness: 0.3, metalness: 0.5 });
    addMesh(g, G_CYL, steel, [0, 0.16, 0], [0, 0, 0], [0.31, 0.28, 0.31]);
    addMesh(g, G_TORUS, rim, [0, 0.3, 0], [Math.PI / 2, 0, 0], [0.3, 0.3, 0.12]);
    // Twin side handles
    addMesh(g, G_TORUS, rim, [-0.33, 0.22, 0], [0, Math.PI / 2, 0], [0.07, 0.07, 0.09]);
    addMesh(g, G_TORUS, rim, [0.33, 0.22, 0], [0, Math.PI / 2, 0], [0.07, 0.07, 0.09]);
  }

  const contentY = cw.cookwareType === 'pan' ? 0.14 : 0.23;

  if (cw.state === 'burnt') {
    addMesh(g, G_CYL, clayMat(0x141414, { roughness: 0.95 }), [0, contentY, 0], [0, 0, 0], [0.26, 0.06, 0.26]);
  } else if (cw.contents.length > 0) {
    const res = resolveCookwareResult(cw);
    if (res) {
      const dish = buildPlateDishVisual([res]);
      dish.position.y = contentY - 0.05;
      dish.scale.setScalar(0.9);
      g.add(dish);
    } else {
      cw.contents.forEach((tok, idx) => {
        const ing = tok.replace('_chopped', '') as IngredientType;
        const piece = buildIngredient3D(ing, tok.endsWith('_chopped') ? 'chopped' : 'raw');
        const angle = (idx * Math.PI * 2) / Math.max(1, cw.contents.length);
        const rad = cw.contents.length > 1 ? 0.09 : 0;
        piece.position.set(Math.cos(angle) * rad, contentY - 0.02, Math.sin(angle) * rad);
        piece.scale.setScalar(0.68);
        g.add(piece);
      });
    }
  }
  return g;
}

export function buildExtinguisher3D(): THREE.Group {
  const g = new THREE.Group();
  addMesh(g, G_CYL, clayMat(0xe63946, { roughness: 0.32, metalness: 0.2 }), [0, 0.24, 0], [0, 0, 0], [0.14, 0.42, 0.14]);
  addMesh(g, G_SPHERE, clayMat(0xe63946, { roughness: 0.32 }), [0, 0.45, 0], [0, 0, 0], [0.14, 0.1, 0.14]);
  // White instruction label band
  addMesh(g, G_CYL, clayMat(0xf8f9fa, { roughness: 0.5 }), [0, 0.24, 0], [0, 0, 0], [0.145, 0.14, 0.145]);
  // Valve + black horn nozzle
  addMesh(g, G_CYL, clayMat(0x2b2d42, { metalness: 0.5 }), [0, 0.54, 0], [0, 0, 0], [0.05, 0.1, 0.05]);
  addMesh(g, G_CONE, clayMat(0x1f2421, { roughness: 0.6 }), [0.14, 0.48, 0], [0, 0, -Math.PI / 2.2], [0.075, 0.2, 0.075]);
  return g;
}

export function getItemSignature(item: Item): string {
  if (item.kind === 'ingredient') return `ing:${item.ingredient}:${item.state}`;
  if (item.kind === 'plate') return `pl:${item.dirty ? 'd' : 'c'}:${item.contents.join(',')}`;
  if (item.kind === 'cookware') return `cw:${item.cookwareType}:${item.state}:${item.contents.join(',')}`;
  return 'ext';
}

export function buildItem3D(item: Item): THREE.Group {
  if (item.kind === 'ingredient') return buildIngredient3D(item.ingredient, item.state);
  if (item.kind === 'plate') return buildPlate3D(item);
  if (item.kind === 'cookware') return buildCookware3D(item);
  return buildExtinguisher3D();
}
