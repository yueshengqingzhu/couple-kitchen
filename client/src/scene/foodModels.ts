import * as THREE from 'three';
import {
  resolveCookwareResult,
  type CookwareItem,
  type DishComponent,
  type IngredientType,
  type Item,
  type PlateItem,
} from '@couple-kitchen/shared';
import { clayMat, glossyMat, metalMat } from './materials.js';
import { kayKitAssets, type KayKitModelName } from './kaykitAssets.js';

function tryKayKit(name: KayKitModelName, scale = 0.65, yOffset = 0): THREE.Group | null {
  const m = kayKitAssets.clone(name);
  if (!m) return null;
  m.scale.setScalar(scale);
  m.position.y = yOffset;
  return m;
}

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

const G_SPHERE = new THREE.SphereGeometry(1, 18, 14);
const G_CYL = new THREE.CylinderGeometry(1, 1, 1, 20);
const G_BOX = new THREE.BoxGeometry(1, 1, 1);
const G_TORUS = new THREE.TorusGeometry(1, 0.24, 12, 22);
const G_CONE = new THREE.ConeGeometry(1, 1, 14);
const G_CAPSULE = new THREE.CapsuleGeometry(0.5, 0.9, 6, 12);

export function buildIngredient3D(type: IngredientType, state: 'raw' | 'chopped' | 'cooked' | 'burnt'): THREE.Group {
  const g = new THREE.Group();

  // Prefer professionally sculpted KayKit CC0 3D models where available!
  let kkName: KayKitModelName | null = null;
  if (type === 'bun') kkName = 'food_ingredient_bun';
  else if (type === 'patty') {
    kkName =
      state === 'burnt'
        ? 'food_ingredient_burger_trash'
        : state === 'cooked'
          ? 'food_ingredient_burger_cooked'
          : 'food_ingredient_burger_uncooked';
  } else if (type === 'lettuce') {
    kkName = state === 'chopped' ? 'food_ingredient_lettuce_chopped' : 'food_ingredient_lettuce';
  } else if (type === 'tomato') {
    kkName = state === 'chopped' ? 'food_ingredient_tomato_slices' : 'food_ingredient_tomato';
  } else if (type === 'beef') {
    kkName = state === 'chopped' ? 'food_ingredient_steak_pieces' : 'food_ingredient_steak';
  } else if (type === 'cheese') {
    kkName = state === 'chopped' ? 'food_ingredient_cheese_chopped' : 'food_ingredient_cheese';
  }

  if (kkName) {
    const kk = tryKayKit(kkName, state === 'chopped' ? 0.6 : 0.65, 0.01);
    if (kk) {
      g.add(kk);
      return g;
    }
  }

  if (state === 'chopped') {
    const pieces: Array<[number, number, number, number]> = [
      [-0.14, 0.04, -0.09, 0.35],
      [0.14, 0.04, -0.06, -0.45],
      [-0.01, 0.04, 0.13, 0.85],
    ];
    for (const [px, py, pz, ry] of pieces) {
      const sub = buildSingleIngredientPiece(type, true);
      sub.position.set(px, py, pz);
      sub.rotation.y = ry;
      sub.scale.setScalar(0.62);
      g.add(sub);
    }
    return g;
  }

  const single = buildSingleIngredientPiece(type, false);
  single.scale.setScalar(1.14);
  g.add(single);
  return g;
}

