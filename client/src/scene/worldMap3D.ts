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

const STOP_POSITIONS: Array<[number, number]> = [
  [-6.0, 1.05],
  [-3.9, -1.15],
  [-1.7, 1.15],
  [0.3, -1.05],
  [2.3, 1.15],
  [4.3, -1.0],
  [6.1, 0.95],
];

function makeStopLabelTexture(levelId: number, stars: number, selected: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 84;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 160, 84);

  ctx.beginPath();
  ctx.roundRect(12, 8, 136, 68, 18);
  ctx.fillStyle = selected ? '#ff595e' : 'rgba(42, 24, 18, 0.88)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = selected ? '#ffe066' : '#f4c95d';
  ctx.stroke();

  ctx.fillStyle = '#fffdf8';
  ctx.font = '900 26px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`第 ${levelId} 关`, 80, 31);

  ctx.fillStyle = '#ffd166';
  ctx.font = '900 22px sans-serif';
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
  private camera = new THREE.PerspectiveCamera(32, 2.5, 0.5, 80);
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
    this.scene.fog = new THREE.Fog(0x7fd1ff, 20, 44);

    const hemi = new THREE.HemisphereLight(0xfff6e5, 0x3a6b4c, 0.95);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff0d1, 1.45);
    sun.position.set(8, 15, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -10;
    sun.shadow.camera.right = 10;
    sun.shadow.camera.top = 7;
    sun.shadow.camera.bottom = -7;
    this.scene.add(sun);

    this.camera.position.set(0, 8.6, 10.6);
    this.camera.lookAt(0, 0.2, 0.2);

    this.buildIsland();
    this.buildRoadAndStops();
    this.buildFoodTruck();
    this.resize();
  }

  private buildIsland(): void {
    // Sparkling turquoise ocean plane
    const sea = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 40),
      glossyMat(0x2ec4b6, 0.22)
    );
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -0.58;
    this.scene.add(sea);

    // Sandy cliff under-layer + lush green grass plateau
    const sand = new THREE.Mesh(
      new RoundedBoxGeometry(15.4, 0.56, 6.2, 4, 0.24),
      clayMat(0xe9c46a, { roughness: 0.72 })
    );
    sand.position.set(0, -0.32, 0.05);
    sand.receiveShadow = true;
    this.scene.add(sand);

    const grass = new THREE.Mesh(
      new RoundedBoxGeometry(14.9, 0.34, 5.7, 4, 0.16),
      clayMat(0x6ab04c, { roughness: 0.65 })
    );
    grass.position.set(0, -0.06, 0.05);
    grass.receiveShadow = true;
    grass.castShadow = true;
    this.scene.add(grass);

    // Decorative blue river cutting under Stop 2
    const river = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.06, 5.8),
      glossyMat(0x48cae4, 0.14)
    );
    river.position.set(-3.9, 0.1, 0.05);
    this.scene.add(river);

    // Cute miniature pine trees & puffy white clouds!
    const trunkGeo = new THREE.CylinderGeometry(0.08, 0.1, 0.45, 8);
    const coneGeo = new THREE.ConeGeometry(0.38, 0.95, 10);
    const trunkMat = clayMat(0x6d4727);
    const leafMatA = clayMat(0x2d6a4f);
    const leafMatB = clayMat(0x40916c);

    for (const [tx, tz, sc] of [
      [-6.8, -1.7, 1.0],
      [-5.1, -2.0, 0.85],
      [-2.6, -2.1, 1.1],
      [-0.6, 2.0, 0.9],
      [1.3, -2.1, 1.0],
      [3.3, 2.1, 0.95],
      [5.3, -2.0, 0.85],
      [6.9, -1.2, 1.05],
      [-6.6, 2.1, 0.85],
      [5.4, 2.1, 0.9],
    ]) {
      const tree = new THREE.Group();
      tree.position.set(tx, 0.11, tz);
      tree.scale.setScalar(sc);
      const t = new THREE.Mesh(trunkGeo, trunkMat);
      t.position.y = 0.22;
      const c1 = new THREE.Mesh(coneGeo, tx > 0 ? leafMatA : leafMatB);
      c1.position.y = 0.72;
      c1.castShadow = true;
      tree.add(t, c1);
      this.scene.add(tree);
    }

    const cloudGeo = new THREE.SphereGeometry(1, 12, 10);
    const cloudMat = clayMat(0xffffff, { roughness: 0.7 });
    for (const [cx, cy, cz] of [
      [-7.5, 3.3, -3.5],
      [0.5, 3.6, -4.0],
      [7.2, 3.2, -3.2],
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
    const pts = STOP_POSITIONS.map(([x, z]) => new THREE.Vector3(x, 0.14, z));
    this.roadCurve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.45);

    // Sculpted winding asphalt road segments + yellow dashed centerline
    const segs = 76;
    const roadMat = clayMat(0x495057, { roughness: 0.72 });
    const dashMat = clayMat(0xffd166, { roughness: 0.45 });
    const padGeo = new THREE.CylinderGeometry(0.42, 0.44, 0.06, 12);
    const dashGeo = new THREE.BoxGeometry(0.18, 0.02, 0.07);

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

    const haloGeo = new THREE.RingGeometry(0.56, 0.76, 24);
    const hitGeo = new THREE.CylinderGeometry(0.78, 0.78, 0.35, 16);

    LEVELS.forEach((lvl, idx) => {
      const t = idx / Math.max(1, LEVELS.length - 1);
      const pos = this.roadCurve.getPointAt(t);

      // Glowing stop plaza disc
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.62, 0.68, 0.1, 20),
        clayMat(0xfff3d6, { roughness: 0.5 })
      );
      base.position.set(pos.x, 0.14, pos.z);
      base.receiveShadow = true;
      this.scene.add(base);

      const halo = new THREE.Mesh(
        haloGeo,
        new THREE.MeshBasicMaterial({ color: 0xffe066, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.set(pos.x, 0.2, pos.z);
      halo.visible = lvl.id === this.activeLevelId;
      this.scene.add(halo);

      // Mini themed 3D kitchen landmark right beside each stop!
      const landmarkZ = pos.z - 0.85;
      let spinner: THREE.Object3D | undefined;
      if (lvl.theme === 'burger') {
        const stall = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.5), clayMat(0xff595e));
        stall.position.set(pos.x, 0.38, landmarkZ);
        stall.castShadow = true;
        const roof = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.32, 4), clayMat(0xfff8eb));
        roof.position.set(pos.x, 0.78, landmarkZ);
        roof.rotation.y = Math.PI / 4;
        this.scene.add(stall, roof);
      } else if (lvl.theme === 'river') {
        const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 0.52), clayMat(0xc9823e));
        bridge.position.set(pos.x, 0.2, pos.z);
        this.scene.add(bridge);
      } else if (lvl.theme === 'sushi') {
        // Vermilion Torii Gate!
        const red = clayMat(0xc1121f);
        for (const ox of [-0.32, 0.32]) {
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.85, 8), red);
          p.position.set(pos.x + ox, 0.54, landmarkZ);
          p.castShadow = true;
          this.scene.add(p);
        }
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.14), red);
        bar.position.set(pos.x, 0.96, landmarkZ);
        this.scene.add(bar);
      } else if (lvl.theme === 'hotpot') {
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.3, 0.4, 14), clayMat(0x9b2226));
        pot.position.set(pos.x, 0.34, landmarkZ);
        const soup = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 14), glossyMat(0xffbe0b, 0.2));
        soup.position.set(pos.x, 0.55, landmarkZ);
        this.scene.add(pot, soup);
      } else if (lvl.theme === 'nightmarket') {
        const sign = new THREE.Mesh(
          new THREE.BoxGeometry(0.82, 0.46, 0.12),
          clayMat(0xff006e, { emissive: 0xff006e, emissiveIntensity: 0.9 })
        );
        sign.position.set(pos.x, 0.65, landmarkZ);
        this.scene.add(sign);
      } else if (lvl.theme === 'highway') {
        for (const [ox, col] of [[-0.25, 0xd62828], [0.25, 0x2a6f97]]) {
          const miniT = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.32, 0.65), clayMat(col));
          miniT.position.set(pos.x + ox, 0.32, landmarkZ);
          miniT.castShadow = true;
          this.scene.add(miniT);
        }
      } else if (lvl.theme === 'portal') {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.34, 0.08, 10, 20),
          clayMat(0x00d9ff, { emissive: 0x00d9ff, emissiveIntensity: 1.4 })
        );
        ring.position.set(pos.x, 0.56, landmarkZ);
        this.scene.add(ring);
        spinner = ring;
      }

      // Floating level + star sign
      const mat = new THREE.SpriteMaterial({
        map: makeStopLabelTexture(lvl.id, 0, lvl.id === this.activeLevelId),
        transparent: true,
        depthTest: false,
      });
      const starSprite = new THREE.Sprite(mat);
      starSprite.position.set(pos.x, 1.38, pos.z);
      starSprite.scale.set(1.55, 0.82, 1);
      starSprite.renderOrder = 20;
      this.scene.add(starSprite);

      // Invisible generous click hitbox
      const hitMesh = new THREE.Mesh(
        hitGeo,
        new THREE.MeshBasicMaterial({ visible: false })
      );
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
    // Iconic Overcooked Couple Kitchen Red & Cream 3D Food Truck!
    const body = new THREE.Mesh(
      new RoundedBoxGeometry(0.76, 0.52, 1.18, 3, 0.08),
      clayMat(0xff595e, { roughness: 0.42 })
    );
    body.position.y = 0.42;
    body.castShadow = true;
    this.truckGroup.add(body);

    const roof = new THREE.Mesh(
      new RoundedBoxGeometry(0.74, 0.16, 1.14, 3, 0.06),
      clayMat(0xfff8eb, { roughness: 0.48 })
    );
    roof.position.y = 0.72;
    roof.castShadow = true;
    this.truckGroup.add(roof);

    // Windshield + glowing yellow headlights
    const glass = new THREE.Mesh(
      new RoundedBoxGeometry(0.62, 0.24, 0.06, 2, 0.02),
      glossyMat(0x90e0ef, 0.12)
    );
    glass.position.set(0, 0.54, 0.58);
    this.truckGroup.add(glass);

    const hlMat = clayMat(0xffe066, { emissive: 0xffd166, emissiveIntensity: 1.5 });
    for (const hx of [-0.24, 0.24]) {
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), hlMat);
      hl.position.set(hx, 0.34, 0.58);
      this.truckGroup.add(hl);
    }

    // Giant puffy white Chef Hat ornament on roof!
    const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 12), clayMat(0xf1f5f9));
    hatBand.position.set(0, 0.86, -0.05);
    const hatTop = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), clayMat(0xffffff));
    hatTop.position.set(0, 1.04, -0.05);
    hatTop.castShadow = true;
    this.truckGroup.add(hatBand, hatTop);

    // 4 Spinning tires
    const wheelGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.12, 12);
    const wheelMat = clayMat(0x1f2421, { roughness: 0.8 });
    const hubMat = metalMat(0xe2e8f0, 0.2, 0.8);
    for (const [wx, wz] of [
      [-0.4, 0.34],
      [0.4, 0.34],
      [-0.4, -0.34],
      [0.4, -0.34],
    ]) {
      const wGrp = new THREE.Group();
      wGrp.position.set(wx, 0.2, wz);
      const tire = new THREE.Mesh(wheelGeo, wheelMat);
      tire.rotation.z = Math.PI / 2;
      const hub = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.05), hubMat);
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
    const h = Math.max(110, rect.height || 170);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.webgl.setPixelRatio(dpr);
    this.webgl.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Pull camera back gently on narrow screens so all 7 stops stay framed
    const scale = Math.max(1.0, 2.35 / Math.max(1.1, w / h));
    this.camera.position.set(0, 7.6 * scale, 9.8 * scale);
    this.camera.lookAt(0, 0.25, 0.15);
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

    // Drive Food Truck smoothly along the spline road!
    const diff = this.targetT - this.truckT;
    const moving = Math.abs(diff) > 0.002;
    if (moving) {
      const step = Math.sign(diff) * Math.min(Math.abs(diff), dt * 0.42);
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
    const targetYaw = Math.atan2(tan.x * dirSign, tan.z * dirSign);
    this.truckGroup.rotation.y = targetYaw;

    for (const w of this.truckWheels) {
      if (moving) w.rotation.x += dt * 16;
    }

    for (const st of this.stops) {
      if (st.halo.visible) {
        const s = 1.0 + Math.sin(nowSec * 6) * 0.1;
        st.halo.scale.setScalar(s);
      }
      if (st.spinner) {
        st.spinner.rotation.z = nowSec * 2.5;
      }
    }

    for (let i = 0; i < this.clouds.length; i++) {
      this.clouds[i].position.x += dt * 0.22;
      if (this.clouds[i].position.x > 11) this.clouds[i].position.x = -11;
    }

    this.webgl.render(this.scene, this.camera);
  }
}
