import type { CameraViewMode } from '../config/balance';
import type { NeedsSystem } from '../systems/NeedsSystem';

export class NeedsHud {
  private container: HTMLDivElement;
  private locationBadge: HTMLSpanElement;
  private energyFill: HTMLDivElement;
  private energyValue: HTMLSpanElement;
  private hungerFill: HTMLDivElement;
  private hungerValue: HTMLSpanElement;
  private thirstFill: HTMLDivElement;
  private thirstValue: HTMLSpanElement;
  private povLabel: HTMLDivElement;
  private warningBox: HTMLDivElement;
  private toastEl: HTMLDivElement;
  private fadeOverlay: HTMLDivElement;
  private toastTimeout: number | null = null;
  private fadeTimeout: number | null = null;

  constructor() {
    this.container = document.createElement('div');
    this.container.id = 'needs-hud';
    this.container.innerHTML = `
      <div class="needs-header">
        <span class="needs-title">KEBUTUHAN • M4</span>
        <span id="needs-location" class="needs-badge">Luar Ruangan</span>
      </div>
      <div class="need-row">
        <div class="need-label-row">
          <span>Energi</span>
          <span id="need-energy-val">85%</span>
        </div>
        <div class="need-bar-bg">
          <div id="need-energy-fill" class="need-bar-fill" style="width: 85%"></div>
        </div>
      </div>
      <div class="need-row">
        <div class="need-label-row">
          <span>Kenyang</span>
          <span id="need-hunger-val">80%</span>
        </div>
        <div class="need-bar-bg">
          <div id="need-hunger-fill" class="need-bar-fill" style="width: 80%"></div>
        </div>
      </div>
      <div class="need-row">
        <div class="need-label-row">
          <span>Hidrasi</span>
          <span id="need-thirst-val">80%</span>
        </div>
        <div class="need-bar-bg">
          <div id="need-thirst-fill" class="need-bar-fill" style="width: 80%"></div>
        </div>
      </div>
      <div id="needs-pov" class="needs-pov">Kamera: Orang Ketiga [V]</div>
      <div id="needs-warning" class="needs-warning" style="display: none;"></div>
    `;
    document.body.appendChild(this.container);

    this.toastEl = document.createElement('div');
    this.toastEl.id = 'action-toast';
    document.body.appendChild(this.toastEl);

    this.fadeOverlay = document.createElement('div');
    this.fadeOverlay.id = 'screen-fade';
    document.body.appendChild(this.fadeOverlay);

    this.locationBadge = this.container.querySelector('#needs-location')!;
    this.energyFill = this.container.querySelector('#need-energy-fill')!;
    this.energyValue = this.container.querySelector('#need-energy-val')!;
    this.hungerFill = this.container.querySelector('#need-hunger-fill')!;
    this.hungerValue = this.container.querySelector('#need-hunger-val')!;
    this.thirstFill = this.container.querySelector('#need-thirst-fill')!;
    this.thirstValue = this.container.querySelector('#need-thirst-val')!;
    this.povLabel = this.container.querySelector('#needs-pov')!;
    this.warningBox = this.container.querySelector('#needs-warning')!;
  }

  private getBarColor(value: number, normalColor: string): string {
    if (value <= 25) return '#ef4444';
    if (value <= 50) return '#f59e0b';
    return normalColor;
  }

  public update(
    needs: NeedsSystem,
    isInsideHouse: boolean,
    cameraMode: CameraViewMode = 'thirdPerson'
  ): void {
    const energy = needs.getEnergy();
    const hunger = needs.getHunger();
    const thirst = needs.getThirst();

    this.locationBadge.textContent = isInsideHouse
      ? 'Dalam Rumah'
      : 'Luar Ruangan';
    this.locationBadge.classList.toggle('is-inside', isInsideHouse);

    this.energyValue.textContent = `${energy}%`;
    this.energyFill.style.width = `${energy}%`;
    this.energyFill.style.backgroundColor = this.getBarColor(energy, '#22c55e');

    this.hungerValue.textContent = `${hunger}%`;
    this.hungerFill.style.width = `${hunger}%`;
    this.hungerFill.style.backgroundColor = this.getBarColor(hunger, '#38bdf8');

    this.thirstValue.textContent = `${thirst}%`;
    this.thirstFill.style.width = `${thirst}%`;
    this.thirstFill.style.backgroundColor = this.getBarColor(thirst, '#06b6d4');

    this.povLabel.textContent =
      cameraMode === 'firstPerson'
        ? 'Kamera: Orang Pertama [V]'
        : 'Kamera: Orang Ketiga [V]';

    const warning = needs.getWarningText();
    if (warning) {
      this.warningBox.style.display = 'block';
      this.warningBox.textContent = `⚠ ${warning}`;
    } else {
      this.warningBox.style.display = 'none';
    }
  }

  public showToast(message: string, durationMs = 2800): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.add('visible');
    if (this.toastTimeout !== null) {
      window.clearTimeout(this.toastTimeout);
    }
    this.toastTimeout = window.setTimeout(() => {
      this.toastEl.classList.remove('visible');
      this.toastTimeout = null;
    }, durationMs);
  }

  public triggerFade(holdMs = 220): void {
    this.fadeOverlay.classList.add('active');
    if (this.fadeTimeout !== null) {
      window.clearTimeout(this.fadeTimeout);
    }
    this.fadeTimeout = window.setTimeout(() => {
      this.fadeOverlay.classList.remove('active');
      this.fadeTimeout = null;
    }, holdMs);
  }
}