function buildSingleIngredientPiece(type: IngredientType, sliced: boolean): THREE.Group {
  const g = new THREE.Group();

  switch (type) {
    case 'bun': {
      addMesh(g, G_CYL, clayMat(0xe59c4d, { roughness: 0.55 }), [0, 0.06, 0], [0, 0, 0], [0.25, 0.09, 0.25]);
      addMesh(g, G_SPHERE, glossyMat(0xf4a649, 0.34), [0, 0.11, 0], [0, 0, 0], [0.25, 0.15, 0.25]);
      const sesame = glossyMat(0xfff7e2, 0.3);
      for (const [sx, sz] of [
        [-0.09, -0.06],
        [0.09, -0.05],
        [0, 0.09],
        [-0.05, 0.04],
        [0.06, 0.06],
        [0.01, -0.08],
      ]) {
        addMesh(g, G_SPHERE, sesame, [sx, 0.235, sz], [0, 0, 0], [0.026, 0.014, 0.018]);
      }
      break;
    }
    case 'patty': {
      const color = sliced ? 0xd9534f : 0xc0392b;
      addMesh(g, G_CYL, clayMat(color, { roughness: 0.6 }), [0, 0.075, 0], [0, 0, 0], [0.24, 0.12, 0.24]);
      const marble = clayMat(0xffd6d2, { roughness: 0.5 });
      for (const [mx, mz] of [[0.07, 0.04], [-0.08, -0.05], [0.01, -0.09]]) {
        addMesh(g, G_SPHERE, marble, [mx, 0.138, mz], [0, 0, 0], [0.042, 0.016, 0.028]);
      }
      break;
    }
    case 'lettuce': {
      const dark = glossyMat(0x4ea832, 0.35);
      const bright = glossyMat(0x80ed29, 0.32);
      addMesh(g, G_SPHERE, dark, [0, 0.12, 0], [0, 0, 0], [0.22, 0.16, 0.22]);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        addMesh(g, G_SPHERE, bright, [Math.cos(a) * 0.12, 0.15, Math.sin(a) * 0.12], [0, 0, 0], [0.11, 0.09, 0.11]);
      }
      break;
    }
    case 'tomato': {
      if (sliced) {
        addMesh(g, G_CYL, glossyMat(0xe63946, 0.18), [0, 0.05, 0], [0, 0, 0], [0.24, 0.08, 0.24]);
        addMesh(g, G_CYL, glossyMat(0xff758f, 0.16), [0, 0.095, 0], [0, 0, 0], [0.18, 0.016, 0.18]);
        for (const [sx, sz] of [[0.07, 0.05], [-0.07, -0.05], [0.06, -0.06], [-0.06, 0.06]]) {
          addMesh(g, G_SPHERE, glossyMat(0xfff3b0, 0.25), [sx, 0.106, sz], [0, 0, 0], [0.02, 0.01, 0.014]);
        }
      } else {
        addMesh(g, G_SPHERE, glossyMat(0xef233c, 0.18), [0, 0.16, 0], [0, 0, 0], [0.22, 0.19, 0.22]);
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2;
          addMesh(g, G_CONE, clayMat(0x2b9348), [Math.cos(a) * 0.05, 0.34, Math.sin(a) * 0.05], [0.9, a, 0], [0.04, 0.1, 0.04]);
        }
      }
      break;
    }
    case 'egg': {
      addMesh(g, G_SPHERE, glossyMat(0xfff6e5, 0.22), [-0.05, 0.15, -0.02], [0, 0, 0.12], [0.14, 0.19, 0.14]);
      addMesh(g, G_SPHERE, glossyMat(0xf5d7b4, 0.24), [0.1, 0.14, 0.07], [0, 0, -0.15], [0.13, 0.18, 0.13]);
      break;
    }
    case 'rice': {
      addMesh(g, G_CAPSULE, clayMat(0xfaf0dc, { roughness: 0.78 }), [0, 0.14, 0], [0, 0.2, Math.PI / 2], [0.19, 0.18, 0.16]);
      addMesh(g, G_BOX, clayMat(0xd62828, { roughness: 0.55 }), [0, 0.23, 0], [0, 0.2, 0], [0.18, 0.03, 0.12]);
      break;
    }
    case 'salmon': {
      addMesh(g, G_BOX, glossyMat(0xff784f, 0.22), [0, 0.09, 0], [0, 0.22, 0], [0.38, 0.14, 0.23]);
      const stripe = glossyMat(0xffe5db, 0.24);
      for (const sx of [-0.11, -0.01, 0.09]) {
        addMesh(g, G_BOX, stripe, [sx, 0.162, 0], [0, 0.45, 0], [0.028, 0.016, 0.22]);
      }
      break;
    }
    case 'cucumber': {
      addMesh(g, G_CAPSULE, glossyMat(0x2d6a4f, 0.26), [0, 0.1, 0], [0, 0.2, Math.PI / 2], [0.13, 0.26, 0.13]);
      addMesh(g, G_CYL, glossyMat(0xc7f9cc, 0.25), [0.22, 0.1, -0.04], [0, 0.2, Math.PI / 2], [0.07, 0.02, 0.07]);
      break;
    }
    case 'nori': {
      addMesh(g, G_BOX, clayMat(0x163829, { roughness: 0.72 }), [0, 0.03, 0], [0, 0.12, 0], [0.4, 0.038, 0.34]);
      addMesh(g, G_BOX, clayMat(0x1e4a37, { roughness: 0.72 }), [0.02, 0.062, -0.02], [0, -0.08, 0], [0.38, 0.03, 0.32]);
      break;
    }
    case 'beef': {
      for (const [ox, oz] of [[-0.1, 0.02], [0.02, -0.03], [0.13, 0.03]]) {
        addMesh(g, G_CYL, glossyMat(0xb51736, 0.32), [ox, 0.09, oz], [Math.PI / 2, 0, 0.22], [0.085, 0.26, 0.085]);
        addMesh(g, G_CYL, clayMat(0xffd6e0), [ox, 0.09, oz + 0.135], [Math.PI / 2, 0, 0.22], [0.046, 0.012, 0.046]);
      }
      break;
    }
    case 'mushroom': {
      addMesh(g, G_CYL, clayMat(0xf5ebe0, { roughness: 0.65 }), [0, 0.08, 0], [0, 0, 0], [0.095, 0.16, 0.095]);
      addMesh(g, G_SPHERE, glossyMat(0x8d5b4c, 0.35), [0, 0.19, 0], [0, 0, 0], [0.22, 0.14, 0.22]);
      break;
    }
    case 'shrimp': {
      addMesh(g, G_TORUS, glossyMat(0xff8fab, 0.22), [0, 0.095, 0], [Math.PI / 2, 0, 0], [0.165, 0.165, 0.2]);
      addMesh(g, G_CONE, glossyMat(0xff4d6d, 0.22), [0.15, 0.095, 0.06], [0, 0, -Math.PI / 3], [0.075, 0.14, 0.075]);
      break;
    }
    case 'dough': {
      addMesh(g, G_SPHERE, clayMat(0xfaedcd, { roughness: 0.72 }), [0, 0.13, 0], [0, 0, 0], [0.24, 0.15, 0.24]);
      addMesh(g, G_SPHERE, clayMat(0xfefae0, { roughness: 0.78 }), [0.04, 0.2, 0.02], [0, 0, 0], [0.12, 0.06, 0.12]);
      break;
    }
    case 'cheese': {
      addMesh(g, G_BOX, glossyMat(0xffc300, 0.3), [0, 0.11, 0], [0, 0.35, 0], [0.28, 0.14, 0.22]);
      break;
    }
  }
  return g;
}

