import type { TrickHudSnapshot } from '../systems/TrickSystem';

export class TrickHud {
  private scoreCard: HTMLDivElement;
  private totalScoreEl: HTMLSpanElement;
  private highScoreEl: HTMLSpanElement;
  private comboContainer: HTMLDivElement;
  private trickNameEl: HTMLDivElement;
  private comboPointsEl: HTMLDivElement;
  private comboChainEl: HTMLDivElement;
  private landingBannerEl: HTMLDivElement;
  private controlsGuideEl: HTMLDivElement;

  constructor() {
    // 1. Kartu Total Skor & High Score (di bawah HUD Kebutuhan kanan atas)
    this.scoreCard = document.createElement('div');
    this.scoreCard.id = 'trick-score-card';
    this.scoreCard.innerHTML = `
      <div class="trick-score-header">
        <span>ATRAKSI • M5</span>
        <span class="trick-key-badge">[K] Ke Skate Park</span>
      </div>
      <div class="trick-score-row">
        <span>Skor Total</span>
        <span id="trick-total-score" class="trick-score-val">0</span>
      </div>
      <div class="trick-score-row">
        <span>High Score</span>
        <span id="trick-high-score" class="trick-high-val">0</span>
      </div>
    `;
    document.body.appendChild(this.scoreCard);

    // 2. Pop-up Combo Aktif di Tengah Atas
    this.comboContainer = document.createElement('div');
    this.comboContainer.id = 'trick-combo-popup';
    this.comboContainer.innerHTML = `
      <div id="trick-active-name" class="trick-active-name">BACKFLIP</div>
      <div id="trick-combo-points" class="trick-combo-points">350 × 1x</div>
      <div id="trick-combo-chain" class="trick-combo-chain"></div>
    `;
    document.body.appendChild(this.comboContainer);

    // 3. Banner Pendaratan (Clean / Sketchy / Crash)
    this.landingBannerEl = document.createElement('div');
    this.landingBannerEl.id = 'trick-landing-banner';
    document.body.appendChild(this.landingBannerEl);

    // 4. Panduan Tombol Trik saat berada di Skate Park / Bersepeda
    this.controlsGuideEl = document.createElement('div');
    this.controlsGuideEl.id = 'trick-controls-guide';
    this.controlsGuideEl.innerHTML = `
      <strong>Kontrol Trik Sepeda:</strong>
      <span><b>↑/↓</b> Back/Frontflip</span> •
      <span><b>←/→</b> Barspin/360</span> •
      <span><b>Q</b> 360 Spin</span> •
      <span><b>Z</b> Superman</span> •
      <span><b>C</b> Manual</span> •
      <span><b>X</b> Grind Rail</span>
    `;
    document.body.appendChild(this.controlsGuideEl);

    this.totalScoreEl = this.scoreCard.querySelector('#trick-total-score')!;
    this.highScoreEl = this.scoreCard.querySelector('#trick-high-score')!;
    this.trickNameEl = this.comboContainer.querySelector('#trick-active-name')!;
    this.comboPointsEl = this.comboContainer.querySelector('#trick-combo-points')!;
    this.comboChainEl = this.comboContainer.querySelector('#trick-combo-chain')!;
  }

  public update(
    snapshot: TrickHudSnapshot,
    isRidingBike: boolean,
    isInsideSkatePark: boolean
  ): void {
    this.totalScoreEl.textContent = snapshot.totalScore.toLocaleString('id-ID');
    this.highScoreEl.textContent = snapshot.highScore.toLocaleString('id-ID');

    if (snapshot.pendingScore > 0) {
      this.comboContainer.classList.add('visible');
      this.trickNameEl.textContent = (
        snapshot.activeTrickLabel ??
        snapshot.comboTricks[snapshot.comboTricks.length - 1] ??
        'COMBO'
      ).toUpperCase();
      this.comboPointsEl.textContent = `${snapshot.pendingScore.toLocaleString('id-ID')} × ${snapshot.multiplier}x`;
      this.comboChainEl.textContent = snapshot.comboTricks.slice(-4).join(' + ');
    } else {
      this.comboContainer.classList.remove('visible');
    }

    if (snapshot.lastLandingBanner) {
      this.landingBannerEl.textContent = snapshot.lastLandingBanner.text;
      this.landingBannerEl.className = `visible tone-${snapshot.lastLandingBanner.tone}`;
    } else {
      this.landingBannerEl.className = '';
    }

    this.controlsGuideEl.classList.toggle(
      'visible',
      isRidingBike && isInsideSkatePark
    );
  }
}
