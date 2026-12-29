import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { LEVELS } from '@couple-kitchen/shared';
import { clayMat, glossyMat, metalMat } from './materials.js';

interface StopVisual {
  levelId: number;
  t: number;
  pos: THREE.Vector3;
  hitMesh: THREE.Mesh;
  halo: THREE.Mesh;
  starSprite: THREE.Sprite;
  lastStars: number;
  spinner?: THREE.Object3D;
}

// 12 stops winding across a scenic 2-tier S-curve island road (1-6 upper coast, 7-12 lower coast!)
const STOP_POSITIONS: Array<[number, number]> = [
  [-6.9, -1.65], // 1: Burger
  [-4.2, -1.95], // 2: River
  [-1.4, -1.65], // 3: Sushi
  [1.4, -1.95],  // 4: Hotpot
  [4.2, -1.65],  // 5: Nightmarket
  [6.9, -1.15],  // 6: Highway Trucks
  [6.6, 1.35],   // 7: Quantum Portals
  [4.0, 1.75],   // 8: Glacier Ice
  [1.4, 1.35],   // 9: Sushi Factory
  [-1.4, 1.75],  // 10: Volcano Oven
  [-4.1, 1.35],  // 11: Dim Sum Tea House
  [-6.8, 1.55],  // 12: Grand Finale
];

