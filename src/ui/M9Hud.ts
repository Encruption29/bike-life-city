import type { ActiveDeliveryMission } from '../systems/DeliverySystem';
import type { WeatherKind } from '../systems/WeatherSystem';

export class M9Hud {
  private container: HTMLDivElement;
  private moneyEl: HTMLSpanElement;
  private weatherEl: HTMLSpanElement;
  private wantedEl: HTMLSpanElement;
  private missionBox: HTMLDivElement;
  private missionTitleEl: HTMLDivElement;
  private missionMetaEl: HTMLDivElement;

  constructor() {
    this.container = document.createElement('div');
    this.container.id = 'm9-status-hud';
    this.container.innerHTML = `
      <div class="m9-pill-row">
        <div class="m9-pill money">
          <span class="m9-lbl">SALDO</span>
          <span id="m9-money-val">Rp 50.000</span>
        </div>
        <div class="m9-pill weather">
          <span class="m9-lbl">CUACA [U]</span>
          <span id="m9-weather-val">Cerah</span>
        </div>
        <div class="m9-pill wanted" id="m9-wanted-pill" style="display:none;">
          <span class="m9-lbl">WANTED</span>
          <span id="m9-wanted-val">★</span>
        </div>
      </div>
      <div class="m9-mission-card" id="m9-mission-box" style="display:none;">
        <div class="m9-mission-title" id="m9-mission-title">Misi Kurir Aktif</div>
        <div class="m9-mission-meta" id="m9-mission-meta">Tujuan: -</div>
      </div>
    `;
    document.body.appendChild(this.container);

    this.moneyEl = this.container.querySelector('#m9-money-val')!;
    this.weatherEl = this.container.querySelector('#m9-weather-val')!;
    this.wantedEl = this.container.querySelector('#m9-wanted-val')!;
    this.missionBox = this.container.querySelector('#m9-mission-box')!;
    this.missionTitleEl = this.container.querySelector('#m9-mission-title')!;
    this.missionMetaEl = this.container.querySelector('#m9-mission-meta')!;
  }

  public update(state: {
    moneyFormatted: string;
    weather: WeatherKind;
    wantedStars: number;
    mission: ActiveDeliveryMission | null;
  }): void {
    this.moneyEl.textContent = state.moneyFormatted;
    this.weatherEl.textContent =
      state.weather === 'Hujan' ? 'Hujan (Licin)' : 'Cerah';

    const wantedPill = this.container.querySelector(
      '#m9-wanted-pill'
    ) as HTMLDivElement;
    if (state.wantedStars > 0) {
      wantedPill.style.display = 'flex';
      this.wantedEl.textContent = '★'.repeat(state.wantedStars);
    } else {
      wantedPill.style.display = 'none';
    }

    if (state.mission) {
      this.missionBox.style.display = 'block';
      this.missionTitleEl.textContent = `KURIR: ${state.mission.label} (+Rp ${state.mission.reward.toLocaleString('id-ID')})`;
      this.missionMetaEl.textContent = `Jarak: ${state.mission.distanceMeters} m • Sisa Waktu: ${Math.ceil(
        state.mission.timeRemaining
      )} dtk`;
    } else {
      this.missionBox.style.display = 'none';
    }
  }
}
