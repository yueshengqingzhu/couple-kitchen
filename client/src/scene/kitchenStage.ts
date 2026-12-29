import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  INGREDIENT_META,
  resolveCookwareResult,
  type Direction,
  type GameSnapshot,
  type LevelDefinition,
} from '@couple-kitchen/shared';
import {
  THEME_PALETTES,
  clayMat,
  createAwningTexture,
  createButcherBlockTexture,
  createCabinetPanelTexture,
  createChalkboardTexture,
  createChoppingBoardTexture,
  createConveyorTexture,
  createCrateLabelTexture,
  createCrateTexture,
  createFloorTexture,
  createHighwayTexture,
  createIceTexture,
  createLavaTexture,
  createNeonSignTexture,
  createRunnerRugTexture,
  createServingStripeTexture,
  createSubwayWallTexture,
  createTableclothTexture,
  createWaterTexture,
  createWoodPlankTexture,
  glossyMat,
  metalMat,
  type Theme3DPalette,
} from './materials.js';
import { buildIngredient3D, buildItem3D, getItemSignature } from './foodModels.js';
import { kayKitAssets, type KayKitModelName } from './kaykitAssets.js';
import { kenneyAssets } from './kenneyAssets.js';
import { buildOuterWorldForLevel, type OuterWorldRig } from './outerWorld.js';

const G_BODY_ROUND = new RoundedBoxGeometry(0.96, 0.78, 0.96, 3, 0.06);
const G_TOP_ROUND = new RoundedBoxGeometry(1.0, 0.14, 1.0, 3, 0.045);
const G_BOARD_ROUND = new RoundedBoxGeometry(0.84, 0.085, 0.72, 3, 0.025);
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
  itemPop: number;
  burnerFlames?: THREE.Group;
  barGroup: THREE.Group;
  barFill: THREE.Mesh;
  badgeSprite: THREE.Sprite;
  badgeKind: '' | 'ok' | 'add' | 'warn';
  contentsSprite: THREE.Sprite;
  contentsKey: string;
}

const TOKEN_ICONS: Record<string, string> = {
  patty_chopped: '🥩',
  patty_cooked: '🍖',
  tomato_chopped: '🍅',
  egg: '🥚',
  rice: '🌾',
  rice_cooked: '🍚',
  beef: '🥩',
  mushroom_chopped: '🍄',
  shrimp: '🍤',
  dough: '🥟',
  cheese_chopped: '🧀',
  bun: '🍞',
  nori: '⬛',
  lettuce_chopped: '🥬',
  salmon_chopped: '🍣',
  cucumber_chopped: '🥒',
  stir_fry_tomato_egg: '🍳',
  tomato_egg_soup: '🍲',
  tomato_beef_hotpot: '🍲',
  mushroom_shrimp_hotpot: '🍲',
  deluxe_hotpot: '🍲',
  margherita_pizza: '🍕',
  beef_pizza: '🍕',
  xiaolongbao: '🥟',
  shrimp_dumpling: '🥟',
};

const contentsTexCache = new Map<string, THREE.CanvasTexture>();

function getContentsPillTexture(tokens: string[]): THREE.CanvasTexture {
  const key = tokens.join('+');
  const cached = contentsTexCache.get(key);
  if (cached) return cached;

  const icons = tokens.map((t) => TOKEN_ICONS[t] ?? '•').join(' ');
  const c = document.createElement('canvas');
  c.width = 180;
  c.height = 56;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 180, 56);

  const w = Math.min(168, Math.max(66, tokens.length * 44 + 26));
  ctx.beginPath();
  ctx.roundRect((180 - w) / 2, 8, w, 40, 20);
  ctx.fillStyle = 'rgba(255, 253, 246, 0.94)';
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#6c3d1e';
  ctx.stroke();

  ctx.font = '28px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(icons, 90, 29);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  contentsTexCache.set(key, tex);
  return tex;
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

interface BridgeVisual {
  group: THREE.Group;
  deckMat: THREE.MeshStandardMaterial;
  lampMat: THREE.MeshStandardMaterial;
  currentY: number;
}

interface PlateButtonVisual {
  cap: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
}

export class KitchenStage3D {
  readonly root = new THREE.Group();
  private tileSlots = new Map<string, TileVisualSlot>();
  private crateAnims = new Map<string, CrateAnim>();
  private bridgeVisuals = new Map<string, BridgeVisual>();
  private plateButtonVisuals = new Map<string, PlateButtonVisual>();
  private customerGroup: THREE.Group | null = null;
  private customerLeftHand: THREE.Object3D | null = null;
  private customerRightHand: THREE.Object3D | null = null;
  private customerBubble: THREE.Sprite | null = null;
  private customerBubbleKey = '';
  private customerHappyTimer = 0;
  private servingBell: THREE.Object3D | null = null;
  private servingBellRing: THREE.Mesh | null = null;
  private servingBellPop = 0;
  private outerWorld: OuterWorldRig | null = null;
  private conveyorTextures: THREE.CanvasTexture[] = [];
  private waterTexture: THREE.CanvasTexture | null = null;
  private highwayTexture: THREE.CanvasTexture | null = null;
  private servingTexture: THREE.CanvasTexture | null = null;
  private lanterns: THREE.Object3D[] = [];
  private lilypads: THREE.Object3D[] = [];
  private highwayProps: THREE.Object3D[] = [];
  private truckWheels: THREE.Object3D[] = [];
  private portalRings: Array<{ outer: THREE.Object3D; inner: THREE.Object3D; phase: number }> = [];
  private targetFrame: THREE.Group;
  private targetFrameMat: THREE.MeshBasicMaterial;
  private floorItemMeshes = new Map<string, { sig: string; group: THREE.Group }>();
  private thrownItemMeshes = new Map<string, { sig: string; group: THREE.Group; shadow: THREE.Mesh }>();
  private dynamicItemsGroup = new THREE.Group();

  levelId = -1;
  private builtWithKayKit = false;
  private builtWithKenney = false;

