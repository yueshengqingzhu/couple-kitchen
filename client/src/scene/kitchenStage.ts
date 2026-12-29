import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  resolveCookwareResult,
  type Direction,
  type GameSnapshot,
  type LevelDefinition,
} from '@couple-kitchen/shared';
import {
  THEME_PALETTES,
  clayMat,
  createCabinetPanelTexture,
  createConveyorTexture,
  createCounterTopTexture,
  createCrateTexture,
  createFloorTexture,
  createServingStripeTexture,
  createTableclothTexture,
  createWaterTexture,
  createWoodPlankTexture,
  glossyMat,
  metalMat,
} from './materials.js';
import { buildIngredient3D, buildItem3D, getItemSignature } from './foodModels.js';

// Chunky beveled Overcooked geometries!
const G_BODY_ROUND = new RoundedBoxGeometry(0.96, 0.78, 0.96, 3, 0.06);
const G_TOP_ROUND = new RoundedBoxGeometry(1.0, 0.14, 1.0, 3, 0.045);
const G_BOARD_ROUND = new RoundedBoxGeometry(0.82, 0.085, 0.7, 3, 0.025);
const G_BOX = new THREE.BoxGeometry(1, 1, 1);
const G_CYL = new THREE.CylinderGeometry(1, 1, 1, 16);
const G_SPHERE = new THREE.SphereGeometry(1, 14, 12);
const G_TORUS = new THREE.TorusGeometry(1, 0.22, 10, 18);
const G_CONE = new THREE.ConeGeometry(1, 1, 12);

interface CrateAnim {
  lidPivot: THREE.Group;
  openTimer: number;
}

interface TileVisualSlot {
  key: string;
  anchor: THREE.Group;
  itemSig: string;
  itemMesh: THREE.Group | null;
  burnerFlames?: THREE.Group;
  barGroup: THREE.Group;
  barFill: THREE.Mesh;
  badgeSprite: THREE.Sprite;
  badgeKind: '' | 'ok' | 'add' | 'warn';
}

function makeBadgeTex(symbol: string, bg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.beginPath();
  ctx.arc(48, 48, 38, 0, Math.PI * 2);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 48px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, 48, 50);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const BADGE_OK_TEX = makeBadgeTex('✓', '#2ec4b6');
const BADGE_ADD_TEX = makeBadgeTex('+', '#ff9f1c');
const BADGE_WARN_TEX = makeBadgeTex('!', '#e63946');

export class KitchenStage3D {
  readonly root = new THREE.Group();
  private tileSlots = new Map<string, TileVisualSlot>();
  private crateAnims = new Map<string, CrateAnim>();
  private conveyorTextures: THREE.CanvasTexture[] = [];
  private waterTexture: THREE.CanvasTexture | null = null;
  private servingTexture: THREE.CanvasTexture | null = null;
  private lanterns: THREE.Object3D[] = [];
  private targetFrame: THREE.Group;
  private floorItemMeshes = new Map<string, { sig: string; group: THREE.Group }>();
  private thrownItemMeshes = new Map<string, { sig: string; group: THREE.Group }>();
  private dynamicItemsGroup = new THREE.Group();

  levelId = -1;

