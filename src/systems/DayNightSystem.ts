import * as THREE from 'three';
import { TIME_BALANCE } from '../config/balance';
import { GRAPHICS_CONFIG } from '../config/graphics';
import type { Engine } from '../core/Engine';
import type { EventBus } from '../core/EventBus';

export class DayNightSystem {
  private currentHour = TIME_BALANCE.startHour;
  private currentDay = TIME_BALANCE.startDay;
  private isNight = false;

  private skyColor = new THREE.Color();
  private fogColor = new THREE.Color();
  private daySky = new THREE.Color(GRAPHICS_CONFIG.skyDayHex);
  private sunsetSky = new THREE.Color(GRAPHICS_CONFIG.skySunsetHex);
  private nightSky = new THREE.Color(GRAPHICS_CONFIG.skyNightHex);

  private dayFog = new THREE.Color(GRAPHICS_CONFIG.fogDayHex);
  private sunsetFog = new THREE.Color(GRAPHICS_CONFIG.fogSunsetHex);
  private nightFog = new THREE.Color(GRAPHICS_CONFIG.fogNightHex);

  private eventBus: EventBus;

  constructor(eventBus: EventBus) {
    this.eventBus = eventBus;
  }

  public update(
    dt: number,
    isFastForward: boolean,
    engine: Engine,
    focusPos: { x: number; y: number; z: number }
  ): void {
    const speedMultiplier = isFastForward
      ? TIME_BALANCE.fastForwardMultiplier
      : 1;
    const hoursPerSecond = 24 / TIME_BALANCE.dayDurationSeconds;
    this.currentHour += dt * hoursPerSecond * speedMultiplier;

    if (this.currentHour >= 24) {
      this.currentHour -= 24;
      this.currentDay += 1;
    }

    const nowNight =
      this.currentHour >= TIME_BALANCE.nightStartHour ||
      this.currentHour < TIME_BALANCE.nightEndHour;

    if (nowNight !== this.isNight) {
      this.isNight = nowNight;
      this.eventBus.emit('time:nightToggled', { isNight: this.isNight });
    }

    // Sudut matahari: jam 06:00 terbit (0 rad), 12:00 puncak (PI/2), 18:00 terbenam (PI)
    const sunAngle = ((this.currentHour - 6) / 12) * Math.PI;
    const sunHeight = Math.sin(sunAngle);
    const sunHorizontal = Math.cos(sunAngle);

    const radius = TIME_BALANCE.sunOrbitRadius;
    engine.sunLight.target.position.set(focusPos.x, 0, focusPos.z);
    engine.sunLight.target.updateMatrixWorld();

    engine.sunLight.position.set(
      focusPos.x + sunHorizontal * radius,
      Math.max(12, sunHeight * radius),
      focusPos.z + radius * 0.35
    );

    // Transisi warna langit dan intensitas cahaya
    if (sunHeight > 0.25) {
      // Siang penuh
      const t = Math.min(1, (sunHeight - 0.25) / 0.45);
      this.skyColor.copy(this.sunsetSky).lerp(this.daySky, t);
      this.fogColor.copy(this.sunsetFog).lerp(this.dayFog, t);
      engine.sunLight.intensity = THREE.MathUtils.lerp(0.75, 1.4, t);
      engine.hemiLight.intensity = THREE.MathUtils.lerp(0.6, 0.9, t);
    } else if (sunHeight > -0.15) {
      // Terbit / Terbenam (Senja)
      const t = (sunHeight + 0.15) / 0.4;
      this.skyColor.copy(this.nightSky).lerp(this.sunsetSky, t);
      this.fogColor.copy(this.nightFog).lerp(this.sunsetFog, t);
      engine.sunLight.intensity = THREE.MathUtils.lerp(0.2, 0.75, t);
      engine.hemiLight.intensity = THREE.MathUtils.lerp(0.35, 0.6, t);
    } else {
      // Malam hari
      this.skyColor.copy(this.nightSky);
      this.fogColor.copy(this.nightFog);
      engine.sunLight.intensity = 0.22;
      engine.hemiLight.intensity = 0.38;
    }

    engine.scene.background = this.skyColor;
    if (engine.scene.fog instanceof THREE.Fog) {
      engine.scene.fog.color.copy(this.fogColor);
    }
  }

  public getFormattedClock(): string {
    const hrs = Math.floor(this.currentHour);
    const mins = Math.floor((this.currentHour - hrs) * 60);
    const hh = String(hrs).padStart(2, '0');
    const mm = String(mins).padStart(2, '0');

    let period = 'Siang';
    if (hrs >= 5 && hrs < 11) period = 'Pagi';
    else if (hrs >= 11 && hrs < 15) period = 'Siang';
    else if (hrs >= 15 && hrs < 19) period = 'Sore';
    else period = 'Malam';

    return `${hh}:${mm} • Hari ke-${this.currentDay} (${period})`;
  }

  public getIsNight(): boolean {
    return this.isNight;
  }
}
