import * as THREE from 'three';
import {
  GRAPHICS_CONFIG,
  GRAPHICS_PRESETS,
  type GraphicsQuality,
} from '../config/graphics';
import { PHYSICS_CONFIG } from '../config/balance';
import type { EventBus } from './EventBus';

export class Engine {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  private currentQuality: GraphicsQuality;
  private eventBus: EventBus;

  private lastFrameTime = performance.now();
  private fpsAccumulator = 0;
  private fpsFrames = 0;
  private currentFps = 60;

  constructor(canvas: HTMLCanvasElement, eventBus: EventBus) {
    this.eventBus = eventBus;
    this.currentQuality = GRAPHICS_CONFIG.defaultQuality;
    const preset = GRAPHICS_PRESETS[this.currentQuality];

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(GRAPHICS_CONFIG.skyDayHex);
    this.scene.fog = new THREE.Fog(
      GRAPHICS_CONFIG.fogDayHex,
      preset.fogNear,
      preset.fogFar
    );

    this.camera = new THREE.PerspectiveCamera(
      65,
      window.innerWidth / window.innerHeight,
      0.1,
      420
    );

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: preset.antialias,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x4d7c0f, 0.85);
    this.hemiLight.position.set(0, 60, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff7ed, 1.35);
    this.sunLight.position.set(40, 80, 30);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 260;
    const shadowBound = 55;
    this.sunLight.shadow.camera.left = -shadowBound;
    this.sunLight.shadow.camera.right = shadowBound;
    this.sunLight.shadow.camera.top = shadowBound;
    this.sunLight.shadow.camera.bottom = -shadowBound;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.applyGraphicsQuality(this.currentQuality);

    window.addEventListener('resize', () => this.onResize());
  }

  public applyGraphicsQuality(quality: GraphicsQuality): void {
    this.currentQuality = quality;
    const preset = GRAPHICS_PRESETS[quality];

    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap)
    );
    this.renderer.shadowMap.enabled = preset.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.sunLight.castShadow = preset.shadowsEnabled;
    this.sunLight.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
    if (this.sunLight.shadow.map) {
      this.sunLight.shadow.map.dispose();
      this.sunLight.shadow.map = null;
    }

    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.near = preset.fogNear;
      this.scene.fog.far = preset.fogFar;
    }

    this.eventBus.emit('graphics:changed', {
      quality,
      label: preset.label,
    });
  }

  public getQuality(): GraphicsQuality {
    return this.currentQuality;
  }

  public getFps(): number {
    return this.currentFps;
  }

  private onResize(): void {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  public startLoop(onUpdate: (dt: number) => void): void {
    const tick = (now: number) => {
      requestAnimationFrame(tick);

      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const dt = Math.min(rawDt, PHYSICS_CONFIG.maxDeltaTime);

      this.fpsAccumulator += rawDt;
      this.fpsFrames += 1;
      if (this.fpsAccumulator >= 0.5) {
        this.currentFps = Math.round(this.fpsFrames / this.fpsAccumulator);
        this.fpsAccumulator = 0;
        this.fpsFrames = 0;
      }

      onUpdate(dt);
      ((window as unknown as { __applyCamZoom?: (c: THREE.Camera) => void }).__applyCamZoom?.(this.camera));
    this.renderer.render(this.scene, this.camera);
    };

    requestAnimationFrame(tick);
  }
}