  constructor() {
    this.root.add(this.dynamicItemsGroup);

    // Chunky beveled glowing selection frame
    this.targetFrame = new THREE.Group();
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xfff8dc,
      transparent: true,
      opacity: 0.92,
    });
    const edgeH = 0.065;
    const edgeW = 0.08;
    for (const [x, z, sx, sz] of [
      [0, -0.52, 1.1, edgeW],
      [0, 0.52, 1.1, edgeW],
      [-0.52, 0, edgeW, 1.1],
      [0.52, 0, edgeW, 1.1],
    ]) {
      const bar = new THREE.Mesh(G_BOX, glowMat);
      bar.position.set(x, 0.95, z);
      bar.scale.set(sx, edgeH, sz);
      this.targetFrame.add(bar);
    }
    this.targetFrame.visible = false;
    this.root.add(this.targetFrame);
  }

  buildForLevel(level: LevelDefinition): void {
    this.clearStage();
    this.levelId = level.id;
    const pal = THEME_PALETTES[level.theme];

    // Warm textured outer diorama floorboards / grassy riverbank
    const surroundTex = createWoodPlankTexture(pal.surroundA, pal.surroundB);
    surroundTex.repeat.set(9, 7);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(54, 38),
      new THREE.MeshStandardMaterial({
        map: surroundTex,
        roughness: 0.82,
        metalness: 0.04,
      })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(level.width / 2, -0.24, level.height / 2);
    ground.receiveShadow = true;
    this.root.add(ground);

    // Chunky rounded kitchen platform plinth with dark wood molding (top sits below y=0 so floorPlane never z-fights!)
    const plinth = new THREE.Mesh(
      new RoundedBoxGeometry(level.width + 0.6, 0.34, level.height + 0.6, 3, 0.08),
      clayMat(pal.trim, { roughness: 0.65 })
    );
    plinth.position.set(level.width / 2, -0.19, level.height / 2);
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    this.root.add(plinth);

    // Glossy ceramic checkered kitchen floor
    const floorTex = createFloorTexture(pal.floorA, pal.floorB);
    floorTex.repeat.set(level.width / 2, level.height / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.42,
      metalness: 0.06,
      envMapIntensity: 0.8,
    });
    const floorPlane = new THREE.Mesh(new THREE.PlaneGeometry(level.width, level.height), floorMat);
    floorPlane.rotation.x = -Math.PI / 2;
    floorPlane.position.set(level.width / 2, 0.005, level.height / 2);
    floorPlane.receiveShadow = true;
    this.root.add(floorPlane);

    // Shared theme textures
    const cabinetMat = new THREE.MeshStandardMaterial({
      map: createCabinetPanelTexture(pal.cabinetBase, pal.cabinetDark),
      roughness: 0.58,
      metalness: 0.05,
    });
    const counterTopMat = new THREE.MeshStandardMaterial({
      map: createCounterTopTexture(pal.counterTopA, pal.counterTopB),
      roughness: 0.32,
      metalness: 0.06,
      envMapIntensity: 0.95,
    });
    const crateMat = new THREE.MeshStandardMaterial({
      map: createCrateTexture(),
      roughness: 0.68,
    });

    this.waterTexture = createWaterTexture();
    this.servingTexture = createServingStripeTexture();

    for (const tile of level.tiles) {
      this.buildStaticTile(tile, cabinetMat, counterTopMat, crateMat);
    }

    this.buildDioramaProps(level);
  }

  private clearStage(): void {
    for (const child of [...this.root.children]) {
      if (child !== this.dynamicItemsGroup && child !== this.targetFrame) {
        this.root.remove(child);
      }
    }
    while (this.dynamicItemsGroup.children.length > 0) {
      this.dynamicItemsGroup.remove(this.dynamicItemsGroup.children[0]);
    }
    this.tileSlots.clear();
    this.crateAnims.clear();
    this.conveyorTextures = [];
    this.waterTexture = null;
    this.servingTexture = null;
    this.lanterns = [];
    this.floorItemMeshes.clear();
    this.thrownItemMeshes.clear();
  }

  private buildStaticTile(
    tile: LevelDefinition['tiles'][number],
    cabinetMat: THREE.Material,
    counterTopMat: THREE.Material,
    crateMat: THREE.Material
  ): void {
    const cx = tile.x + 0.5;
    const cz = tile.y + 0.5;

    if (tile.type === 'floor') return;

    if (tile.type === 'river') {
      const waterMat = new THREE.MeshStandardMaterial({
        map: this.waterTexture!,
        roughness: 0.14,
        metalness: 0.2,
        transparent: true,
        opacity: 0.92,
        envMapIntensity: 1.35,
      });
      const water = new THREE.Mesh(G_BOX, waterMat);
      water.scale.set(1.04, 0.16, 1.04);
      water.position.set(cx, -0.02, cz);
      water.receiveShadow = true;
      this.root.add(water);

      // Wooden embankment logs along river edges
      const logMat = clayMat(0x6d4727, { roughness: 0.72 });
      for (const side of [-0.47, 0.47]) {
        const log = new THREE.Mesh(G_CYL, logMat);
        log.rotation.x = Math.PI / 2;
        log.scale.set(0.06, 1.0, 0.06);
        log.position.set(cx + side, 0.06, cz);
        this.root.add(log);
      }
      return;
    }

    const group = new THREE.Group();
    group.position.set(cx, 0, cz);
    this.root.add(group);

    // Subtle floor contact shadow AO ring around counter base
    const ao = new THREE.Mesh(
      G_BOX,
      new THREE.MeshBasicMaterial({ color: 0x24130a, transparent: true, opacity: 0.16 })
    );
    ao.scale.set(1.06, 0.015, 1.06);
    ao.position.y = 0.012;
    group.add(ao);

    // Beveled chunky cabinet body
    const bodyMat =
      tile.type === 'stove'
        ? metalMat(0x3a3f54, 0.36, 0.65)
        : tile.type === 'sink'
          ? metalMat(0x8896a6, 0.28, 0.75)
          : tile.type === 'trash'
            ? metalMat(0x353c4a, 0.4, 0.6)
            : tile.type === 'conveyor'
              ? metalMat(0x3b4054, 0.38, 0.65)
              : tile.type === 'crate'
                ? crateMat
                : cabinetMat;

    const body = new THREE.Mesh(G_BODY_ROUND, bodyMat);
    body.position.y = 0.39;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    let burnerFlames: THREE.Group | undefined;

    if (tile.type === 'serving') {
      const topMat = new THREE.MeshStandardMaterial({
        map: this.servingTexture!,
        roughness: 0.28,
        metalness: 0.1,
      });
      const top = new THREE.Mesh(G_TOP_ROUND, topMat);
      top.position.y = 0.84;
      top.castShadow = true;
      top.receiveShadow = true;
      group.add(top);

      // Iconic Overcooked Overhead Stainless Heat-Lamp Arch!
      const steel = metalMat(0xdbe2ea, 0.2, 0.88);
      for (const side of [-0.42, 0.42]) {
        const post = new THREE.Mesh(G_CYL, steel);
        post.scale.set(0.035, 0.78, 0.035);
        post.position.set(0.32, 1.28, side);
        group.add(post);
      }
      const hood = new THREE.Mesh(
        new RoundedBoxGeometry(0.24, 0.1, 0.92, 2, 0.03),
        metalMat(0xadb5bd, 0.24, 0.82)
      );
      hood.position.set(0.32, 1.68, 0);
      group.add(hood);
      const warmGlow = new THREE.Mesh(
        G_BOX,
        clayMat(0xffe066, { emissive: 0xffb703, emissiveIntensity: 1.6, roughness: 0.2 })
      );
      warmGlow.scale.set(0.14, 0.03, 0.78);
      warmGlow.position.set(0.32, 1.62, 0);
      group.add(warmGlow);

      // Gleaming brass service bell!
      const bell = new THREE.Mesh(G_SPHERE, metalMat(0xffd166, 0.16, 0.85));
      bell.scale.set(0.14, 0.1, 0.14);
      bell.position.set(-0.26, 0.95, -0.28);
      bell.castShadow = true;
      group.add(bell);
    } else if (tile.type === 'conveyor' && tile.conveyorDir) {
      const tex = createConveyorTexture();
      this.conveyorTextures.push(tex);
      const beltMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 });
      const belt = new THREE.Mesh(G_TOP_ROUND, beltMat);
      belt.position.y = 0.84;
      belt.rotation.y = this.conveyorRotation(tile.conveyorDir);
      belt.receiveShadow = true;
      group.add(belt);

      // Brushed chrome conveyor side rails + roller caps
      const railMat = metalMat(0xdbe2ea, 0.2, 0.86);
      for (const side of [-0.46, 0.46]) {
        const rail = new THREE.Mesh(G_BOX, railMat);
        rail.scale.set(0.98, 0.09, 0.08);
        rail.position.set(0, 0.91, side);
        rail.rotation.y = this.conveyorRotation(tile.conveyorDir);
        group.add(rail);
      }
    } else if (tile.type === 'crate' && tile.crateIngredient) {
      // Detailed hinged wooden produce crate with generous 3-piece ingredient pile!
      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, 0.8, -0.45);
      const lid = new THREE.Mesh(G_TOP_ROUND, crateMat);
      lid.position.set(0, 0.04, 0.45);
      lid.castShadow = true;
      lid.receiveShadow = true;
      lidPivot.add(lid);

      const plaque = new THREE.Mesh(G_CYL, glossyMat(0xfffaf0, 0.35));
      plaque.scale.set(0.38, 0.035, 0.38);
      plaque.position.set(0, 0.12, 0.45);
      lidPivot.add(plaque);

      // Stack a cute pile of 3 mini ingredients on the produce crate lid!
      const pilePositions: Array<[number, number, number, number]> = [
        [-0.1, 0.13, 0.42, 0.55],
        [0.11, 0.13, 0.49, 0.55],
        [0.0, 0.2, 0.45, 0.62],
      ];
      for (const [px, py, pz, sc] of pilePositions) {
        const sample = buildIngredient3D(tile.crateIngredient, 'raw');
        sample.position.set(px, py, pz);
        sample.scale.setScalar(sc);
        lidPivot.add(sample);
      }

      group.add(lidPivot);
      this.crateAnims.set(`${tile.x},${tile.y}`, { lidPivot, openTimer: 0 });
    } else {
      const topMat =
        tile.type === 'pass_counter'
          ? clayMat(0xf4c95d, { roughness: 0.4 })
          : tile.type === 'stove'
            ? metalMat(0x252836, 0.32, 0.72)
            : tile.type === 'plate_return'
              ? glossyMat(0xb8e0d2, 0.28)
              : counterTopMat;

      const top = new THREE.Mesh(G_TOP_ROUND, topMat);
      top.position.y = 0.84;
      top.castShadow = true;
      top.receiveShadow = true;
      group.add(top);

      if (tile.type === 'chopping') {
        // Thick walnut end-grain butcher block + juice groove + forged steel resting knife
        const board = new THREE.Mesh(G_BOARD_ROUND, clayMat(0xa6632c, { roughness: 0.5 }));
        board.position.set(0, 0.94, 0.04);
        board.castShadow = true;
        board.receiveShadow = true;
        group.add(board);

        const inlay = new THREE.Mesh(G_BOX, clayMat(0xcc8445, { roughness: 0.55 }));
        inlay.scale.set(0.68, 0.02, 0.54);
        inlay.position.set(0, 0.985, 0.04);
        group.add(inlay);

        const blade = new THREE.Mesh(G_BOX, metalMat(0xf1f5f9, 0.14, 0.92));
        blade.scale.set(0.09, 0.02, 0.36);
        blade.position.set(0.24, 1.0, -0.02);
        blade.rotation.y = 0.28;
        blade.castShadow = true;
        const kHandle = new THREE.Mesh(G_BOX, clayMat(0x2b1d14, { roughness: 0.6 }));
        kHandle.scale.set(0.06, 0.04, 0.16);
        kHandle.position.set(0.3, 1.0, 0.2);
        kHandle.rotation.y = 0.28;
        group.add(blade, kHandle);
      } else if (tile.type === 'plate_return') {
        const tray = new THREE.Mesh(G_BOARD_ROUND, glossyMat(0x52b788, 0.28));
        tray.scale.set(0.92, 0.5, 0.92);
        tray.position.y = 0.92;
        group.add(tray);
      } else if (tile.type === 'stove') {
        // Brushed steel backsplash + 4-prong cast iron burner + animated 6-petal gas flame ring!
        const splash = new THREE.Mesh(G_BOX, metalMat(0x9aa5b1, 0.25, 0.8));
        splash.scale.set(0.94, 0.24, 0.08);
        splash.position.set(0, 1.0, -0.44);
        group.add(splash);

        const grate = new THREE.Mesh(G_TORUS, metalMat(0x1b1d29, 0.42, 0.7));
        grate.rotation.x = Math.PI / 2;
        grate.scale.set(0.3, 0.3, 0.14);
        grate.position.y = 0.92;
        group.add(grate);

        burnerFlames = new THREE.Group();
        burnerFlames.position.y = 0.93;
        const flameMat = clayMat(0xff7b00, { emissive: 0xff5400, emissiveIntensity: 1.8, roughness: 0.2 });
        const innerMat = clayMat(0x4cc9f0, { emissive: 0x00b4d8, emissiveIntensity: 1.6, roughness: 0.2 });
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const petal = new THREE.Mesh(G_CONE, i % 2 === 0 ? flameMat : innerMat);
          petal.scale.set(0.055, 0.13, 0.055);
          petal.position.set(Math.cos(a) * 0.22, 0.03, Math.sin(a) * 0.22);
          burnerFlames.add(petal);
        }
        burnerFlames.visible = false;
        group.add(burnerFlames);

        // Tactile red & chrome stove control knobs
        for (const [idx, kx] of [-0.26, 0, 0.26].entries()) {
          const knob = new THREE.Mesh(
            G_CYL,
            idx === 1 ? glossyMat(0xe63946, 0.22) : metalMat(0xe2e8f0, 0.2, 0.85)
          );
          knob.rotation.x = Math.PI / 2;
          knob.scale.set(0.06, 0.07, 0.06);
          knob.position.set(kx, 0.64, 0.49);
          group.add(knob);
        }
      } else if (tile.type === 'sink') {
        const rim = new THREE.Mesh(
          new RoundedBoxGeometry(0.84, 0.06, 0.76, 2, 0.02),
          metalMat(0xdbe2ea, 0.2, 0.88)
        );
        rim.position.set(0, 0.91, 0.04);
        group.add(rim);

        const water = new THREE.Mesh(G_BOX, glossyMat(0x48cae4, 0.08));
        water.scale.set(0.7, 0.04, 0.62);
        water.position.set(0, 0.925, 0.04);
        group.add(water);

        // Curved chrome gooseneck faucet
        const chrome = metalMat(0xf1f5f9, 0.14, 0.92);
        const pipe = new THREE.Mesh(G_CYL, chrome);
        pipe.scale.set(0.045, 0.32, 0.045);
        pipe.position.set(0, 1.07, -0.32);
        const arch = new THREE.Mesh(G_TORUS, chrome);
        arch.rotation.y = Math.PI / 2;
        arch.scale.set(0.11, 0.11, 0.16);
        arch.position.set(0, 1.22, -0.22);
        group.add(pipe, arch);
      } else if (tile.type === 'trash') {
        const rim = new THREE.Mesh(
          new RoundedBoxGeometry(0.82, 0.07, 0.82, 2, 0.02),
          metalMat(0xcbd5e1, 0.22, 0.85)
        );
        rim.position.y = 0.92;
        const hole = new THREE.Mesh(G_BOX, clayMat(0x14171f, { roughness: 0.95 }));
        hole.scale.set(0.64, 0.08, 0.64);
        hole.position.y = 0.93;
        group.add(rim, hole);
      } else if (tile.type === 'counter') {
        // Gleaming brass cabinet pull knob
        const knob = new THREE.Mesh(G_SPHERE, metalMat(0xffd166, 0.2, 0.82));
        knob.scale.set(0.065, 0.045, 0.055);
        knob.position.set(0, 0.54, 0.495);
        group.add(knob);
      }
    }

    const key = `${tile.x},${tile.y}`;
    const anchor = new THREE.Group();
    anchor.position.set(cx, tile.type === 'crate' ? 1.04 : 0.92, cz);
    this.dynamicItemsGroup.add(anchor);

    const barGroup = new THREE.Group();
    barGroup.position.set(cx, 1.66, cz);
    const barBg = new THREE.Mesh(G_BOX, new THREE.MeshBasicMaterial({ color: 0x1b1d29 }));
    barBg.scale.set(0.8, 0.13, 0.06);
    const barFill = new THREE.Mesh(G_BOX, new THREE.MeshBasicMaterial({ color: 0x52b788 }));
    barFill.scale.set(0.74, 0.085, 0.08);
    barGroup.add(barBg, barFill);
    barGroup.visible = false;
    this.dynamicItemsGroup.add(barGroup);

    const badgeSprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
    badgeSprite.position.set(cx, 1.76, cz);
    badgeSprite.scale.set(0.48, 0.48, 1);
    badgeSprite.visible = false;
    badgeSprite.renderOrder = 25;
    this.dynamicItemsGroup.add(badgeSprite);

    this.tileSlots.set(key, {
      key,
      anchor,
      itemSig: '',
      itemMesh: null,
      burnerFlames,
      barGroup,
      barFill,
      badgeSprite,
      badgeKind: '',
    });
  }

  private buildDiningTable(x: number, z: number, checkered: boolean): void {
    const g = new THREE.Group();
    g.position.set(x, -0.22, z);

    const wood = clayMat(0x6d4123, { roughness: 0.65 });
    const leg = new THREE.Mesh(G_CYL, wood);
    leg.scale.set(0.1, 0.72, 0.1);
    leg.position.y = 0.36;
    leg.castShadow = true;
    g.add(leg);

    const base = new THREE.Mesh(G_CYL, wood);
    base.scale.set(0.36, 0.08, 0.36);
    base.position.y = 0.04;
    g.add(base);

    const topMat = checkered
      ? new THREE.MeshStandardMaterial({ map: createTableclothTexture(), roughness: 0.65 })
      : clayMat(0xa83c32, { roughness: 0.45 });
    const top = new THREE.Mesh(new RoundedBoxGeometry(1.35, 0.14, 1.15, 3, 0.04), topMat);
    top.position.y = 0.76;
    top.castShadow = true;
    top.receiveShadow = true;
    g.add(top);

    // Cute ketchup & mustard condiment bottles on the dining table!
    const ketchup = new THREE.Mesh(G_CYL, glossyMat(0xe63946, 0.2));
    ketchup.scale.set(0.06, 0.2, 0.06);
    ketchup.position.set(-0.22, 0.92, -0.1);
    const mustard = new THREE.Mesh(G_CYL, glossyMat(0xffbe0b, 0.2));
    mustard.scale.set(0.06, 0.2, 0.06);
    mustard.position.set(-0.08, 0.92, -0.14);
    g.add(ketchup, mustard);

    // Two little wooden chairs flanking the table
    for (const side of [-0.95, 0.95]) {
      const seat = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.08, 0.46, 2, 0.02), wood);
      seat.position.set(side, 0.44, 0);
      seat.castShadow = true;
      const back = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.46, 0.46, 2, 0.02), wood);
      back.position.set(side + (side > 0 ? 0.2 : -0.2), 0.68, 0);
      back.castShadow = true;
      g.add(seat, back);
    }

    this.root.add(g);
  }

  private buildPottedPlant(x: number, z: number): void {
    const pot = new THREE.Mesh(G_CYL, clayMat(0xd96b38, { roughness: 0.65 }));
    pot.scale.set(0.32, 0.44, 0.32);
    pot.position.set(x, 0.02, z);
    pot.castShadow = true;
    this.root.add(pot);

    const rim = new THREE.Mesh(G_TORUS, clayMat(0xe68452, { roughness: 0.6 }));
    rim.rotation.x = Math.PI / 2;
    rim.scale.set(0.32, 0.32, 0.09);
    rim.position.set(x, 0.23, z);
    this.root.add(rim);

    for (const [ox, oy, oz, r, col] of [
      [0, 0.48, 0, 0.34, 0x40916c],
      [-0.19, 0.38, 0.13, 0.23, 0x52b788],
      [0.2, 0.4, -0.11, 0.25, 0x74c69d],
      [0.05, 0.62, 0.06, 0.18, 0x95d5b2],
    ] as const) {
      const bush = new THREE.Mesh(G_SPHERE, clayMat(col, { roughness: 0.55 }));
      bush.scale.setScalar(r);
      bush.position.set(x + ox, oy, z + oz);
      bush.castShadow = true;
      this.root.add(bush);
    }
  }

  private buildDioramaProps(level: LevelDefinition): void {
    const w = level.width;
    const h = level.height;
    const pillarMat = clayMat(THEME_PALETTES[level.theme].trim, { roughness: 0.6 });

    // Wooden pergola posts + swaying warm glowing paper lanterns
    for (const [px, pz] of [
      [-0.6, -0.6],
      [w + 0.6, -0.6],
      [-0.6, h + 0.6],
      [w + 0.6, h + 0.6],
    ]) {
      const post = new THREE.Mesh(G_CYL, pillarMat);
      post.scale.set(0.18, 2.35, 0.18);
      post.position.set(px, 1.0, pz);
      post.castShadow = true;
      this.root.add(post);

      if (pz < 0) {
        const lantern = new THREE.Group();
        lantern.position.set(px, 2.08, pz + 0.3);
        const col =
          level.theme === 'sushi' || level.theme === 'hotpot'
            ? 0xff4d5a
            : level.theme === 'nightmarket'
              ? 0xffd166
              : 0xffb703;
        const globe = new THREE.Mesh(
          G_SPHERE,
          clayMat(col, { emissive: col, emissiveIntensity: 0.85, roughness: 0.3 })
        );
        globe.scale.set(0.26, 0.32, 0.26);
        const cap = new THREE.Mesh(G_CYL, metalMat(0x2b2d42, 0.4, 0.7));
        cap.scale.set(0.16, 0.06, 0.16);
        cap.position.y = 0.28;
        lantern.add(globe, cap);
        this.root.add(lantern);
        this.lanterns.push(lantern);
      }
    }

    // Lush corner potted plants
    this.buildPottedPlant(-1.45, 1.2);
    this.buildPottedPlant(-1.45, h - 1.2);
    this.buildPottedPlant(w + 1.45, 1.2);
    this.buildPottedPlant(w + 1.45, h - 1.2);

    // Lived-in themed Overcooked outer diorama storytelling!
    if (level.theme === 'burger' || level.theme === 'hotpot') {
      // Cozy dining tables flanking the kitchen
      this.buildDiningTable(-2.6, h / 2, level.theme === 'burger');
      this.buildDiningTable(w + 2.6, h / 2, level.theme === 'burger');
      this.buildDiningTable(w / 2 - 2.6, -2.0, level.theme === 'burger');
      this.buildDiningTable(w / 2 + 2.6, -2.0, level.theme === 'burger');
    } else if (level.theme === 'river') {
      // Mossy boulders & floating lilypads along the riverside banks
      for (const [rx, rz] of [
        [5.6, -1.0],
        [7.4, -0.9],
        [5.5, h + 1.0],
        [7.5, h + 1.1],
      ]) {
        const rock = new THREE.Mesh(G_SPHERE, clayMat(0x8d99ae, { roughness: 0.8 }));
        rock.scale.set(0.48, 0.28, 0.4);
        rock.position.set(rx, 0.02, rz);
        rock.castShadow = true;
        this.root.add(rock);
      }
    } else if (level.theme === 'sushi') {
      // Stacked bamboo steamers & warm wooden dining tables
      this.buildDiningTable(-2.6, h / 2, false);
      this.buildDiningTable(w + 2.6, h / 2, false);
    }

    // Overhead warm fairy-light bunting across the top edge (with connecting cable!)
    const bulbColors = [0xffd166, 0xff7b7b, 0x4cc9f0, 0x95d5b2];
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const bx = -0.5 + t * (w + 1.0);
      const sag = Math.sin(t * Math.PI) * 0.36;
      const p = new THREE.Vector3(bx, 2.32 - sag, -0.65);
      pts.push(p);
      if (i > 0 && i < 12) {
        const col = bulbColors[i % bulbColors.length];
        const bulb = new THREE.Mesh(
          G_SPHERE,
          clayMat(col, { emissive: col, emissiveIntensity: 1.1, roughness: 0.2 })
        );
        bulb.scale.setScalar(0.115);
        bulb.position.copy(p);
        this.root.add(bulb);
      }
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const wire = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 28, 0.02, 6, false),
      clayMat(0x2b2118, { roughness: 0.8 })
    );
    this.root.add(wire);
  }

  private conveyorRotation(dir: Direction): number {
    if (dir === 'right') return 0;
    if (dir === 'down') return -Math.PI / 2;
    if (dir === 'left') return Math.PI;
    return Math.PI / 2;
  }

  triggerCratePop(worldX: number, worldY: number): void {
    const key = `${Math.floor(worldX)},${Math.floor(worldY)}`;
    const anim = this.crateAnims.get(key);
    if (anim) anim.openTimer = 0.4;
  }

  syncState(snapshot: GameSnapshot, activeSeat: 0 | 1, dt: number, nowSec: number): void {
    for (const tex of this.conveyorTextures) {
      tex.offset.x = (tex.offset.x - dt * 0.72) % 1;
    }
    if (this.waterTexture) {
      this.waterTexture.offset.y = (this.waterTexture.offset.y + dt * 0.24) % 1;
    }
    if (this.servingTexture) {
      this.servingTexture.offset.x = (this.servingTexture.offset.x - dt * 0.38) % 1;
    }

    for (let i = 0; i < this.lanterns.length; i++) {
      this.lanterns[i].rotation.z = Math.sin(nowSec * 2.2 + i * 1.4) * 0.14;
    }

    for (const anim of this.crateAnims.values()) {
      if (anim.openTimer > 0) {
        anim.openTimer = Math.max(0, anim.openTimer - dt);
        const p = Math.sin((anim.openTimer / 0.4) * Math.PI);
        anim.lidPivot.rotation.x = -p * 1.1;
      } else {
        anim.lidPivot.rotation.x = 0;
      }
    }

    const localChef = snapshot.chefs[activeSeat];
    if (localChef.targetTile) {
      this.targetFrame.visible = true;
      this.targetFrame.position.set(localChef.targetTile.x + 0.5, 0, localChef.targetTile.y + 0.5);
      const pulse = 1.0 + Math.sin(nowSec * 9) * 0.03;
      this.targetFrame.scale.set(pulse, 1, pulse);
    } else {
      this.targetFrame.visible = false;
    }

    for (const tile of snapshot.tiles) {
      const slot = this.tileSlots.get(`${tile.x},${tile.y}`);
      if (!slot) continue;

      const sig = tile.item ? getItemSignature(tile.item) : '';
      if (sig !== slot.itemSig) {
        slot.itemSig = sig;
        if (slot.itemMesh) {
          slot.anchor.remove(slot.itemMesh);
          slot.itemMesh = null;
        }
        if (tile.item) {
          slot.itemMesh = buildItem3D(tile.item);
          slot.anchor.add(slot.itemMesh);
        }
      }

      if (slot.burnerFlames) {
        const activeCook =
          tile.item?.kind === 'cookware' && (tile.item.state === 'cooking' || tile.item.state === 'cooked');
        slot.burnerFlames.visible = activeCook;
        if (activeCook) {
          slot.burnerFlames.rotation.y = nowSec * 4.5;
          const flick = 0.88 + Math.sin(nowSec * 28 + tile.x) * 0.18;
          slot.burnerFlames.scale.set(1, flick, 1);
          if (slot.itemMesh) {
            const jitter = tile.item?.kind === 'cookware' && tile.item.burnTimer > 2 ? 0.028 : 0.008;
            slot.itemMesh.position.x = Math.sin(nowSec * 36 + tile.x) * jitter;
            slot.itemMesh.position.y = Math.abs(Math.cos(nowSec * 28)) * jitter;
          }
        } else if (slot.itemMesh) {
          slot.itemMesh.position.set(0, 0, 0);
        }
      }

      let progress = 0;
      let barColor = 0x52b788;
      if (tile.onFire && tile.extinguishProgress > 0) {
        progress = tile.extinguishProgress;
        barColor = 0xffffff;
      } else if (tile.item?.kind === 'ingredient' && tile.item.state === 'raw' && (tile.item.chopProgress ?? 0) > 0) {
        progress = tile.item.chopProgress!;
        barColor = 0x52b788;
      } else if (tile.item?.kind === 'plate' && tile.item.dirty && (tile.item.washProgress ?? 0) > 0) {
        progress = tile.item.washProgress!;
        barColor = 0x4cc9f0;
      } else if (tile.item?.kind === 'cookware' && tile.item.state === 'cooking') {
        progress = tile.item.progress;
        barColor = 0xff9f1c;
      }

      if (progress > 0 && progress < 1) {
        slot.barGroup.visible = true;
        slot.barFill.scale.x = Math.max(0.02, 0.74 * progress);
        slot.barFill.position.x = -0.37 + (0.74 * progress) / 2;
        (slot.barFill.material as THREE.MeshBasicMaterial).color.setHex(barColor);
      } else {
        slot.barGroup.visible = false;
      }

      let wantBadge: '' | 'ok' | 'add' | 'warn' = '';
      if (tile.item?.kind === 'cookware' && tile.item.state === 'cooked') {
        const ready = resolveCookwareResult(tile.item) !== null;
        if (!ready) wantBadge = 'add';
        else if (tile.type === 'stove' && tile.item.burnTimer > 2.0) wantBadge = 'warn';
        else wantBadge = 'ok';
      }

      if (wantBadge !== slot.badgeKind) {
        slot.badgeKind = wantBadge;
        const sm = slot.badgeSprite.material as THREE.SpriteMaterial;
        sm.map =
          wantBadge === 'ok'
            ? BADGE_OK_TEX
            : wantBadge === 'add'
              ? BADGE_ADD_TEX
              : wantBadge === 'warn'
                ? BADGE_WARN_TEX
                : null;
        sm.needsUpdate = true;
      }
      if (wantBadge) {
        slot.badgeSprite.visible = wantBadge !== 'warn' || Math.sin(nowSec * 16) > -0.25;
        const s = wantBadge === 'warn' ? 0.58 + Math.sin(nowSec * 20) * 0.08 : 0.46;
        slot.badgeSprite.scale.set(s, s, 1);
      } else {
        slot.badgeSprite.visible = false;
      }
    }

    const aliveFloor = new Set(snapshot.floorItems.map((f) => f.id));
    for (const [id, entry] of this.floorItemMeshes.entries()) {
      if (!aliveFloor.has(id)) {
        this.dynamicItemsGroup.remove(entry.group);
        this.floorItemMeshes.delete(id);
      }
    }
    for (const fi of snapshot.floorItems) {
      const sig = getItemSignature(fi.item);
      let entry = this.floorItemMeshes.get(fi.id);
      if (!entry || entry.sig !== sig) {
        if (entry) this.dynamicItemsGroup.remove(entry.group);
        const group = buildItem3D(fi.item);
        group.scale.setScalar(0.88);
        this.dynamicItemsGroup.add(group);
        entry = { sig, group };
        this.floorItemMeshes.set(fi.id, entry);
      }
      entry.group.position.set(fi.x, 0.04, fi.y);
      entry.group.rotation.y = Math.sin(nowSec * 3 + fi.x) * 0.15;
    }

    const aliveThrown = new Set(snapshot.thrownItems.map((t) => t.id));
    for (const [id, entry] of this.thrownItemMeshes.entries()) {
      if (!aliveThrown.has(id)) {
        this.dynamicItemsGroup.remove(entry.group);
        this.thrownItemMeshes.delete(id);
      }
    }
    for (const th of snapshot.thrownItems) {
      const sig = getItemSignature(th.item);
      let entry = this.thrownItemMeshes.get(th.id);
      if (!entry || entry.sig !== sig) {
        if (entry) this.dynamicItemsGroup.remove(entry.group);
        const group = buildItem3D(th.item);
        group.scale.setScalar(0.98);
        this.dynamicItemsGroup.add(group);
        entry = { sig, group };
        this.thrownItemMeshes.set(th.id, entry);
      }
      entry.group.position.set(th.x, 0.68 + th.z * 1.45, th.y);
      entry.group.rotation.x += dt * 10;
      entry.group.rotation.z += dt * 7;
    }
  }
}