function makeStopLabelTexture(levelId: number, stars: number, selected: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 84;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 160, 84);

  ctx.beginPath();
  ctx.roundRect(12, 8, 136, 68, 18);
  ctx.fillStyle = selected ? '#ff595e' : 'rgba(42, 24, 18, 0.9)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = selected ? '#ffe066' : '#f4c95d';
  ctx.stroke();

  ctx.fillStyle = '#fffdf8';
  ctx.font = '900 25px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`第${levelId}关`, 80, 31);

  ctx.fillStyle = '#ffd166';
  ctx.font = '900 21px sans-serif';
  ctx.fillText('★'.repeat(stars) + '☆'.repeat(3 - stars), 80, 58);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class WorldMap3D {
  private canvas: HTMLCanvasElement;
  private onSelectLevel: (levelId: number) => void;
  private webgl: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 2.5, 0.5, 90);
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();

  private roadCurve!: THREE.CatmullRomCurve3;
  private stops: StopVisual[] = [];
  private truckGroup = new THREE.Group();
  private truckWheels: THREE.Object3D[] = [];
  private clouds: THREE.Object3D[] = [];

  private activeLevelId = 1;
  private truckT = 0;
  private targetT = 0;
  private active = false;
  private initialized = false;
  private lastMs = 0;

  constructor(canvas: HTMLCanvasElement, onSelectLevel: (levelId: number) => void) {
    this.canvas = canvas;
    this.onSelectLevel = onSelectLevel;
    this.canvas.addEventListener('pointerdown', (e) => this.handlePointer(e));
  }

  private initOnce(): void {
    if (this.initialized) return;
    this.initialized = true;
    try {
      this.webgl = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        powerPreference: 'default',
      });
    } catch {
      this.webgl = null;
      return;
    }
    this.webgl.shadowMap.enabled = true;
    this.webgl.shadowMap.type = THREE.PCFSoftShadowMap;
    this.webgl.outputColorSpace = THREE.SRGBColorSpace;
    this.webgl.toneMapping = THREE.ACESFilmicToneMapping;
    this.webgl.toneMappingExposure = 0.96;

    this.scene.background = new THREE.Color(0x6ec6ff);
    this.scene.fog = new THREE.Fog(0x7fd1ff, 22, 48);

    const hemi = new THREE.HemisphereLight(0xfff6e5, 0x3a6b4c, 0.95);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff0d1, 1.45);
    sun.position.set(8, 16, 11);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -11;
    sun.shadow.camera.right = 11;
    sun.shadow.camera.top = 8;
    sun.shadow.camera.bottom = -8;
    this.scene.add(sun);

    this.buildIsland();
    this.buildRoadAndStops();
    this.buildFoodTruck();
    this.resize();
  }

  private buildIsland(): void {
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(70, 48), glossyMat(0x2ec4b6, 0.22));
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -0.58;
    this.scene.add(sea);

    const sand = new THREE.Mesh(
      new RoundedBoxGeometry(17.4, 0.56, 7.2, 4, 0.26),
      clayMat(0xe9c46a, { roughness: 0.72 })
    );
    sand.position.set(0, -0.32, 0.05);
    sand.receiveShadow = true;
    this.scene.add(sand);

    const grass = new THREE.Mesh(
      new RoundedBoxGeometry(16.9, 0.34, 6.7, 4, 0.18),
      clayMat(0x6ab04c, { roughness: 0.65 })
    );
    grass.position.set(0, -0.06, 0.05);
    grass.receiveShadow = true;
    grass.castShadow = true;
    this.scene.add(grass);

    // Snow biome patch under Stop 8 (Glacier Ice) & dark volcanic biome patch under Stop 10 (Volcano)!
    const snowPatch = new THREE.Mesh(
      new RoundedBoxGeometry(2.8, 0.07, 2.2, 3, 0.08),
      clayMat(0xe8f7ff, { roughness: 0.45 })
    );
    snowPatch.position.set(4.0, 0.1, 1.75);
    this.scene.add(snowPatch);

    const lavaPatch = new THREE.Mesh(
      new RoundedBoxGeometry(2.5, 0.07, 2.1, 3, 0.08),
      clayMat(0x4a3533, { roughness: 0.8 })
    );
    lavaPatch.position.set(-1.4, 0.1, 1.75);
    this.scene.add(lavaPatch);

    // Decorative blue river cutting under Stop 2
    const river = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 3.4), glossyMat(0x48cae4, 0.14));
    river.position.set(-4.2, 0.1, -1.6);
    this.scene.add(river);

    // Cute miniature pine trees & snowy pines!
    const trunkGeo = new THREE.CylinderGeometry(0.08, 0.1, 0.44, 8);
    const coneGeo = new THREE.ConeGeometry(0.34, 0.88, 10);
    const trunkMat = clayMat(0x6d4727);
    const leafMatA = clayMat(0x2d6a4f);
    const leafMatB = clayMat(0x40916c);
    const snowLeaf = clayMat(0xb8e6fa);

    for (const [tx, tz, sc, snowy] of [
      [-7.9, -2.5, 0.95, false],
      [-5.6, -0.3, 0.85, false],
      [-2.8, -0.2, 0.95, false],
      [0.0, -0.25, 1.0, false],
      [2.8, -0.2, 0.9, false],
      [5.4, -0.1, 0.85, true],
      [5.2, 2.7, 0.9, true],
      [2.7, 2.7, 0.85, false],
      [-2.8, 2.7, 0.9, false],
      [-5.5, 2.6, 0.85, false],
      [7.9, 0.2, 0.95, false],
      [-7.8, 0.1, 0.9, false],
    ] as const) {
      const tree = new THREE.Group();
      tree.position.set(tx, 0.11, tz);
      tree.scale.setScalar(sc);
      const t = new THREE.Mesh(trunkGeo, trunkMat);
      t.position.y = 0.22;
      const c1 = new THREE.Mesh(coneGeo, snowy ? snowLeaf : tx > 0 ? leafMatA : leafMatB);
      c1.position.y = 0.68;
      c1.castShadow = true;
      tree.add(t, c1);
      this.scene.add(tree);
    }

    const cloudGeo = new THREE.SphereGeometry(1, 12, 10);
    const cloudMat = clayMat(0xffffff, { roughness: 0.7 });
    for (const [cx, cy, cz] of [
      [-8.5, 3.6, -4.2],
      [0.5, 3.9, -4.6],
      [8.2, 3.5, -3.8],
    ]) {
      const cl = new THREE.Group();
      cl.position.set(cx, cy, cz);
      for (const [ox, oy, s] of [
        [-0.45, 0, 0.42],
        [0, 0.16, 0.56],
        [0.48, -0.02, 0.4],
      ]) {
        const puff = new THREE.Mesh(cloudGeo, cloudMat);
        puff.position.set(ox, oy, 0);
        puff.scale.set(s * 1.25, s * 0.8, s);
        cl.add(puff);
      }
      this.scene.add(cl);
      this.clouds.push(cl);
    }
  }

  private buildRoadAndStops(): void {
    const pts = STOP_POSITIONS.slice(0, LEVELS.length).map(([x, z]) => new THREE.Vector3(x, 0.14, z));
    this.roadCurve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.4);

    const segs = 128;
    const roadMat = clayMat(0x495057, { roughness: 0.72 });
    const dashMat = clayMat(0xffd166, { roughness: 0.45 });
    const padGeo = new THREE.CylinderGeometry(0.36, 0.38, 0.06, 10);
    const dashGeo = new THREE.BoxGeometry(0.16, 0.02, 0.06);

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = this.roadCurve.getPointAt(t);
      const tan = this.roadCurve.getTangentAt(t);
      const pad = new THREE.Mesh(padGeo, roadMat);
      pad.position.set(p.x, 0.125, p.z);
      pad.receiveShadow = true;
      this.scene.add(pad);

      if (i % 3 === 0) {
        const dash = new THREE.Mesh(dashGeo, dashMat);
        dash.position.set(p.x, 0.16, p.z);
        dash.rotation.y = Math.atan2(tan.x, tan.z) + Math.PI / 2;
        this.scene.add(dash);
      }
    }

    const haloGeo = new THREE.RingGeometry(0.5, 0.68, 24);
    const hitGeo = new THREE.CylinderGeometry(0.76, 0.76, 0.4, 14);

    LEVELS.forEach((lvl, idx) => {
      const t = idx / Math.max(1, LEVELS.length - 1);
      const pos = this.roadCurve.getPointAt(t);

      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.54, 0.6, 0.1, 18),
        clayMat(0xfff3d6, { roughness: 0.5 })
      );
      base.position.set(pos.x, 0.14, pos.z);
      base.receiveShadow = true;
      this.scene.add(base);

      const halo = new THREE.Mesh(
        haloGeo,
        new THREE.MeshBasicMaterial({ color: 0xffe066, side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.set(pos.x, 0.2, pos.z);
      halo.visible = lvl.id === this.activeLevelId;
      this.scene.add(halo);

      // Cute themed 3D miniature landmark per stop!
      const lz = pos.z - 0.7;
      let spinner: THREE.Object3D | undefined;
      if (lvl.theme === 'burger') {
        const stall = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.44, 0.44), clayMat(0xff595e));
        stall.position.set(pos.x, 0.35, lz);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.28, 4), clayMat(0xfff8eb));
        roof.position.set(pos.x, 0.72, lz);
        roof.rotation.y = Math.PI / 4;
        this.scene.add(stall, roof);
      } else if (lvl.theme === 'river') {
        const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.12, 0.46), clayMat(0xc9823e));
        bridge.position.set(pos.x, 0.2, pos.z);
        this.scene.add(bridge);
      } else if (lvl.theme === 'sushi') {
        const red = clayMat(0xc1121f);
        for (const ox of [-0.28, 0.28]) {
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.76, 8), red);
          p.position.set(pos.x + ox, 0.5, lz);
          this.scene.add(p);
        }
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.11, 0.12), red);
        bar.position.set(pos.x, 0.88, lz);
        this.scene.add(bar);
      } else if (lvl.theme === 'hotpot') {
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.36, 12), clayMat(0x9b2226));
        pot.position.set(pos.x, 0.32, lz);
        const soup = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.05, 12), glossyMat(0xffbe0b, 0.2));
        soup.position.set(pos.x, 0.51, lz);
        this.scene.add(pot, soup);
      } else if (lvl.theme === 'nightmarket') {
        const sign = new THREE.Mesh(
          new THREE.BoxGeometry(0.74, 0.4, 0.1),
          clayMat(0xff006e, { emissive: 0xff006e, emissiveIntensity: 0.9 })
        );
        sign.position.set(pos.x, 0.58, lz);
        this.scene.add(sign);
      } else if (lvl.theme === 'highway') {
        for (const [ox, col] of [[-0.22, 0xd62828], [0.22, 0x2a6f97]]) {
          const miniT = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.28, 0.56), clayMat(col));
          miniT.position.set(pos.x + ox, 0.3, lz);
          this.scene.add(miniT);
        }
      } else if (lvl.theme === 'portal') {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.3, 0.075, 10, 18),
          clayMat(0x00d9ff, { emissive: 0x00d9ff, emissiveIntensity: 1.4 })
        );
        ring.position.set(pos.x, 0.52, lz);
        this.scene.add(ring);
        spinner = ring;
      } else if (lvl.theme === 'ice') {
        const berg = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.78, 5), glossyMat(0x90e0ef, 0.12));
        berg.position.set(pos.x, 0.5, lz);
        this.scene.add(berg);
      } else if (lvl.theme === 'volcano') {
        const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.52, 0.7, 10), clayMat(0x3b2420));
        cone.position.set(pos.x, 0.46, lz);
        const lava = new THREE.Mesh(
          new THREE.SphereGeometry(0.19, 10, 8),
          clayMat(0xff5400, { emissive: 0xff5400, emissiveIntensity: 1.6 })
        );
        lava.position.set(pos.x, 0.82, lz);
        this.scene.add(cone, lava);
      } else if (lvl.theme === 'tea_house') {
        const basePag = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.42, 0.44), clayMat(0x2d6a4f));
        basePag.position.set(pos.x, 0.34, lz);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.3, 4), clayMat(0xffd166));
        roof.position.set(pos.x, 0.7, lz);
        roof.rotation.y = Math.PI / 4;
        this.scene.add(basePag, roof);
      } else if (lvl.theme === 'finale') {
        const crown = new THREE.Mesh(
          new THREE.TorusGeometry(0.32, 0.09, 10, 20),
          clayMat(0xffd166, { emissive: 0xffbe0b, emissiveIntensity: 1.1 })
        );
        crown.position.set(pos.x, 0.54, lz);
        this.scene.add(crown);
        spinner = crown;
      }

      const mat = new THREE.SpriteMaterial({
        map: makeStopLabelTexture(lvl.id, 0, lvl.id === this.activeLevelId),
        transparent: true,
        depthTest: false,
      });
      const starSprite = new THREE.Sprite(mat);
      starSprite.position.set(pos.x, 1.24, pos.z);
      starSprite.scale.set(1.36, 0.72, 1);
      starSprite.renderOrder = 20;
      this.scene.add(starSprite);

      const hitMesh = new THREE.Mesh(hitGeo, new THREE.MeshBasicMaterial({ visible: false }));
      hitMesh.position.set(pos.x, 0.3, pos.z);
      hitMesh.userData.levelId = lvl.id;
      this.scene.add(hitMesh);

      this.stops.push({
        levelId: lvl.id,
        t,
        pos,
        hitMesh,
        halo,
        starSprite,
        lastStars: -1,
        spinner,
      });
    });
  }

  private buildFoodTruck(): void {
    const body = new THREE.Mesh(
      new RoundedBoxGeometry(0.7, 0.48, 1.08, 3, 0.08),
      clayMat(0xff595e, { roughness: 0.42 })
    );
    body.position.y = 0.39;
    body.castShadow = true;
    this.truckGroup.add(body);

    const roof = new THREE.Mesh(
      new RoundedBoxGeometry(0.68, 0.14, 1.04, 3, 0.06),
      clayMat(0xfff8eb, { roughness: 0.48 })
    );
    roof.position.y = 0.67;
    roof.castShadow = true;
    this.truckGroup.add(roof);

    const glass = new THREE.Mesh(
      new RoundedBoxGeometry(0.56, 0.22, 0.06, 2, 0.02),
      glossyMat(0x90e0ef, 0.12)
    );
    glass.position.set(0, 0.5, 0.53);
    this.truckGroup.add(glass);

    const hlMat = clayMat(0xffe066, { emissive: 0xffd166, emissiveIntensity: 1.5 });
    for (const hx of [-0.22, 0.22]) {
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), hlMat);
      hl.position.set(hx, 0.32, 0.53);
      this.truckGroup.add(hl);
    }

    const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.11, 12), clayMat(0xf1f5f9));
    hatBand.position.set(0, 0.8, -0.05);
    const hatTop = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), clayMat(0xffffff));
    hatTop.position.set(0, 0.97, -0.05);
    hatTop.castShadow = true;
    this.truckGroup.add(hatBand, hatTop);

    const wheelGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.11, 12);
    const wheelMat = clayMat(0x1f2421, { roughness: 0.8 });
    const hubMat = metalMat(0xe2e8f0, 0.2, 0.8);
    for (const [wx, wz] of [
      [-0.36, 0.3],
      [0.36, 0.3],
      [-0.36, -0.3],
      [0.36, -0.3],
    ]) {
      const wGrp = new THREE.Group();
      wGrp.position.set(wx, 0.18, wz);
      const tire = new THREE.Mesh(wheelGeo, wheelMat);
      tire.rotation.z = Math.PI / 2;
      const hub = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.11, 0.05), hubMat);
      wGrp.add(tire, hub);
      this.truckGroup.add(wGrp);
      this.truckWheels.push(wGrp);
    }

    this.scene.add(this.truckGroup);
  }

  private handlePointer(e: PointerEvent): void {
    if (!this.active || !this.webgl) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.stops.map((s) => s.hitMesh));
    if (hits.length > 0) {
      const lvlId = hits[0].object.userData.levelId as number | undefined;
      if (lvlId) this.onSelectLevel(lvlId);
    }
  }

  setActive(active: boolean): void {
    this.active = active;
    if (active) {
      this.initOnce();
      this.resize();
    }
  }

  resize(): void {
    if (!this.webgl) return;
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(240, rect.width || 600);
    const h = Math.max(110, rect.height || 175);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.webgl.setPixelRatio(dpr);
    this.webgl.setSize(w, h, false);
    this.camera.aspect = w / h;
    const scale = Math.max(1.06, 2.45 / Math.max(1.1, w / h));
    this.camera.position.set(0, 8.6 * scale, 10.6 * scale);
    this.camera.lookAt(0, 0.25, 0.1);
    this.camera.updateProjectionMatrix();
  }

  syncSelection(levelId: number, starsMap: Record<number, number>): void {
    this.activeLevelId = levelId;
    if (!this.initialized) return;
    const found = this.stops.find((s) => s.levelId === levelId);
    if (found) this.targetT = found.t;

    for (const st of this.stops) {
      const isSel = st.levelId === levelId;
      st.halo.visible = isSel;
      const stars = starsMap[st.levelId] ?? 0;
      const keyStars = stars + (isSel ? 10 : 0);
      if (st.lastStars !== keyStars) {
        st.lastStars = keyStars;
        const mat = st.starSprite.material as THREE.SpriteMaterial;
        mat.map?.dispose();
        mat.map = makeStopLabelTexture(st.levelId, stars, isSel);
        mat.needsUpdate = true;
      }
    }
  }

  render(nowMs: number): void {
    if (!this.active || !this.webgl) return;
    const dt = this.lastMs ? Math.min(0.05, (nowMs - this.lastMs) / 1000) : 1 / 60;
    this.lastMs = nowMs;
    const nowSec = nowMs / 1000;

    const diff = this.targetT - this.truckT;
    const moving = Math.abs(diff) > 0.002;
    if (moving) {
      const step = Math.sign(diff) * Math.min(Math.abs(diff), dt * 0.38);
      this.truckT = Math.max(0, Math.min(1, this.truckT + step));
    }

    const pos = this.roadCurve.getPointAt(this.truckT);
    const tan = this.roadCurve.getTangentAt(this.truckT);
    const dirSign = diff < -0.003 ? -1 : 1;
    this.truckGroup.position.set(
      pos.x,
      0.14 + (moving ? Math.abs(Math.sin(nowSec * 18)) * 0.05 : Math.sin(nowSec * 3.5) * 0.015),
      pos.z
    );
    this.truckGroup.rotation.y = Math.atan2(tan.x * dirSign, tan.z * dirSign);

    for (const w of this.truckWheels) {
      if (moving) w.rotation.x += dt * 16;
    }

    for (const st of this.stops) {
      if (st.halo.visible) {
        st.halo.scale.setScalar(1.0 + Math.sin(nowSec * 6) * 0.1);
      }
      if (st.spinner) {
        st.spinner.rotation.z = nowSec * 2.5;
      }
    }

    for (let i = 0; i < this.clouds.length; i++) {
      this.clouds[i].position.x += dt * 0.22;
      if (this.clouds[i].position.x > 12) this.clouds[i].position.x = -12;
    }

    this.webgl.render(this.scene, this.camera);
  }
}
