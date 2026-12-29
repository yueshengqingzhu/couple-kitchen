import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { getLevelById, type GameEvent, type GameSnapshot } from '@couple-kitchen/shared';
import type { JoystickVisual } from './input.js';
import { THEME_PALETTES } from './scene/materials.js';
import { kayKitAssets } from './scene/kaykitAssets.js';
import { kenneyAssets } from './scene/kenneyAssets.js';
import { ChefRig3D } from './scene/chefModel.js';
import { KitchenStage3D } from './scene/kitchenStage.js';
import { FxSystem3D } from './scene/fxSystem.js';

export class KitchenRenderer {
  private canvas: HTMLCanvasElement;
  private webgl: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private stoveLight: THREE.PointLight;
  private servingLight: THREE.PointLight;
  private themeAccentLight: THREE.PointLight;

  private stage = new KitchenStage3D();
  private fx = new FxSystem3D();
  private chefs: [ChefRig3D, ChefRig3D];

  private joyCanvas: HTMLCanvasElement;
  private joyCtx: CanvasRenderingContext2D | null;

  private width = 960;
  private height = 540;
  private lastRenderMs = 0;
  private isMobileGpu: boolean;
  private fastMode = false;
  private bloomActive = true;
  private slowFrameStreak = 0;
  private avgFrameMs = 16.6;

  private baseCamPos = new THREE.Vector3(7, 13.8, 12.6);
  private lookTarget = new THREE.Vector3(7, 0.1, 3.85);
  private camPanX = 0;
  private camPanZ = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.isMobileGpu =
      typeof window !== 'undefined' &&
      (('ontouchstart' in window) || navigator.maxTouchPoints > 0 || Math.min(window.innerWidth, window.innerHeight) <= 540);
    try {
      this.fastMode = localStorage.getItem('ck_fast_mode') === '1';
    } catch {
      this.fastMode = false;
    }
    this.bloomActive = !this.fastMode;

    this.webgl = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.webgl.shadowMap.enabled = true;
    this.webgl.shadowMap.type = this.isMobileGpu ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.webgl.outputColorSpace = THREE.SRGBColorSpace;
    this.webgl.toneMapping = THREE.ACESFilmicToneMapping;
    this.webgl.toneMappingExposure = 0.88;