function buildPlateDishVisual(contents: DishComponent[]): THREE.Group {
  const g = new THREE.Group();
  const has = (c: DishComponent) => contents.includes(c);

  // Oven-baked golden pizzas (Margherita & Beef Cheese Pizza!)
  if (has('margherita_pizza') || has('beef_pizza')) {
    addMesh(g, G_CYL, clayMat(0xe09f3e, { roughness: 0.56 }), [0, 0.065, 0], [0, 0, 0], [0.3, 0.048, 0.3]);
    addMesh(g, G_TORUS, clayMat(0xd48c2e, { roughness: 0.52 }), [0, 0.088, 0], [Math.PI / 2, 0, 0], [0.28, 0.28, 0.09]);
    if (has('margherita_pizza')) {
      addMesh(g, G_CYL, glossyMat(0xe63946, 0.2), [0, 0.092, 0], [0, 0, 0], [0.25, 0.015, 0.25]);
      for (const [mx, mz] of [[-0.09, -0.06], [0.09, -0.04], [-0.02, 0.1], [0.08, 0.08]]) {
        addMesh(g, G_CYL, glossyMat(0xfff8eb, 0.22), [mx, 0.106, mz], [0, 0, 0], [0.068, 0.016, 0.068]);
      }
      for (const [bx, bz] of [[-0.02, -0.01], [0.06, -0.09], [-0.1, 0.06]]) {
        addMesh(g, G_SPHERE, glossyMat(0x40916c, 0.28), [bx, 0.118, bz], [0, 0.5, 0], [0.05, 0.014, 0.03]);
      }
    } else {
      addMesh(g, G_CYL, glossyMat(0xffbe0b, 0.22), [0, 0.092, 0], [0, 0, 0], [0.25, 0.015, 0.25]);
      for (const [bx, bz, ry] of [[-0.09, -0.06, 0.4], [0.09, -0.04, -0.5], [0, 0.09, 0.2], [-0.07, 0.07, 1.1]]) {
        addMesh(g, G_BOX, glossyMat(0x7f2b20, 0.3), [bx, 0.11, bz], [0, ry, 0], [0.11, 0.03, 0.065]);
      }
    }
    return g;
  }

  // Steamed Dim Sum Dumplings (Xiaolongbao & Jade Shrimp Dumplings!)
  if (has('xiaolongbao') || has('shrimp_dumpling')) {
    const isShrimp = has('shrimp_dumpling');
    const skinMat = glossyMat(isShrimp ? 0xd8f3dc : 0xfffdf8, 0.24);
    for (const [dx, dz] of [[-0.12, 0.07], [0.12, 0.07], [0, -0.11]]) {
      addMesh(g, G_SPHERE, skinMat, [dx, 0.115, dz], [0, 0, 0], [0.115, 0.095, 0.115]);
      if (isShrimp) {
        addMesh(g, G_SPHERE, glossyMat(0xff8fab, 0.2), [dx, 0.14, dz], [0, 0, 0], [0.055, 0.04, 0.055]);
      } else {
        addMesh(g, G_CONE, clayMat(0xe6ccb2, { roughness: 0.55 }), [dx, 0.205, dz], [0, 0, 0], [0.045, 0.055, 0.045]);
      }
    }
    return g;
  }

  // Use sculpted KayKit complete burger / stew models for finished classic dishes!
  if (has('bun') && has('patty_cooked')) {
    const isGarden = has('lettuce_chopped') && has('tomato_chopped');
    const kk = tryKayKit(isGarden ? 'food_burger' : 'food_vegetableburger', 0.68, 0.05);
    if (kk) {
      g.add(kk);
      if (isGarden) {
        // Cute couple heart flag toothpick on top of the sculpted KayKit burger!
        addMesh(g, G_CYL, clayMat(0xe6ccb2), [0.02, 0.56, 0], [0, 0, -0.1], [0.012, 0.16, 0.012]);
        addMesh(g, G_BOX, glossyMat(0xff4d6d, 0.22), [0.075, 0.61, 0], [0, 0, -0.06], [0.1, 0.07, 0.018]);
      }
      return g;
    }
  }

  if (has('tomato_egg_soup') || has('tomato_beef_hotpot') || has('mushroom_shrimp_hotpot') || has('deluxe_hotpot')) {
    const kk = tryKayKit('stew_bowl', 0.62, 0.04);
    if (kk) {
      g.add(kk);
      // Tint broth top accent so players instantly tell soup vs tomato-beef vs mushroom vs deluxe!
      const brothCol = has('tomato_egg_soup')
        ? 0xff6b35
        : has('mushroom_shrimp_hotpot')
          ? 0xe9c46a
          : 0xc1121f;
      addMesh(g, G_CYL, glossyMat(brothCol, 0.14), [0, 0.23, 0], [0, 0, 0], [0.22, 0.02, 0.22]);
      if (has('deluxe_hotpot') || has('mushroom_shrimp_hotpot')) {
        addMesh(g, G_SPHERE, glossyMat(0xff8fab, 0.2), [0.07, 0.25, 0.06], [0, 0, 0], [0.07, 0.05, 0.07]);
      }
      if (has('tomato_egg_soup')) {
        addMesh(g, G_SPHERE, glossyMat(0xffe66d, 0.2), [-0.05, 0.25, 0.02], [0, 0, 0], [0.09, 0.03, 0.06]);
      }
      return g;
    }
  }

  // Gourmet Layered Burger (fallback / partial burger assembly)
  if (has('bun') || has('patty_cooked') || has('lettuce_chopped')) {
    let y = 0.06;
    if (has('bun')) {
      addMesh(g, G_CYL, clayMat(0xe59c4d, { roughness: 0.55 }), [0, y, 0], [0, 0, 0], [0.26, 0.075, 0.26]);
      y += 0.065;
    }
    if (has('lettuce_chopped')) {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        addMesh(g, G_SPHERE, glossyMat(0x70e000, 0.3), [Math.cos(a) * 0.18, y, Math.sin(a) * 0.18], [0, 0, 0], [0.11, 0.04, 0.11]);
      }
      y += 0.045;
    }
    if (has('patty_cooked')) {
      addMesh(g, G_CYL, glossyMat(0x5c2c16, 0.38), [0, y, 0], [0, 0, 0], [0.27, 0.09, 0.27]);
      // Char grill lines
      for (const gx of [-0.08, 0, 0.08]) {
        addMesh(g, G_BOX, clayMat(0x2a1207), [gx, y + 0.047, 0], [0, 0.4, 0], [0.02, 0.008, 0.38]);
      }
      // Glossy melted cheddar cheese square draping over corners!
      addMesh(g, G_BOX, glossyMat(0xffbe0b, 0.24), [0, y + 0.052, 0], [0, 0.65, 0], [0.38, 0.028, 0.38]);
      y += 0.085;
    }
    if (has('tomato_chopped')) {
      addMesh(g, G_CYL, glossyMat(0xef233c, 0.18), [0, y, 0], [0, 0, 0], [0.23, 0.05, 0.23]);
      y += 0.048;
    }
    if (has('bun')) {
      addMesh(g, G_SPHERE, glossyMat(0xf4a649, 0.3), [0, y, 0], [0, 0, 0], [0.26, 0.145, 0.26]);
      const sesame = glossyMat(0xfff7e2, 0.28);
      for (const [sx, sz] of [[-0.09, -0.05], [0.09, -0.04], [0, 0.08], [0.04, 0.02], [-0.04, 0.06]]) {
        addMesh(g, G_SPHERE, sesame, [sx, y + 0.128, sz], [0, 0, 0], [0.024, 0.014, 0.017]);
      }
      // Cute couple-themed heart toothpick flag on deluxe Garden Burger!
      if (has('lettuce_chopped') && has('tomato_chopped')) {
        addMesh(g, G_CYL, clayMat(0xe6ccb2), [0.02, y + 0.21, 0], [0, 0, -0.12], [0.012, 0.18, 0.012]);
        addMesh(g, G_BOX, glossyMat(0xff4d6d, 0.22), [0.075, y + 0.27, 0], [0, 0, -0.08], [0.1, 0.07, 0.018]);
      }
    }
    return g;
  }

  // Artisan Maki Sushi Trio + pickled ginger & wasabi dollop!
  if (has('nori') || has('salmon_chopped') || has('cucumber_chopped')) {
    const offsets: Array<[number, number]> = [
      [-0.14, 0.06],
      [0.14, 0.06],
      [0, -0.12],
    ];
    for (const [ox, oz] of offsets) {
      if (has('nori')) {
        addMesh(g, G_CYL, clayMat(0x163829, { roughness: 0.72 }), [ox, 0.1, oz], [0, 0, 0], [0.12, 0.145, 0.12]);
      }
      if (has('rice_cooked')) {
        addMesh(g, G_CYL, glossyMat(0xfffdf8, 0.35), [ox, 0.115, oz], [0, 0, 0], [0.1, 0.13, 0.1]);
      }
      if (has('salmon_chopped')) {
        addMesh(g, G_BOX, glossyMat(0xff784f, 0.2), [ox, 0.185, oz], [0, 0.25, 0], [0.16, 0.05, 0.11]);
      }
      if (has('cucumber_chopped')) {
        addMesh(g, G_CYL, glossyMat(0x38b000, 0.24), [ox, 0.18, oz], [0, 0, 0], [0.052, 0.05, 0.052]);
      }
    }
    if (has('rice_cooked') && has('nori')) {
      // Cute green wasabi dollop & pink pickled ginger garnish!
      addMesh(g, G_CONE, glossyMat(0x80ed29, 0.35), [-0.2, 0.09, -0.14], [0, 0, 0], [0.045, 0.07, 0.045]);
      addMesh(g, G_SPHERE, glossyMat(0xffb3c1, 0.3), [0.2, 0.08, -0.14], [0, 0, 0], [0.055, 0.03, 0.045]);
    }
    return g;
  }

  // Glossy Ceramic Soup & Hotpot Bowls
  if (
    has('tomato_egg_soup') ||
    has('tomato_beef_hotpot') ||
    has('mushroom_shrimp_hotpot') ||
    has('deluxe_hotpot')
  ) {
    const brothColor = has('tomato_egg_soup')
      ? 0xff5a36
      : has('mushroom_shrimp_hotpot')
        ? 0xe9c46a
        : 0xc1121f;
    const bowlColor = has('tomato_egg_soup') ? 0xfffdf8 : 0x2b2d42;
    addMesh(g, G_CYL, glossyMat(bowlColor, 0.18), [0, 0.11, 0], [0, 0, 0], [0.29, 0.18, 0.29]);
    addMesh(g, G_TORUS, glossyMat(0xffd166, 0.22), [0, 0.195, 0], [Math.PI / 2, 0, 0], [0.28, 0.28, 0.06]);
    addMesh(g, G_CYL, glossyMat(brothColor, 0.12), [0, 0.19, 0], [0, 0, 0], [0.255, 0.025, 0.255]);

    if (has('tomato_egg_soup')) {
      addMesh(g, G_SPHERE, glossyMat(0xffe66d, 0.22), [-0.08, 0.21, 0.03], [0, 0, 0], [0.1, 0.032, 0.07]);
      addMesh(g, G_SPHERE, glossyMat(0xffe66d, 0.22), [0.09, 0.21, -0.05], [0, 0, 0], [0.08, 0.032, 0.06]);
      addMesh(g, G_SPHERE, glossyMat(0x38b000, 0.25), [0.02, 0.215, 0.09], [0, 0, 0], [0.038, 0.02, 0.038]);
    } else {
      if (has('tomato_beef_hotpot') || has('deluxe_hotpot')) {
        addMesh(g, G_BOX, glossyMat(0x9b2226, 0.28), [-0.09, 0.215, -0.03], [0.18, 0.5, 0], [0.15, 0.045, 0.1]);
        addMesh(g, G_CYL, glossyMat(0xef233c, 0.18), [0.09, 0.21, -0.08], [0, 0, 0], [0.075, 0.032, 0.075]);
      }
      if (has('mushroom_shrimp_hotpot') || has('deluxe_hotpot')) {
        addMesh(g, G_SPHERE, glossyMat(0xff8fab, 0.2), [0.08, 0.215, 0.08], [0, 0, 0], [0.08, 0.052, 0.08]);
        addMesh(g, G_SPHERE, glossyMat(0x8d5b4c, 0.3), [-0.06, 0.215, 0.1], [0, 0, 0], [0.07, 0.048, 0.07]);
      }
    }
    return g;
  }

  // Rice & Tomato-Egg Stir-Fry
  if (has('rice_cooked')) {
    addMesh(g, G_SPHERE, glossyMat(0xfffdf8, 0.38), [-0.05, 0.09, 0], [0, 0, 0], [0.22, 0.15, 0.22]);
  }
  if (has('stir_fry_tomato_egg')) {
    addMesh(g, G_SPHERE, glossyMat(0xffbe0b, 0.2), [0.09, 0.14, 0.04], [0, 0, 0], [0.14, 0.085, 0.13]);
    addMesh(g, G_SPHERE, glossyMat(0xe63946, 0.18), [-0.02, 0.15, 0.1], [0, 0, 0], [0.1, 0.065, 0.095]);
    addMesh(g, G_SPHERE, glossyMat(0xffbe0b, 0.2), [0.04, 0.16, -0.08], [0, 0, 0], [0.11, 0.075, 0.11]);
  }
  if (has('tomato_chopped') && !has('stir_fry_tomato_egg')) {
    addMesh(g, G_CYL, glossyMat(0xef233c, 0.18), [0, 0.07, 0], [0, 0, 0], [0.18, 0.055, 0.18]);
  }
  return g;
}

