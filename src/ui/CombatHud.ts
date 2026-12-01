import type { CombatSnapshot } from '../systems/CombatSystem';

export class CombatHud {
  private panel: HTMLDivElement;
  private hpText: HTMLSpanElement;
  private hpFill: HTMLDivElement;
  private comboRow: HTMLDivElement;
  private comboBadge: HTMLSpanElement;
  private targetBox: HTMLDivElement;
  private targetName: HTMLSpanElement;
  private targetHpText: HTMLSpanElement;
  private targetFill: HTMLDivElement;
  private hurtOverlay: HTMLDivElement;
  private koOverlay: HTMLDivElement;
  private koTimerText: HTMLParagraphElement;

  constructor() {
    this.panel = document.createElement('div');
    this.panel.id = 'combat-hud-panel';
    this.panel.innerHTML = `
      <div class="combat-hud-header">
        <span class="combat-hud-title">PERTARUNGAN • M7</span>
        <span class="combat-hud-key">[F / Klik Kiri] Pukul</span>
      </div>
      <div class="combat-bar-label">
        <span>HP Pemain</span>
        <span id="combat-player-hp-text">100 / 100</span>
      </div>
      <div class="combat-bar-track">
        <div id="combat-player-hp-fill" class="combat-bar-fill"></div>
      </div>
      <div id="combat-combo-row" class="combat-combo-row">
        <span id="combat-combo-badge" class="combat-combo-badge">Siap Bertarung</span>
      </div>
      <div id="combat-target-box" class="combat-target-box" style="display: none;">
        <div class="combat-bar-label">
          <span id="combat-target-name">Lawan</span>
          <span id="combat-target-hp-text">100 HP</span>
        </div>
        <div class="combat-bar-track small">
          <div id="combat-target-hp-fill" class="combat-bar-fill enemy"></div>
        </div>
      </div>
    `;
    document.body.appendChild(this.panel);

    this.hurtOverlay = document.createElement('div');
    this.hurtOverlay.id = 'combat-hurt-overlay';
    document.body.appendChild(this.hurtOverlay);

    this.koOverlay = document.createElement('div');
    this.koOverlay.id = 'combat-ko-overlay';
    this.koOverlay.innerHTML = `
      <div class="combat-ko-card">
        <h2>KNOCKED OUT</h2>
        <p id="combat-ko-timer">Memulihkan diri dalam 4.0 detik...</p>
      </div>
    `;
    document.body.appendChild(this.koOverlay);

    this.hpText = this.panel.querySelector('#combat-player-hp-text')!;
    this.hpFill = this.panel.querySelector('#combat-player-hp-fill')!;
    this.comboRow = this.panel.querySelector('#combat-combo-row')!;
    this.comboBadge = this.panel.querySelector('#combat-combo-badge')!;
    this.targetBox = this.panel.querySelector('#combat-target-box')!;
    this.targetName = this.panel.querySelector('#combat-target-name')!;
    this.targetHpText = this.panel.querySelector('#combat-target-hp-text')!;
    this.targetFill = this.panel.querySelector('#combat-target-hp-fill')!;
    this.koTimerText = this.koOverlay.querySelector('#combat-ko-timer')!;
  }

  public update(snap: CombatSnapshot, isRidingBike: boolean): void {
    const hpPct = Math.max(
      0,
      Math.min(100, (snap.playerHp / snap.playerMaxHp) * 100)
    );
    this.hpText.textContent = `${snap.playerHp} / ${snap.playerMaxHp}`;
    this.hpFill.style.width = `${hpPct}%`;

    if (hpPct > 50) {
      this.hpFill.style.background = '#22c55e';
    } else if (hpPct > 25) {
      this.hpFill.style.background = '#eab308';
    } else {
      this.hpFill.style.background = '#ef4444';
    }

    if (snap.comboStep > 0) {
      const labels = [
        '',
        'COMBO 1/3 • JAB (22 DMG)',
        'COMBO 2/3 • HOOK (30 DMG)',
        'COMBO 3/3 • UPPERCUT FINISHER (48 DMG)',
      ];
      this.comboBadge.textContent = labels[snap.comboStep] ?? 'COMBO';
      this.comboRow.classList.add('active');
    } else if (snap.activeHostilesCount > 0) {
      this.comboBadge.textContent = `Waspada: ${snap.activeHostilesCount} Warga Melawan!`;
      this.comboRow.classList.add('hostile');
      this.comboRow.classList.remove('active');
    } else {
      this.comboBadge.textContent = isRidingBike
        ? 'Turun sepeda [E] untuk bertarung'
        : 'Combo 3-Hit Siap';
      this.comboRow.classList.remove('active', 'hostile');
    }

    if (snap.targetName) {
      this.targetBox.style.display = 'block';
      this.targetName.textContent = snap.targetName;
      this.targetHpText.textContent = `${snap.targetHp} HP`;
      this.targetFill.style.width = `${Math.max(
        0,
        (snap.targetHp / snap.targetMaxHp) * 100
      )}%`;
    } else {
      this.targetBox.style.display = 'none';
    }

    this.hurtOverlay.style.opacity = snap.hurtFlashAlpha.toFixed(2);

    if (snap.isKnockedOut) {
      this.koOverlay.classList.add('visible');
      this.koTimerText.textContent = `Memulihkan diri dalam ${snap.knockoutRemainingSec.toFixed(
        1
      )} detik...`;
    } else {
      this.koOverlay.classList.remove('visible');
    }
  }
}
