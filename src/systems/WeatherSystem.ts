import * as THREE from 'three';
import { WEATHER_BALANCE } from '../config/m9Balance';

export type WeatherKind = 'Cerah' | 'Hujan';

export class WeatherSystem {
  private weather: WeatherKind = 'Cerah';
  private timer = WEATHER_BALANCE.sunnyDurationSeconds;
  private rainPoints: THREE.Points;
  private rainVelocities: Float32Array;
  private rainMat: THREE.PointsMaterial;
  private originalBg: THREE.Color | null = null;

  constructor(scene: THREE.Scene) {
    const count = WEATHER_BALANCE.rainParticleCount;
    const positions = new Float32Array(count * 3);
    this.rainVelocities = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 56;
      positions[i * 3 + 1] = Math.random() * 24;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 56;
      this.rainVelocities[i] = 18 + Math.random() * 7;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    this.rainMat = new THREE.PointsMaterial({
      color: 0xbae6fd,
      size: 0.16,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });

    this.rainPoints = new THREE.Points(geo, this.rainMat);
    this.rainPoints.visible = false;
    this.rainPoints.frustumCulled = false;
    scene.add(this.rainPoints);
  }

  public getWeather(): WeatherKind {
    return this.weather;
  }

  public isRaining(): boolean {
    return this.weather === 'Hujan';
  }

  public toggleWeather(): WeatherKind {
    this.setWeather(this.weather === 'Cerah' ? 'Hujan' : 'Cerah');
    return this.weather;
  }

  public setWeather(kind: WeatherKind): void {
    this.weather = kind;
    this.timer =
      kind === 'Hujan'
        ? WEATHER_BALANCE.rainDurationSeconds
        : WEATHER_BALANCE.sunnyDurationSeconds;
    this.rainPoints.visible = kind === 'Hujan';
  }

  public update(
    dt: number,
    scene: THREE.Scene,
    focusPos: { x: number; y: number; z: number }
  ): void {
    this.timer -= dt;
    if (this.timer <= 0) {
      this.toggleWeather();
    }

    if (this.weather === 'Hujan') {
      if (!this.originalBg && scene.background instanceof THREE.Color) {
        this.originalBg = scene.background.clone();
      }
      if (scene.background instanceof THREE.Color) {
        scene.background.lerp(new THREE.Color(0x475569), Math.min(1, dt * 1.5));
      }

      this.rainPoints.position.set(focusPos.x, 0, focusPos.z);
      const posAttr = this.rainPoints.geometry.getAttribute(
        'position'
      ) as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;

      for (let i = 0; i < this.rainVelocities.length; i++) {
        const idx = i * 3;
        arr[idx] -= 1.6 * dt;
        arr[idx + 1] -= this.rainVelocities[i] * dt;
        if (arr[idx + 1] < 0) {
          arr[idx] = (Math.random() - 0.5) * 56;
          arr[idx + 1] = 20 + Math.random() * 6;
          arr[idx + 2] = (Math.random() - 0.5) * 56;
        }
      }
      posAttr.needsUpdate = true;
    } else if (this.originalBg && scene.background instanceof THREE.Color) {
      scene.background.lerp(this.originalBg, Math.min(1, dt * 1.5));
    }
  }
}
