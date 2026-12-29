import * as THREE from 'three';
import { resolveCookwareResult, type GameEvent, type GameSnapshot } from '@couple-kitchen/shared';

interface Particle3D {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  growRate: number;
  baseOpacity: number;
  life: number;
  maxLife: number;
}

interface FloatingPopup {
  sprite: THREE.Sprite;
  vy: number;
  life: number;
  maxLife: number;
}

const G_SPHERE = new THREE.SphereGeometry(1, 7, 5);
const MAX_PARTICLES = 150;
const popupTexCache = new Map<string, THREE.CanvasTexture>();

function getPopupTexture(text: string, color: string): THREE.CanvasTexture {
  const key = `${text}|${color}`;
  const cached = popupTexCache.get(key);
  if (cached) return cached;
  if (popupTexCache.size >= 64) {
    const firstKey = popupTexCache.keys().next().value;
    if (firstKey) {
      popupTexCache.get(firstKey)?.dispose();
      popupTexCache.delete(firstKey);
    }
  }
  const c = document.createElement('canvas');
  c.width = 220;
  c.height = 80;
  const ctx = c.getContext('2d')!;
  ctx.font = '900 40px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 9;
  ctx.strokeStyle = '#ffffff';
  ctx.strokeText(text, 110, 42);
  ctx.fillStyle = color;
  ctx.fillText(text, 110, 42);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  popupTexCache.set(key, t);
  return t;
}

export class FxSystem3D {
  readonly root = new THREE.Group();
  private pool: Particle3D[] = [];
  private poolCursor = 0;
  private popups: FloatingPopup[] = [];
  private ambientAccum = 0;
  private lowPerfMode = false;

  shakeIntensity = 0;