  constructor() {
    this.root.add(this.dynamicItemsGroup);

    // Sleek Overcooked 2-style 4-corner glowing L-brackets around the targeted station!
    this.targetFrame = new THREE.Group();
    this.targetFrameMat = new THREE.MeshBasicMaterial({
      color: 0xfff8dc,
      transparent: true,
      opacity: 0.92,
    });
    const edgeH = 0.055;
    const edgeW = 0.068;
    const armLen = 0.28;
    const half = 0.51;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const bx = new THREE.Mesh(G_BOX, this.targetFrameMat);
        bx.position.set(sx * (half - armLen * 0.5 + edgeW * 0.5), 0.94, sz * half);
        bx.scale.set(armLen, edgeH, edgeW);
        const bz = new THREE.Mesh(G_BOX, this.targetFrameMat);
        bz.position.set(sx * half, 0.94, sz * (half - armLen * 0.5 + edgeW * 0.5));
        bz.scale.set(edgeW, edgeH, armLen);
        this.targetFrame.add(bx, bz);
      }
    }
    this.targetFrame.visible = false;
    this.root.add(this.targetFrame);
  }

  needsKayKitRebuild(): boolean {
    return (
      (kayKitAssets.ready && !this.builtWithKayKit) ||
      (kenneyAssets.ready && !this.builtWithKenney)
    );
  }

  triggerCustomerCelebrate(): void {
    this.customerHappyTimer = 1.6;
    this.servingBellPop = 1.0;
  }

  buildForLevel(level: LevelDefinition): void {
    this.clearStage();
    this.levelId = level.id;
    this.builtWithKayKit = kayKitAssets.ready;
    this.builtWithKenney = kenneyAssets.ready;
    const pal = THEME_PALETTES[level.theme];

    // Warm textured outer diorama hardwood floorboards / riverbank grass / speeding highway asphalt!
    this.highwayTexture = level.theme === 'highway' ? createHighwayTexture() : null;
    if (this.highwayTexture) {
      this.highwayTexture.repeat.set(6, 5);
    }
    const surroundTex = this.highwayTexture ?? createWoodPlankTexture(pal.surroundA, pal.surroundB);
    if (!this.highwayTexture) surroundTex.repeat.set(9, 7);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(58, 42),
      new THREE.MeshStandardMaterial({
        map: surroundTex,
        roughness: level.theme === 'highway' ? 0.72 : 0.84,
        metalness: 0.03,
        envMapIntensity: 0.35,
      })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(level.width / 2, -0.24, level.height / 2);
    ground.receiveShadow = true;
    this.root.add(ground);

    if (level.theme === 'highway') {
      // Twin speeding 3D Food Truck chassis (Red Left Truck & Blue Right Truck) with spinning tires & headlights!
      const buildTruckChassis = (xStart: number, width: number, bodyCol: number, wheelSideX: number) => {
        const cx = xStart + width / 2;
        const truckBed = new THREE.Mesh(
          new RoundedBoxGeometry(width + 0.38, 0.34, level.height + 0.55, 3, 0.08),
          clayMat(bodyCol, { roughness: 0.45 })
        );
        truckBed.position.set(cx, -0.19, level.height / 2);
        truckBed.castShadow = true;
        truckBed.receiveShadow = true;
        this.root.add(truckBed);

        // Chrome bumper + bright glowing yellow headlights at the front!
        const bumper = new THREE.Mesh(
          new RoundedBoxGeometry(width + 0.2, 0.14, 0.16, 2, 0.03),
          metalMat(0xdbe2ea, 0.2, 0.88)
        );
        bumper.position.set(cx, -0.14, -0.45);
        this.root.add(bumper);
        const lampMat = clayMat(0xffe066, { emissive: 0xffd166, emissiveIntensity: 1.8, roughness: 0.2 });
        for (const ox of [-width * 0.34, width * 0.34]) {
          const hl = new THREE.Mesh(G_SPHERE, lampMat);
          hl.scale.set(0.18, 0.12, 0.1);
          hl.position.set(cx + ox, -0.12, -0.52);
          this.root.add(hl);
        }

        // Spinning rubber tires with silver rims on the outer truck shoulder
        const tireMat = clayMat(0x1b1d24, { roughness: 0.82 });
        const rimMat = metalMat(0xcbd5e1, 0.22, 0.85);
        for (const wz of [1.4, 4.0, 6.6]) {
          const wheel = new THREE.Group();
          wheel.position.set(wheelSideX, -0.18, wz);
          const tire = new THREE.Mesh(G_CYL, tireMat);
          tire.rotation.z = Math.PI / 2;
          tire.scale.set(0.36, 0.24, 0.36);
          tire.castShadow = true;
          const hub = new THREE.Mesh(G_BOX, rimMat);
          hub.scale.set(0.28, 0.22, 0.08);
          wheel.add(tire, hub);
          this.root.add(wheel);
          this.truckWheels.push(wheel);
        }
      };
      buildTruckChassis(0, 6, 0xd62828, -0.26);
      buildTruckChassis(8, 6, 0x2a6f97, 14.26);

      // Separate floor planes for Left Truck (cols 0..5) and Right Truck (cols 8..13) leaving open speeding road in middle!
      const floorTex = createFloorTexture(pal.floorA, pal.floorB);
      floorTex.repeat.set(3, level.height / 2);
      const floorMat = new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.52,
        metalness: 0.06,
        envMapIntensity: 0.4,
      });
      for (const fx of [3, 11]) {
        const fp = new THREE.Mesh(new THREE.PlaneGeometry(6, level.height), floorMat);
        fp.rotation.x = -Math.PI / 2;
        fp.position.set(fx, 0.005, level.height / 2);
        fp.receiveShadow = true;
        this.root.add(fp);
      }

      // Rushing roadside trees & highway streetlamps scrolling past on both shoulders!
      for (let i = 0; i < 8; i++) {
        const side = i % 2 === 0 ? -3.4 : level.width + 3.4;
        const prop = new THREE.Group();
        prop.position.set(side, -0.22, -8 + i * 3.2);
        const trunk = new THREE.Mesh(G_CYL, clayMat(0x6d4727, { roughness: 0.72 }));
        trunk.scale.set(0.18, 0.9, 0.18);
        trunk.position.y = 0.45;
        const foliage = new THREE.Mesh(G_CONE, clayMat(0x2d6a4f, { roughness: 0.55 }));
        foliage.scale.set(0.72, 1.65, 0.72);
        foliage.position.y = 1.45;
        foliage.castShadow = true;
        prop.add(trunk, foliage);
        this.root.add(prop);
        this.highwayProps.push(prop);
      }
    } else {
      // Chunky dark-wood kitchen platform plinth (top below y=0 so floorPlane never z-fights!)
      const plinth = new THREE.Mesh(
        new RoundedBoxGeometry(level.width + 0.65, 0.34, level.height + 0.65, 3, 0.08),
        clayMat(pal.trim, { roughness: 0.65 })
      );
      plinth.position.set(level.width / 2, -0.19, level.height / 2);
      plinth.receiveShadow = true;
      plinth.castShadow = true;
      this.root.add(plinth);

      // Rich warm ceramic checkered kitchen floor (saturated so white plates & food pop!)
      const floorTex = createFloorTexture(pal.floorA, pal.floorB);
      floorTex.repeat.set(level.width / 2, level.height / 2);
      const floorMat = new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.55,
        metalness: 0.04,
        envMapIntensity: 0.38,
      });
      const floorPlane = new THREE.Mesh(new THREE.PlaneGeometry(level.width, level.height), floorMat);
      floorPlane.rotation.x = -Math.PI / 2;
      floorPlane.position.set(level.width / 2, 0.005, level.height / 2);
      floorPlane.receiveShadow = true;
      this.root.add(floorPlane);
    }

    // Shared rich painted Shaker cabinets + warm honey butcher-block countertops!
    const cabinetMat = new THREE.MeshStandardMaterial({
      map: createCabinetPanelTexture(pal.cabinetBase, pal.cabinetDark),
      roughness: 0.58,
      metalness: 0.05,
      envMapIntensity: 0.38,
    });
    const butcherTopMat = new THREE.MeshStandardMaterial({
      map: createButcherBlockTexture(pal.butcherA, pal.butcherB),
      roughness: 0.44,
      metalness: 0.04,
      envMapIntensity: 0.42,
    });
    const crateMat = new THREE.MeshStandardMaterial({
      map: createCrateTexture(),
      roughness: 0.68,
      envMapIntensity: 0.32,
    });
    const awningMat = new THREE.MeshStandardMaterial({
      map: createAwningTexture(pal.awningA, pal.awningB),
      roughness: 0.65,
      envMapIntensity: 0.35,
    });
    const chopBoardMat = new THREE.MeshStandardMaterial({
      map: createChoppingBoardTexture(),
      roughness: 0.5,
      envMapIntensity: 0.35,
    });

    this.waterTexture = level.theme === 'volcano' ? createLavaTexture() : createWaterTexture();
    this.servingTexture = createServingStripeTexture();

    for (const tile of level.tiles) {
      this.buildStaticTile(tile, level, cabinetMat, butcherTopMat, crateMat, awningMat, chopBoardMat);
    }

    // Cozy woven kitchen runner rugs on the floor in front of stoves & sink!
    const rugMat = new THREE.MeshStandardMaterial({
      map: createRunnerRugTexture(pal.awningA, pal.awningB),
      roughness: 0.85,
      transparent: true,
    });
    const stoveRug = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.05), rugMat);
    stoveRug.rotation.x = -Math.PI / 2;
    stoveRug.position.set(9.5, 0.013, 1.5);
    stoveRug.receiveShadow = true;
    this.root.add(stoveRug);

    const sinkRug = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 2.2), rugMat);
    sinkRug.rotation.x = -Math.PI / 2;
    sinkRug.position.set(12.35, 0.013, 4.5);
    sinkRug.receiveShadow = true;
    this.root.add(sinkRug);

    // Build real 3D Overcooked Kitchen Back Wall (subway tiles, arched windows, chalkboard/neon menu, hanging copper pans!)
    this.buildKitchenBackWall(level, pal);

    // Build lived-in themed outer diorama props!
    this.buildDioramaProps(level, pal);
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
    this.bridgeVisuals.clear();
    this.plateButtonVisuals.clear();
    this.customerGroup = null;
    this.customerLeftHand = null;
    this.customerRightHand = null;
    this.customerBubble = null;
    this.customerBubbleKey = '';
    this.servingBell = null;
    this.servingBellRing = null;
    this.servingBellPop = 0;
    this.outerWorld = null;
    this.conveyorTextures = [];
    this.waterTexture = null;
    this.highwayTexture = null;
    this.servingTexture = null;
    this.lanterns = [];
    this.lilypads = [];
    this.highwayProps = [];
    this.truckWheels = [];
    this.portalRings = [];
    this.floorItemMeshes.clear();
    this.thrownItemMeshes.clear();
  }

  private buildKitchenBackWall(level: LevelDefinition, pal: Theme3DPalette): void {
    const w = level.width;
    const wallGroup = new THREE.Group();
    wallGroup.position.set(w / 2, 0, -0.32);

    // Subway-tiled + wood-wainscoted kitchen back wall
    const wallTex = createSubwayWallTexture(pal.wallTile, pal.wallWainscot);
    wallTex.repeat.set(w / 2.2, 1);
    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      roughness: 0.55,
      metalness: 0.04,
      envMapIntensity: 0.35,
    });
    const backWall = new THREE.Mesh(
      new RoundedBoxGeometry(w + 0.6, 2.5, 0.26, 2, 0.04),
      wallMat
    );
    backWall.position.set(0, 1.25, 0);
    backWall.receiveShadow = true;
    backWall.castShadow = true;
    wallGroup.add(backWall);

    // Chunky wooden crown molding along top of back wall
    const crown = new THREE.Mesh(
      new RoundedBoxGeometry(w + 0.85, 0.18, 0.38, 2, 0.04),
      clayMat(pal.trim, { roughness: 0.58 })
    );
    crown.position.set(0, 2.52, 0.04);
    crown.castShadow = true;
    wallGroup.add(crown);

    // 2 Warm Glowing Kitchen Windows with wooden frames & mullions
    const frameMat = clayMat(pal.trim, { roughness: 0.6 });
    const glassMat = clayMat(pal.windowGlow, {
      emissive: pal.windowGlow,
      emissiveIntensity: 0.72,
      roughness: 0.2,
    });
    for (const wx of [-4.4, 4.4]) {
      const win = new THREE.Group();
      win.position.set(wx, 1.66, 0.15);
      const outer = new THREE.Mesh(new RoundedBoxGeometry(2.15, 1.15, 0.12, 2, 0.03), frameMat);
      const glass = new THREE.Mesh(G_BOX, glassMat);
      glass.scale.set(1.88, 0.9, 0.06);
      glass.position.z = 0.04;
      const barV = new THREE.Mesh(G_BOX, frameMat);
      barV.scale.set(0.08, 0.94, 0.1);
      barV.position.z = 0.06;
      const barH = new THREE.Mesh(G_BOX, frameMat);
      barH.scale.set(1.92, 0.08, 0.1);
      barH.position.z = 0.06;
      const sill = new THREE.Mesh(new RoundedBoxGeometry(2.35, 0.1, 0.22, 2, 0.02), frameMat);
      sill.position.set(0, -0.58, 0.06);
      win.add(outer, glass, barV, barH, sill);
      wallGroup.add(win);
    }

    // Center Menu Sign: Glowing Neon for Level 5 Night Market, Hand-Drawn Chalkboard for Levels 1-4!
    const menuFrame = new THREE.Mesh(
      new RoundedBoxGeometry(2.85, 1.25, 0.12, 2, 0.03),
      clayMat(pal.trim, { roughness: 0.58 })
    );
    menuFrame.position.set(0, 1.68, 0.14);
    const menuFace = new THREE.Mesh(
      new THREE.PlaneGeometry(2.58, 1.02),
      new THREE.MeshBasicMaterial({
        map:
          level.theme === 'nightmarket'
            ? createNeonSignTexture(pal.signText)
            : createChalkboardTexture(pal.signText),
      })
    );
    menuFace.position.set(0, 1.68, 0.21);
    wallGroup.add(menuFrame, menuFace);

    // Warm brass kitchen wall sconces flanking the menu board!
    const sconceMetal = metalMat(0xd4a359, 0.25, 0.85);
    const sconceGlow = clayMat(0xffe8a3, { emissive: 0xffc857, emissiveIntensity: 1.5, roughness: 0.2 });
    for (const sx of [-1.62, 1.62]) {
      const mount = new THREE.Mesh(G_CYL, sconceMetal);
      mount.rotation.x = Math.PI / 2;
      mount.scale.set(0.08, 0.08, 0.08);
      mount.position.set(sx, 1.85, 0.14);
      const shade = new THREE.Mesh(G_SPHERE, sconceGlow);
      shade.scale.set(0.11, 0.14, 0.11);
      shade.position.set(sx, 1.94, 0.22);
      wallGroup.add(mount, shade);
    }

    // Level 3 Sushi Japanese Noren Split Fabric Curtains along top eaves!
    if (level.theme === 'sushi') {
      const norenMat = clayMat(0x9b2226, { roughness: 0.72 });
      for (let i = -5; i <= 5; i += 2) {
        const cloth = new THREE.Mesh(new RoundedBoxGeometry(0.92, 0.52, 0.04, 2, 0.01), norenMat);
        cloth.position.set(i * 0.95, 2.22, 0.26);
        wallGroup.add(cloth);
      }
    }

    // Level 4 Hotpot Spicy Chili Garlands!
    if (level.theme === 'hotpot') {
      for (const cx of [-6.0, 6.0]) {
        for (let k = 0; k < 4; k++) {
          const chili = new THREE.Mesh(G_CONE, glossyMat(0xe63946, 0.2));
          chili.scale.set(0.055, 0.18, 0.055);
          chili.position.set(cx, 2.0 - k * 0.22, 0.22);
          chili.rotation.z = k % 2 === 0 ? 0.35 : -0.35;
          wallGroup.add(chili);
        }
      }
    }

    // Hanging Copper Skillet & Utensil Rack (between left window & chalkboard)
    const rackBar = new THREE.Mesh(G_CYL, metalMat(0x2b2d42, 0.35, 0.8));
    rackBar.rotation.z = Math.PI / 2;
    rackBar.scale.set(0.03, 1.6, 0.03);
    rackBar.position.set(-2.35, 2.02, 0.2);
    wallGroup.add(rackBar);

    const copper = metalMat(0xd97742, 0.22, 0.85);
    for (const [px, r] of [[-2.8, 0.22], [-2.35, 0.18], [-1.92, 0.2]]) {
      const hook = new THREE.Mesh(G_BOX, metalMat(0x495057, 0.3, 0.8));
      hook.scale.set(0.035, 0.24, 0.035);
      hook.position.set(px, 1.88, 0.2);
      const pan = new THREE.Mesh(G_CYL, copper);
      pan.rotation.x = Math.PI / 2;
      pan.scale.set(r, 0.06, r);
      pan.position.set(px, 1.56, 0.21);
      wallGroup.add(hook, pan);
    }

    // Wooden Spice Shelf with colorful miniature sauce & spice jars (between chalkboard & right window)
    const shelf = new THREE.Mesh(new RoundedBoxGeometry(1.65, 0.09, 0.26, 2, 0.02), frameMat);
    shelf.position.set(2.35, 1.52, 0.22);
    wallGroup.add(shelf);
    const jarColors = [0xe63946, 0xffbe0b, 0x52b788, 0xff7b54, 0x4cc9f0];
    for (let i = 0; i < 5; i++) {
      const jar = new THREE.Mesh(G_CYL, glossyMat(jarColors[i], 0.2));
      jar.scale.set(0.08, 0.22 + (i % 2) * 0.07, 0.08);
      jar.position.set(1.75 + i * 0.3, 1.68 + (i % 2) * 0.03, 0.22);
      const cap = new THREE.Mesh(G_CYL, clayMat(0xfff8eb));
      cap.scale.set(0.065, 0.05, 0.065);
      cap.position.set(1.75 + i * 0.3, 1.81 + (i % 2) * 0.06, 0.22);
      wallGroup.add(jar, cap);
    }

    this.root.add(wallGroup);
  }

  private buildStaticTile(
    tile: LevelDefinition['tiles'][number],
    level: LevelDefinition,
    cabinetMat: THREE.Material,
    butcherTopMat: THREE.Material,
    crateMat: THREE.Material,
    awningMat: THREE.Material,
    chopBoardMat: THREE.Material
  ): void {
    const cx = tile.x + 0.5;
    const cz = tile.y + 0.5;

    if (tile.type === 'floor' || tile.type === 'highway') return;

    // Slippery translucent Glacier Ice sheet!
    if (tile.type === 'ice') {
      const iceMat = new THREE.MeshStandardMaterial({
        map: createIceTexture(),
        roughness: 0.08,
        metalness: 0.12,
        transparent: true,
        opacity: 0.92,
        envMapIntensity: 1.35,
      });
      const slab = new THREE.Mesh(new RoundedBoxGeometry(1.0, 0.09, 1.0, 2, 0.025), iceMat);
      slab.position.set(cx, 0.045, cz);
      slab.receiveShadow = true;
      this.root.add(slab);
      return;
    }

    // Glowing swirling 3D Quantum Portal pads (Blue & Orange paired teleporters!)
    if (tile.type === 'portal') {
      const isBlue = tile.portalColor !== 'orange';
      const colHex = isBlue ? 0x00d9ff : 0xff7b00;
      const coreHex = isBlue ? 0x90e0ef : 0xffd166;

      const base = new THREE.Mesh(G_CYL, metalMat(0x2b2d42, 0.35, 0.8));
      base.scale.set(0.46, 0.05, 0.46);
      base.position.set(cx, 0.025, cz);
      this.root.add(base);

      const outer = new THREE.Mesh(
        G_TORUS,
        clayMat(colHex, { emissive: colHex, emissiveIntensity: 1.5, roughness: 0.2 })
      );
      outer.rotation.x = Math.PI / 2;
      outer.scale.set(0.39, 0.39, 0.14);
      outer.position.set(cx, 0.075, cz);
      this.root.add(outer);

      const inner = new THREE.Mesh(
        G_CYL,
        clayMat(coreHex, { emissive: colHex, emissiveIntensity: 1.2, transparent: true, opacity: 0.86, roughness: 0.15 })
      );
      inner.scale.set(0.32, 0.025, 0.32);
      inner.position.set(cx, 0.06, cz);
      this.root.add(inner);

      this.portalRings.push({ outer, inner, phase: tile.x * 0.7 + tile.y });
      return;
    }

    // Pressure Plate floor switch (glowing red -> green when stepped on!)
    if (tile.type === 'pressure_plate') {
      const bezel = new THREE.Mesh(
        new RoundedBoxGeometry(0.84, 0.05, 0.84, 2, 0.02),
        metalMat(0x495057, 0.35, 0.78)
      );
      bezel.position.set(cx, 0.025, cz);
      this.root.add(bezel);

      const capMat = new THREE.MeshStandardMaterial({
        color: 0xe63946,
        emissive: 0xd62828,
        emissiveIntensity: 0.55,
        roughness: 0.3,
      });
      const cap = new THREE.Mesh(new RoundedBoxGeometry(0.64, 0.09, 0.64, 2, 0.03), capMat);
      cap.position.set(cx, 0.065, cz);
      cap.castShadow = true;
      cap.receiveShadow = true;
      this.root.add(cap);
      this.plateButtonVisuals.set(`${tile.x},${tile.y}`, { cap, mat: capMat });
      return;
    }

    // Retractable wooden drawbridge (river) or industrial steel dock ramp (highway)!
    if (tile.type === 'bridge') {
      const isHighway = level.theme === 'highway';
      if (!isHighway) {
        const waterMat = new THREE.MeshStandardMaterial({
          map: this.waterTexture!,
          roughness: 0.14,
          metalness: 0.18,
          transparent: true,
          opacity: 0.92,
        });
        const water = new THREE.Mesh(G_BOX, waterMat);
        water.scale.set(1.04, 0.16, 1.04);
        water.position.set(cx, -0.04, cz);
        this.root.add(water);
      }

      // Visible corner pilings / steel bumpers so players spot the bridge slot even when retracted!
      const pilingMat = isHighway ? metalMat(0x495057, 0.35, 0.8) : clayMat(0x5c3419, { roughness: 0.72 });
      for (const [px, pz] of [
        [-0.42, -0.42],
        [0.42, -0.42],
        [-0.42, 0.42],
        [0.42, 0.42],
      ]) {
        const post = new THREE.Mesh(G_CYL, pilingMat);
        post.scale.set(0.065, 0.22, 0.065);
        post.position.set(cx + px, 0.05, cz + pz);
        post.castShadow = true;
        this.root.add(post);
      }

      const bridgeGrp = new THREE.Group();
      bridgeGrp.position.set(cx, -0.26, cz);
      const deckMat = new THREE.MeshStandardMaterial({
        color: isHighway ? 0x6c757d : 0xe3a857,
        emissive: 0x000000,
        emissiveIntensity: 0,
        roughness: isHighway ? 0.42 : 0.48,
        metalness: isHighway ? 0.55 : 0.05,
      });

      // 4 sculpted planks / diamond-plate steel ramp panels
      for (const px of [-0.35, -0.115, 0.115, 0.35]) {
        const plank = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.13, 0.92, 2, 0.025), deckMat);
        plank.position.set(px, 0, 0);
        plank.castShadow = true;
        plank.receiveShadow = true;
        bridgeGrp.add(plank);
      }

      // Cross-beams & side rails with glowing status lamps
      const railMat = isHighway ? clayMat(0xffbe0b, { roughness: 0.45 }) : clayMat(0x6c3d1e, { roughness: 0.62 });
      const lampMat = new THREE.MeshStandardMaterial({
        color: 0x2ec4b6,
        emissive: 0x2ec4b6,
        emissiveIntensity: 0.9,
        roughness: 0.25,
      });
      for (const rz of [-0.43, 0.43]) {
        const rail = new THREE.Mesh(new RoundedBoxGeometry(0.98, 0.1, 0.08, 2, 0.02), railMat);
        rail.position.set(0, 0.09, rz);
        rail.castShadow = true;
        bridgeGrp.add(rail);
        for (const lx of [-0.4, 0.4]) {
          const lamp = new THREE.Mesh(G_SPHERE, lampMat);
          lamp.scale.setScalar(0.055);
          lamp.position.set(lx, 0.16, rz);
          bridgeGrp.add(lamp);
        }
      }
      this.root.add(bridgeGrp);
      this.bridgeVisuals.set(`${tile.x},${tile.y}`, { group: bridgeGrp, deckMat, lampMat, currentY: -0.26 });
      return;
    }

    if (tile.type === 'river') {
      const isLava = level.theme === 'volcano';
      const waterMat = new THREE.MeshStandardMaterial({
        map: this.waterTexture!,
        emissive: isLava ? new THREE.Color(0xff4500) : new THREE.Color(0x000000),
        emissiveIntensity: isLava ? 0.78 : 0,
        roughness: isLava ? 0.35 : 0.14,
        metalness: isLava ? 0.08 : 0.18,
        transparent: !isLava,
        opacity: isLava ? 1 : 0.92,
        envMapIntensity: isLava ? 0.5 : 1.25,
      });
      const water = new THREE.Mesh(G_BOX, waterMat);
      water.scale.set(1.04, 0.16, 1.04);
      water.position.set(cx, -0.02, cz);
      water.receiveShadow = true;
      this.root.add(water);

      const logMat = isLava ? clayMat(0x2b2424, { roughness: 0.85 }) : clayMat(0x6d4727, { roughness: 0.72 });
      for (const side of [-0.47, 0.47]) {
        const log = new THREE.Mesh(G_CYL, logMat);
        log.rotation.x = Math.PI / 2;
        log.scale.set(0.06, 1.0, 0.06);
        log.position.set(cx + side, 0.06, cz);
        this.root.add(log);
      }

      // Gently bobbing green lilypads & pink lotus blossoms on select river tiles!
      if ((tile.y === 1 || tile.y === 4 || tile.y === 6) && level.theme === 'river') {
        const lily = new THREE.Group();
        lily.position.set(cx + (tile.y % 2 === 0 ? -0.1 : 0.12), 0.075, cz);
        const pad = new THREE.Mesh(G_CYL, glossyMat(0x40916c, 0.35));
        pad.scale.set(0.26, 0.025, 0.26);
        lily.add(pad);
        if (tile.y === 4) {
          const flower = new THREE.Mesh(G_SPHERE, glossyMat(0xff9ebb, 0.28));
          flower.scale.set(0.11, 0.07, 0.11);
          flower.position.y = 0.05;
          lily.add(flower);
        }
        this.root.add(lily);
        this.lilypads.push(lily);
      }
      return;
    }

    const group = new THREE.Group();
    group.position.set(cx, 0, cz);
    this.root.add(group);

    // Grounded dark crevice contact AO under every counter!
    const ao = new THREE.Mesh(
      G_BOX,
      new THREE.MeshBasicMaterial({ color: 0x24130a, transparent: true, opacity: 0.24 })
    );
    ao.scale.set(1.08, 0.015, 1.08);
    ao.position.y = 0.012;
    group.add(ao);

    const bodyMat =
      tile.type === 'stove'
        ? metalMat(0x303647, 0.36, 0.68)
        : tile.type === 'sink'
          ? metalMat(0x7c8b9c, 0.28, 0.78)
          : tile.type === 'trash'
            ? metalMat(0x2f3644, 0.4, 0.62)
            : tile.type === 'conveyor'
              ? metalMat(0x353a4d, 0.38, 0.66)
              : tile.type === 'crate'
                ? crateMat
                : cabinetMat;

    // Determine inward-facing yaw so KayKit cabinet doors, ovens & sinks face cleanly into the kitchen!
    const inwardYaw =
      tile.y === 0
        ? 0
        : tile.y === level.height - 1
          ? Math.PI
          : tile.x === 0
            ? Math.PI / 2
            : tile.x === level.width - 1
              ? -Math.PI / 2
              : 0;

    // Use real KayKit CC0 3D sculpted furniture when loaded!
    const useKayKitFurniture =
      kayKitAssets.ready &&
      (tile.type === 'counter' ||
        tile.type === 'chopping' ||
        tile.type === 'stove' ||
        tile.type === 'oven' ||
        tile.type === 'sink');

    if (useKayKitFurniture) {
      let modelName: KayKitModelName = 'kitchencounter_straight_A';
      if (tile.type === 'stove') {
        modelName = 'stove_single';
      } else if (tile.type === 'oven') {
        modelName = 'oven';
      } else if (tile.type === 'sink') {
        modelName = 'kitchencounter_sink';
      } else if (tile.type === 'counter') {
        const isCorner =
          (tile.x === 0 || tile.x === level.width - 1) && (tile.y === 0 || tile.y === level.height - 1);
        modelName = isCorner
          ? 'kitchencounter_straight_A_decorated'
          : (tile.x + tile.y) % 3 === 0
            ? 'kitchencounter_straight_B'
            : 'kitchencounter_straight_A';
      }
      const kk = kayKitAssets.clone(modelName);
      if (kk) {
        // KayKit counters/stoves span height 1.0 -> y-scale 0.90; KayKit oven is double-height (2.0) -> y-scale 0.45!
        const yScale = tile.type === 'oven' ? 0.45 : 0.9;
        kk.scale.set(0.5, yScale, 0.5);
        kk.rotation.y = inwardYaw;
        group.add(kk);
      }
    } else {
      const body = new THREE.Mesh(G_BODY_ROUND, bodyMat);
      body.position.y = 0.39;
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);
    }

    let burnerFlames: THREE.Group | undefined;

    if (tile.type === 'serving') {
      const topMat = new THREE.MeshStandardMaterial({
        map: this.servingTexture!,
        roughness: 0.3,
        metalness: 0.08,
      });
      const top = new THREE.Mesh(G_TOP_ROUND, topMat);
      top.position.y = 0.84;
      top.castShadow = true;
      top.receiveShadow = true;
      group.add(top);

      // Iconic Overcooked Striped Canopy Awning + Stainless Heat-Lamp Arch over Serving Pass!
      const steel = metalMat(0xdbe2ea, 0.2, 0.88);
      for (const side of [-0.43, 0.43]) {
        const post = new THREE.Mesh(G_CYL, steel);
        post.scale.set(0.038, 0.92, 0.038);
        post.position.set(0.32, 1.34, side);
        group.add(post);
      }
      const canopy = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.14, 1.08, 2, 0.03), awningMat);
      canopy.position.set(0.2, 1.82, 0);
      canopy.rotation.z = 0.22;
      canopy.castShadow = true;
      group.add(canopy);

      const warmGlow = new THREE.Mesh(
        G_BOX,
        clayMat(0xffe066, { emissive: 0xffb703, emissiveIntensity: 1.5, roughness: 0.2 })
      );
      warmGlow.scale.set(0.14, 0.04, 0.82);
      warmGlow.position.set(0.24, 1.72, 0);
      group.add(warmGlow);

      const bell = new THREE.Mesh(G_SPHERE, metalMat(0xffd166, 0.15, 0.88));
      bell.scale.set(0.14, 0.1, 0.14);
      bell.position.set(-0.26, 0.95, -0.28);
      bell.castShadow = true;
      group.add(bell);
      this.servingBell = bell;

      const bellRing = new THREE.Mesh(
        new THREE.RingGeometry(0.14, 0.21, 18),
        new THREE.MeshBasicMaterial({
          color: 0xffe066,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
        })
      );
      bellRing.rotation.x = -Math.PI / 2;
      bellRing.position.set(-0.26, 0.96, -0.28);
      bellRing.visible = false;
      group.add(bellRing);
      this.servingBellRing = bellRing;
    } else if (tile.type === 'conveyor' && tile.conveyorDir) {
      const tex = createConveyorTexture();
      this.conveyorTextures.push(tex);
      const beltMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 });
      const belt = new THREE.Mesh(G_TOP_ROUND, beltMat);
      belt.position.y = 0.84;
      belt.rotation.y = this.conveyorRotation(tile.conveyorDir);
      belt.receiveShadow = true;
      group.add(belt);

      const railMat = metalMat(0xdbe2ea, 0.2, 0.86);
      for (const side of [-0.46, 0.46]) {
        const rail = new THREE.Mesh(G_BOX, railMat);
        rail.scale.set(0.98, 0.09, 0.08);
        rail.position.set(0, 0.91, side);
        rail.rotation.y = this.conveyorRotation(tile.conveyorDir);
        group.add(rail);
      }
    } else if (tile.type === 'crate' && tile.crateIngredient) {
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

      const pilePositions: Array<[number, number, number, number]> = [
        [-0.1, 0.13, 0.42, 0.56],
        [0.11, 0.13, 0.49, 0.56],
        [0.0, 0.2, 0.45, 0.64],
      ];
      for (const [px, py, pz, sc] of pilePositions) {
        const sample = buildIngredient3D(tile.crateIngredient, 'raw');
        sample.position.set(px, py, pz);
        sample.scale.setScalar(sc);
        lidPivot.add(sample);
      }

      group.add(lidPivot);
      this.crateAnims.set(`${tile.x},${tile.y}`, { lidPivot, openTimer: 0 });

      // Chalkboard Chinese ingredient label plaque mounted on the front/right side of crate!
      const labelMat = new THREE.MeshBasicMaterial({
        map: createCrateLabelTexture(INGREDIENT_META[tile.crateIngredient].label),
      });
      const labelPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.31), labelMat);
      if (tile.x === 0) {
        labelPlate.position.set(0.495, 0.44, 0);
        labelPlate.rotation.y = Math.PI / 2;
      } else {
        labelPlate.position.set(0, 0.44, 0.495);
      }
      group.add(labelPlate);
    } else {
      const topMat =
        tile.type === 'pass_counter'
          ? clayMat(0xf4c95d, { roughness: 0.42 })
          : tile.type === 'stove'
            ? metalMat(0x232634, 0.32, 0.75)
            : tile.type === 'plate_return'
              ? glossyMat(0x88d4b8, 0.28)
              : butcherTopMat;

      if (!useKayKitFurniture) {
        const top = new THREE.Mesh(G_TOP_ROUND, topMat);
        top.position.y = 0.84;
        top.castShadow = true;
        top.receiveShadow = true;
        group.add(top);
      }

      if (tile.type === 'chopping') {
        const kkBoard = kayKitAssets.clone('cuttingboard');
        const kkKnife = kayKitAssets.clone('knife');
        if (kkBoard) {
          kkBoard.scale.setScalar(0.52);
          kkBoard.position.set(0, 0.905, 0.04);
          group.add(kkBoard);
          if (kkKnife) {
            kkKnife.scale.setScalar(0.5);
            kkKnife.position.set(0.22, 0.98, 0.05);
            kkKnife.rotation.y = 0.4;
            group.add(kkKnife);
          }
        } else {
          // Fallback painted maple butcher block
          const board = new THREE.Mesh(G_BOARD_ROUND, chopBoardMat);
          board.position.set(0, 0.94, 0.04);
          board.castShadow = true;
          board.receiveShadow = true;
          group.add(board);
        }
      } else if (tile.type === 'plate_return') {
        const tray = new THREE.Mesh(G_BOARD_ROUND, glossyMat(0x2ec4b6, 0.28));
        tray.scale.set(0.9, 0.48, 0.9);
        tray.position.y = 0.92;
        group.add(tray);
      } else if (tile.type === 'stove' || tile.type === 'oven') {
        // Real KayKit Extractor Hood above back-row stoves & ovens!
        if (tile.y === 0) {
          const kkHood = kayKitAssets.clone('extractorhood');
          if (kkHood) {
            kkHood.scale.setScalar(0.5);
            kkHood.position.set(0, 1.55, -0.08);
            group.add(kkHood);
          } else {
            const hood = new THREE.Mesh(
              new RoundedBoxGeometry(0.94, 0.28, 0.56, 2, 0.04),
              metalMat(0xcbd5e1, 0.24, 0.86)
            );
            hood.position.set(0, 2.02, -0.22);
            hood.castShadow = true;
            group.add(hood);
          }
        }

        if (tile.type === 'oven') {
          // Glowing front oven baking window + warm orange brick-oven interior light!
          burnerFlames = new THREE.Group();
          const glassGlow = new THREE.Mesh(
            new RoundedBoxGeometry(0.66, 0.36, 0.06, 2, 0.02),
            clayMat(0xff9f1c, { emissive: 0xff5400, emissiveIntensity: 1.9, roughness: 0.2 })
          );
          glassGlow.position.set(0, 0.48, 0.49);
          burnerFlames.add(glassGlow);
          burnerFlames.visible = false;
          group.add(burnerFlames);
        } else {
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
        }

        if (!useKayKitFurniture) {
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
        }
      } else if (tile.type === 'sink') {
        if (!useKayKitFurniture) {
          const rim = new THREE.Mesh(
            new RoundedBoxGeometry(0.84, 0.06, 0.76, 2, 0.02),
            metalMat(0xdbe2ea, 0.2, 0.88)
          );
          rim.position.set(0, 0.91, 0.04);
          group.add(rim);
        }
        const water = new THREE.Mesh(G_BOX, glossyMat(0x48cae4, 0.08));
        water.scale.set(0.56, 0.04, 0.5);
        water.position.set(0, 0.89, 0.02);
        group.add(water);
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
        if (!useKayKitFurniture) {
          const knob = new THREE.Mesh(G_SPHERE, metalMat(0xffd166, 0.2, 0.82));
          knob.scale.set(0.068, 0.048, 0.058);
          knob.position.set(0, 0.54, 0.495);
          group.add(knob);
        }

        // Lived-in kitchen dish towels draped over the front lip of select bottom counters!
        if (tile.y === level.height - 1 && (tile.x === 2 || tile.x === 9)) {
          const towel = new THREE.Mesh(
            new RoundedBoxGeometry(0.46, 0.34, 0.06, 2, 0.02),
            awningMat
          );
          towel.position.set(0, 0.68, 0.52);
          towel.castShadow = true;
          group.add(towel);
        }

        // Cute herb pot tucked cleanly on non-walkable outer corners!
        if (
          (tile.x === 0 && tile.y === 0) ||
          (tile.x === level.width - 1 && tile.y === 0) ||
          (tile.x === 0 && tile.y === level.height - 1) ||
          (tile.x === level.width - 1 && tile.y === level.height - 1)
        ) {
          const herbPot = new THREE.Mesh(G_CYL, clayMat(0xd96b38, { roughness: 0.65 }));
          herbPot.scale.set(0.14, 0.2, 0.14);
          herbPot.position.set(tile.x === 0 ? -0.22 : 0.22, 1.0, tile.y === 0 ? -0.22 : 0.22);
          const leaf = new THREE.Mesh(G_SPHERE, glossyMat(0x52b788, 0.35));
          leaf.scale.set(0.17, 0.14, 0.17);
          leaf.position.set(herbPot.position.x, 1.15, herbPot.position.z);
          group.add(herbPot, leaf);
        }
      }
    }

    const key = `${tile.x},${tile.y}`;
    const anchor = new THREE.Group();
    anchor.position.set(cx, tile.type === 'crate' ? 1.04 : 0.92, cz);
    this.dynamicItemsGroup.add(anchor);

    const barGroup = new THREE.Group();
    barGroup.position.set(cx, 1.66, cz);
    const barOuter = new THREE.Mesh(G_BOX, new THREE.MeshBasicMaterial({ color: 0xfffdf8 }));
    barOuter.scale.set(0.88, 0.2, 0.04);
    barOuter.position.z = -0.015;
    const barBg = new THREE.Mesh(G_BOX, new THREE.MeshBasicMaterial({ color: 0x261d19 }));
    barBg.scale.set(0.8, 0.13, 0.06);
    const barFill = new THREE.Mesh(G_BOX, new THREE.MeshBasicMaterial({ color: 0x52b788 }));
    barFill.scale.set(0.74, 0.085, 0.08);
    barGroup.add(barOuter, barBg, barFill);
    barGroup.visible = false;
    this.dynamicItemsGroup.add(barGroup);

    const badgeSprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
    badgeSprite.position.set(cx, 1.76, cz);
    badgeSprite.scale.set(0.48, 0.48, 1);
    badgeSprite.visible = false;
    badgeSprite.renderOrder = 25;
    this.dynamicItemsGroup.add(badgeSprite);

    const contentsSprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
    contentsSprite.position.set(cx, 1.46, cz);
    contentsSprite.scale.set(1.05, 0.33, 1);
    contentsSprite.visible = false;
    contentsSprite.renderOrder = 24;
    this.dynamicItemsGroup.add(contentsSprite);

    this.tileSlots.set(key, {
      key,
      anchor,
      itemSig: '',
      itemMesh: null,
      itemPop: 0,
      burnerFlames,
      barGroup,
      barFill,
      badgeSprite,
      badgeKind: '',
      contentsSprite,
      contentsKey: '',
    });
  }

  private buildDiningTable(x: number, z: number, checkered: boolean): void {
    const kkTable = kayKitAssets.clone('table_round_A_decorated');
    if (kkTable) {
      const g = new THREE.Group();
      g.position.set(x, -0.22, z);
      kkTable.scale.setScalar(0.62);
      g.add(kkTable);
      for (const [cx, ry] of [[-1.0, Math.PI / 2], [1.0, -Math.PI / 2]] as const) {
        const ch = kayKitAssets.clone('chair_A');
        if (ch) {
          ch.scale.setScalar(0.62);
          ch.position.set(cx, 0, 0);
          ch.rotation.y = ry;
          g.add(ch);
        }
      }
      this.root.add(g);
      return;
    }

    const g = new THREE.Group();
    g.position.set(x, -0.22, z);

    const wood = clayMat(0x5c3419, { roughness: 0.65 });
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
      ? new THREE.MeshStandardMaterial({ map: createTableclothTexture(), roughness: 0.65, envMapIntensity: 0.3 })
      : clayMat(0x9e3229, { roughness: 0.45 });
    const top = new THREE.Mesh(new RoundedBoxGeometry(1.38, 0.14, 1.18, 3, 0.04), topMat);
    top.position.y = 0.76;
    top.castShadow = true;
    top.receiveShadow = true;
    g.add(top);

    const ketchup = new THREE.Mesh(G_CYL, glossyMat(0xe63946, 0.2));
    ketchup.scale.set(0.06, 0.2, 0.06);
    ketchup.position.set(-0.22, 0.92, -0.1);
    const mustard = new THREE.Mesh(G_CYL, glossyMat(0xffbe0b, 0.2));
    mustard.scale.set(0.06, 0.2, 0.06);
    mustard.position.set(-0.08, 0.92, -0.14);
    const candle = new THREE.Mesh(
      G_CYL,
      clayMat(0xfff3b0, { emissive: 0xffb703, emissiveIntensity: 0.9, roughness: 0.3 })
    );
    candle.scale.set(0.055, 0.14, 0.055);
    candle.position.set(0.18, 0.9, 0.08);
    g.add(ketchup, mustard, candle);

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
    const pot = new THREE.Mesh(G_CYL, clayMat(0xc85a2b, { roughness: 0.65 }));
    pot.scale.set(0.32, 0.44, 0.32);
    pot.position.set(x, 0.02, z);
    pot.castShadow = true;
    this.root.add(pot);

    const rim = new THREE.Mesh(G_TORUS, clayMat(0xd97042, { roughness: 0.6 }));
    rim.rotation.x = Math.PI / 2;
    rim.scale.set(0.32, 0.32, 0.09);
    rim.position.set(x, 0.23, z);
    this.root.add(rim);

    for (const [ox, oy, oz, r, col] of [
      [0, 0.48, 0, 0.34, 0x2d6a4f],
      [-0.19, 0.38, 0.13, 0.23, 0x40916c],
      [0.2, 0.4, -0.11, 0.25, 0x52b788],
      [0.05, 0.62, 0.06, 0.18, 0x74c69d],
    ] as const) {
      const bush = new THREE.Mesh(G_SPHERE, clayMat(col, { roughness: 0.55 }));
      bush.scale.setScalar(r);
      bush.position.set(x + ox, oy, z + oz);
      bush.castShadow = true;
      this.root.add(bush);
    }
  }

  private buildDioramaProps(level: LevelDefinition, pal: Theme3DPalette): void {
    const w = level.width;
    const h = level.height;

    // Corner pergola posts + swaying warm lanterns
    for (const [px, pz] of [
      [-0.55, -0.35],
      [w + 0.55, -0.35],
      [-0.55, h + 0.55],
      [w + 0.55, h + 0.55],
    ]) {
      const post = new THREE.Mesh(G_CYL, clayMat(pal.trim, { roughness: 0.6 }));
      post.scale.set(0.18, 2.55, 0.18);
      post.position.set(px, 1.1, pz);
      post.castShadow = true;
      this.root.add(post);

      if (pz < 0) {
        const lantern = new THREE.Group();
        lantern.position.set(px, 2.22, pz + 0.36);
        const col =
          level.theme === 'sushi' || level.theme === 'hotpot'
            ? 0xff4d5a
            : level.theme === 'nightmarket'
              ? 0xffd166
              : 0xffb703;
        const globe = new THREE.Mesh(
          G_SPHERE,
          clayMat(col, { emissive: col, emissiveIntensity: 0.9, roughness: 0.28 })
        );
        globe.scale.set(0.26, 0.33, 0.26);
        const cap = new THREE.Mesh(G_CYL, metalMat(0x2b2d42, 0.4, 0.7));
        cap.scale.set(0.16, 0.06, 0.16);
        cap.position.y = 0.28;
        lantern.add(globe, cap);
        this.root.add(lantern);
        this.lanterns.push(lantern);
      }
    }

    this.buildPottedPlant(-1.45, 1.4);
    this.buildPottedPlant(-1.45, h - 1.2);
    this.buildPottedPlant(w + 1.45, 1.4);
    this.buildPottedPlant(w + 1.45, h - 1.2);

    // Real KayKit Fridge, Chalkboard Menu & Condiment Bottles flanking the kitchen!
    const kkFridge = kayKitAssets.clone('fridge_A_decorated');
    if (kkFridge) {
      kkFridge.scale.setScalar(0.55);
      kkFridge.position.set(-1.35, -0.22, 0.1);
      kkFridge.rotation.y = 0.25;
      this.root.add(kkFridge);
    }
    const kkMenu = kayKitAssets.clone('menu');
    if (kkMenu) {
      kkMenu.scale.setScalar(0.55);
      kkMenu.position.set(w + 1.35, -0.22, 0.35);
      kkMenu.rotation.y = -0.35;
      this.root.add(kkMenu);
    }
    const kkKetchup = kayKitAssets.clone('ketchup');
    const kkMustard = kayKitAssets.clone('mustard');
    if (kkKetchup && kkMustard) {
      kkKetchup.scale.setScalar(0.6);
      kkKetchup.position.set(w - 0.25, 0.92, 0.25);
      kkMustard.scale.setScalar(0.6);
      kkMustard.position.set(w - 0.55, 0.92, 0.22);
      this.root.add(kkKetchup, kkMustard);
    }

    // Animated Cute 3D Diner Customer seated right beside the Serving Window with waving hands & craving bubble!
    const cust = new THREE.Group();
    cust.position.set(w + 1.55, 0.0, 2.35);
    const body = new THREE.Mesh(G_CYL, clayMat(0xff9f68, { roughness: 0.55 }));
    body.scale.set(0.28, 0.45, 0.28);
    body.position.y = 0.36;
    body.castShadow = true;
    const head = new THREE.Mesh(G_SPHERE, clayMat(0xffe1c6, { roughness: 0.48 }));
    head.scale.setScalar(0.32);
    head.position.y = 0.85;
    head.castShadow = true;
    const beret = new THREE.Mesh(G_SPHERE, glossyMat(0xe63946, 0.3));
    beret.scale.set(0.34, 0.14, 0.34);
    beret.position.set(0.03, 1.12, 0);
    beret.rotation.z = -0.18;
    const handMat = clayMat(0xffe1c6, { roughness: 0.48 });
    const lHand = new THREE.Mesh(G_SPHERE, handMat);
    lHand.scale.setScalar(0.11);
    lHand.position.set(-0.26, 0.48, -0.22);
    const rHand = new THREE.Mesh(G_SPHERE, handMat);
    rHand.scale.setScalar(0.11);
    rHand.position.set(-0.26, 0.48, 0.22);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(G_SPHERE, glossyMat(0x231917, 0.1));
      eye.scale.setScalar(0.045);
      eye.position.set(-0.27, 0.88, side * 0.1);
      const cheek = new THREE.Mesh(G_SPHERE, clayMat(0xff7597));
      cheek.scale.set(0.03, 0.035, 0.055);
      cheek.position.set(-0.26, 0.78, side * 0.17);
      cust.add(eye, cheek);
    }
    const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
    bubble.position.set(0, 1.72, 0);
    bubble.scale.set(1.05, 0.65, 1);
    bubble.renderOrder = 28;
    cust.add(body, head, beret, lHand, rHand, bubble);
    this.root.add(cust);
    this.customerGroup = cust;
    this.customerLeftHand = lHand;
    this.customerRightHand = rHand;
    this.customerBubble = bubble;

    if (level.theme === 'burger' || level.theme === 'hotpot' || level.theme === 'sushi') {
      this.buildDiningTable(-2.7, h / 2, level.theme === 'burger');
      this.buildDiningTable(w + 2.7, h / 2, level.theme === 'burger');
    } else if (level.theme === 'river') {
      for (const [rx, rz] of [
        [5.5, h + 1.0],
        [7.5, h + 1.1],
      ]) {
        const rock = new THREE.Mesh(G_SPHERE, clayMat(0x7c8a99, { roughness: 0.8 }));
        rock.scale.set(0.48, 0.28, 0.4);
        rock.position.set(rx, 0.02, rz);
        rock.castShadow = true;
        this.root.add(rock);
      }
    }

    // Festive overhead fairy-light bunting across the back wall eaves
    const bulbColors = [0xffd166, 0xff7b7b, 0x4cc9f0, 0x95d5b2];
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const bx = -0.5 + t * (w + 1.0);
      const sag = Math.sin(t * Math.PI) * 0.34;
      const p = new THREE.Vector3(bx, 2.52 - sag, 0.02);
      pts.push(p);
      if (i > 0 && i < 12) {
        const col = bulbColors[i % bulbColors.length];
        const bulb = new THREE.Mesh(
          G_SPHERE,
          clayMat(col, { emissive: col, emissiveIntensity: 1.15, roughness: 0.2 })
        );
        bulb.scale.setScalar(0.11);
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

    // Rich custom animated outer-world diorama tailored to every level theme!
    this.outerWorld = buildOuterWorldForLevel(level, pal);
    this.root.add(this.outerWorld.group);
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
    for (let i = 0; i < this.lilypads.length; i++) {
      this.lilypads[i].position.y = 0.075 + Math.sin(nowSec * 2.5 + i * 1.8) * 0.015;
      this.lilypads[i].rotation.y = Math.sin(nowSec * 0.8 + i) * 0.25;
    }

    // Speeding Highway asphalt scrolling + spinning truck tires + rushing roadside trees!
    if (this.highwayTexture) {
      this.highwayTexture.offset.y = (this.highwayTexture.offset.y - dt * 2.6) % 1;
    }
    for (const wheel of this.truckWheels) {
      wheel.rotation.x -= dt * 14;
    }
    for (const prop of this.highwayProps) {
      prop.position.z += dt * 14;
      if (prop.position.z > 16) prop.position.z -= 26;
    }

    // Swirling 3D Quantum Portal animation!
    for (const pr of this.portalRings) {
      pr.outer.rotation.z = nowSec * 2.8 + pr.phase;
      const pulse = 0.92 + Math.sin(nowSec * 6 + pr.phase) * 0.1;
      pr.inner.scale.set(0.32 * pulse, 0.025, 0.32 * pulse);
    }

    // Bouncing golden service bell + golden ripple ring on delivery!
    if (this.servingBell && this.servingBellPop > 0) {
      this.servingBellPop = Math.max(0, this.servingBellPop - dt * 2.4);
      const p = this.servingBellPop;
      const hop = Math.sin(p * Math.PI * 2) * 0.08 * p;
      this.servingBell.position.y = 0.95 + Math.abs(hop);
      this.servingBell.scale.set(0.14 * (1 + p * 0.28), 0.1 * (1 - p * 0.15), 0.14 * (1 + p * 0.28));
      if (this.servingBellRing) {
        this.servingBellRing.visible = true;
        this.servingBellRing.scale.setScalar(1 + (1 - p) * 2.8);
        (this.servingBellRing.material as THREE.MeshBasicMaterial).opacity = p * 0.85;
      }
    } else if (this.servingBell) {
      this.servingBell.position.y = 0.95;
      this.servingBell.scale.set(0.14, 0.1, 0.14);
      if (this.servingBellRing) this.servingBellRing.visible = false;
    }

    // Animate custom biome outer world (sakura trees, sampan boats, speeding cars, penguins, balloons, etc.)!
    if (this.outerWorld) {
      this.outerWorld.update(dt, nowSec, this.customerHappyTimer > 0);
    }

    // Animate 3D seated customer (claps/waves happily on delivery, shows #1 craving thought bubble!)
    if (this.customerGroup) {
      const anyUrgent = snapshot.orders.some((o) => o.timeRemaining / o.maxTime <= 0.25);
      if (this.customerHappyTimer > 0) {
        this.customerHappyTimer = Math.max(0, this.customerHappyTimer - dt);
        this.customerGroup.position.y = Math.abs(Math.sin(nowSec * 14)) * 0.34;
        this.customerGroup.rotation.z = Math.sin(nowSec * 14) * 0.14;
        if (this.customerLeftHand && this.customerRightHand) {
          this.customerLeftHand.position.y = 0.72 + Math.sin(nowSec * 18) * 0.14;
          this.customerRightHand.position.y = 0.72 - Math.sin(nowSec * 18) * 0.14;
        }
      } else if (anyUrgent) {
        this.customerGroup.position.y = 0;
        this.customerGroup.rotation.z = Math.sin(nowSec * 22) * 0.12;
        if (this.customerLeftHand && this.customerRightHand) {
          this.customerLeftHand.position.y = 0.56 + Math.sin(nowSec * 22) * 0.08;
          this.customerRightHand.position.y = 0.56 - Math.sin(nowSec * 22) * 0.08;
        }
      } else {
        this.customerGroup.position.y = Math.sin(nowSec * 2.6) * 0.03;
        this.customerGroup.rotation.z = 0;
        if (this.customerLeftHand && this.customerRightHand) {
          this.customerLeftHand.position.y = 0.48 + Math.sin(nowSec * 3.5) * 0.04;
          this.customerRightHand.position.y = 0.48 - Math.sin(nowSec * 3.5) * 0.04;
        }
      }

      if (this.customerBubble) {
        const wantKey =
          this.customerHappyTimer > 0
            ? '😍❤️'
            : snapshot.orders[0]
              ? TOKEN_ICONS[snapshot.orders[0].dishId] ??
                (snapshot.orders[0].dishId.includes('burger')
                  ? '🍔'
                  : snapshot.orders[0].dishId.includes('sushi') || snapshot.orders[0].dishId.includes('roll')
                    ? '🍣'
                    : snapshot.orders[0].dishId.includes('rice')
                      ? '🍛'
                      : '🍽️')
              : '';
        if (wantKey !== this.customerBubbleKey) {
          this.customerBubbleKey = wantKey;
          const mat = this.customerBubble.material as THREE.SpriteMaterial;
          if (wantKey) {
            const c = document.createElement('canvas');
            c.width = 144;
            c.height = 92;
            const ctx = c.getContext('2d')!;
            ctx.beginPath();
            ctx.roundRect(12, 8, 120, 66, 24);
            ctx.fillStyle = this.customerHappyTimer > 0 ? '#fff0f3' : '#fffdf8';
            ctx.fill();
            ctx.lineWidth = 4.5;
            ctx.strokeStyle = this.customerHappyTimer > 0 ? '#ff4d8d' : '#e09f3e';
            ctx.stroke();
            ctx.font = '38px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(wantKey, 72, 43);
            mat.map?.dispose();
            const tex = new THREE.CanvasTexture(c);
            tex.colorSpace = THREE.SRGBColorSpace;
            mat.map = tex;
            mat.needsUpdate = true;
          } else {
            mat.map = null;
            mat.needsUpdate = true;
          }
        }
        this.customerBubble.visible = Boolean(wantKey);
        this.customerBubble.position.y = 1.7 + Math.sin(nowSec * 3.8) * 0.06;
      }
    }

    // Animate pressure plates & retractable bridges!
    for (const tile of snapshot.tiles) {
      const k = `${tile.x},${tile.y}`;
      const btn = this.plateButtonVisuals.get(k);
      if (btn) {
        const pressed = Boolean(tile.platePressed);
        btn.cap.position.y = pressed ? 0.032 : 0.072;
        btn.mat.color.setHex(pressed ? 0x2ec4b6 : 0xe63946);
        btn.mat.emissive.setHex(pressed ? 0x2ec4b6 : 0xd62828);
      }
      const br = this.bridgeVisuals.get(k);
      if (br) {
        const targetY = tile.bridgeOpen ? 0.045 : -0.26;
        br.currentY += (targetY - br.currentY) * Math.min(1, dt * 11);
        br.group.position.y = br.currentY;
        if (tile.bridgeWarning && Math.sin(nowSec * 18) > 0) {
          br.deckMat.emissive.setHex(0xff9f1c);
          br.deckMat.emissiveIntensity = 0.85;
          br.lampMat.color.setHex(0xff9f1c);
          br.lampMat.emissive.setHex(0xff9f1c);
        } else {
          br.deckMat.emissive.setHex(0x000000);
          br.deckMat.emissiveIntensity = 0;
          const lampCol = tile.bridgeOpen ? 0x2ec4b6 : 0xe63946;
          br.lampMat.color.setHex(lampCol);
          br.lampMat.emissive.setHex(lampCol);
        }
      }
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
      const hint = localChef.interactHint;
      if (hint.includes('灭火') || hint.includes('不匹配') || hint.includes('倒掉')) {
        this.targetFrameMat.color.setHex(0xff595e);
      } else if (
        hint.includes('出餐') ||
        hint.includes('装盘') ||
        hint.includes('下锅') ||
        hint.includes('烤') ||
        hint.includes('蒸') ||
        hint.includes('切菜') ||
        hint.includes('洗')
      ) {
        this.targetFrameMat.color.setHex(0x2ec4b6);
      } else {
        this.targetFrameMat.color.setHex(0xfff8dc);
      }
    } else {
      this.targetFrame.visible = false;
    }

    for (const tile of snapshot.tiles) {
      const slot = this.tileSlots.get(`${tile.x},${tile.y}`);
      if (!slot) continue;

      const sig = tile.item ? getItemSignature(tile.item) : '';
      if (sig !== slot.itemSig) {
        const hadPrev = slot.itemSig !== '';
        slot.itemSig = sig;
        if (slot.itemMesh) {
          slot.anchor.remove(slot.itemMesh);
          slot.itemMesh = null;
        }
        if (tile.item) {
          slot.itemMesh = buildItem3D(tile.item);
          slot.anchor.add(slot.itemMesh);
          // Snappy Pixar pop-in bounce whenever an item is placed, chopped, plated or cooked!
          slot.itemPop = hadPrev || snapshot.tick > 2 ? 1.0 : 0;
        } else {
          slot.itemPop = 0;
        }
      }
      if (slot.itemMesh && slot.itemPop > 0) {
        slot.itemPop = Math.max(0, slot.itemPop - dt * 5.2);
        const bounce = Math.sin(slot.itemPop * Math.PI);
        const sxz = 1 + bounce * 0.17;
        const sy = 1 - bounce * 0.1 + bounce * 0.24;
        slot.itemMesh.scale.set(sxz, sy, sxz);
      } else if (slot.itemMesh) {
        slot.itemMesh.scale.set(1, 1, 1);
      }

      if (slot.burnerFlames) {
        const activeCook =
          tile.item?.kind === 'cookware' && (tile.item.state === 'cooking' || tile.item.state === 'cooked');
        slot.burnerFlames.visible = activeCook;
        if (activeCook) {
          if (tile.type !== 'oven') {
            slot.burnerFlames.rotation.y = nowSec * 4.5;
            const flick = 0.88 + Math.sin(nowSec * 28 + tile.x) * 0.18;
            slot.burnerFlames.scale.set(1, flick, 1);
          }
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
      } else if (
        (tile.type === 'stove' || tile.type === 'oven') &&
        tile.item?.kind === 'cookware' &&
        tile.item.state === 'cooked' &&
        tile.item.burnTimer > 0.35
      ) {
        // Community-favorite Overcooked SideDish QoL: live burn-countdown bar BEFORE fire erupts!
        const remaining = Math.max(0.03, 1 - tile.item.burnTimer / 6.0);
        progress = remaining;
        barColor = tile.item.burnTimer > 3.2 ? (Math.sin(nowSec * 22) > 0 ? 0xff2a2a : 0xffd166) : 0xff6b35;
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
        else if ((tile.type === 'stove' || tile.type === 'oven') && tile.item.burnTimer > 2.0) wantBadge = 'warn';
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

      // Floating 3D Overcooked ingredient-pill bubbles above pots/ovens/steamers/plates!
      let contentTokens: string[] = [];
      if (tile.item?.kind === 'cookware' && tile.item.state !== 'burnt' && tile.item.contents.length > 0) {
        contentTokens = tile.item.contents;
      } else if (tile.item?.kind === 'plate' && !tile.item.dirty && tile.item.contents.length > 0) {
        contentTokens = tile.item.contents;
      }
      const cKey = contentTokens.join('+');
      if (cKey !== slot.contentsKey) {
        slot.contentsKey = cKey;
        const mat = slot.contentsSprite.material as THREE.SpriteMaterial;
        mat.map = contentTokens.length > 0 ? getContentsPillTexture(contentTokens) : null;
        mat.needsUpdate = true;
      }
      slot.contentsSprite.visible = contentTokens.length > 0;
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
        const wrap = new THREE.Group();
        const itemModel = buildItem3D(fi.item);
        itemModel.scale.setScalar(0.88);
        wrap.add(itemModel);
        // Subtle pulsing golden locator ring so dropped items never get lost on the floor!
        const locRing = new THREE.Mesh(
          new THREE.RingGeometry(0.28, 0.38, 20),
          new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
        );
        locRing.rotation.x = -Math.PI / 2;
        locRing.position.y = -0.015;
        wrap.add(locRing);
        this.dynamicItemsGroup.add(wrap);
        entry = { sig, group: wrap };
        this.floorItemMeshes.set(fi.id, entry);
      }
      entry.group.position.set(fi.x, 0.04, fi.y);
      entry.group.rotation.y = Math.sin(nowSec * 3 + fi.x) * 0.15;
    }

    const aliveThrown = new Set(snapshot.thrownItems.map((t) => t.id));
    for (const [id, entry] of this.thrownItemMeshes.entries()) {
      if (!aliveThrown.has(id)) {
        this.dynamicItemsGroup.remove(entry.group, entry.shadow);
        this.thrownItemMeshes.delete(id);
      }
    }
    for (const th of snapshot.thrownItems) {
      const sig = getItemSignature(th.item);
      let entry = this.thrownItemMeshes.get(th.id);
      if (!entry || entry.sig !== sig) {
        if (entry) this.dynamicItemsGroup.remove(entry.group, entry.shadow);
        const group = buildItem3D(th.item);
        group.scale.setScalar(0.98);
        const shadow = new THREE.Mesh(
          new THREE.CircleGeometry(0.24, 16),
          new THREE.MeshBasicMaterial({
            color: 0x1e130c,
            transparent: true,
            opacity: 0.28,
            depthWrite: false,
          })
        );
        shadow.rotation.x = -Math.PI / 2;
        this.dynamicItemsGroup.add(group, shadow);
        entry = { sig, group, shadow };
        this.thrownItemMeshes.set(th.id, entry);
      }
      entry.group.position.set(th.x, 0.68 + th.z * 1.45, th.y);
      entry.group.rotation.x += dt * 10;
      entry.group.rotation.z += dt * 7;
      // Soft grounded shadow right beneath airborne food (shrinks gently as it arcs higher)
      const sScale = Math.max(0.45, 1.0 - th.z * 0.42);
      entry.shadow.position.set(th.x, 0.035, th.y);
      entry.shadow.scale.setScalar(sScale);
      (entry.shadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.1, 0.3 - th.z * 0.14);
    }
  }
}
