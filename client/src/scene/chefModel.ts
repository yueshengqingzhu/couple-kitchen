import * as THREE from 'three';
import {
  EMOTE_DEFS,
  type ChefAppearance,
  type ChefState,
  type EmoteId,
  type HatStyle,
} from '@couple-kitchen/shared';
import { clayMat, createTextBadgeTexture } from './materials.js';
import { buildItem3D, getItemSignature } from './foodModels.js';

const G_SPHERE = new THREE.SphereGeometry(1, 16, 12);
const G_CYL = new THREE.CylinderGeometry(1, 1, 1, 14);
const G_BOX = new THREE.BoxGeometry(1, 1, 1);
const G_CONE = new THREE.ConeGeometry(1, 1, 12);
const G_RING = new THREE.RingGeometry(0.42, 0.54, 28);

function makeNicknameTexture(name: string, ringColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 64);

  ctx.font = 'bold 28px "PingFang SC", "Microsoft YaHei", sans-serif';
  const tw = Math.min(220, ctx.measureText(name).width + 36);
  ctx.beginPath();
  ctx.roundRect((256 - tw) / 2, 10, tw, 44, 22);
  ctx.fillStyle = 'rgba(34, 24, 20, 0.78)';
  ctx.fill();
  ctx.strokeStyle = ringColor;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ChefRig3D {
  readonly root = new THREE.Group();
  private bodyPivot = new THREE.Group();
  private torsoGroup = new THREE.Group();
  private headGroup = new THREE.Group();
  private hatGroup = new THREE.Group();
  private leftArm = new THREE.Group();
  private rightArm = new THREE.Group();
  private leftFoot = new THREE.Mesh(G_SPHERE, clayMat(0x3d2c2e, { roughness: 0.7 }));
  private rightFoot = new THREE.Mesh(G_SPHERE, clayMat(0x3d2c2e, { roughness: 0.7 }));
  private knifeGroup = new THREE.Group();
  private holdAnchor = new THREE.Group();
  private ringMesh: THREE.Mesh;
  private apronMesh: THREE.Mesh;
  private neckMesh: THREE.Mesh;
  private nameSprite: THREE.Sprite;
  private emoteSprite: THREE.Sprite;

  private currentAppearanceKey = '';
  private currentName = '';
  private currentHoldSig = '';
  private currentEmoteId: EmoteId | null = null;
  private currentAngle = 0;
  private popImpulse = 0;
  private walkPhase = 0;

  constructor(initialColor = '#ff7b7b') {
    this.root.add(this.bodyPivot);

    // Overcooked-style glowing player ring under feet
    const ringMat = new THREE.MeshBasicMaterial({
      color: initialColor,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    this.ringMesh = new THREE.Mesh(G_RING, ringMat);
    this.ringMesh.rotation.x = -Math.PI / 2;
    this.ringMesh.position.y = 0.03;
    this.root.add(this.ringMesh);

    // Feet
    this.leftFoot.scale.set(0.11, 0.075, 0.14);
    this.leftFoot.position.set(-0.14, 0.07, 0);
    this.leftFoot.castShadow = true;
    this.rightFoot.scale.set(0.11, 0.075, 0.14);
    this.rightFoot.position.set(0.14, 0.07, 0);
    this.rightFoot.castShadow = true;
    this.bodyPivot.add(this.leftFoot, this.rightFoot);

    // Torso (white chef tunic + colored apron front + neckerchief)
    this.torsoGroup.position.y = 0.36;
    this.bodyPivot.add(this.torsoGroup);

    const tunic = new THREE.Mesh(G_CYL, clayMat(0xfffaf3, { roughness: 0.65 }));
    tunic.scale.set(0.27, 0.42, 0.25);
    tunic.castShadow = true;
    tunic.receiveShadow = true;
    this.torsoGroup.add(tunic);

    this.apronMesh = new THREE.Mesh(G_CYL, clayMat(initialColor, { roughness: 0.6 }));
    this.apronMesh.scale.set(0.285, 0.34, 0.265);
    this.apronMesh.position.set(0, -0.04, 0.02);
    this.apronMesh.castShadow = true;
    this.torsoGroup.add(this.apronMesh);

    this.neckMesh = new THREE.Mesh(G_CYL, clayMat(initialColor, { roughness: 0.5 }));
    this.neckMesh.scale.set(0.22, 0.07, 0.22);
    this.neckMesh.position.set(0, 0.21, 0);
    this.torsoGroup.add(this.neckMesh);

    // Articulated arms with mittens/hands
    const handMat = clayMat(0xffdfc4, { roughness: 0.55 });
    const sleeveMat = clayMat(0xfffaf3, { roughness: 0.65 });

    this.leftArm.position.set(-0.29, 0.11, 0.02);
    const lSleeve = new THREE.Mesh(G_CYL, sleeveMat);
    lSleeve.scale.set(0.08, 0.2, 0.08);
    lSleeve.position.set(0, -0.08, 0.05);
    lSleeve.rotation.x = 0.6;
    lSleeve.castShadow = true;
    const lHand = new THREE.Mesh(G_SPHERE, handMat);
    lHand.scale.setScalar(0.09);
    lHand.position.set(0, -0.16, 0.14);
    lHand.castShadow = true;
    this.leftArm.add(lSleeve, lHand);
    this.torsoGroup.add(this.leftArm);

    this.rightArm.position.set(0.29, 0.11, 0.02);
    const rSleeve = new THREE.Mesh(G_CYL, sleeveMat);
    rSleeve.scale.set(0.08, 0.2, 0.08);
    rSleeve.position.set(0, -0.08, 0.05);
    rSleeve.rotation.x = 0.6;
    rSleeve.castShadow = true;
    const rHand = new THREE.Mesh(G_SPHERE, handMat);
    rHand.scale.setScalar(0.09);
    rHand.position.set(0, -0.16, 0.14);
    rHand.castShadow = true;
    this.rightArm.add(rSleeve, rHand);

    // 3D Gleaming Chef Knife attached to right hand (visible while chopping!)
    const handle = new THREE.Mesh(G_BOX, clayMat(0x4a3525, { roughness: 0.7 }));
    handle.scale.set(0.05, 0.06, 0.16);
    handle.position.set(0, -0.16, 0.2);
    const blade = new THREE.Mesh(G_BOX, clayMat(0xe2e8f0, { roughness: 0.2, metalness: 0.75 }));
    blade.scale.set(0.02, 0.13, 0.34);
    blade.position.set(0, -0.19, 0.44);
    blade.castShadow = true;
    this.knifeGroup.add(handle, blade);
    this.knifeGroup.visible = false;
    this.rightArm.add(this.knifeGroup);

    this.torsoGroup.add(this.rightArm);

    // Expressive Head
    this.headGroup.position.set(0, 0.45, 0);
    this.torsoGroup.add(this.headGroup);

    const headMesh = new THREE.Mesh(G_SPHERE, clayMat(0xffe1c6, { roughness: 0.52 }));
    headMesh.scale.set(0.31, 0.29, 0.3);
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    this.headGroup.add(headMesh);

    // Glossy cartoon eyes + cute white specular glints + rosy cheeks
    const eyeMat = clayMat(0x231917, { roughness: 0.15 });
    const glintMat = clayMat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.4 });
    const cheekMat = clayMat(0xff7b9c, { roughness: 0.65 });

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(G_SPHERE, eyeMat);
      eye.scale.set(0.048, 0.062, 0.04);
      eye.position.set(side * 0.11, 0.03, 0.265);
      this.headGroup.add(eye);

      const glint = new THREE.Mesh(G_SPHERE, glintMat);
      glint.scale.setScalar(0.018);
      glint.position.set(side * 0.11 + 0.014, 0.052, 0.295);
      this.headGroup.add(glint);

      const cheek = new THREE.Mesh(G_SPHERE, cheekMat);
      cheek.scale.set(0.06, 0.036, 0.025);
      cheek.position.set(side * 0.175, -0.045, 0.24);
      this.headGroup.add(cheek);
    }

    // Hat mount
    this.hatGroup.position.set(0, 0.25, 0);
    this.headGroup.add(this.hatGroup);

    // Hold item anchor in front of hands
    this.holdAnchor.position.set(0, 0.02, 0.48);
    this.torsoGroup.add(this.holdAnchor);

    // Floating nickname sprite
    const nameMat = new THREE.SpriteMaterial({ transparent: true, depthTest: false });
    this.nameSprite = new THREE.Sprite(nameMat);
    this.nameSprite.scale.set(1.15, 0.29, 1);
    this.nameSprite.position.set(0, 1.38, 0);
    this.nameSprite.renderOrder = 20;
    this.root.add(this.nameSprite);

    // Floating comic emote bubble sprite (generous clearance above nameplate)
    const emoteMat = new THREE.SpriteMaterial({ transparent: true, depthTest: false });
    this.emoteSprite = new THREE.Sprite(emoteMat);
    this.emoteSprite.scale.set(1.65, 0.62, 1);
    this.emoteSprite.position.set(0, 2.08, 0);
    this.emoteSprite.visible = false;
    this.emoteSprite.renderOrder = 30;
    this.root.add(this.emoteSprite);
  }

  private rebuildHat(hat: HatStyle): void {
    while (this.hatGroup.children.length > 0) {
      this.hatGroup.remove(this.hatGroup.children[0]);
    }
    if (hat === 'chef_hat') {
      const white = clayMat(0xffffff, { roughness: 0.45 });
      const band = new THREE.Mesh(G_CYL, white);
      band.scale.set(0.24, 0.14, 0.24);
      band.position.y = 0.04;
      band.castShadow = true;
      this.hatGroup.add(band);
      for (const [px, py, pz, s] of [
        [0, 0.22, 0, 0.2],
        [-0.14, 0.16, 0.04, 0.15],
        [0.14, 0.16, 0.04, 0.15],
        [0, 0.16, -0.12, 0.15],
        [0, 0.17, 0.12, 0.14],
      ]) {
        const puff = new THREE.Mesh(G_SPHERE, white);
        puff.position.set(px, py, pz);
        puff.scale.setScalar(s);
        puff.castShadow = true;
        this.hatGroup.add(puff);
      }
    } else if (hat === 'cat_ears') {
      const dark = clayMat(0x3a2e39, { roughness: 0.6 });
      const pink = clayMat(0xff9ebb, { roughness: 0.5 });
      for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(G_CONE, dark);
        ear.scale.set(0.11, 0.24, 0.11);
        ear.position.set(side * 0.18, 0.09, 0.02);
        ear.rotation.z = -side * 0.28;
        ear.castShadow = true;
        this.hatGroup.add(ear);

        const inner = new THREE.Mesh(G_CONE, pink);
        inner.scale.set(0.06, 0.14, 0.05);
        inner.position.set(side * 0.18, 0.08, 0.065);
        inner.rotation.z = -side * 0.28;
        this.hatGroup.add(inner);
      }
    } else if (hat === 'bear_ears') {
      const brown = clayMat(0x8d5524, { roughness: 0.72 });
      const tan = clayMat(0xd4a373, { roughness: 0.65 });
      for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(G_SPHERE, brown);
        ear.scale.set(0.13, 0.13, 0.09);
        ear.position.set(side * 0.22, 0.07, 0);
        ear.castShadow = true;
        this.hatGroup.add(ear);

        const inner = new THREE.Mesh(G_SPHERE, tan);
        inner.scale.set(0.075, 0.075, 0.05);
        inner.position.set(side * 0.22, 0.07, 0.055);
        this.hatGroup.add(inner);
      }
    } else if (hat === 'bow') {
      const ribbon = clayMat(0xff4d6d, { roughness: 0.35 });
      const center = clayMat(0xffccd5, { roughness: 0.35 });
      for (const side of [-1, 1]) {
        const loop = new THREE.Mesh(G_SPHERE, ribbon);
        loop.scale.set(0.16, 0.1, 0.08);
        loop.position.set(side * 0.13, 0.06, 0.08);
        loop.rotation.z = side * 0.22;
        loop.castShadow = true;
        this.hatGroup.add(loop);
      }
      const knot = new THREE.Mesh(G_SPHERE, center);
      knot.scale.setScalar(0.075);
      knot.position.set(0, 0.06, 0.1);
      this.hatGroup.add(knot);
    }
  }

  private syncAppearance(appearance: ChefAppearance, nickname: string): void {
    const key = `${appearance.color}:${appearance.hat}`;
    if (key !== this.currentAppearanceKey) {
      this.currentAppearanceKey = key;
      this.apronMesh.material = clayMat(appearance.color, { roughness: 0.58 });
      this.neckMesh.material = clayMat(appearance.color, { roughness: 0.5 });
      (this.ringMesh.material as THREE.MeshBasicMaterial).color.set(appearance.color);
      this.rebuildHat(appearance.hat);
    }
    if (nickname !== this.currentName) {
      this.currentName = nickname;
      const mat = this.nameSprite.material as THREE.SpriteMaterial;
      mat.map?.dispose();
      mat.map = makeNicknameTexture(nickname, appearance.color);
      mat.needsUpdate = true;
    }
  }

  private syncHolding(chef: ChefState): void {
    const sig = chef.holding ? getItemSignature(chef.holding) : '';
    if (sig === this.currentHoldSig) return;
    this.currentHoldSig = sig;
    this.popImpulse = 1.0;

    while (this.holdAnchor.children.length > 0) {
      this.holdAnchor.remove(this.holdAnchor.children[0]);
    }
    if (chef.holding) {
      const model = buildItem3D(chef.holding);
      model.scale.setScalar(0.95);
      this.holdAnchor.add(model);
    }
  }

  private syncEmote(chef: ChefState): void {
    const id = chef.emote?.emoteId ?? null;
    if (id === this.currentEmoteId) return;
    this.currentEmoteId = id;
    if (!id) {
      this.emoteSprite.visible = false;
      return;
    }
    const def = EMOTE_DEFS[id];
    const mat = this.emoteSprite.material as THREE.SpriteMaterial;
    mat.map?.dispose();
    mat.map = createTextBadgeTexture(def.text, '#ffffff', '#ff6b6b', '#3b2f2f');
    mat.needsUpdate = true;
    this.emoteSprite.visible = true;
  }

  update(chef: ChefState, isControlled: boolean, soloMode: boolean, dt: number, nowSec: number): void {
    this.syncAppearance(chef.appearance, chef.nickname);
    this.syncHolding(chef);
    this.syncEmote(chef);

    // Position in 3D world: tile (x, y) -> Three.js (x, 0, y)
    this.root.position.set(chef.x, 0, chef.y);

    // Smooth angular facing interpolation
    const targetAngle = Math.atan2(chef.facingX, chef.facingY);
    let diff = targetAngle - this.currentAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.currentAngle += diff * Math.min(1, dt * 16);
    this.bodyPivot.rotation.y = this.currentAngle;

    // Highlight ring pulse
    this.ringMesh.visible = true;
    const ringScale = isControlled
      ? 1.05 + Math.sin(nowSec * 6) * 0.06
      : 0.92;
    this.ringMesh.scale.setScalar(ringScale);
    (this.ringMesh.material as THREE.MeshBasicMaterial).opacity = isControlled
      ? soloMode
        ? 0.98
        : 0.9
      : 0.45;

    // Decay pickup squash/stretch impulse
    this.popImpulse = Math.max(0, this.popImpulse - dt * 6);
    const popStretch = Math.sin(this.popImpulse * Math.PI) * 0.16;

    const speed = Math.hypot(chef.vx, chef.vy);
    const isMoving = speed > 0.25;
    const isDashing = chef.dashTimer > 0;
    const holdingHeavy = chef.holding?.kind === 'cookware';

    // Reset arm/knife defaults
    this.knifeGroup.visible = false;
    this.torsoGroup.rotation.set(0, 0, 0);
    this.headGroup.rotation.set(0, 0, 0);

    if (chef.busyAction === 'chop') {
      // High-energy Overcooked rapid knife chopping!
      this.knifeGroup.visible = true;
      const chopWave = Math.sin(nowSec * 28);
      this.rightArm.rotation.set(-1.15 + chopWave * 0.72, 0, -0.15);
      this.leftArm.rotation.set(-0.95, 0.2, 0.15);
      this.torsoGroup.rotation.x = 0.22 + chopWave * 0.06;
      this.headGroup.rotation.x = 0.22;
      this.bodyPivot.position.y = Math.abs(chopWave) * 0.04;
      this.bodyPivot.scale.set(1 + Math.abs(chopWave) * 0.05, 1 - Math.abs(chopWave) * 0.06, 1 + Math.abs(chopWave) * 0.05);
    } else if (chef.busyAction === 'wash') {
      // Brisk two-handed plate scrubbing
      const scrub = Math.sin(nowSec * 20);
      this.leftArm.rotation.set(-1.05 + scrub * 0.35, 0.25, 0.1);
      this.rightArm.rotation.set(-1.05 - scrub * 0.35, -0.25, -0.1);
      this.torsoGroup.rotation.x = 0.2;
      this.torsoGroup.rotation.z = scrub * 0.08;
      this.bodyPivot.position.y = 0.02;
      this.bodyPivot.scale.set(1, 1, 1);
    } else if (chef.busyAction === 'extinguish') {
      // Recoil jitter while spraying extinguisher foam!
      const jitter = Math.sin(nowSec * 45) * 0.06;
      this.leftArm.rotation.set(-1.15 + jitter, 0.25, 0);
      this.rightArm.rotation.set(-1.15 - jitter, -0.25, 0);
      this.torsoGroup.rotation.x = -0.12 + jitter;
      this.bodyPivot.position.y = 0;
      this.bodyPivot.scale.set(1.04, 0.96, 1.04);
    } else if (isDashing) {
      // Dramatic forward lean + stretch
      this.walkPhase += dt * 32;
      this.torsoGroup.rotation.x = 0.42;
      this.leftArm.rotation.set(chef.holding ? -1.1 : 0.65, 0, 0.25);
      this.rightArm.rotation.set(chef.holding ? -1.1 : 0.65, 0, -0.25);
      this.leftFoot.position.z = Math.sin(this.walkPhase) * 0.2;
      this.rightFoot.position.z = -Math.sin(this.walkPhase) * 0.2;
      this.bodyPivot.position.y = 0.08;
      this.bodyPivot.scale.set(0.88, 1.12, 1.16);
    } else if (isMoving) {
      // Frantic cute Overcooked waddle run!
      this.walkPhase += dt * Math.min(24, speed * 5.2);
      const stride = Math.sin(this.walkPhase);
      const bounce = Math.abs(Math.cos(this.walkPhase));

      this.leftFoot.position.z = stride * 0.16;
      this.rightFoot.position.z = -stride * 0.16;
      this.leftFoot.position.y = 0.07 + Math.max(0, stride) * 0.07;
      this.rightFoot.position.y = 0.07 + Math.max(0, -stride) * 0.07;

      this.bodyPivot.position.y = bounce * 0.09;
      this.torsoGroup.rotation.z = stride * (holdingHeavy ? 0.14 : 0.09);
      this.torsoGroup.rotation.x = holdingHeavy ? -0.08 : 0.14;

      if (chef.holding) {
        this.leftArm.rotation.set(-1.15, 0.22, 0);
        this.rightArm.rotation.set(-1.15, -0.22, 0);
      } else {
        this.leftArm.rotation.set(-stride * 0.85, 0, 0.12);
        this.rightArm.rotation.set(stride * 0.85, 0, -0.12);
      }

      const sx = 1 - bounce * 0.05 - popStretch * 0.5;
      const sy = 1 + bounce * 0.07 + popStretch;
      this.bodyPivot.scale.set(sx, sy, sx);
    } else {
      // Cute idle breathing bob + slight head curiosity
      const breath = Math.sin(nowSec * 3.4 + chef.seat * 1.7);
      this.leftFoot.position.set(-0.14, 0.07, 0);
      this.rightFoot.position.set(0.14, 0.07, 0);
      this.bodyPivot.position.y = 0;
      this.headGroup.rotation.z = Math.sin(nowSec * 1.6 + chef.seat) * 0.06;
      if (chef.holding) {
        this.leftArm.rotation.set(-1.1, 0.22, 0);
        this.rightArm.rotation.set(-1.1, -0.22, 0);
      } else {
        this.leftArm.rotation.set(0.05, 0, 0.12 + breath * 0.04);
        this.rightArm.rotation.set(0.05, 0, -0.12 - breath * 0.04);
      }
      const sy = 1 + breath * 0.025 + popStretch;
      const sx = 1 - breath * 0.015 - popStretch * 0.5;
      this.bodyPivot.scale.set(sx, sy, sx);
    }

    // Pop animation for emote speech bubble
    if (this.emoteSprite.visible && chef.emote) {
      const age = 2.5 - chef.emote.ttl;
      const pop = age < 0.18 ? 0.5 + (age / 0.18) * 0.6 : 1.0 + Math.sin(nowSec * 7) * 0.04;
      this.emoteSprite.scale.set(1.65 * pop, 0.62 * pop, 1);
    }
  }
}