  constructor() {
    // Pre-allocate zero-GC particle pool (eliminates runtime Mesh/Material allocs & GC hitches!)
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(G_SPHERE, mat);
      mesh.visible = false;
      this.root.add(mesh);
      this.pool.push({
        mesh,
        mat,
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: 0,
        growRate: 0,
        baseOpacity: 0.9,
        life: 0,
        maxLife: 1,
      });
    }
  }

  setLowPerfMode(enabled: boolean): void {
    this.lowPerfMode = enabled;
  }

  addShake(amount: number): void {
    this.shakeIntensity = Math.min(0.45, Math.max(this.shakeIntensity, amount));
  }

  private spawnSphere(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    color: number,
    life: number,
    opts: { gravity?: number; growRate?: number; opacity?: number } = {}
  ): void {
    const slot = this.pool[this.poolCursor];
    this.poolCursor = (this.poolCursor + 1) % MAX_PARTICLES;
    slot.active = true;
    slot.mesh.visible = true;
    slot.mesh.position.set(x, y, z);
    slot.mesh.scale.setScalar(size);
    slot.mat.color.setHex(color);
    slot.baseOpacity = opts.opacity ?? 0.9;
    slot.mat.opacity = slot.baseOpacity;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.gravity = opts.gravity ?? 0;
    slot.growRate = opts.growRate ?? 0;
    slot.life = life;
    slot.maxLife = life;
  }

  private spawnBurst(x: number, y: number, z: number, color: number, count: number, speed = 2.4, size = 0.09): void {
    const actualCount = this.lowPerfMode ? Math.max(4, Math.round(count * 0.55)) : count;
    for (let i = 0; i < actualCount; i++) {
      const ang = (Math.PI * 2 * i) / actualCount + Math.random() * 0.5;
      const spd = speed * (0.5 + Math.random() * 0.7);
      this.spawnSphere(
        x,
        y,
        z,
        Math.cos(ang) * spd,
        1.4 + Math.random() * 1.8,
        Math.sin(ang) * spd,
        size * (0.7 + Math.random() * 0.6),
        color,
        0.45 + Math.random() * 0.3,
        { gravity: 5.5 }
      );
    }
  }

  private spawnPopup(x: number, y: number, z: number, text: string, color: string): void {
    const tex = getPopupTexture(text, color);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(x, y, z);
    sprite.scale.set(1.5, 0.55, 1);
    sprite.renderOrder = 40;
    this.root.add(sprite);
    this.popups.push({ sprite, vy: 1.35, life: 1.05, maxLife: 1.05 });
  }

  ingestEvents(events: GameEvent[]): void {
    for (const ev of events) {
      const x = ev.x;
      const z = ev.y;
      switch (ev.type) {
        case 'chop_done':
          this.spawnBurst(x, 1.05, z, 0x95d5b2, 10, 2.2, 0.08);
          break;
        case 'wash_done':
          this.spawnBurst(x, 1.05, z, 0x90e0ef, 12, 2.0, 0.1);
          break;
        case 'cook_done':
          this.spawnBurst(x, 1.2, z, 0xffd166, 12, 2.4, 0.1);
          break;
        case 'burn_fire':
          this.spawnBurst(x, 1.2, z, 0xff5400, 14, 2.8, 0.14);
          this.addShake(0.28);
          break;
        case 'extinguish_done':
          this.spawnBurst(x, 1.15, z, 0xffffff, 18, 2.6, 0.16);
          break;
        case 'deliver_success':
          this.spawnBurst(x, 1.3, z, 0xffd166, 18, 3.2, 0.12);
          this.spawnBurst(x, 1.3, z, 0x2ec4b6, 10, 2.4, 0.1);
          if (ev.text?.includes('x3') || ev.text?.includes('x4')) {
            // Celebratory Overcooked FEVER multi-color confetti fountain!
            this.spawnBurst(x, 1.5, z, 0xff4d6d, 14, 3.8, 0.11);
            this.spawnBurst(x, 1.5, z, 0x4cc9f0, 12, 3.6, 0.1);
          }
          this.spawnPopup(x, 1.85, z, ev.text ?? '+60', '#2ec4b6');
          break;
        case 'deliver_fail':
        case 'order_expired':
          this.spawnPopup(x, 1.85, z, ev.text ?? '-15', '#e63946');
          this.addShake(0.22);
          break;
        case 'dash':
          this.spawnBurst(x, 0.25, z, 0xfff8ee, 6, 1.5, 0.12);
          break;
        case 'bump':
          this.spawnBurst(x, 0.75, z, 0xffd166, 10, 2.6, 0.1);
          this.spawnPopup(x, 1.7, z, '哎哟!', '#ff6b6b');
          this.addShake(0.24);
          break;
        case 'catch':
          this.spawnBurst(x, 1.0, z, 0x80ed99, 10, 2.1, 0.1);
          this.spawnPopup(x, 1.75, z, '稳稳接住!', '#2b9348');
          break;
        case 'splash':
          this.spawnBurst(x, 0.3, z, 0x48cae4, 16, 2.8, 0.11);
          this.spawnPopup(x, 1.5, z, '扑通!', '#0096c7');
          break;
        case 'bridge_drop':
          this.spawnBurst(x, 0.35, z, 0x48cae4, 20, 3.2, 0.13);
          this.spawnPopup(x, 1.75, z, ev.text ?? '掉河里啦!', '#0096c7');
          this.addShake(0.28);
          break;
        case 'bridge_open':
          this.spawnBurst(x, 0.25, z, 0x95d5b2, 8, 1.6, 0.08);
          break;
        case 'portal_warp':
          this.spawnBurst(x, 0.75, z, 0x00d9ff, 14, 2.8, 0.11);
          this.spawnBurst(x, 0.75, z, 0xff7b00, 10, 2.2, 0.09);
          if (ev.text) this.spawnPopup(x, 1.85, z, ev.text, '#00b4d8');
          break;
        case 'truck_horn':
          this.spawnPopup(x, 2.2, z, ev.text ?? '🚛 卡车分合预警!', '#ff9f1c');
          this.addShake(0.22);
          break;
        case 'heart_boost':
          this.spawnBurst(x, 1.1, z, 0xff4d8d, 20, 3.2, 0.13);
          this.spawnBurst(x, 1.3, z, 0xffb3c1, 14, 2.4, 0.11);
          this.spawnPopup(x, 2.0, z, ev.text ?? '💕 甜蜜默契加速!', '#ff4d8d');
          break;
        case 'rush_hour':
          this.spawnPopup(x, 2.2, z, ev.text ?? '🔥 客流高峰！订单加速！', '#ff595e');
          this.addShake(0.18);
          break;
        case 'invalid_combo':
          this.spawnPopup(x, 1.65, z, '配不上!', '#ff595e');
          break;
      }
    }
  }

  update(snapshot: GameSnapshot, dt: number): void {
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.4);

    // Emit continuous Overcooked environmental & action particles (throttled cleanly in lowPerfMode)
    this.ambientAccum += dt;
    const emitInterval = this.lowPerfMode ? 0.14 : 0.095;
    if (this.ambientAccum >= emitInterval) {
      this.ambientAccum = 0;

      // Chef continuous action FX (chopping crumbs, soap bubbles, extinguisher foam cone, dash trail, ice skate frost, heart aura!)
      for (const chef of snapshot.chefs) {
        if ((snapshot.heartBoostTimer ?? 0) > 0 && Math.random() > 0.45) {
          this.spawnSphere(
            chef.x + (Math.random() - 0.5) * 0.55,
            0.55 + Math.random() * 0.55,
            chef.y + (Math.random() - 0.5) * 0.55,
            (Math.random() - 0.5) * 0.4,
            1.2 + Math.random() * 0.6,
            (Math.random() - 0.5) * 0.4,
            0.075,
            Math.random() > 0.4 ? 0xff4d8d : 0xffccd5,
            0.65,
            { growRate: -0.04, opacity: 0.9 }
          );
        }
        const underTile = snapshot.tiles.find(
          (t) => t.x === Math.floor(chef.x) && t.y === Math.floor(chef.y)
        );
        if (underTile?.type === 'ice' && Math.hypot(chef.vx, chef.vy) > 1.2 && Math.random() > 0.35) {
          this.spawnSphere(
            chef.x + (Math.random() - 0.5) * 0.24,
            0.14,
            chef.y + (Math.random() - 0.5) * 0.24,
            -chef.vx * 0.18,
            0.45,
            -chef.vy * 0.18,
            0.09,
            0xe0f7ff,
            0.4,
            { growRate: 0.12, opacity: 0.65 }
          );
        }
        if (chef.busyAction === 'chop' && chef.busyTile) {
          this.spawnSphere(
            chef.busyTile.x + 0.5 + (Math.random() - 0.5) * 0.25,
            1.02,
            chef.busyTile.y + 0.5 + (Math.random() - 0.5) * 0.25,
            (Math.random() - 0.5) * 2.2,
            1.6 + Math.random() * 1.1,
            (Math.random() - 0.5) * 2.2,
            0.055,
            Math.random() > 0.5 ? 0xff6b6b : 0x70e000,
            0.35,
            { gravity: 6.5 }
          );
        } else if (chef.busyAction === 'wash' && chef.busyTile) {
          this.spawnSphere(
            chef.busyTile.x + 0.5 + (Math.random() - 0.5) * 0.4,
            1.05,
            chef.busyTile.y + 0.5 + (Math.random() - 0.5) * 0.4,
            (Math.random() - 0.5) * 0.5,
            1.1 + Math.random() * 0.6,
            (Math.random() - 0.5) * 0.5,
            0.09,
            0xcaf0f8,
            0.65,
            { growRate: 0.08, opacity: 0.72 }
          );
        } else if (chef.busyAction === 'extinguish') {
          // Pressurized 3D white foam cone spraying from chef!
          for (let k = 0; k < 2; k++) {
            const spread = (Math.random() - 0.5) * 0.7;
            this.spawnSphere(
              chef.x + chef.facingX * 0.45,
              0.72,
              chef.y + chef.facingY * 0.45,
              chef.facingX * 3.4 + spread,
              0.45 + Math.random() * 0.4,
              chef.facingY * 3.4 + spread,
              0.13,
              0xf8f9fa,
              0.38,
              { growRate: 0.32, opacity: 0.88 }
            );
          }
        } else if (chef.dashTimer > 0) {
          this.spawnSphere(
            chef.x - chef.facingX * 0.3,
            0.18,
            chef.y - chef.facingY * 0.3,
            (Math.random() - 0.5) * 0.5,
            0.5,
            (Math.random() - 0.5) * 0.5,
            0.14,
            0xfff3e0,
            0.32,
            { growRate: 0.2, opacity: 0.65 }
          );
        } else if (Math.hypot(chef.vx, chef.vy) > 2.6 && underTile?.type !== 'ice' && Math.random() > 0.58) {
          // Subtle Overcooked running footstep dust puffs!
          this.spawnSphere(
            chef.x - chef.facingX * 0.2 + (Math.random() - 0.5) * 0.16,
            0.09,
            chef.y - chef.facingY * 0.2 + (Math.random() - 0.5) * 0.16,
            -chef.vx * 0.1,
            0.35 + Math.random() * 0.2,
            -chef.vy * 0.1,
            0.075,
            0xfff1dc,
            0.26,
            { growRate: 0.14, opacity: 0.45 }
          );
        }
      }

      // Crisp subtle cartoon air-whoosh puffs trailing behind thrown airborne ingredients
      for (const th of snapshot.thrownItems) {
        this.spawnSphere(
          th.x - th.dirX * 0.18,
          0.66 + th.z * 1.4,
          th.y - th.dirY * 0.18,
          -th.dirX * 0.35,
          0.12,
          -th.dirY * 0.35,
          0.07,
          0xffffff,
          0.22,
          { growRate: -0.1, opacity: 0.5 }
        );
      }

      // Dynamic Overcooked Biome Atmospheric Weather (drifting Sakura petals, falling snow, rising embers, celebration sparkles!)
      if ((snapshot.levelId === 3 || snapshot.levelId === 9) && Math.random() > 0.35) {
        // Drifting pink Sakura petals!
        this.spawnSphere(
          -3.5 + Math.random() * 21,
          4.2 + Math.random() * 1.6,
          -1 + Math.random() * 10,
          0.75 + Math.random() * 0.55,
          -0.95 - Math.random() * 0.45,
          0.25 + (Math.random() - 0.5) * 0.5,
          0.075,
          Math.random() > 0.4 ? 0xffb3c6 : 0xffccd5,
          3.4,
          { opacity: 0.88 }
        );
      } else if (snapshot.levelId === 8 && Math.random() > 0.25) {
        // Gentle polar falling snowflakes!
        this.spawnSphere(
          -3.5 + Math.random() * 21,
          4.5 + Math.random() * 1.5,
          -1 + Math.random() * 10,
          (Math.random() - 0.5) * 0.5,
          -1.1 - Math.random() * 0.5,
          (Math.random() - 0.5) * 0.4,
          0.065,
          0xf8fbff,
          3.2,
          { opacity: 0.85 }
        );
      } else if (snapshot.levelId === 10 && Math.random() > 0.45) {
        // Rising glowing volcanic embers!
        this.spawnSphere(
          -2.5 + Math.random() * 19,
          0.3 + Math.random() * 0.6,
          -0.5 + Math.random() * 9,
          (Math.random() - 0.5) * 0.6,
          1.4 + Math.random() * 0.9,
          (Math.random() - 0.5) * 0.6,
          0.065,
          Math.random() > 0.4 ? 0xff5400 : 0xffd166,
          1.8,
          { growRate: -0.02, opacity: 0.9 }
        );
      } else if (snapshot.levelId === 12 && Math.random() > 0.55) {
        // Royal Finale floating gold celebration sparkles!
        this.spawnSphere(
          -2.5 + Math.random() * 19,
          3.8 + Math.random() * 1.4,
          -0.5 + Math.random() * 9,
          (Math.random() - 0.5) * 0.4,
          -0.75 - Math.random() * 0.3,
          (Math.random() - 0.5) * 0.4,
          0.07,
          Math.random() > 0.5 ? 0xffd166 : 0xff4d6d,
          2.6,
          { opacity: 0.85 }
        );
      }

      // Tile FX: steam, thick black burn smoke, roaring cartoon fire!
      for (const tile of snapshot.tiles) {
        const cx = tile.x + 0.5;
        const cz = tile.y + 0.5;

        if (tile.type === 'portal' && Math.random() > 0.62) {
          this.spawnSphere(
            cx + (Math.random() - 0.5) * 0.48,
            0.14,
            cz + (Math.random() - 0.5) * 0.48,
            (Math.random() - 0.5) * 0.3,
            1.15 + Math.random() * 0.6,
            (Math.random() - 0.5) * 0.3,
            0.06,
            tile.portalColor === 'orange' ? 0xff9f1c : 0x00d9ff,
            0.55,
            { growRate: -0.04, opacity: 0.85 }
          );
        } else if (tile.type === 'river' && snapshot.levelId === 10 && Math.random() > 0.78) {
          this.spawnSphere(
            cx + (Math.random() - 0.5) * 0.5,
            0.12,
            cz + (Math.random() - 0.5) * 0.5,
            (Math.random() - 0.5) * 0.4,
            1.5 + Math.random() * 0.9,
            (Math.random() - 0.5) * 0.4,
            0.075,
            Math.random() > 0.4 ? 0xff5400 : 0xffd166,
            0.7,
            { growRate: -0.05, opacity: 0.9 }
          );
        }

        if (tile.onFire) {
          // Multi-layered roaring fire + dark smoke
          this.spawnSphere(
            cx + (Math.random() - 0.5) * 0.42,
            1.02,
            cz + (Math.random() - 0.5) * 0.42,
            (Math.random() - 0.5) * 0.5,
            1.9 + Math.random() * 1.1,
            (Math.random() - 0.5) * 0.5,
            0.2,
            Math.random() > 0.35 ? 0xff5400 : 0xffd166,
            0.42,
            { growRate: -0.22, opacity: 0.92 }
          );
          if (Math.random() > 0.45) {
            this.spawnSphere(
              cx + (Math.random() - 0.5) * 0.35,
              1.45,
              cz + (Math.random() - 0.5) * 0.35,
              (Math.random() - 0.5) * 0.4,
              1.2,
              (Math.random() - 0.5) * 0.4,
              0.18,
              0x2b2d42,
              0.7,
              { growRate: 0.28, opacity: 0.58 }
            );
          }
        } else if ((tile.type === 'stove' || tile.type === 'oven') && tile.item?.kind === 'cookware') {
          const cw = tile.item;
          if (cw.state === 'cooked' && resolveCookwareResult(cw) !== null && cw.burnTimer > 2.0) {
            // Pre-burn ominous thick black smoke!
            this.spawnSphere(
              cx + (Math.random() - 0.5) * 0.25,
              1.22,
              cz + (Math.random() - 0.5) * 0.25,
              (Math.random() - 0.5) * 0.3,
              1.25,
              (Math.random() - 0.5) * 0.3,
              0.15,
              0x343a40,
              0.68,
              { growRate: 0.26, opacity: 0.65 }
            );
          } else if (cw.state === 'cooking' && Math.random() > 0.35) {
            // Cozy rising white steam wisps
            this.spawnSphere(
              cx + (Math.random() - 0.5) * 0.25,
              1.18,
              cz + (Math.random() - 0.5) * 0.25,
              (Math.random() - 0.5) * 0.2,
              0.95,
              (Math.random() - 0.5) * 0.2,
              0.1,
              0xffffff,
              0.6,
              { growRate: 0.16, opacity: 0.5 }
            );
          }
        }
      }
    }

    // Step pooled particles (zero allocations / zero GC!)
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      if (p.growRate !== 0) {
        const nextScale = Math.max(0.01, p.mesh.scale.x + p.growRate * dt);
        p.mesh.scale.setScalar(nextScale);
      }
      p.mat.opacity = Math.max(0, (p.life / p.maxLife) * p.baseOpacity);
    }

    // Step floating text popups (keep cached CanvasTextures alive!)
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      if (pop.life <= 0) {
        this.root.remove(pop.sprite);
        pop.sprite.material.dispose();
        this.popups.splice(i, 1);
        continue;
      }
      pop.sprite.position.y += pop.vy * dt;
      (pop.sprite.material as THREE.SpriteMaterial).opacity = Math.min(1, (pop.life / pop.maxLife) * 1.4);
    }
  }
}
