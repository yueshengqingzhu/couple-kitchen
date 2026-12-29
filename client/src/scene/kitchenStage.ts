import * as THREE from 'three';
import {
  resolveCookwareResult,
  type Direction,
  type GameSnapshot,
  type LevelDefinition,
  type TileState,
} from '@couple-kitchen/shared';
import {
  THEME_PALETTES,
  clayMat,
  createConveyorTexture,
  createFloorTexture,
  createServingStripeTexture,
  createWaterTexture,
} from './materials.js';
import { buildIngredient3D, buildItem3D, getItemSignature } from './foodModels.js';

const G_BOX = new THREE.BoxGeometry(1, 1, 1);
const G_CYL = new THREE.CylinderGeometry(1, 1, 1, 14);
const G_SPHERE = new THREE.SphereGeometry(1, 12, 10);
const G_TORUS = new THREE.TorusGeometry(1, 0.22, 8, 16);

interface CrateAnim {
  lidPivot: THREE.Group;
  openTimer: number;
}

interface TileVisualSlot {
  key: string;
  anchor: THREE.Group;
  itemSig: string;
  itemMesh: THREE.Group | null;
  burnerGlow?: THREE.Mesh;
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
  ctx.font = 'bold 48px sans-serif';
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

    // Glowing Overcooked-style tile selection outline frame
    this.targetFrame = new THREE.Group();
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
    });
    const edgeH = 0.06;
    const edgeW = 0.08;
    for (const [x, z, sx, sz] of [
      [0, -0.5, 1.06, edgeW],
      [0, 0.5, 1.06, edgeW],
      [-0.5, 0, edgeW, 1.06],
      [0.5, 0, edgeW, 1.06],
    ]) {
      const bar = new THREE.Mesh(G_BOX, glowMat);
      bar.position.set(x, 0.94, z);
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

    // Outer diorama wood-plank ground plane (textured, never plain flat color!)
    const surroundTex = createFloorTexture('#5c3a27', '#503120');
    surroundTex.repeat.set(14, 10);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(52, 36),
      new THREE.MeshStandardMaterial({
        map: surroundTex,
        color: level.theme === 'river' ? 0x6ea855 : level.theme === 'nightmarket' ? 0x4b537a : 0xd4a582,
        roughness: 0.88,
      })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(level.width / 2, -0.22, level.height / 2);
    ground.receiveShadow = true;
    this.root.add(ground);

    // Raised kitchen platform plinth
    const plinth = new THREE.Mesh(G_BOX, clayMat(pal.trim, { roughness: 0.8 }));
    plinth.scale.set(level.width + 0.5, 0.28, level.height + 0.5);
    plinth.position.set(level.width / 2, -0.14, level.height / 2);
    plinth.receiveShadow = true;
    this.root.add(plinth);

    // Checkered kitchen floor
    const floorTex = createFloorTexture(pal.floorA, pal.floorB);
    floorTex.repeat.set(level.width / 2, level.height / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.72,
      metalness: 0.04,
    });
    const floorPlane = new THREE.Mesh(new THREE.PlaneGeometry(level.width, level.height), floorMat);
    floorPlane.rotation.x = -Math.PI / 2;
    floorPlane.position.set(level.width / 2, 0.005, level.height / 2);
    floorPlane.receiveShadow = true;
    this.root.add(floorPlane);

    // Shared animated textures for water / serving
    this.waterTexture = createWaterTexture();
    this.servingTexture = createServingStripeTexture();

    // Build all tiles
    for (const tile of level.tiles) {
      this.buildStaticTile(tile, pal);
    }

    // Add charming Overcooked diorama props around the perimeter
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

  private buildStaticTile(tile: LevelDefinition['tiles'][number], pal: typeof THEME_PALETTES['burger']): void {
    const cx = tile.x + 0.5;
    const cz = tile.y + 0.5;

    if (tile.type === 'floor') return;

    if (tile.type === 'river') {
      const waterMat = new THREE.MeshStandardMaterial({
        map: this.waterTexture!,
        roughness: 0.18,
        metalness: 0.15,
        transparent: true,
        opacity: 0.92,
      });
      const water = new THREE.Mesh(G_BOX, waterMat);
      water.scale.set(1.02, 0.14, 1.02);
      water.position.set(cx, -0.02, cz);
      water.receiveShadow = true;
      this.root.add(water);

      // Subtle wooden bank trim on edges
      const foam = new THREE.Mesh(G_BOX, clayMat(0xe0fbfc, { roughness: 0.4, opacity: 0.65, transparent: true }));
      foam.scale.set(0.08, 0.03, 0.98);
      foam.position.set(cx - 0.46, 0.06, cz);
      this.root.add(foam);
      const foam2 = foam.clone();
      foam2.position.x = cx + 0.46;
      this.root.add(foam2);
      return;
    }

    const group = new THREE.Group();
    group.position.set(cx, 0, cz);
    this.root.add(group);

    // Base chunky cabinet body
    const bodyColor =
      tile.type === 'stove'
        ? 0x43485c
        : tile.type === 'sink'
          ? 0x7c8a99
          : tile.type === 'trash'
            ? 0x3b4252
            : tile.type === 'conveyor'
              ? 0x3c4054
              : tile.type === 'pass_counter'
                ? 0xd4a373
                : pal.counterBody;

    const body = new THREE.Mesh(G_BOX, clayMat(bodyColor, { roughness: 0.68 }));
    body.scale.set(0.95, 0.78, 0.95);
    body.position.y = 0.39;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Top slab
    const topColor =
      tile.type === 'pass_counter'
        ? 0xf4d35e
        : tile.type === 'stove'
          ? 0x2b2d42
          : tile.type === 'plate_return'
            ? 0xb8e0d2
            : pal.counterTop;

    let burnerGlow: THREE.Mesh | undefined;

    if (tile.type === 'serving') {
      const topMat = new THREE.MeshStandardMaterial({
        map: this.servingTexture!,
        roughness: 0.4,
      });
      const top = new THREE.Mesh(G_BOX, topMat);
      top.scale.set(0.98, 0.14, 0.98);
      top.position.y = 0.84;
      top.castShadow = true;
      top.receiveShadow = true;
      group.add(top);

      // Gleaming brass service bell!
      const bell = new THREE.Mesh(G_SPHERE, clayMat(0xffd166, { roughness: 0.2, metalness: 0.65 }));
      bell.scale.set(0.14, 0.1, 0.14);
      bell.position.set(0.28, 0.95, -0.28);
      bell.castShadow = true;
      group.add(bell);
    } else if (tile.type === 'conveyor' && tile.conveyorDir) {
      const tex = createConveyorTexture();
      this.conveyorTextures.push(tex);
      const beltMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 });
      const belt = new THREE.Mesh(G_BOX, beltMat);
      belt.scale.set(0.98, 0.14, 0.98);
      belt.position.y = 0.84;
      belt.rotation.y = this.conveyorRotation(tile.conveyorDir);
      belt.receiveShadow = true;
      group.add(belt);

      // Chrome side rails
      const railMat = clayMat(0xadb5bd, { roughness: 0.3, metalness: 0.6 });
      for (const side of [-0.46, 0.46]) {
        const rail = new THREE.Mesh(G_BOX, railMat);
        rail.scale.set(0.98, 0.08, 0.07);
        rail.position.set(0, 0.92, side);
        rail.rotation.y = this.conveyorRotation(tile.conveyorDir);
        group.add(rail);
      }
    } else if (tile.type === 'crate' && tile.crateIngredient) {
      // Wooden ingredient crate with animated hinged lid + miniature 3D emblem!
      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, 0.8, -0.45);
      const lid = new THREE.Mesh(G_BOX, clayMat(0xd49a6a, { roughness: 0.72 }));
      lid.scale.set(0.96, 0.12, 0.96);
      lid.position.set(0, 0.04, 0.45);
      lid.castShadow = true;
      lid.receiveShadow = true;
      lidPivot.add(lid);

      // White medallion plaque on crate lid + miniature 3D ingredient sample
      const plaque = new THREE.Mesh(G_CYL, clayMat(0xfff8ee, { roughness: 0.5 }));
      plaque.scale.set(0.32, 0.03, 0.32);
      plaque.position.set(0, 0.11, 0.45);
      lidPivot.add(plaque);

      const sample = buildIngredient3D(tile.crateIngredient, 'raw');
      sample.position.set(0, 0.12, 0.45);
      sample.scale.setScalar(0.86);
      lidPivot.add(sample);

      group.add(lidPivot);
      this.crateAnims.set(`${tile.x},${tile.y}`, { lidPivot, openTimer: 0 });
    } else {
      const top = new THREE.Mesh(G_BOX, clayMat(topColor, { roughness: 0.55 }));
      top.scale.set(0.98, 0.13, 0.98);
      top.position.y = 0.84;
      top.castShadow = true;
      top.receiveShadow = true;
      group.add(top);

      if (tile.type === 'chopping') {
        // High-contrast rich walnut butcher block + gleaming resting knife!
        const board = new THREE.Mesh(G_BOX, clayMat(0xa6632c, { roughness: 0.58 }));
        board.scale.set(0.8, 0.08, 0.68);
        board.position.set(0, 0.94, 0.04);
        board.castShadow = true;
        board.receiveShadow = true;
        group.add(board);

        const inlay = new THREE.Mesh(G_BOX, clayMat(0xc88246, { roughness: 0.62 }));
        inlay.scale.set(0.68, 0.02, 0.54);
        inlay.position.set(0, 0.985, 0.04);
        group.add(inlay);

        // Resting 3D silver knife on the corner of the cutting board
        const blade = new THREE.Mesh(G_BOX, clayMat(0xe2e8f0, { roughness: 0.18, metalness: 0.8 }));
        blade.scale.set(0.08, 0.02, 0.34);
        blade.position.set(0.24, 1.0, -0.02);
        blade.rotation.y = 0.28;
        blade.castShadow = true;
        const kHandle = new THREE.Mesh(G_BOX, clayMat(0x2b2118, { roughness: 0.7 }));
        kHandle.scale.set(0.055, 0.035, 0.16);
        kHandle.position.set(0.3, 1.0, 0.2);
        kHandle.rotation.y = 0.28;
        group.add(blade, kHandle);
      } else if (tile.type === 'plate_return') {
        // Mint ceramic tray guide + stacked plate accent
        const tray = new THREE.Mesh(G_BOX, clayMat(0x52b788, { roughness: 0.45 }));
        tray.scale.set(0.74, 0.04, 0.74);
        tray.position.y = 0.92;
        group.add(tray);
      } else if (tile.type === 'stove') {
        // Burner grate + glowing gas ring
        const grate = new THREE.Mesh(G_TORUS, clayMat(0x1b1d29, { roughness: 0.4, metalness: 0.6 }));
        grate.rotation.x = Math.PI / 2;
        grate.scale.set(0.28, 0.28, 0.14);
        grate.position.y = 0.92;
        group.add(grate);

        burnerGlow = new THREE.Mesh(
          G_TORUS,
          clayMat(0xff6d00, { emissive: 0xff5400, emissiveIntensity: 1.4, roughness: 0.3 })
        );
        burnerGlow.rotation.x = Math.PI / 2;
        burnerGlow.scale.set(0.22, 0.22, 0.14);
        burnerGlow.position.y = 0.915;
        burnerGlow.visible = false;
        group.add(burnerGlow);

        // Cute front stove knobs
        for (const kx of [-0.24, 0, 0.24]) {
          const knob = new THREE.Mesh(G_CYL, clayMat(0xe9ecef, { metalness: 0.5 }));
          knob.rotation.x = Math.PI / 2;
          knob.scale.set(0.055, 0.06, 0.055);
          knob.position.set(kx, 0.64, 0.49);
          group.add(knob);
        }
      } else if (tile.type === 'sink') {
        const water = new THREE.Mesh(G_BOX, clayMat(0x4cc9f0, { roughness: 0.15, opacity: 0.85, transparent: true }));
        water.scale.set(0.72, 0.05, 0.64);
        water.position.set(0, 0.91, 0.04);
        group.add(water);
        // Chrome faucet
        const pipe = new THREE.Mesh(G_CYL, clayMat(0xced4da, { roughness: 0.2, metalness: 0.8 }));
        pipe.scale.set(0.045, 0.28, 0.045);
        pipe.position.set(0, 1.04, -0.32);
        group.add(pipe);
        const spout = new THREE.Mesh(G_BOX, clayMat(0xced4da, { roughness: 0.2, metalness: 0.8 }));
        spout.scale.set(0.08, 0.06, 0.22);
        spout.position.set(0, 1.16, -0.22);
        group.add(spout);
      } else if (tile.type === 'trash') {
        const hole = new THREE.Mesh(G_BOX, clayMat(0x161920, { roughness: 0.95 }));
        hole.scale.set(0.68, 0.06, 0.68);
        hole.position.y = 0.9;
        group.add(hole);
      } else if (tile.type === 'counter') {
        // Cute drawer handle on front
        const handle = new THREE.Mesh(G_BOX, clayMat(0xfff1dc, { roughness: 0.4 }));
        handle.scale.set(0.28, 0.05, 0.06);
        handle.position.set(0, 0.54, 0.49);
        group.add(handle);
      }
    }

    // Dynamic slot for item sitting on this tile + floating 3D progress bar + status badge
    const key = `${tile.x},${tile.y}`;
    const anchor = new THREE.Group();
    anchor.position.set(cx, tile.type === 'crate' ? 0.98 : 0.91, cz);
    this.dynamicItemsGroup.add(anchor);

    const barGroup = new THREE.Group();
    barGroup.position.set(cx, 1.62, cz);
    const barBg = new THREE.Mesh(G_BOX, new THREE.MeshBasicMaterial({ color: 0x1b1d29 }));
    barBg.scale.set(0.76, 0.12, 0.06);
    const barFill = new THREE.Mesh(G_BOX, new THREE.MeshBasicMaterial({ color: 0x52b788 }));
    barFill.scale.set(0.7, 0.08, 0.08);
    barGroup.add(barBg, barFill);
    barGroup.visible = false;
    this.dynamicItemsGroup.add(barGroup);

    const badgeSprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
    badgeSprite.position.set(cx, 1.72, cz);
    badgeSprite.scale.set(0.46, 0.46, 1);
    badgeSprite.visible = false;
    badgeSprite.renderOrder = 25;
    this.dynamicItemsGroup.add(badgeSprite);

    this.tileSlots.set(key, {
      key,
      anchor,
      itemSig: '',
      itemMesh: null,
      burnerGlow,
      barGroup,
      barFill,
      badgeSprite,
      badgeKind: '',
    });
  }

  private buildDioramaProps(level: LevelDefinition): void {
    const w = level.width;
    const h = level.height;

    // Corner wooden pillars with warm hanging lanterns / lights around the kitchen!
    const pillarMat = clayMat(THEME_PALETTES[level.theme].trim, { roughness: 0.72 });
    const corners: Array<[number, number]> = [
      [-0.55, -0.55],
      [w + 0.55, -0.55],
      [-0.55, h + 0.55],
      [w + 0.55, h + 0.55],
    ];
    for (const [px, pz] of corners) {
      const post = new THREE.Mesh(G_CYL, pillarMat);
      post.scale.set(0.18, 2.2, 0.18);
      post.position.set(px, 1.0, pz);
      post.castShadow = true;
      this.root.add(post);

      // Swaying lantern on top corners
      if (pz < 0) {
        const lantern = new THREE.Group();
        lantern.position.set(px, 2.0, pz + 0.28);
        const lanternColor =
          level.theme === 'sushi' || level.theme === 'hotpot'
            ? 0xff595e
            : level.theme === 'nightmarket'
              ? 0xffd166
              : 0xffb703;
        const globe = new THREE.Mesh(
          G_SPHERE,
          clayMat(lanternColor, { emissive: lanternColor, emissiveIntensity: 0.65, roughness: 0.35 })
        );
        globe.scale.set(0.24, 0.3, 0.24);
        lantern.add(globe);
        this.root.add(lantern);
        this.lanterns.push(lantern);
      }
    }

    // Potted lush green plants flanking the kitchen corners for warm diorama depth!
    for (const [px, pz] of [
      [-1.35, 1.4],
      [-1.35, h - 1.4],
      [w + 1.35, 1.4],
      [w + 1.35, h - 1.4],
    ]) {
      const pot = new THREE.Mesh(G_CYL, clayMat(0xd97742, { roughness: 0.72 }));
      pot.scale.set(0.32, 0.42, 0.32);
      pot.position.set(px, 0.05, pz);
      pot.castShadow = true;
      this.root.add(pot);

      for (const [ox, oy, oz, r] of [
        [0, 0.44, 0, 0.32],
        [-0.18, 0.36, 0.12, 0.22],
        [0.18, 0.38, -0.1, 0.24],
      ]) {
        const bush = new THREE.Mesh(G_SPHERE, clayMat(0x52b788, { roughness: 0.65 }));
        bush.scale.setScalar(r);
        bush.position.set(px + ox, oy, pz + oz);
        bush.castShadow = true;
        this.root.add(bush);
      }
    }

    // Theme-specific diorama charm outside the walls
    if (level.theme === 'river') {
      // River stones & lilypads outside top & bottom banks
      for (const [rx, rz] of [[5.8, -0.9], [7.2, -0.8], [5.7, h + 0.9], [7.3, h + 1.0]]) {
        const rock = new THREE.Mesh(G_SPHERE, clayMat(0x8d99ae, { roughness: 0.85 }));
        rock.scale.set(0.45, 0.26, 0.38);
        rock.position.set(rx, 0.05, rz);
        this.root.add(rock);
      }
    } else if (level.theme === 'nightmarket' || level.theme === 'burger') {
      // Overhead fairy light garland across the top edge!
      const bulbColors = [0xffd166, 0xff7b7b, 0x4cc9f0, 0x95d5b2];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        const bx = -0.3 + t * (w + 0.6);
        const sag = Math.sin(t * Math.PI) * 0.35;
        const col = bulbColors[i % bulbColors.length];
        const bulb = new THREE.Mesh(
          G_SPHERE,
          clayMat(col, { emissive: col, emissiveIntensity: 0.9, roughness: 0.25 })
        );
        bulb.scale.setScalar(0.11);
        bulb.position.set(bx, 2.25 - sag, -0.65);
        this.root.add(bulb);
      }
    }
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
    if (anim) anim.openTimer = 0.38;
  }

  syncState(snapshot: GameSnapshot, activeSeat: 0 | 1, dt: number, nowSec: number): void {
    // Scroll animated conveyor belts & river water
    for (const tex of this.conveyorTextures) {
      tex.offset.x = (tex.offset.x - dt * 0.72) % 1;
    }
    if (this.waterTexture) {
      this.waterTexture.offset.y = (this.waterTexture.offset.y + dt * 0.22) % 1;
    }
    if (this.servingTexture) {
      this.servingTexture.offset.x = (this.servingTexture.offset.x - dt * 0.35) % 1;
    }

    // Gentle lantern sway
    for (let i = 0; i < this.lanterns.length; i++) {
      this.lanterns[i].rotation.z = Math.sin(nowSec * 2.1 + i * 1.4) * 0.14;
    }

    // Crate lid bounce animations
    for (const anim of this.crateAnims.values()) {
      if (anim.openTimer > 0) {
        anim.openTimer = Math.max(0, anim.openTimer - dt);
        const p = Math.sin((anim.openTimer / 0.38) * Math.PI);
        anim.lidPivot.rotation.x = -p * 1.05;
      } else {
        anim.lidPivot.rotation.x = 0;
      }
    }

    // Target highlight outline
    const localChef = snapshot.chefs[activeSeat];
    if (localChef.targetTile) {
      this.targetFrame.visible = true;
      this.targetFrame.position.set(localChef.targetTile.x + 0.5, 0, localChef.targetTile.y + 0.5);
      const pulse = 1.0 + Math.sin(nowSec * 9) * 0.03;
      this.targetFrame.scale.set(pulse, 1, pulse);
    } else {
      this.targetFrame.visible = false;
    }

    // Sync tile items, burner glow, progress bars & status badges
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

      // Stove burner glow + subtle simmering vibration
      if (slot.burnerGlow) {
        const activeCook =
          tile.item?.kind === 'cookware' && (tile.item.state === 'cooking' || tile.item.state === 'cooked');
        slot.burnerGlow.visible = activeCook;
        if (activeCook && slot.itemMesh) {
          const jitter = tile.item?.kind === 'cookware' && tile.item.burnTimer > 2 ? 0.025 : 0.008;
          slot.itemMesh.position.x = Math.sin(nowSec * 36 + tile.x) * jitter;
          slot.itemMesh.position.y = Math.abs(Math.cos(nowSec * 28)) * jitter;
        } else if (slot.itemMesh) {
          slot.itemMesh.position.set(0, 0, 0);
        }
      }

      // Floating 3D progress bar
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
        slot.barFill.scale.x = Math.max(0.02, 0.7 * progress);
        slot.barFill.position.x = -0.35 + (0.7 * progress) / 2;
        (slot.barFill.material as THREE.MeshBasicMaterial).color.setHex(barColor);
      } else {
        slot.barGroup.visible = false;
      }

      // Status badge (✓ / + / !) for cookware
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
        sm.map = wantBadge === 'ok' ? BADGE_OK_TEX : wantBadge === 'add' ? BADGE_ADD_TEX : wantBadge === 'warn' ? BADGE_WARN_TEX : null;
        sm.needsUpdate = true;
      }
      if (wantBadge) {
        slot.badgeSprite.visible = wantBadge !== 'warn' || Math.sin(nowSec * 16) > -0.25;
        const s = wantBadge === 'warn' ? 0.56 + Math.sin(nowSec * 20) * 0.08 : 0.44;
        slot.badgeSprite.scale.set(s, s, 1);
      } else {
        slot.badgeSprite.visible = false;
      }
    }

    // Sync loose floor items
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
        group.scale.setScalar(0.85);
        this.dynamicItemsGroup.add(group);
        entry = { sig, group };
        this.floorItemMeshes.set(fi.id, entry);
      }
      entry.group.position.set(fi.x, 0.04, fi.y);
      entry.group.rotation.y = Math.sin(nowSec * 3 + fi.x) * 0.15;
    }

    // Sync flying thrown items with lively spin!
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
        group.scale.setScalar(0.95);
        this.dynamicItemsGroup.add(group);
        entry = { sig, group };
        this.thrownItemMeshes.set(th.id, entry);
      }
      entry.group.position.set(th.x, 0.65 + th.z * 1.4, th.y);
      entry.group.rotation.x += dt * 10;
      entry.group.rotation.z += dt * 7;
    }
  }
}
