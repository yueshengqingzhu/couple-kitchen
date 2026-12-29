import * as THREE from 'three';
import {
  EMOTE_DEFS,
  type ChefAppearance,
  type ChefState,
  type EmoteId,
  type HatStyle,
} from '@couple-kitchen/shared';
import { clayMat, createTextBadgeTexture, glossyMat, metalMat } from './materials.js';
import { buildItem3D, getItemSignature } from './foodModels.js';
import { kenneyAssets, type KenneyAssetName } from './kenneyAssets.js';

const G_SPHERE = new THREE.SphereGeometry(1, 20, 16);
const G_CAPSULE = new THREE.CapsuleGeometry(0.5, 0.8, 8, 14);
const G_CYL = new THREE.CylinderGeometry(1, 1, 1, 18);
const G_BOX = new THREE.BoxGeometry(1, 1, 1);
const G_CONE = new THREE.ConeGeometry(1, 1, 16);
const G_TORUS = new THREE.TorusGeometry(1, 0.25, 10, 20);
const G_RING = new THREE.RingGeometry(0.46, 0.59, 32);
const G_DISC = new THREE.CircleGeometry(0.44, 24);

function makeNicknameTexture(name: string, ringColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 280;
  canvas.height = 68;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 280, 68);

  ctx.font = '900 28px "PingFang SC", "Microsoft YaHei", sans-serif';
  const tw = Math.min(244, ctx.measureText(name).width + 40);
  ctx.beginPath();
  ctx.roundRect((280 - tw) / 2, 10, tw, 46, 23);
  ctx.fillStyle = 'rgba(38, 24, 18, 0.84)';
  ctx.fill();
  ctx.strokeStyle = ringColor;
  ctx.lineWidth = 4.5;
  ctx.stroke();

  ctx.fillStyle = '#fffdf8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, 140, 34);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ChefRig3D {
  readonly root = new THREE.Group();
  private bodyPivot = new THREE.Group();
  private torsoGroup = new THREE.Group();
  private headGroup = new THREE.Group();
  private headMesh!: THREE.Mesh;
  private humanHairGroup = new THREE.Group();
  private animalFaceGroup = new THREE.Group();
  private tailPivot = new THREE.Group();
  private dashAuraRing!: THREE.Mesh;
  private hatGroup = new THREE.Group();
  private leftArm = new THREE.Group();
  private rightArm = new THREE.Group();
  private leftFoot = new THREE.Mesh(G_CAPSULE, clayMat(0x3a2620, { roughness: 0.52 }));
  private rightFoot = new THREE.Mesh(G_CAPSULE, clayMat(0x3a2620, { roughness: 0.52 }));
  private leftEye = new THREE.Group();
  private rightEye = new THREE.Group();
  private leftBrow!: THREE.Mesh;
  private rightBrow!: THREE.Mesh;
  private smileMesh: THREE.Mesh;
  private panicMouthMesh: THREE.Mesh;
  private knifeGroup = new THREE.Group();
  private chopSlashMesh: THREE.Mesh;
  private dizzyGroup = new THREE.Group();
  private sweatDrop: THREE.Mesh;
  private holdAnchor = new THREE.Group();
  private ringMesh: THREE.Mesh;
  private apronFront: THREE.Mesh;
  private apronPocket: THREE.Mesh;
  private neckScarf: THREE.Mesh;
  private nameSprite: THREE.Sprite;
  private emoteSprite: THREE.Sprite;
  private soloArrowMesh: THREE.Mesh;

  private currentAppearanceKey = '';
  private builtWithKenney = false;
  private glbAvatarGroup = new THREE.Group();
  private glbMixer: THREE.AnimationMixer | null = null;
  private glbActions = new Map<string, THREE.AnimationAction>();
  private glbCurrentAnim = '';
  private currentName = '';
  private currentHoldSig = '';
  private currentEmoteId: EmoteId | null = null;
  private currentAngle = 0;
  private popImpulse = 0;
  private dizzyTimer = 0;
  private celebrateTimer = 0;
  private teleportTimer = 0;
  private throwTimer = 0;
  private walkPhase = 0;
  private blinkTimer = 2.5;

  constructor(initialColor = '#ff7b7b') {
    // Chunky Overcooked 2 vinyl-toy scale so chefs stand out vividly!
    this.bodyPivot.scale.setScalar(1.18);
    this.bodyPivot.add(this.glbAvatarGroup);
    this.root.add(this.bodyPivot);

    // Soft grounded contact shadow disc so the figurine never looks floaty
    const shadowDisc = new THREE.Mesh(
      G_DISC,
      new THREE.MeshBasicMaterial({ color: 0x24140c, transparent: true, opacity: 0.28 })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.015;
    this.root.add(shadowDisc);

    // Crisp color-coded Overcooked player ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: initialColor,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    });
    this.ringMesh = new THREE.Mesh(G_RING, ringMat);
    this.ringMesh.rotation.x = -Math.PI / 2;
    this.ringMesh.position.y = 0.025;
    this.root.add(this.ringMesh);

    // Expressive cartoon dash speed-burst ring!
    this.dashAuraRing = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.56, 24),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      })
    );
    this.dashAuraRing.position.set(0, 0.42, -0.42);
    this.dashAuraRing.visible = false;
    this.bodyPivot.add(this.dashAuraRing);

    // Animated wagging animal tail mount behind torso
    this.tailPivot.position.set(0, -0.14, -0.26);
    this.torsoGroup.add(this.tailPivot);

    // Sculpted rounded shoes
    this.leftFoot.rotation.x = Math.PI / 2;
    this.leftFoot.scale.set(0.18, 0.14, 0.16);
    this.leftFoot.position.set(-0.14, 0.08, 0.03);
    this.leftFoot.castShadow = true;

    this.rightFoot.rotation.x = Math.PI / 2;
    this.rightFoot.scale.set(0.18, 0.14, 0.16);
    this.rightFoot.position.set(0.14, 0.08, 0.03);
    this.rightFoot.castShadow = true;
    this.bodyPivot.add(this.leftFoot, this.rightFoot);

    // Plump sculpted vinyl-toy torso
    this.torsoGroup.position.y = 0.39;
    this.bodyPivot.add(this.torsoGroup);

    const tunic = new THREE.Mesh(G_CAPSULE, clayMat(0xfffcf6, { roughness: 0.5 }));
    tunic.scale.set(0.56, 0.34, 0.52);
    tunic.castShadow = true;
    tunic.receiveShadow = true;
    this.torsoGroup.add(tunic);

    // Colorful apron bib + pocket + brass double-breasted chef buttons
    this.apronFront = new THREE.Mesh(G_CYL, clayMat(initialColor, { roughness: 0.52 }));
    this.apronFront.scale.set(0.295, 0.34, 0.28);
    this.apronFront.position.set(0, -0.05, 0.03);
    this.apronFront.castShadow = true;
    this.torsoGroup.add(this.apronFront);

    this.apronPocket = new THREE.Mesh(G_BOX, clayMat(0xffffff, { roughness: 0.55 }));
    this.apronPocket.scale.set(0.18, 0.11, 0.06);
    this.apronPocket.position.set(0, -0.1, 0.28);
    this.torsoGroup.add(this.apronPocket);

    const btnMat = metalMat(0xffd166, 0.28, 0.7);
    for (const [bx, by] of [[-0.07, 0.12], [0.07, 0.12], [-0.07, 0.03], [0.07, 0.03]]) {
      const btn = new THREE.Mesh(G_SPHERE, btnMat);
      btn.scale.setScalar(0.028);
      btn.position.set(bx, by, 0.265);
      this.torsoGroup.add(btn);
    }

    // Neckerchief collar + cute little front knot & tie tails
    this.neckScarf = new THREE.Mesh(G_TORUS, clayMat(initialColor, { roughness: 0.48 }));
    this.neckScarf.rotation.x = Math.PI / 2;
    this.neckScarf.scale.set(0.21, 0.21, 0.24);
    this.neckScarf.position.set(0, 0.23, 0);
    this.torsoGroup.add(this.neckScarf);

    const knot = new THREE.Mesh(G_SPHERE, clayMat(0xfffdf8, { roughness: 0.5 }));
    knot.scale.setScalar(0.055);
    knot.position.set(0, 0.21, 0.22);
    this.torsoGroup.add(knot);

    // Sculpted rounded arms + chubby hands
    const handMat = clayMat(0xffdec2, { roughness: 0.48 });
    const sleeveMat = clayMat(0xfffcf6, { roughness: 0.52 });

    const buildArm = (armGroup: THREE.Group, side: -1 | 1) => {
      armGroup.position.set(side * 0.31, 0.13, 0.02);
      const sleeve = new THREE.Mesh(G_CAPSULE, sleeveMat);
      sleeve.scale.set(0.17, 0.16, 0.17);
      sleeve.position.set(0, -0.09, 0.06);
      sleeve.rotation.x = 0.65;
      sleeve.castShadow = true;

      const hand = new THREE.Mesh(G_SPHERE, handMat);
      hand.scale.setScalar(0.098);
      hand.position.set(0, -0.17, 0.16);
      hand.castShadow = true;

      armGroup.add(sleeve, hand);
      this.torsoGroup.add(armGroup);
    };
    buildArm(this.leftArm, -1);
    buildArm(this.rightArm, 1);

    // Forged steel chef knife on right hand (appears while chopping!)
    const kHandle = new THREE.Mesh(G_CAPSULE, clayMat(0x3b2316, { roughness: 0.6 }));
    kHandle.rotation.x = Math.PI / 2;
    kHandle.scale.set(0.065, 0.11, 0.065);
    kHandle.position.set(0, -0.17, 0.22);
    const kBolster = new THREE.Mesh(G_BOX, metalMat(0xcbd5e1, 0.2, 0.85));
    kBolster.scale.set(0.05, 0.08, 0.04);
    kBolster.position.set(0, -0.18, 0.3);
    const kBlade = new THREE.Mesh(G_BOX, metalMat(0xf1f5f9, 0.14, 0.92));
    kBlade.scale.set(0.022, 0.15, 0.38);
    kBlade.position.set(0, -0.2, 0.49);
    kBlade.castShadow = true;
    this.knifeGroup.add(kHandle, kBolster, kBlade);
    this.knifeGroup.visible = false;
    this.rightArm.add(this.knifeGroup);

    // Cartoon white slash blur arc while chopping!
    this.chopSlashMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.34, 14, 1, -0.8, 1.8),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      })
    );
    this.chopSlashMesh.rotation.y = Math.PI / 2;
    this.chopSlashMesh.position.set(0.28, 0.14, 0.52);
    this.chopSlashMesh.visible = false;
    this.torsoGroup.add(this.chopSlashMesh);

    // Orbiting dizzy stars when bumped by partner!
    this.dizzyGroup.position.set(0, 1.24, 0);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const star = new THREE.Mesh(
        G_SPHERE,
        clayMat(0xffd166, { emissive: 0xffb703, emissiveIntensity: 1.0, roughness: 0.2 })
      );
      star.scale.setScalar(0.065);
      star.position.set(Math.cos(a) * 0.32, 0, Math.sin(a) * 0.32);
      this.dizzyGroup.add(star);
    }
    this.dizzyGroup.visible = false;
    this.torsoGroup.add(this.dizzyGroup);

    // Cartoon blue panic sweat drop on temple when kitchen catches fire!
    this.sweatDrop = new THREE.Mesh(G_CONE, glossyMat(0x4cc9f0, 0.12));
    this.sweatDrop.scale.set(0.048, 0.12, 0.048);
    this.sweatDrop.position.set(0.32, 0.16, 0.16);
    this.sweatDrop.rotation.z = -0.3;
    this.sweatDrop.visible = false;
    this.headGroup.add(this.sweatDrop);

    // Sculpted Chibi Head (larger readable Overcooked proportions!)
    this.headGroup.position.set(0, 0.52, 0);
    this.torsoGroup.add(this.headGroup);

    const skinMat = clayMat(0xffe1c6, { roughness: 0.48 });
    this.headMesh = new THREE.Mesh(G_SPHERE, skinMat);
    this.headMesh.scale.set(0.37, 0.34, 0.35);
    this.headMesh.castShadow = true;
    this.headMesh.receiveShadow = true;
    this.headGroup.add(this.headMesh);

    // Subtle warm cartoon ink silhouette rim around head for crisp Overcooked 2 pop!
    const inkOutline = new THREE.Mesh(
      G_SPHERE,
      new THREE.MeshBasicMaterial({ color: 0x3b2318, side: THREE.BackSide })
    );
    inkOutline.scale.set(0.392, 0.362, 0.372);
    this.headGroup.add(inkOutline);

    // Human ears & hair tufts (hidden when playing an Animal Chef!)
    const hairMat = clayMat(0x4a2f24, { roughness: 0.72 });
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(G_SPHERE, skinMat);
      ear.scale.set(0.075, 0.085, 0.06);
      ear.position.set(side * 0.35, -0.02, -0.02);
      this.humanHairGroup.add(ear);
    }
    const hairBack = new THREE.Mesh(G_SPHERE, hairMat);
    hairBack.scale.set(0.36, 0.28, 0.28);
    hairBack.position.set(0, 0.07, -0.11);
    this.humanHairGroup.add(hairBack);

    const bang = new THREE.Mesh(G_SPHERE, hairMat);
    bang.scale.set(0.24, 0.1, 0.14);
    bang.position.set(-0.07, 0.22, 0.22);
    bang.rotation.z = 0.25;
    this.humanHairGroup.add(bang);
    this.headGroup.add(this.humanHairGroup);

    // Sculpted animal facial features (snout, whiskers, panda eye patches, beak, etc.)
    this.headGroup.add(this.animalFaceGroup);

    // Little button nose
    const nose = new THREE.Mesh(G_SPHERE, clayMat(0xf4b698, { roughness: 0.45 }));
    nose.scale.set(0.048, 0.036, 0.042);
    nose.position.set(0, -0.02, 0.345);
    this.headGroup.add(nose);

    // Glossy expressive cartoon eyes + eyebrows + rosy blush
    const eyeMat = glossyMat(0x1f1512, 0.08);
    const glintMat = clayMat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.5 });
    const browMat = clayMat(0x4a2f24, { roughness: 0.65 });
    const cheekMat = clayMat(0xff7597, { roughness: 0.6 });

    const setupEye = (group: THREE.Group, side: -1 | 1) => {
      group.position.set(side * 0.13, 0.04, 0.315);
      const pupil = new THREE.Mesh(G_SPHERE, eyeMat);
      pupil.scale.set(0.056, 0.072, 0.042);
      const glintBig = new THREE.Mesh(G_SPHERE, glintMat);
      glintBig.scale.setScalar(0.022);
      glintBig.position.set(0.016, 0.026, 0.032);
      const glintSm = new THREE.Mesh(G_SPHERE, glintMat);
      glintSm.scale.setScalar(0.011);
      glintSm.position.set(-0.015, -0.018, 0.033);
      group.add(pupil, glintBig, glintSm);
      this.headGroup.add(group);

      const brow = new THREE.Mesh(G_CAPSULE, browMat);
      brow.rotation.z = Math.PI / 2 - side * 0.14;
      brow.scale.set(0.028, 0.07, 0.025);
      brow.position.set(side * 0.13, 0.135, 0.31);
      this.headGroup.add(brow);
      if (side === -1) this.leftBrow = brow;
      else this.rightBrow = brow;

      const cheek = new THREE.Mesh(G_SPHERE, cheekMat);
      cheek.scale.set(0.072, 0.042, 0.025);
      cheek.position.set(side * 0.215, -0.048, 0.275);
      this.headGroup.add(cheek);
    };
    setupEye(this.leftEye, -1);
    setupEye(this.rightEye, 1);

    // Cute smile + panicked 'O' mouth (swaps when fire/panic!)
    this.smileMesh = new THREE.Mesh(G_TORUS, clayMat(0xd64550, { roughness: 0.4 }));
    this.smileMesh.scale.set(0.065, 0.05, 0.04);
    this.smileMesh.position.set(0, -0.095, 0.315);
    this.smileMesh.rotation.z = Math.PI;
    this.headGroup.add(this.smileMesh);

    this.panicMouthMesh = new THREE.Mesh(G_SPHERE, clayMat(0x8c1d2c, { roughness: 0.5 }));
    this.panicMouthMesh.scale.set(0.055, 0.068, 0.03);
    this.panicMouthMesh.position.set(0, -0.1, 0.325);
    this.panicMouthMesh.visible = false;
    this.headGroup.add(this.panicMouthMesh);

    // Hat mount
    this.hatGroup.position.set(0, 0.3, 0);
    this.headGroup.add(this.hatGroup);

    // Hold item anchor
    this.holdAnchor.position.set(0, 0.04, 0.54);
    this.torsoGroup.add(this.holdAnchor);

    // Floating nickname plate (cleanly above puffy chef hat even at 40° pitch)
    const nameMat = new THREE.SpriteMaterial({ transparent: true, depthTest: false });
    this.nameSprite = new THREE.Sprite(nameMat);
    this.nameSprite.scale.set(1.25, 0.31, 1);
    this.nameSprite.position.set(0, 2.04, 0);
    this.nameSprite.renderOrder = 20;
    this.root.add(this.nameSprite);

    // Floating comic emote bubble sprite (clean clearance above nameplate)
    const emoteMat = new THREE.SpriteMaterial({ transparent: true, depthTest: false });
    this.emoteSprite = new THREE.Sprite(emoteMat);
    this.emoteSprite.scale.set(1.75, 0.65, 1);
    this.emoteSprite.position.set(0, 2.66, 0);
    this.emoteSprite.visible = false;
    this.emoteSprite.renderOrder = 30;
    this.root.add(this.emoteSprite);

    // Bobbing golden pointer cone above currently controlled chef in Solo Practice mode!
    this.soloArrowMesh = new THREE.Mesh(
      G_CONE,
      clayMat(0xffd166, { emissive: 0xffb703, emissiveIntensity: 0.9, roughness: 0.25 })
    );
    this.soloArrowMesh.rotation.x = Math.PI;
    this.soloArrowMesh.scale.set(0.16, 0.26, 0.16);
    this.soloArrowMesh.position.set(0, 2.45, 0);
    this.soloArrowMesh.visible = false;
    this.root.add(this.soloArrowMesh);
  }

  private addMiniChefToque(parent: THREE.Object3D, yBase: number, scale = 0.62, tiltZ = 0.12): void {
    const g = new THREE.Group();
    g.position.set(0, yBase, 0.02);
    g.rotation.z = tiltZ;
    g.scale.setScalar(scale);
    const white = clayMat(0xffffff, { roughness: 0.42 });
    const band = new THREE.Mesh(G_CYL, clayMat(0xf5f5f5, { roughness: 0.48 }));
    band.scale.set(0.26, 0.14, 0.26);
    band.position.y = 0.04;
    band.castShadow = true;
    g.add(band);
    for (const [px, py, pz, s] of [
      [0, 0.23, 0, 0.21],
      [-0.14, 0.17, 0.04, 0.15],
      [0.14, 0.17, 0.04, 0.15],
      [0, 0.18, -0.12, 0.15],
    ]) {
      const puff = new THREE.Mesh(G_SPHERE, white);
      puff.position.set(px, py, pz);
      puff.scale.setScalar(s);
      puff.castShadow = true;
      g.add(puff);
    }
    parent.add(g);
  }

  private rebuildHat(hat: HatStyle): void {
    while (this.hatGroup.children.length > 0) this.hatGroup.remove(this.hatGroup.children[0]);
    while (this.animalFaceGroup.children.length > 0) this.animalFaceGroup.remove(this.animalFaceGroup.children[0]);
    while (this.tailPivot.children.length > 0) this.tailPivot.remove(this.tailPivot.children[0]);

    const isAnimal = hat === 'cat_ears' || hat === 'bear_ears' || hat === 'shiba' || hat === 'penguin';
    this.humanHairGroup.visible = !isAnimal;

    if (hat === 'chef_hat') {
      this.headMesh.material = clayMat(0xffe1c6, { roughness: 0.48 });
      const white = clayMat(0xffffff, { roughness: 0.42 });
      const band = new THREE.Mesh(G_CYL, clayMat(0xf5f5f5, { roughness: 0.48 }));
      band.scale.set(0.28, 0.16, 0.28);
      band.position.y = 0.04;
      band.castShadow = true;
      this.hatGroup.add(band);

      const ribbon = new THREE.Mesh(G_TORUS, clayMat(0xff6b6b, { roughness: 0.45 }));
      ribbon.rotation.x = Math.PI / 2;
      ribbon.scale.set(0.27, 0.27, 0.12);
      ribbon.position.y = -0.02;
      this.hatGroup.add(ribbon);

      for (const [px, py, pz, s] of [
        [0, 0.26, 0, 0.23],
        [-0.17, 0.19, 0.05, 0.17],
        [0.17, 0.19, 0.05, 0.17],
        [-0.11, 0.2, -0.14, 0.16],
        [0.11, 0.2, -0.14, 0.16],
        [0, 0.2, 0.15, 0.16],
      ]) {
        const puff = new THREE.Mesh(G_SPHERE, white);
        puff.position.set(px, py, pz);
        puff.scale.setScalar(s);
        puff.castShadow = true;
        this.hatGroup.add(puff);
      }
    } else if (hat === 'cat_ears') {
      // Sculpted Overcooked 2 Ginger Tabby Cat Chef!
      const ginger = clayMat(0xf4a261, { roughness: 0.56 });
      const stripe = clayMat(0xd66838, { roughness: 0.58 });
      const cream = clayMat(0xfff5e4, { roughness: 0.52 });
      const pink = clayMat(0xff8fab, { roughness: 0.45 });
      this.headMesh.material = ginger;

      const muzzle = new THREE.Mesh(G_SPHERE, cream);
      muzzle.scale.set(0.18, 0.11, 0.14);
      muzzle.position.set(0, -0.06, 0.31);
      const catNose = new THREE.Mesh(G_SPHERE, pink);
      catNose.scale.set(0.055, 0.04, 0.04);
      catNose.position.set(0, -0.015, 0.42);
      this.animalFaceGroup.add(muzzle, catNose);

      // Forehead tabby stripes + cute side whiskers
      for (const sx of [-0.07, 0, 0.07]) {
        const st = new THREE.Mesh(G_BOX, stripe);
        st.scale.set(0.032, 0.1, 0.04);
        st.position.set(sx, 0.21, 0.27);
        this.animalFaceGroup.add(st);
      }
      const wMat = clayMat(0x3a2620, { roughness: 0.5 });
      for (const side of [-1, 1]) {
        for (const wy of [-0.04, -0.09]) {
          const w = new THREE.Mesh(G_BOX, wMat);
          w.scale.set(0.14, 0.014, 0.014);
          w.position.set(side * 0.26, wy, 0.28);
          w.rotation.z = side * (wy === -0.04 ? 0.12 : -0.1);
          this.animalFaceGroup.add(w);
        }
        const ear = new THREE.Mesh(G_CONE, ginger);
        ear.scale.set(0.14, 0.28, 0.13);
        ear.position.set(side * 0.24, 0.07, 0.02);
        ear.rotation.z = -side * 0.34;
        ear.castShadow = true;
        const inner = new THREE.Mesh(G_CONE, pink);
        inner.scale.set(0.075, 0.17, 0.06);
        inner.position.set(side * 0.24, 0.06, 0.08);
        inner.rotation.z = -side * 0.34;
        this.hatGroup.add(ear, inner);
      }
      this.addMiniChefToque(this.hatGroup, 0.03, 0.62, 0.12);

      const tail = new THREE.Mesh(G_CAPSULE, ginger);
      tail.scale.set(0.085, 0.28, 0.085);
      tail.position.set(0, 0.08, -0.12);
      tail.rotation.x = -0.75;
      tail.castShadow = true;
      this.tailPivot.add(tail);
    } else if (hat === 'bear_ears') {
      // Sculpted Overcooked 2 Panda Chef!
      const whiteFur = clayMat(0xfffdf9, { roughness: 0.56 });
      const blackFur = clayMat(0x262329, { roughness: 0.55 });
      this.headMesh.material = whiteFur;

      for (const side of [-1, 1]) {
        const patch = new THREE.Mesh(G_SPHERE, blackFur);
        patch.scale.set(0.115, 0.135, 0.045);
        patch.position.set(side * 0.14, 0.045, 0.295);
        patch.rotation.z = side * 0.2;
        this.animalFaceGroup.add(patch);

        const ear = new THREE.Mesh(G_SPHERE, blackFur);
        ear.scale.set(0.155, 0.155, 0.105);
        ear.position.set(side * 0.27, 0.07, 0);
        ear.castShadow = true;
        this.hatGroup.add(ear);
      }
      const snout = new THREE.Mesh(G_SPHERE, whiteFur);
      snout.scale.set(0.16, 0.11, 0.13);
      snout.position.set(0, -0.055, 0.31);
      const pNose = new THREE.Mesh(G_SPHERE, blackFur);
      pNose.scale.set(0.065, 0.045, 0.045);
      pNose.position.set(0, -0.015, 0.415);
      this.animalFaceGroup.add(snout, pNose);
      this.addMiniChefToque(this.hatGroup, 0.04, 0.62, -0.1);

      const tail = new THREE.Mesh(G_SPHERE, blackFur);
      tail.scale.setScalar(0.11);
      tail.position.set(0, 0.02, -0.05);
      this.tailPivot.add(tail);
    } else if (hat === 'shiba') {
      // Sculpted Overcooked 2 Shiba Inu Chef!
      const shibaGold = clayMat(0xe89c48, { roughness: 0.56 });
      const cream = clayMat(0xfff6e5, { roughness: 0.52 });
      const darkNose = clayMat(0x2d2420, { roughness: 0.35 });
      this.headMesh.material = shibaGold;

      const cheekMask = new THREE.Mesh(G_SPHERE, cream);
      cheekMask.scale.set(0.32, 0.2, 0.22);
      cheekMask.position.set(0, -0.09, 0.21);
      const snout = new THREE.Mesh(G_SPHERE, cream);
      snout.scale.set(0.16, 0.11, 0.16);
      snout.position.set(0, -0.05, 0.33);
      const nose = new THREE.Mesh(G_SPHERE, darkNose);
      nose.scale.set(0.055, 0.04, 0.045);
      nose.position.set(0, -0.01, 0.45);
      this.animalFaceGroup.add(cheekMask, snout, nose);

      // Cute white Shiba eyebrow dots + perky triangular ears
      for (const side of [-1, 1]) {
        const dot = new THREE.Mesh(G_SPHERE, cream);
        dot.scale.set(0.048, 0.032, 0.025);
        dot.position.set(side * 0.12, 0.145, 0.32);
        this.animalFaceGroup.add(dot);

        const ear = new THREE.Mesh(G_CONE, shibaGold);
        ear.scale.set(0.135, 0.26, 0.12);
        ear.position.set(side * 0.23, 0.08, 0.02);
        ear.rotation.z = -side * 0.26;
        ear.castShadow = true;
        const inner = new THREE.Mesh(G_CONE, cream);
        inner.scale.set(0.075, 0.16, 0.06);
        inner.position.set(side * 0.23, 0.07, 0.075);
        inner.rotation.z = -side * 0.26;
        this.hatGroup.add(ear, inner);
      }
      this.addMiniChefToque(this.hatGroup, 0.03, 0.62, 0.1);

      // Curled Shiba donut tail!
      const tail = new THREE.Mesh(G_TORUS, shibaGold);
      tail.scale.set(0.12, 0.12, 0.22);
      tail.position.set(0, 0.09, -0.08);
      tail.rotation.y = Math.PI / 2;
      tail.castShadow = true;
      this.tailPivot.add(tail);
    } else if (hat === 'penguin') {
      // Sculpted Overcooked 2 Penguin Chef!
      const navy = clayMat(0x28385e, { roughness: 0.45 });
      const white = clayMat(0xfffdf9, { roughness: 0.48 });
      const orange = glossyMat(0xff9f1c, 0.25);
      this.headMesh.material = navy;

      for (const side of [-1, 1]) {
        const faceOval = new THREE.Mesh(G_SPHERE, white);
        faceOval.scale.set(0.18, 0.22, 0.14);
        faceOval.position.set(side * 0.1, -0.02, 0.25);
        this.animalFaceGroup.add(faceOval);
      }
      const beak = new THREE.Mesh(G_CONE, orange);
      beak.rotation.x = Math.PI / 2;
      beak.scale.set(0.095, 0.18, 0.07);
      beak.position.set(0, -0.04, 0.4);
      beak.castShadow = true;
      this.animalFaceGroup.add(beak);
      this.addMiniChefToque(this.hatGroup, 0.04, 0.66, -0.08);

      const tail = new THREE.Mesh(G_CONE, navy);
      tail.rotation.x = -1.1;
      tail.scale.set(0.09, 0.18, 0.09);
      tail.position.set(0, 0.02, -0.08);
      this.tailPivot.add(tail);
    } else if (hat === 'bow') {
      this.headMesh.material = clayMat(0xffe1c6, { roughness: 0.48 });
      const ribbon = glossyMat(0xff4d6d, 0.25);
      const center = glossyMat(0xffccd5, 0.25);
      for (const side of [-1, 1]) {
        const loop = new THREE.Mesh(G_SPHERE, ribbon);
        loop.scale.set(0.19, 0.125, 0.095);
        loop.position.set(side * 0.16, 0.08, 0.08);
        loop.rotation.z = side * 0.24;
        loop.castShadow = true;
        this.hatGroup.add(loop);
      }
      const knot = new THREE.Mesh(G_SPHERE, center);
      knot.scale.setScalar(0.09);
      knot.position.set(0, 0.08, 0.11);
      this.hatGroup.add(knot);
    }
  }

  private mountGlbAvatar(appearance: ChefAppearance): boolean {
    while (this.glbAvatarGroup.children.length > 0) {
      this.glbAvatarGroup.remove(this.glbAvatarGroup.children[0]);
    }
    this.glbMixer?.stopAllAction();
    this.glbMixer = null;
    this.glbActions.clear();
    this.glbCurrentAnim = '';

    if (!kenneyAssets.ready) return false;

    const hat = appearance.hat;
    const animalMap: Partial<Record<HatStyle, KenneyAssetName>> = {
      cat_ears: 'animal_cat',
      bear_ears: 'animal_panda',
      shiba: 'animal_dog',
      penguin: 'animal_penguin',
    };
    const animalAsset = animalMap[hat];
    if (animalAsset) {
      // Plan B: Mount real sculpted 3D Kenney Animal GLB as the chef's head+character figurine with chef apron & toque!
      const pet = kenneyAssets.cloneNormalized(animalAsset, 0.78);
      if (!pet) return false;
      pet.position.set(0, 0.28, 0);
      this.glbAvatarGroup.add(pet);

      // Tailored chef apron body skirt & mini chef toque atop the sculpted 3D animal!
      const apronSkirt = new THREE.Mesh(
        G_CYL,
        clayMat(appearance.color, { roughness: 0.48 })
      );
      apronSkirt.scale.set(0.28, 0.34, 0.26);
      apronSkirt.position.set(0, 0.24, 0);
      apronSkirt.castShadow = true;
      this.glbAvatarGroup.add(apronSkirt);

      const toqueWrap = new THREE.Group();
      toqueWrap.position.set(0, 0.96, 0.04);
      this.addMiniChefToque(toqueWrap, 0, 0, -0.1);
      this.glbAvatarGroup.add(toqueWrap);
      return true;
    }

    // Plan B: Mount real rigged Kenney Mini-Character GLB with AnimationMixer for Classic Chef & Bow!
    const charAsset: KenneyAssetName = hat === 'bow' ? 'char_female' : 'char_male';
    const rig = kenneyAssets.cloneNormalized(charAsset, 0.96);
    if (!rig) return false;
    this.glbAvatarGroup.add(rig);

    // Add color-coded chef apron front & iconic Overcooked toque / bow on top of the rigged character!
    const apronBib = new THREE.Mesh(
      G_BOX,
      clayMat(appearance.color, { roughness: 0.48 })
    );
    apronBib.scale.set(0.32, 0.38, 0.06);
    apronBib.position.set(0, 0.42, 0.16);
    apronBib.castShadow = true;
    this.glbAvatarGroup.add(apronBib);

    if (hat === 'chef_hat') {
      const toqueWrap = new THREE.Group();
      toqueWrap.position.set(0, 0.88, 0);
      this.addMiniChefToque(toqueWrap, 0, 0, -0.06);
      toqueWrap.scale.setScalar(1.22);
      this.glbAvatarGroup.add(toqueWrap);
    } else {
      const ribbon = glossyMat(0xff4d6d, 0.25);
      for (const side of [-1, 1]) {
        const loop = new THREE.Mesh(G_SPHERE, ribbon);
        loop.scale.set(0.16, 0.1, 0.08);
        loop.position.set(side * 0.13, 0.96, 0.06);
        loop.rotation.z = side * 0.24;
        this.glbAvatarGroup.add(loop);
      }
    }

    const clips = kenneyAssets.getAnimations(charAsset);
    if (clips.length > 0) {
      const mixer = new THREE.AnimationMixer(rig);
      this.glbMixer = mixer;
      for (const clip of clips) {
        this.glbActions.set(clip.name.toLowerCase(), mixer.clipAction(clip));
      }
    }
    return true;
  }

  private playGlbAnim(preferred: string[]): void {
    if (!this.glbMixer || this.glbActions.size === 0) return;
    let targetName = '';
    for (const key of preferred) {
      if (this.glbActions.has(key)) {
        targetName = key;
        break;
      }
    }
    if (!targetName) targetName = this.glbActions.keys().next().value ?? '';
    if (!targetName || targetName === this.glbCurrentAnim) return;
    const prev = this.glbActions.get(this.glbCurrentAnim);
    const next = this.glbActions.get(targetName);
    if (!next) return;
    next.reset().fadeIn(0.12).play();
    if (prev) prev.fadeOut(0.12);
    this.glbCurrentAnim = targetName;
  }

  private syncAppearance(appearance: ChefAppearance, nickname: string): void {
    const key = `${appearance.color}:${appearance.hat}:${kenneyAssets.ready ? 'k1' : 'k0'}`;
    if (key !== this.currentAppearanceKey) {
      this.currentAppearanceKey = key;
      this.builtWithKenney = kenneyAssets.ready;
      this.apronFront.material = clayMat(appearance.color, { roughness: 0.52 });
      this.neckScarf.material = clayMat(appearance.color, { roughness: 0.45 });
      (this.ringMesh.material as THREE.MeshBasicMaterial).color.set(appearance.color);
      this.rebuildHat(appearance.hat);

      const mountedGlb = this.mountGlbAvatar(appearance);
      this.glbAvatarGroup.visible = mountedGlb;
      // Keep procedural torso/feet hidden when sculpted GLB avatar is active (keep holdAnchor/dizzy/knife visible via torsoGroup!)
      for (const child of this.torsoGroup.children) {
        if (child !== this.holdAnchor && child !== this.dizzyGroup && child !== this.chopSlashMesh) {
          child.visible = !mountedGlb;
        }
      }
      this.leftFoot.visible = !mountedGlb;
      this.rightFoot.visible = !mountedGlb;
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
      model.scale.setScalar(1.0);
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
    mat.map = createTextBadgeTexture(def.text, '#fffdf6', '#ff6b6b', '#382218');
    mat.needsUpdate = true;
    this.emoteSprite.visible = true;
  }

  triggerBumpDizzy(): void {
    this.dizzyTimer = 1.2;
    this.popImpulse = 1.0;
  }

  triggerCelebrate(): void {
    this.celebrateTimer = 0.55;
    this.popImpulse = 1.0;
  }

  triggerTeleportPop(): void {
    this.teleportTimer = 0.35;
    this.popImpulse = 1.0;
  }

  triggerThrowFling(): void {
    this.throwTimer = 0.24;
    this.popImpulse = 0.9;
  }

  update(
    chef: ChefState,
    isControlled: boolean,
    soloMode: boolean,
    hasActiveFire: boolean,
    dt: number,
    nowSec: number
  ): void {
    this.syncAppearance(chef.appearance, chef.nickname);
    this.syncHolding(chef);
    this.syncEmote(chef);

    this.root.position.set(chef.x, 0, chef.y);

    // Dizzy stars, celebration hop & fire panic sweat-drop
    let celebrateLift = 0;
    if (this.celebrateTimer > 0) {
      this.celebrateTimer = Math.max(0, this.celebrateTimer - dt);
      celebrateLift = Math.sin((this.celebrateTimer / 0.55) * Math.PI) * 0.32;
    }
    if (this.dizzyTimer > 0) {
      this.dizzyTimer = Math.max(0, this.dizzyTimer - dt);
      this.dizzyGroup.visible = true;
      this.dizzyGroup.rotation.y = nowSec * 9;
    } else {
      this.dizzyGroup.visible = false;
    }
    this.sweatDrop.visible = hasActiveFire;
    if (hasActiveFire) {
      this.sweatDrop.position.y = 0.16 - ((nowSec * 1.4) % 0.14);
    }

    // Expressive eye blinking, dynamic eyebrows & panic mouth!
    this.blinkTimer -= dt;
    if (this.blinkTimer <= -0.11) {
      this.blinkTimer = 2.4 + Math.random() * 2.5;
    }
    const isFocused = chef.busyAction === 'chop' || chef.busyAction === 'wash' || chef.busyAction === 'extinguish';
    const eyeScaleY = this.blinkTimer < 0 ? 0.12 : hasActiveFire ? 1.2 : isFocused ? 0.86 : 1.0;
    this.leftEye.scale.y = eyeScaleY;
    this.rightEye.scale.y = eyeScaleY;
    this.smileMesh.visible = !hasActiveFire && chef.busyAction !== 'extinguish';
    this.panicMouthMesh.visible = hasActiveFire || chef.busyAction === 'extinguish';

    if (this.leftBrow && this.rightBrow) {
      if (hasActiveFire) {
        // High arched panicked brows!
        this.leftBrow.position.y = 0.165;
        this.rightBrow.position.y = 0.165;
        this.leftBrow.rotation.z = Math.PI / 2 - 0.34;
        this.rightBrow.rotation.z = Math.PI / 2 + 0.34;
      } else if (isFocused) {
        // Determined furrowed Overcooked chopping brows!
        this.leftBrow.position.y = 0.122;
        this.rightBrow.position.y = 0.122;
        this.leftBrow.rotation.z = Math.PI / 2 + 0.32;
        this.rightBrow.rotation.z = Math.PI / 2 - 0.32;
      } else {
        const happyLift = this.celebrateTimer > 0 ? 0.025 : 0;
        this.leftBrow.position.y = 0.135 + happyLift;
        this.rightBrow.position.y = 0.135 + happyLift;
        this.leftBrow.rotation.z = Math.PI / 2 + 0.14;
        this.rightBrow.rotation.z = Math.PI / 2 - 0.14;
      }
    }

    // Smooth angular facing
    const targetAngle = Math.atan2(chef.facingX, chef.facingY);
    let diff = targetAngle - this.currentAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.currentAngle += diff * Math.min(1, dt * 16);
    this.bodyPivot.rotation.y = this.currentAngle;

    const ringScale = isControlled ? 1.04 + Math.sin(nowSec * 6) * 0.05 : 0.92;
    this.ringMesh.scale.setScalar(ringScale);
    (this.ringMesh.material as THREE.MeshBasicMaterial).opacity = isControlled ? (soloMode ? 0.98 : 0.92) : 0.45;

    this.soloArrowMesh.visible = soloMode && isControlled && !this.emoteSprite.visible;
    if (this.soloArrowMesh.visible) {
      this.soloArrowMesh.position.y = 2.4 + Math.sin(nowSec * 7) * 0.1;
      this.soloArrowMesh.rotation.y = nowSec * 2.5;
    }

    this.popImpulse = Math.max(0, this.popImpulse - dt * 6);
    const popStretch = Math.sin(this.popImpulse * Math.PI) * 0.16;

    const speed = Math.hypot(chef.vx, chef.vy);
    const isMoving = speed > 0.25;
    const isDashing = chef.dashTimer > 0;
    const holdingHeavy = chef.holding?.kind === 'cookware';

    // Drive real skeletal animations on rigged Kenney character GLBs!
    if (this.glbMixer) {
      this.glbMixer.update(dt);
      if (this.celebrateTimer > 0) {
        this.playGlbAnim(['emote-yes', 'jump', 'idle']);
      } else if (chef.busyAction === 'chop' || chef.busyAction === 'wash') {
        this.playGlbAnim(['interact-right', 'interact-left', 'idle']);
      } else if (isDashing) {
        this.playGlbAnim(['sprint', 'walk', 'idle']);
      } else if (isMoving) {
        this.playGlbAnim(['walk', 'sprint', 'idle']);
      } else {
        this.playGlbAnim(['idle', 'static']);
      }
    }
    if (this.glbAvatarGroup.visible) {
      this.glbAvatarGroup.rotation.z = isMoving ? Math.sin(this.walkPhase) * 0.08 : 0;
      this.glbAvatarGroup.rotation.x = isDashing ? 0.34 : chef.busyAction === 'chop' ? 0.16 : 0;
    }

    const baseScale = 1.18;
    this.knifeGroup.visible = false;
    this.chopSlashMesh.visible = false;
    this.torsoGroup.rotation.set(0, 0, 0);
    this.headGroup.rotation.set(0, 0, 0);

    if (chef.busyAction === 'chop') {
      // Snappy asymmetric Overcooked chop slam! Quick wind-up -> crisp downward impact + recoil!
      this.knifeGroup.visible = true;
      this.chopSlashMesh.visible = true;
      const rawPhase = (nowSec * 5.2) % 1;
      const slam = rawPhase < 0.28 ? Math.sin((rawPhase / 0.28) * Math.PI * 0.5) : Math.cos(((rawPhase - 0.28) / 0.72) * Math.PI * 0.5);
      const impact = rawPhase < 0.22 ? 1 - rawPhase / 0.22 : 0;
      this.chopSlashMesh.rotation.x = -0.35 + slam * 1.1;
      (this.chopSlashMesh.material as THREE.MeshBasicMaterial).opacity = 0.2 + impact * 0.7;
      this.rightArm.rotation.set(-1.75 + (1 - slam) * 1.25, 0, -0.16);
      this.leftArm.rotation.set(-0.98 - impact * 0.12, 0.24, 0.16);
      this.torsoGroup.rotation.x = 0.16 + impact * 0.15;
      this.torsoGroup.rotation.y = (slam - 0.5) * 0.16;
      this.headGroup.rotation.x = 0.22 + impact * 0.14;
      this.bodyPivot.position.y = slam * 0.055;
      this.bodyPivot.scale.set(
        baseScale * (1 + impact * 0.09),
        baseScale * (1 - impact * 0.1),
        baseScale * (1 + impact * 0.09)
      );
    } else if (chef.busyAction === 'wash') {
      // Circular counter-rotating scrubbing arms!
      const t = nowSec * 18;
      this.leftArm.rotation.set(-1.05 + Math.sin(t) * 0.34, 0.26 + Math.cos(t) * 0.22, 0.1);
      this.rightArm.rotation.set(-1.05 - Math.sin(t) * 0.34, -0.26 - Math.cos(t) * 0.22, -0.1);
      this.torsoGroup.rotation.x = 0.22;
      this.torsoGroup.rotation.z = Math.sin(t) * 0.1;
      this.headGroup.rotation.x = 0.18;
      this.bodyPivot.position.y = 0.02 + Math.abs(Math.cos(t)) * 0.025;
      this.bodyPivot.scale.setScalar(baseScale);
    } else if (chef.busyAction === 'extinguish') {
      const jitter = Math.sin(nowSec * 45) * 0.07;
      this.leftArm.rotation.set(-1.15 + jitter, 0.25, 0);
      this.rightArm.rotation.set(-1.15 - jitter, -0.25, 0);
      this.torsoGroup.rotation.x = -0.15 + jitter;
      this.bodyPivot.position.y = 0;
      this.bodyPivot.scale.set(baseScale * 1.05, baseScale * 0.95, baseScale * 1.05);
    } else if (isDashing) {
      this.walkPhase += dt * 34;
      this.torsoGroup.rotation.x = 0.5;
      this.headGroup.rotation.x = -0.24;
      this.leftArm.rotation.set(chef.holding ? -1.12 : 0.78, 0, 0.28);
      this.rightArm.rotation.set(chef.holding ? -1.12 : 0.78, 0, -0.28);
      this.leftFoot.position.z = Math.sin(this.walkPhase) * 0.22;
      this.rightFoot.position.z = -Math.sin(this.walkPhase) * 0.22;
      this.bodyPivot.position.y = 0.1;
      this.bodyPivot.scale.set(baseScale * 0.86, baseScale * 1.12, baseScale * 1.2);
    } else if (isMoving) {
      this.walkPhase += dt * Math.min(25, speed * 5.4);
      const stride = Math.sin(this.walkPhase);
      const bounce = Math.abs(Math.cos(this.walkPhase));

      this.leftFoot.position.z = 0.03 + stride * 0.18;
      this.rightFoot.position.z = 0.03 - stride * 0.18;
      this.leftFoot.position.y = 0.08 + Math.max(0, stride) * 0.085;
      this.rightFoot.position.y = 0.08 + Math.max(0, -stride) * 0.085;

      this.bodyPivot.position.y = bounce * 0.1;
      this.torsoGroup.rotation.z = stride * (holdingHeavy ? 0.17 : 0.12);
      this.torsoGroup.rotation.x = holdingHeavy ? -0.09 : 0.17;
      // Follow-through head lag & counter-bob!
      this.headGroup.rotation.z = -stride * 0.08;
      this.headGroup.rotation.x = -bounce * 0.06;

      if (chef.holding) {
        const elbowFlare = holdingHeavy ? 0.28 : 0.16;
        this.leftArm.rotation.set(-1.16 + bounce * 0.08, elbowFlare, 0.08);
        this.rightArm.rotation.set(-1.16 + bounce * 0.08, -elbowFlare, -0.08);
      } else {
        this.leftArm.rotation.set(-stride * 0.95, 0, 0.14);
        this.rightArm.rotation.set(stride * 0.95, 0, -0.14);
      }

      const sx = baseScale * (1 - bounce * 0.06 - popStretch * 0.5);
      const sy = baseScale * (1 + bounce * 0.08 + popStretch);
      this.bodyPivot.scale.set(sx, sy, sx);
    } else {
      const breath = Math.sin(nowSec * 3.4 + chef.seat * 1.7);
      this.leftFoot.position.set(-0.14, 0.08, 0.03);
      this.rightFoot.position.set(0.14, 0.08, 0.03);
      this.bodyPivot.position.y = 0;
      // Cute idle personality head-tilt & curiosity look!
      this.headGroup.rotation.z = Math.sin(nowSec * 1.5 + chef.seat * 2) * 0.085;
      this.headGroup.rotation.y = Math.sin(nowSec * 0.9 + chef.seat) * 0.12;
      if (chef.holding) {
        this.leftArm.rotation.set(-1.12 + breath * 0.04, holdingHeavy ? 0.28 : 0.2, 0);
        this.rightArm.rotation.set(-1.12 + breath * 0.04, holdingHeavy ? -0.28 : -0.2, 0);
      } else {
        this.leftArm.rotation.set(0.06, 0, 0.12 + breath * 0.05);
        this.rightArm.rotation.set(0.06, 0, -0.12 - breath * 0.05);
      }
      const sy = baseScale * (1 + breath * 0.028 + popStretch);
      const sx = baseScale * (1 - breath * 0.016 - popStretch * 0.5);
      this.bodyPivot.scale.set(sx, sy, sx);
    }

    // Playful inertial bounce & tilt on held food/cookware!
    this.holdAnchor.position.y = 0.04 + (isMoving ? Math.abs(Math.cos(this.walkPhase)) * 0.06 : 0) + (this.celebrateTimer > 0 ? 0.12 : 0);
    this.holdAnchor.rotation.z = isMoving ? -Math.sin(this.walkPhase) * 0.08 : 0;

    // Throw fling follow-through arm whip!
    if (this.throwTimer > 0) {
      this.throwTimer = Math.max(0, this.throwTimer - dt);
      const tp = this.throwTimer / 0.24;
      this.torsoGroup.rotation.x += (1 - tp) * 0.34;
      this.leftArm.rotation.x = -1.65 + (1 - tp) * 0.9;
      this.rightArm.rotation.x = -1.65 + (1 - tp) * 0.9;
      this.bodyPivot.position.y += Math.sin(tp * Math.PI) * 0.14;
    }

    // Physical dizzy reel-back & wobble on bump!
    if (this.dizzyTimer > 0.75) {
      const dp = (this.dizzyTimer - 0.75) / 0.45;
      this.torsoGroup.rotation.x -= dp * 0.32;
      this.torsoGroup.rotation.z += Math.sin(nowSec * 28) * 0.22 * dp;
    }

    // Secondary playful hat wiggle, wagging animal tail, dash speed-burst & portal spin-pop!
    this.hatGroup.rotation.z = Math.sin(this.walkPhase) * (isMoving ? 0.1 : 0.025);
    this.hatGroup.rotation.x = isDashing ? -0.22 : 0;

    const tailSpeed = this.celebrateTimer > 0 ? 22 : isDashing ? 18 : isMoving ? 11 : 4.2;
    this.tailPivot.rotation.y = Math.sin(nowSec * tailSpeed + chef.seat) * (isMoving || this.celebrateTimer > 0 ? 0.55 : 0.24);

    this.dashAuraRing.visible = isDashing;
    if (isDashing) {
      const ds = 0.8 + ((nowSec * 14) % 0.6);
      this.dashAuraRing.scale.setScalar(ds);
      (this.dashAuraRing.material as THREE.MeshBasicMaterial).opacity = Math.max(0.15, 1.15 - ds);
    }

    if (this.teleportTimer > 0) {
      this.teleportTimer = Math.max(0, this.teleportTimer - dt);
      const p = this.teleportTimer / 0.35;
      this.bodyPivot.rotation.y += p * Math.PI * 2;
      const sc = baseScale * (1 - p * 0.45);
      this.bodyPivot.scale.set(sc, baseScale * (1 + p * 0.45), sc);
    }

    if (celebrateLift > 0) {
      this.bodyPivot.position.y += celebrateLift;
    }

    if (this.emoteSprite.visible && chef.emote) {
      const age = 2.5 - chef.emote.ttl;
      const pop = age < 0.18 ? 0.5 + (age / 0.18) * 0.6 : 1.0 + Math.sin(nowSec * 7) * 0.04;
      this.emoteSprite.scale.set(1.75 * pop, 0.65 * pop, 1);
    }
  }
}
