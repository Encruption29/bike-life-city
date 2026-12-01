import type { Player } from '../entities/Player';
import type { Bike } from '../entities/Bike';
import type { Engine } from '../core/Engine';
import type { DayNightSystem } from '../systems/DayNightSystem';
import { GRAPHICS_PRESETS } from '../config/graphics';

export class DebugHud {
  private timeEl: HTMLElement | null;
  private zoneEl: HTMLElement | null;
  private fpsEl: HTMLElement | null;
  private stateEl: HTMLElement | null;
  private speedEl: HTMLElement | null;
  private posEl: HTMLElement | null;
  private promptEl: HTMLElement | null;
  private hopWrapEl: HTMLElement | null;
  private hopFillEl: HTMLElement | null;
  private controlsEl: HTMLElement | null;
  private lastRidingMode: boolean | null = null;

  constructor() {
    this.timeEl = document.getElementById('hud-time');
    this.zoneEl = document.getElementById('hud-zone');
    this.fpsEl = document.getElementById('hud-fps');
    this.stateEl = document.getElementById('hud-state');
    this.speedEl = document.getElementById('hud-speed');
    this.posEl = document.getElementById('hud-pos');
    this.promptEl = document.getElementById('interaction-prompt');
    this.hopWrapEl = document.getElementById('hop-charge-wrap');
    this.hopFillEl = document.getElementById('hop-bar-fill');
    this.controlsEl = document.getElementById('hud-controls');
  }

  public update(
    engine: Engine,
    player: Player,
    bike: Bike,
    dayNight: DayNightSystem,
    zoneName: string,
    promptText: string | null
  ): void {
    const isRiding = player.isRidingBike();

    if (this.timeEl) {
      this.timeEl.textContent = dayNight.getFormattedClock();
    }

    if (this.zoneEl) {
      this.zoneEl.textContent = `Zona: ${zoneName}`;
    }

    if (this.fpsEl) {
      const qualityLabel = GRAPHICS_PRESETS[engine.getQuality()].label;
      this.fpsEl.textContent = `FPS: ${engine.getFps()} (${qualityLabel})`;
    }

    if (this.stateEl) {
      const detail = isRiding ? ` (${bike.getStatus()})` : '';
      this.stateEl.textContent = `Status: ${player.getActionState()}${detail}`;
    }

    if (this.speedEl) {
      this.speedEl.classList.toggle('hidden', !isRiding);
      if (isRiding) {
        this.speedEl.textContent = `Kecepatan: ${bike.getSpeedKmh()} km/h`;
      }
    }

    if (this.posEl) {
      const pos = player.getPosition();
      this.posEl.textContent = `Posisi: ${pos.x.toFixed(1)}, ${pos.y.toFixed(1)}, ${pos.z.toFixed(1)}`;
    }

    if (this.promptEl) {
      this.promptEl.classList.toggle('hidden', !promptText);
      if (promptText) {
        this.promptEl.innerHTML = promptText;
      }
    }

    if (this.hopWrapEl && this.hopFillEl) {
      const charge = isRiding ? bike.getHopCharge() : 0;
      this.hopWrapEl.classList.toggle('hidden', charge <= 0.01);
      this.hopFillEl.style.width = `${Math.round(charge * 100)}%`;
    }

    if (this.controlsEl && this.lastRidingMode !== isRiding) {
      this.lastRidingMode = isRiding;
      if (isRiding) {
        this.controlsEl.innerHTML = `
          <div><strong>W / S</strong> : Kayuh & Rem &nbsp;|&nbsp; <strong>A / D</strong> : Belok (Miring) &nbsp;|&nbsp; <strong>Shift</strong> : Boost</div>
          <div><strong>Spasi (Tahan-Lepas)</strong> : Bunny Hop &nbsp;|&nbsp; <strong>E</strong> : Turun / Bangun</div>
          <div><strong>Mouse</strong> : Kamera &nbsp;|&nbsp; <strong>T</strong> : Percepat Waktu &nbsp;|&nbsp; <strong>1/2/3</strong> : Grafis</div>
        `;
      } else {
        this.controlsEl.innerHTML = `
          <div><strong>WASD</strong> : Jalan &nbsp;|&nbsp; <strong>Shift</strong> : Lari &nbsp;|&nbsp; <strong>Spasi</strong> : Lompat</div>
          <div><strong>E</strong> : Naik Sepeda &nbsp;|&nbsp; <strong>B</strong> : Panggil Sepeda &nbsp;|&nbsp; <strong>T</strong> : Percepat Waktu</div>
          <div><strong>Mouse</strong> : Kamera &nbsp;|&nbsp; <strong>R</strong> : Ke Depan Rumah &nbsp;|&nbsp; <strong>1/2/3</strong> : Grafis</div>
        `;
      }
    }
  }
}