    // Studio IBL environment map so stainless steel, ceramic plates, water & glazed food gleam!
    const pmrem = new THREE.PMREMGenerator(this.webgl);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.5, 95);

    // Warm Pixar/Overcooked 3-Point Studio Lighting: warm honey key + cool sky bounce + peach rim!
    this.hemiLight = new THREE.HemisphereLight(0xfff2dc, 0x4b3346, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff0d2, 1.62);
    this.sunLight.position.set(12, 17, 13);
    this.sunLight.castShadow = true;
    const shadowRes = this.isMobileGpu ? 1024 : 2048;
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.sunLight.shadow.radius = 2.6;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 48;
    this.sunLight.shadow.camera.left = -13;
    this.sunLight.shadow.camera.right = 13;
    this.sunLight.shadow.camera.top = 11;
    this.sunLight.shadow.camera.bottom = -11;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.025;
    this.sunLight.target.position.set(7, 0, 4);
    this.scene.add(this.sunLight, this.sunLight.target);

    // Cool lavender-sky bounce fill from opposite diagonal for crisp toy-diorama depth!
    const coolFill = new THREE.DirectionalLight(0xa3c8ff, 0.48);
    coolFill.position.set(-10, 9, 8);
    this.scene.add(coolFill);

    // Warm golden rim backlight kissing chef silhouettes & rising steam!
    const rimLight = new THREE.DirectionalLight(0xffc899, 0.58);
    rimLight.position.set(-6, 12, -7);
    this.scene.add(rimLight);

    // Warm dynamic atmospheric PointLights (serving heat lamp + stove/fire glow + biome accent!)
    this.servingLight = new THREE.PointLight(0xffcf66, 2.3, 6.8, 1.5);
    this.servingLight.position.set(13.2, 1.85, 1.5);
    this.scene.add(this.servingLight);

    this.stoveLight = new THREE.PointLight(0xff7b29, 0.85, 8.5, 1.4);
    this.stoveLight.position.set(9.5, 1.9, 1.0);
    this.scene.add(this.stoveLight);

    this.themeAccentLight = new THREE.PointLight(0xff5400, 0, 12, 1.3);
    this.themeAccentLight.position.set(6.5, 0.9, 4.0);
    this.scene.add(this.themeAccentLight);

    this.scene.add(this.stage.root);
    this.scene.add(this.fx.root);

    // Begin preloading CC0 KayKit 3D restaurant models + Kenney 3D food/world/character GLBs immediately!
    void kayKitAssets.preload();
    void kenneyAssets.preload();

    // Selective HDR Bloom post-processing (mobile-smart: no heavy 4x MSAA FBO on mobile + auto FPS fallback!)
    try {
      const rt = new THREE.WebGLRenderTarget(this.width, this.height, {
        type: THREE.HalfFloatType,
        samples: this.isMobileGpu ? 0 : 4,
      });
      const composer = new EffectComposer(this.webgl, rt);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloomScale = this.isMobileGpu ? 0.5 : 1.0;
      const bloom = new UnrealBloomPass(
        new THREE.Vector2(Math.round(this.width * bloomScale), Math.round(this.height * bloomScale)),
        0.16, // crisp subtle warm glow strength
        0.32, // tight natural halo radius
        1.65 // high HDR threshold so sunlit white snow & cream tiles NEVER wash out!
      );
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloom;
    } catch {
      this.composer = null;
      this.bloomPass = null;
    }
    this.fx.setLowPerfMode(this.fastMode || this.isMobileGpu);

    this.chefs = [new ChefRig3D('#ff7b7b'), new ChefRig3D('#6ec6ff')];
    this.scene.add(this.chefs[0].root, this.chefs[1].root);

    this.joyCanvas = document.createElement('canvas');
    this.joyCanvas.className = 'joystick-overlay-canvas';
    this.canvas.parentElement?.appendChild(this.joyCanvas);
    this.joyCtx = this.joyCanvas.getContext('2d');

    this.resize();
  }

  isFastMode(): boolean {
    return this.fastMode;
  }

  setFastMode(fast: boolean): void {
    this.fastMode = fast;
    this.bloomActive = !fast;
    this.slowFrameStreak = 0;
    this.fx.setLowPerfMode(fast || this.isMobileGpu);
    try {
      localStorage.setItem('ck_fast_mode', fast ? '1' : '0');
    } catch {
      // ignore
    }
    this.resize();
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(320, rect.width || window.innerWidth);
    this.height = Math.max(200, rect.height || window.innerHeight);
    const maxDpr = this.fastMode ? 1.15 : this.isMobileGpu ? 1.5 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);

    this.webgl.setPixelRatio(dpr);
    this.webgl.setSize(this.width, this.height, false);
    if (this.composer) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(this.width, this.height);
    }
    if (this.bloomPass) {
      const bs = this.isMobileGpu ? 0.5 : 1.0;
      this.bloomPass.setSize(Math.round(this.width * bs), Math.round(this.height * bs));
    }
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();

    this.joyCanvas.width = Math.round(this.width * dpr);
    this.joyCanvas.height = Math.round(this.height * dpr);
    if (this.joyCtx) {
      this.joyCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    this.updateCameraFraming();
  }

  private updateCameraFraming(): void {
    // Authentic ~40° Overcooked 2 diorama pitch + HUD-safe top margin on mobile landscape so
    // hanging order tickets NEVER block the top counter row or chopping boards!
    const aspect = this.width / Math.max(1, this.height);
    const isCompactMobile = this.height < 520;
    const zoomFactor = aspect < 1.66 ? 1.66 / aspect : 1.0;
    const baseDist = isCompactMobile ? 1.24 : 1.12;
    const distScale = Math.min(1.56, Math.max(baseDist, zoomFactor * baseDist));
    // Shifting lookTarget slightly north (-Z) pushes the kitchen down cleanly below the top order bar!
    const topSafeShift = isCompactMobile ? -0.68 : -0.22;
    this.baseCamPos.set(7.0, 11.4 * distScale, 3.6 + topSafeShift + 11.4 * distScale);
    this.lookTarget.set(7.0, 0.45, 3.55 + topSafeShift);
  }

  ingestEvents(events: GameEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'pickup') {
        this.stage.triggerCratePop(ev.x, ev.y);
      } else if (ev.type === 'bump' && ev.seat !== undefined) {
        const victim: 0 | 1 = ev.seat === 0 ? 1 : 0;
        this.chefs[victim].triggerBumpDizzy();
      } else if (ev.type === 'deliver_success' && ev.seat !== undefined) {
        this.chefs[ev.seat].triggerCelebrate();
        this.stage.triggerCustomerCelebrate();
      } else if (ev.type === 'bridge_drop' && ev.seat !== undefined) {
        this.chefs[ev.seat].triggerBumpDizzy();
      } else if (ev.type === 'portal_warp' && ev.seat !== undefined) {
        this.chefs[ev.seat].triggerTeleportPop();
      } else if (ev.type === 'throw' && ev.seat !== undefined) {
        this.chefs[ev.seat].triggerThrowFling();
      }
    }
    this.fx.ingestEvents(events);
  }

  render(snapshot: GameSnapshot, localSeat: 0 | 1, joystick: JoystickVisual, nowMs: number): void {
    const dt = this.lastRenderMs ? Math.min(0.05, (nowMs - this.lastRenderMs) / 1000) : 1 / 60;
    this.lastRenderMs = nowMs;
    const nowSec = nowMs / 1000;

    if (this.stage.levelId !== snapshot.levelId || this.stage.needsKayKitRebuild()) {
      const level = getLevelById(snapshot.levelId);
      if (level) {
        const pal = THEME_PALETTES[level.theme];
        this.scene.background = new THREE.Color(pal.sky);
        this.scene.fog = new THREE.Fog(pal.sky, 25, 52);
        this.hemiLight.color.setHex(pal.ambient);
        if (level.theme === 'volcano') {
          this.themeAccentLight.color.setHex(0xff4500);
          this.themeAccentLight.intensity = 4.2;
        } else if (level.theme === 'portal') {
          this.themeAccentLight.color.setHex(0x00d9ff);
          this.themeAccentLight.intensity = 2.6;
        } else if (level.theme === 'ice') {
          this.themeAccentLight.color.setHex(0x90e0ef);
          this.themeAccentLight.intensity = 1.8;
        } else if (level.theme === 'nightmarket') {
          this.themeAccentLight.color.setHex(0xffbe0b);
          this.themeAccentLight.intensity = 2.2;
        } else {
          this.themeAccentLight.intensity = 0;
        }
        this.stage.buildForLevel(level);
        // Pre-compile WebGL shaders once on level entry to prevent first-walk micro-stutters!
        this.webgl.compile(this.scene, this.camera);
      }
    }

    const activeSeat: 0 | 1 = snapshot.soloMode ? snapshot.activeSoloChef : localSeat;
    const hasFire = snapshot.tiles.some((t) => t.onFire);
    const activeCooking = snapshot.tiles.some(
      (t) => (t.type === 'stove' || t.type === 'oven') && t.item?.kind === 'cookware' && t.item.state === 'cooking'
    );

    // Dynamic stove/fire warm ambient flicker light
    if (hasFire) {
      this.stoveLight.color.setHex(0xff3b00);
      this.stoveLight.intensity = 4.2 + Math.sin(nowSec * 26) * 1.4;
    } else if (activeCooking) {
      this.stoveLight.color.setHex(0xff922b);
      this.stoveLight.intensity = 2.0 + Math.sin(nowSec * 12) * 0.4;
    } else {
      this.stoveLight.color.setHex(0xffcf87);
      this.stoveLight.intensity = 0.85;
    }

    this.stage.syncState(snapshot, activeSeat, dt, nowSec);
    this.chefs[0].update(snapshot.chefs[0], activeSeat === 0, snapshot.soloMode, hasFire, dt, nowSec);
    this.chefs[1].update(snapshot.chefs[1], activeSeat === 1, snapshot.soloMode, hasFire, dt, nowSec);
    this.fx.update(snapshot, dt);

    // Subtle dynamic Overcooked parallax camera following the midpoint of both chefs!
    const midX = (snapshot.chefs[0].x + snapshot.chefs[1].x) * 0.5 - 7.0;
    const midZ = (snapshot.chefs[0].y + snapshot.chefs[1].y) * 0.5 - 4.0;
    const wantPanX = Math.max(-0.42, Math.min(0.42, midX * 0.1));
    const wantPanZ = Math.max(-0.28, Math.min(0.28, midZ * 0.08));
    this.camPanX += (wantPanX - this.camPanX) * Math.min(1, dt * 3.5);
    this.camPanZ += (wantPanZ - this.camPanZ) * Math.min(1, dt * 3.5);

    const shake = this.fx.shakeIntensity;
    const sx = shake > 0 ? (Math.random() - 0.5) * shake * 0.65 : 0;
    const sy = shake > 0 ? (Math.random() - 0.5) * shake * 0.45 : 0;
    this.camera.position.set(
      this.baseCamPos.x + this.camPanX + sx,
      this.baseCamPos.y + sy,
      this.baseCamPos.z + this.camPanZ
    );
    this.camera.lookAt(
      this.lookTarget.x + this.camPanX * 0.6 + sx * 0.4,
      this.lookTarget.y,
      this.lookTarget.z + this.camPanZ * 0.6
    );

    // Adaptive FPS guard: if a mobile GPU struggles with Bloom (<38fps for ~1.2s), smoothly disable Bloom to lock 60fps!
    const rawFrameMs = dt * 1000;
    this.avgFrameMs = this.avgFrameMs * 0.92 + rawFrameMs * 0.08;
    if (this.bloomActive && this.composer && this.avgFrameMs > 26) {
      this.slowFrameStreak++;
      if (this.slowFrameStreak > 45) {
        this.bloomActive = false;
        this.fx.setLowPerfMode(true);
      }
    } else {
      this.slowFrameStreak = Math.max(0, this.slowFrameStreak - 1);
    }

    if (this.composer && this.bloomActive) {
      this.composer.render();
    } else {
      this.webgl.render(this.scene, this.camera);
    }
    this.renderJoystickOverlay(joystick);
  }

  private renderJoystickOverlay(joystick: JoystickVisual): void {
    const ctx = this.joyCtx;
    if (!ctx) return;
    ctx.clearRect(0, 0, this.width, this.height);
    if (!joystick.active) return;

    const dx = joystick.knobX - joystick.originX;
    const dy = joystick.knobY - joystick.originY;
    const dist = Math.hypot(dx, dy);

    ctx.save();
    // Frosted outer arcade joystick socket
    const baseGrad = ctx.createRadialGradient(
      joystick.originX,
      joystick.originY,
      10,
      joystick.originX,
      joystick.originY,
      56
    );
    baseGrad.addColorStop(0, 'rgba(255, 248, 235, 0.12)');
    baseGrad.addColorStop(1, 'rgba(255, 235, 200, 0.26)');
    ctx.beginPath();
    ctx.arc(joystick.originX, joystick.originY, 54, 0, Math.PI * 2);
    ctx.fillStyle = baseGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Directional golden wedge chevron when thumb leaves deadzone
    if (dist > 10) {
      const ang = Math.atan2(dy, dx);
      ctx.save();
      ctx.translate(joystick.originX, joystick.originY);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(64, 0);
      ctx.lineTo(54, -8);
      ctx.lineTo(54, 8);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 214, 102, 0.95)';
      ctx.fill();
      ctx.restore();
    }

    // Glossy tactile thumbstick knob
    const knobGrad = ctx.createRadialGradient(
      joystick.knobX - 7,
      joystick.knobY - 7,
      3,
      joystick.knobX,
      joystick.knobY,
      26
    );
    knobGrad.addColorStop(0, '#fff5cc');
    knobGrad.addColorStop(0.55, '#ffd166');
    knobGrad.addColorStop(1, '#f4a261');
    ctx.beginPath();
    ctx.arc(joystick.knobX, joystick.knobY, 24, 0, Math.PI * 2);
    ctx.fillStyle = knobGrad;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }
}