export function buildPlate3D(plate: PlateItem): THREE.Group {
  const g = new THREE.Group();
  // Crisp contact shadow beneath plate so ceramic pops on any counter!
  const plateShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.36, 20),
    new THREE.MeshBasicMaterial({ color: 0x2a160c, transparent: true, opacity: 0.2 })
  );
  plateShadow.rotation.x = -Math.PI / 2;
  plateShadow.position.y = 0.005;
  g.add(plateShadow);

  const kkPlate = tryKayKit(plate.dirty ? 'plate_dirty' : 'plate', 0.72, 0.01);
  if (kkPlate) {
    g.add(kkPlate);
    if (!plate.dirty && plate.contents.length > 0) {
      g.add(buildPlateDishVisual(plate.contents));
    }
    return g;
  }

  const baseMat = plate.dirty ? clayMat(0xcbb69b, { roughness: 0.78 }) : glossyMat(0xffffff, 0.14);
  const rimMat = plate.dirty ? clayMat(0x9c8262, { roughness: 0.72 }) : glossyMat(0xe9ecef, 0.18);

  addMesh(g, G_CYL, baseMat, [0, 0.038, 0], [0, 0, 0], [0.35, 0.052, 0.35]);
  addMesh(g, G_TORUS, rimMat, [0, 0.065, 0], [Math.PI / 2, 0, 0], [0.32, 0.32, 0.09]);

  if (plate.dirty) {
    const grime = clayMat(0x7f4f24, { roughness: 0.88 });
    addMesh(g, G_SPHERE, grime, [-0.11, 0.064, -0.05], [0, 0, 0], [0.085, 0.016, 0.065]);
    addMesh(g, G_SPHERE, grime, [0.1, 0.064, 0.08], [0, 0, 0], [0.075, 0.016, 0.075]);
  } else if (plate.contents.length > 0) {
    g.add(buildPlateDishVisual(plate.contents));
  }
  return g;
}

