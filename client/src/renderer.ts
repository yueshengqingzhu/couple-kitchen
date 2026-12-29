import * as THREE from 'three';
import { getLevelById, type GameEvent, type GameSnapshot } from '@couple-kitchen/shared';
import type { JoystickVisual } from './input.js';
import { THEME_PALETTES } from './scene/materials.js';
import { ChefRig3D } from './scene/chefModel.js';
import { KitchenStage3D } from './scene/kitchenStage.js';
import { FxSystem3D } from './scene/fxSystem.js';

export class KitchenRenderer {
  private canvas: HTMLCanvasElement;
  private webgl: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;

  private stage = new KitchenStage3D();
  private fx = new FxSystem3D();
  private chefs: [ChefRig3D, ChefRig3D];

  // Lightweight 2D overlay canvas solely for the floating virtual joystick ring
  private joyCanvas: HTMLCanvasElement;
  private joyCtx: CanvasRenderingContext2D | null;

  private width = 960;
  private height = 540;
  private lastRenderMs = 0;

  private baseCamPos = new THREE.Vector3(7, 13.5, 11.8);
  private lookTarget = new THREE.Vector3(7, 0.1, 3.65);

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.webgl = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.webgl.shadowMap.enabled = true;
    this.webgl.shadowMap.type = THREE.PCFSoftShadowMap;
    this.webgl.outputColorSpace = THREE.SRGBColorSpace;
    this.webgl.toneMapping = THREE.ACESFilmicToneMapping;
    this.webgl.toneMappingExposure = 1.08;

    this.camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.5, 80);

    // Warm Pixar/Overcooked 3-point lighting
    this.hemiLight = new THREE.HemisphereLight(0xfff6e5, 0x5c3c2e, 1.15);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff3d6, 1.5);
    this.sunLight.position.set(12, 18, 11);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 42;
    this.sunLight.shadow.camera.left = -12;
    this.sunLight.shadow.camera.right = 12;
    this.sunLight.shadow.camera.top = 10;
    this.sunLight.shadow.camera.bottom = -10;
    this.sunLight.shadow.bias = -0.0008;
    this.sunLight.target.position.set(7, 0, 4);
    this.scene.add(this.sunLight, this.sunLight.target);

    const fillLight = new THREE.DirectionalLight(0xffb5a7, 0.4);
    fillLight.position.set(-6, 10, -4);
    this.scene.add(fillLight);

    this.scene.add(this.stage.root);
    this.scene.add(this.fx.root);

    this.chefs = [new ChefRig3D('#ff7b7b'), new ChefRig3D('#6ec6ff')];
    this.scene.add(this.chefs[0].root, this.chefs[1].root);

    // Mount transparent 2D overlay canvas for the floating virtual joystick
    this.joyCanvas = document.createElement('canvas');
    this.joyCanvas.className = 'joystick-overlay-canvas';
    this.canvas.parentElement?.appendChild(this.joyCanvas);
    this.joyCtx = this.joyCanvas.getContext('2d');

    this.resize();
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(320, rect.width || window.innerWidth);
    this.height = Math.max(200, rect.height || window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.webgl.setPixelRatio(dpr);
    this.webgl.setSize(this.width, this.height, false);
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
    // Fit the 14.8 x 9.0 kitchen diorama with clean breathing room for top tickets and bottom-right controls
    const aspect = this.width / Math.max(1, this.height);
    const zoomFactor = aspect < 1.62 ? 1.62 / aspect : 1.0;
    const distScale = Math.min(1.52, Math.max(1.06, zoomFactor * 1.1));
    this.baseCamPos.set(7.25, 13.0 * distScale, 4.1 + 8.6 * distScale);
    this.lookTarget.set(7.25, 0.1, 3.85);
  }

  ingestEvents(events: GameEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'pickup') {
        this.stage.triggerCratePop(ev.x, ev.y);
      }
    }
    this.fx.ingestEvents(events);
  }

  render(snapshot: GameSnapshot, localSeat: 0 | 1, joystick: JoystickVisual, nowMs: number): void {
    const dt = this.lastRenderMs ? Math.min(0.05, (nowMs - this.lastRenderMs) / 1000) : 1 / 60;
    this.lastRenderMs = nowMs;
    const nowSec = nowMs / 1000;

    // Ensure 3D stage matches active level
    if (this.stage.levelId !== snapshot.levelId) {
      const level = getLevelById(snapshot.levelId);
      if (level) {
        const pal = THEME_PALETTES[level.theme];
        this.scene.background = new THREE.Color(pal.sky);
        this.scene.fog = new THREE.Fog(pal.sky, 22, 46);
        this.hemiLight.color.setHex(pal.ambient);
        this.stage.buildForLevel(level);
      }
    }

    const activeSeat: 0 | 1 = snapshot.soloMode ? snapshot.activeSoloChef : localSeat;

    // Update 3D stage, chefs & particles
    this.stage.syncState(snapshot, activeSeat, dt, nowSec);
    this.chefs[0].update(snapshot.chefs[0], activeSeat === 0, snapshot.soloMode, dt, nowSec);
    this.chefs[1].update(snapshot.chefs[1], activeSeat === 1, snapshot.soloMode, dt, nowSec);
    this.fx.update(snapshot, dt);

    // Apply subtle Overcooked damped camera shake on bumps/fires/expired orders
    const shake = this.fx.shakeIntensity;
    const sx = shake > 0 ? (Math.random() - 0.5) * shake * 0.65 : 0;
    const sy = shake > 0 ? (Math.random() - 0.5) * shake * 0.45 : 0;
    this.camera.position.set(this.baseCamPos.x + sx, this.baseCamPos.y + sy, this.baseCamPos.z);
    this.camera.lookAt(this.lookTarget.x + sx * 0.4, this.lookTarget.y, this.lookTarget.z);

    this.webgl.render(this.scene, this.camera);
    this.renderJoystickOverlay(joystick);
  }

  private renderJoystickOverlay(joystick: JoystickVisual): void {
    const ctx = this.joyCtx;
    if (!ctx) return;
    ctx.clearRect(0, 0, this.width, this.height);
    if (!joystick.active) return;

    ctx.save();
    ctx.beginPath();
    ctx.arc(joystick.originX, joystick.originY, 54, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 248, 235, 0.2)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(joystick.knobX, joystick.knobY, 25, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 214, 102, 0.85)';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }
}