export function buildCookware3D(cw: CookwareItem): THREE.Group {
  const g = new THREE.Group();

  const kkModel =
    cw.cookwareType === 'pan'
      ? tryKayKit('pan_A', 0.68, 0.02)
      : cw.cookwareType === 'pot'
        ? tryKayKit(cw.state === 'cooked' ? 'pot_A_stew' : 'pot_A', 0.65, 0.02)
        : null;

  if (kkModel) {
    if (cw.cookwareType === 'pan') kkModel.rotation.y = Math.PI / 2;
    g.add(kkModel);
  } else if (cw.cookwareType === 'oven_tray') {
    // Perforated brushed-steel pizza baking tray with golden rim!
    const steel = metalMat(0xadb5bd, 0.28, 0.85);
    const rim = metalMat(0x6c757d, 0.25, 0.88);
    addMesh(g, G_CYL, steel, [0, 0.045, 0], [0, 0, 0], [0.36, 0.045, 0.36]);
    addMesh(g, G_TORUS, rim, [0, 0.072, 0], [Math.PI / 2, 0, 0], [0.35, 0.35, 0.07]);
  } else if (cw.cookwareType === 'steamer') {
    // Sculpted 2-tier natural woven Bamboo Steamer Basket!
    const bamboo = clayMat(0xd4a373, { roughness: 0.62 });
    const band = clayMat(0x9c6644, { roughness: 0.58 });
    addMesh(g, G_CYL, bamboo, [0, 0.14, 0], [0, 0, 0], [0.34, 0.24, 0.34]);
    addMesh(g, G_TORUS, band, [0, 0.05, 0], [Math.PI / 2, 0, 0], [0.34, 0.34, 0.06]);
    addMesh(g, G_TORUS, band, [0, 0.25, 0], [Math.PI / 2, 0, 0], [0.34, 0.34, 0.07]);
    addMesh(g, G_CYL, clayMat(0xbc8a5f, { roughness: 0.68 }), [0, 0.23, 0], [0, 0, 0], [0.3, 0.02, 0.3]);
  } else if (cw.cookwareType === 'pan') {
    const iron = metalMat(0x2d3142, 0.36, 0.65);
    const rim = metalMat(0x6c757d, 0.25, 0.82);
    const handle = clayMat(0x5c3a21, { roughness: 0.62 });
    addMesh(g, G_CYL, iron, [0, 0.085, 0], [0, 0, 0], [0.35, 0.125, 0.35]);
    addMesh(g, G_TORUS, rim, [0, 0.145, 0], [Math.PI / 2, 0, 0], [0.34, 0.34, 0.07]);
    addMesh(g, G_CYL, clayMat(0x181a24, { roughness: 0.48 }), [0, 0.14, 0], [0, 0, 0], [0.31, 0.02, 0.31]);
    addMesh(g, G_CAPSULE, handle, [0.46, 0.14, 0], [0, 0, Math.PI / 2 - 0.18], [0.085, 0.26, 0.085]);
  } else {
    const steel = metalMat(0x9aa5b1, 0.24, 0.82);
    const rim = metalMat(0xdbe2ea, 0.18, 0.9);
    const grip = clayMat(0xd62828, { roughness: 0.45 });
    addMesh(g, G_CYL, steel, [0, 0.17, 0], [0, 0, 0], [0.33, 0.3, 0.33]);
    addMesh(g, G_TORUS, rim, [0, 0.32, 0], [Math.PI / 2, 0, 0], [0.32, 0.32, 0.1]);
    addMesh(g, G_TORUS, grip, [-0.35, 0.24, 0], [0, Math.PI / 2, 0], [0.075, 0.075, 0.1]);
    addMesh(g, G_TORUS, grip, [0.35, 0.24, 0], [0, Math.PI / 2, 0], [0.075, 0.075, 0.1]);
  }

  const contentY =
    cw.cookwareType === 'oven_tray'
      ? 0.07
      : cw.cookwareType === 'pan'
        ? 0.15
        : cw.cookwareType === 'steamer'
          ? 0.22
          : 0.25;

  if (cw.state === 'burnt') {
    addMesh(g, G_CYL, clayMat(0x141414, { roughness: 0.95 }), [0, contentY, 0], [0, 0, 0], [0.28, 0.06, 0.28]);
  } else if (cw.contents.length > 0) {
    const res = resolveCookwareResult(cw);
    if (res) {
      const dish = buildPlateDishVisual([res]);
      dish.position.y = contentY - 0.05;
      dish.scale.setScalar(0.92);
      g.add(dish);
    } else {
      cw.contents.forEach((tok, idx) => {
        const ing = tok.replace('_chopped', '') as IngredientType;
        const piece = buildIngredient3D(ing, tok.endsWith('_chopped') ? 'chopped' : 'raw');
        const angle = (idx * Math.PI * 2) / Math.max(1, cw.contents.length);
        const rad = cw.contents.length > 1 ? 0.095 : 0;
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
  addMesh(g, G_CYL, glossyMat(0xe63946, 0.18), [0, 0.25, 0], [0, 0, 0], [0.15, 0.44, 0.15]);
  addMesh(g, G_SPHERE, glossyMat(0xe63946, 0.18), [0, 0.47, 0], [0, 0, 0], [0.15, 0.11, 0.15]);
  addMesh(g, G_CYL, glossyMat(0xf8f9fa, 0.35), [0, 0.25, 0], [0, 0, 0], [0.156, 0.14, 0.156]);
  addMesh(g, G_CYL, metalMat(0xcbd5e1, 0.2, 0.85), [0, 0.56, 0], [0, 0, 0], [0.055, 0.11, 0.055]);
  addMesh(g, G_CONE, clayMat(0x1f2421, { roughness: 0.5 }), [0.16, 0.5, 0], [0, 0, -Math.PI / 2.2], [0.08, 0.22, 0.08]);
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
