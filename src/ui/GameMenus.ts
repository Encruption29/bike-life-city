import type { GameSettingsData, SaveGameData } from '../core/SaveSystem';

export interface GameMenusCallbacks {
  onStartNewGame: () => void;
  onContinueSave: () => void;
  onResumeGame: () => void;
  onManualSave: () => void;
  onSettingsChanged: (settings: GameSettingsData) => void;
}

const TUTORIAL_STEPS = [
  {
    step: '1 / 5 • Bergerak & Kamera',
    text: 'Klik layar untuk mengunci kamera, gunakan <strong>WASD</strong> untuk berjalan, <strong>Shift</strong> berlari, dan <strong>Spasi</strong> melompat.',
  },
  {
    step: '2 / 5 • Rumah & Kebutuhan',
    text: 'Tekan <strong>E</strong> di pintu rumahmu untuk masuk. Gunakan kulkas untuk makan/minum dan kasur untuk tidur memulihkan energi.',
  },
  {
    step: '3 / 5 • Bersepeda',
    text: 'Dekati sepedamu (atau tekan <strong>B</strong> memanggilnya), lalu tekan <strong>E</strong> untuk naik. Kayuh dengan <strong>W</strong>, rem <strong>S</strong>, miring <strong>A/D</strong>.',
  },
  {
    step: '4 / 5 • Atraksi Skate Park',
    text: 'Tekan <strong>K</strong> menuju Skate Park! Tahan <strong>Spasi</strong> lalu lepas untuk melompat, kombinasikan arah / <strong>X</strong> (Grind) / <strong>C</strong> (Manual).',
  },
  {
    step: '5 / 5 • Warga, Pertarungan & Peta',
    text: 'Tekan <strong>E</strong> mengobrol dengan warga, <strong>F / Klik Kiri</strong> untuk kombo pukulan 3-hit, <strong>M</strong> buka peta kota, dan <strong>Esc</strong> menu jeda.',
  },
];

export class GameMenus {
  private mainMenuOverlay: HTMLDivElement;
  private pauseOverlay: HTMLDivElement;
  private settingsModal: HTMLDivElement;
  private controlsModal: HTMLDivElement;
  private tutorialBanner: HTMLDivElement;
  private continueBtn: HTMLButtonElement;
  private continueMeta: HTMLSpanElement;

  private isMainMenuActive = true;
  private isPaused = false;
  private tutorialIndex = 0;
  private tutorialDismissed = false;
  private settings: GameSettingsData;
  private callbacks: GameMenusCallbacks;

  constructor(
    initialSettings: GameSettingsData,
    savedData: SaveGameData | null,
    callbacks: GameMenusCallbacks
  ) {
    this.settings = initialSettings;
    this.callbacks = callbacks;

    // 1. MENU UTAMA
    this.mainMenuOverlay = document.createElement('div');
    this.mainMenuOverlay.id = 'main-menu-overlay';
    this.mainMenuOverlay.className = 'menu-backdrop visible';
    this.mainMenuOverlay.innerHTML = `
      <div class="menu-card main-menu-card">
        <div class="menu-brand">OPEN-WORLD BMX & DAILY LIFE SIMULATOR</div>
        <h1 class="menu-title">BIKE LIFE CITY</h1>
        <p class="menu-subtitle">Jelajahi kota, jalani rutinitas harian, dan kuasai kombo trik sepeda di Skate Park.</p>
        <div class="menu-btn-stack">
          <button id="btn-menu-continue" class="menu-btn primary" type="button">
            <span>Lanjutkan Game</span>
            <span id="menu-continue-meta" class="btn-meta"></span>
          </button>
          <button id="btn-menu-new" class="menu-btn" type="button">Mulai Game Baru</button>
          <button id="btn-menu-settings" class="menu-btn" type="button">Pengaturan Grafis & Audio</button>
          <button id="btn-menu-controls" class="menu-btn" type="button">Panduan Kontrol</button>
        </div>
      </div>
    `;
    document.body.appendChild(this.mainMenuOverlay);

    this.continueBtn = this.mainMenuOverlay.querySelector('#btn-menu-continue')!;
    this.continueMeta = this.mainMenuOverlay.querySelector('#menu-continue-meta')!;
    this.refreshSaveMeta(savedData);

    // 2. MENU JEDA (ESC)
    this.pauseOverlay = document.createElement('div');
    this.pauseOverlay.id = 'pause-menu-overlay';
    this.pauseOverlay.className = 'menu-backdrop';
    this.pauseOverlay.innerHTML = `
      <div class="menu-card">
        <div class="menu-brand">SIMULASI DIJEDA</div>
        <h2 class="menu-heading">MENU JEDA</h2>
        <div class="menu-btn-stack">
          <button id="btn-pause-resume" class="menu-btn primary" type="button">Lanjutkan Bermain [Esc]</button>
          <button id="btn-pause-save" class="menu-btn" type="button">Simpan Progres Sekarang</button>
          <button id="btn-pause-settings" class="menu-btn" type="button">Pengaturan</button>
          <button id="btn-pause-controls" class="menu-btn" type="button">Panduan Kontrol</button>
          <button id="btn-pause-main" class="menu-btn danger" type="button">Kembali ke Menu Utama</button>
        </div>
      </div>
    `;
    document.body.appendChild(this.pauseOverlay);

    // 3. MODAL PENGATURAN
    this.settingsModal = document.createElement('div');
    this.settingsModal.id = 'settings-modal-overlay';
    this.settingsModal.className = 'menu-backdrop sub-modal';
    this.settingsModal.innerHTML = `
      <div class="menu-card wide">
        <h2 class="menu-heading">PENGATURAN</h2>
        <div class="settings-grid">
          <label class="setting-row">
            <span>Kualitas Grafis</span>
            <select id="set-quality">
              <option value="low">Rendah (Performa Maksimal)</option>
              <option value="medium">Sedang (Seimbang)</option>
              <option value="high">Tinggi (Bayangan Penuh)</option>
            </select>
          </label>
          <label class="setting-row">
            <span>Volume Utama (<strong id="val-master">75%</strong>)</span>
            <input id="set-master" type="range" min="0" max="100" value="75" />
          </label>
          <label class="setting-row">
            <span>Volume Musik Latar (<strong id="val-music">45%</strong>)</span>
            <input id="set-music" type="range" min="0" max="100" value="45" />
          </label>
          <label class="setting-row">
            <span>Volume Efek Suara (<strong id="val-sfx">80%</strong>)</span>
            <input id="set-sfx" type="range" min="0" max="100" value="80" />
          </label>
          <label class="setting-row">
            <span>Sensitivitas Kamera (<strong id="val-sens">1.0x</strong>)</span>
            <input id="set-sens" type="range" min="40" max="200" value="100" />
          </label>
        </div>
        <button id="btn-settings-close" class="menu-btn primary" type="button" style="margin-top: 16px;">Selesai</button>
      </div>
    `;
    document.body.appendChild(this.settingsModal);

    // 4. MODAL KONTROL
    this.controlsModal = document.createElement('div');
    this.controlsModal.id = 'controls-modal-overlay';
    this.controlsModal.className = 'menu-backdrop sub-modal';
    this.controlsModal.innerHTML = `
      <div class="menu-card wide">
        <h2 class="menu-heading">PANDUAN KONTROL</h2>
        <div class="controls-columns">
          <div>
            <h4>Jalan Kaki & Interaksi</h4>
            <ul>
              <li><strong>WASD</strong> : Jalan & arah gerak</li>
              <li><strong>Shift</strong> : Lari cepat (sprint)</li>
              <li><strong>Spasi</strong> : Lompat</li>
              <li><strong>E</strong> : Masuk rumah, makan, tidur, bicara NPC, naik sepeda</li>
              <li><strong>F / Klik Kiri</strong> : Pukulan Combo 3-Hit</li>
              <li><strong>B</strong> : Panggil sepeda ke dekatmu</li>
            </ul>
          </div>
          <div>
            <h4>Bersepeda, Trik & Peta</h4>
            <ul>
              <li><strong>W / S</strong> : Kayuh maju / Rem & mundur</li>
              <li><strong>A / D</strong> : Belok & miringkan sepeda</li>
              <li><strong>Spasi (Tahan-Lepas)</strong> : Bunny hop + arah untuk Flip/Spin</li>
              <li><strong>X / C</strong> : Rail Grind / Wheelie Manual</li>
              <li><strong>K / V / M</strong> : Ke Skate Park / Ganti Kamera / Peta Kota</li>
              <li><strong>T / Esc</strong> : Percepat Waktu / Menu Jeda</li>
            </ul>
          </div>
        </div>
        <button id="btn-controls-close" class="menu-btn primary" type="button" style="margin-top: 16px;">Tutup</button>
      </div>
    `;
    document.body.appendChild(this.controlsModal);

    // 5. BANNER TUTORIAL SINGKAT DI ATAS LAYAR
    this.tutorialBanner = document.createElement('div');
    this.tutorialBanner.id = 'tutorial-banner';
    this.tutorialBanner.innerHTML = `
      <div class="tut-header">
        <span id="tut-step-label">1 / 5 • Bergerak</span>
        <div class="tut-actions">
          <button id="tut-next-btn" type="button">Lanjut</button>
          <button id="tut-skip-btn" type="button">Tutup [H]</button>
        </div>
      </div>
      <p id="tut-body-text"></p>
    `;
    document.body.appendChild(this.tutorialBanner);

    this.bindUiEvents();
    this.syncSettingsControls();
    this.renderTutorial();
  }

  public refreshSaveMeta(savedData: SaveGameData | null): void {
    if (savedData) {
      this.continueBtn.style.display = 'flex';
      const h = Math.floor(savedData.hour).toString().padStart(2, '0');
      const m = Math.floor((savedData.hour % 1) * 60)
        .toString()
        .padStart(2, '0');
      this.continueMeta.textContent = `Hari ke-${savedData.day} (${h}:${m}) • ${savedData.zoneName}`;
    } else {
      this.continueBtn.style.display = 'none';
    }
  }

  private bindUiEvents(): void {
    this.continueBtn.addEventListener('click', () => {
      this.hideMainMenu();
      this.callbacks.onContinueSave();
    });

    this.mainMenuOverlay
      .querySelector('#btn-menu-new')!
      .addEventListener('click', () => {
        this.hideMainMenu();
        this.callbacks.onStartNewGame();
      });

    this.mainMenuOverlay
      .querySelector('#btn-menu-settings')!
      .addEventListener('click', () => this.settingsModal.classList.add('visible'));

    this.mainMenuOverlay
      .querySelector('#btn-menu-controls')!
      .addEventListener('click', () => this.controlsModal.classList.add('visible'));

    this.pauseOverlay
      .querySelector('#btn-pause-resume')!
      .addEventListener('click', () => {
        this.setPaused(false);
        this.callbacks.onResumeGame();
      });

    this.pauseOverlay
      .querySelector('#btn-pause-save')!
      .addEventListener('click', () => {
        this.callbacks.onManualSave();
      });

    this.pauseOverlay
      .querySelector('#btn-pause-settings')!
      .addEventListener('click', () => this.settingsModal.classList.add('visible'));

    this.pauseOverlay
      .querySelector('#btn-pause-controls')!
      .addEventListener('click', () => this.controlsModal.classList.add('visible'));

    this.pauseOverlay
      .querySelector('#btn-pause-main')!
      .addEventListener('click', () => {
        this.setPaused(false);
        this.showMainMenu();
      });

    this.settingsModal
      .querySelector('#btn-settings-close')!
      .addEventListener('click', () =>
        this.settingsModal.classList.remove('visible')
      );

    this.controlsModal
      .querySelector('#btn-controls-close')!
      .addEventListener('click', () =>
        this.controlsModal.classList.remove('visible')
      );

    const qSelect = this.settingsModal.querySelector(
      '#set-quality'
    ) as HTMLSelectElement;
    const mSlider = this.settingsModal.querySelector(
      '#set-master'
    ) as HTMLInputElement;
    const muSlider = this.settingsModal.querySelector(
      '#set-music'
    ) as HTMLInputElement;
    const sfxSlider = this.settingsModal.querySelector(
      '#set-sfx'
    ) as HTMLInputElement;
    const sensSlider = this.settingsModal.querySelector(
      '#set-sens'
    ) as HTMLInputElement;

    const handleChange = () => {
      this.settings = {
        quality: qSelect.value as 'low' | 'medium' | 'high',
        audio: {
          masterVolume: Number(mSlider.value) / 100,
          musicVolume: Number(muSlider.value) / 100,
          sfxVolume: Number(sfxSlider.value) / 100,
          muted: false,
        },
        mouseSensitivity: Number(sensSlider.value) / 100,
      };
      this.syncSettingsControls();
      this.callbacks.onSettingsChanged(this.settings);
    };

    qSelect.addEventListener('change', handleChange);
    mSlider.addEventListener('input', handleChange);
    muSlider.addEventListener('input', handleChange);
    sfxSlider.addEventListener('input', handleChange);
    sensSlider.addEventListener('input', handleChange);

    this.tutorialBanner
      .querySelector('#tut-next-btn')!
      .addEventListener('click', () => this.advanceTutorial());

    this.tutorialBanner
      .querySelector('#tut-skip-btn')!
      .addEventListener('click', () => this.dismissTutorial());
  }

  public syncSettingsControls(updated?: GameSettingsData): void {
    if (updated) this.settings = updated;
    const qSelect = this.settingsModal.querySelector(
      '#set-quality'
    ) as HTMLSelectElement;
    const mSlider = this.settingsModal.querySelector(
      '#set-master'
    ) as HTMLInputElement;
    const muSlider = this.settingsModal.querySelector(
      '#set-music'
    ) as HTMLInputElement;
    const sfxSlider = this.settingsModal.querySelector(
      '#set-sfx'
    ) as HTMLInputElement;
    const sensSlider = this.settingsModal.querySelector(
      '#set-sens'
    ) as HTMLInputElement;

    qSelect.value = this.settings.quality;
    mSlider.value = String(Math.round(this.settings.audio.masterVolume * 100));
    muSlider.value = String(Math.round(this.settings.audio.musicVolume * 100));
    sfxSlider.value = String(Math.round(this.settings.audio.sfxVolume * 100));
    sensSlider.value = String(Math.round(this.settings.mouseSensitivity * 100));

    this.settingsModal.querySelector('#val-master')!.textContent = `${mSlider.value}%`;
    this.settingsModal.querySelector('#val-music')!.textContent = `${muSlider.value}%`;
    this.settingsModal.querySelector('#val-sfx')!.textContent = `${sfxSlider.value}%`;
    this.settingsModal.querySelector('#val-sens')!.textContent = `${this.settings.mouseSensitivity.toFixed(1)}x`;
  }

  public showMainMenu(): void {
    this.isMainMenuActive = true;
    this.mainMenuOverlay.classList.add('visible');
    this.tutorialBanner.classList.remove('visible');
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
  }

  public hideMainMenu(): void {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.isMainMenuActive = false;
    this.mainMenuOverlay.classList.remove('visible');
    if (!this.tutorialDismissed) {
      this.tutorialBanner.classList.add('visible');
    }
  }

  public isBlockingGameplay(): boolean {
    return this.isMainMenuActive || this.isPaused;
  }

  public isGamePaused(): boolean {
    return this.isPaused;
  }

  public setPaused(paused: boolean): void {
    if (!paused && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (this.isMainMenuActive) return;
    this.isPaused = paused;
    this.pauseOverlay.classList.toggle('visible', paused);
    if (!paused) {
      this.settingsModal.classList.remove('visible');
      this.controlsModal.classList.remove('visible');
    } else if (document.pointerLockElement) {
      document.exitPointerLock();
    }
  }

  public togglePause(): boolean {
    if (this.isMainMenuActive) return false;
    if (this.settingsModal.classList.contains('visible')) {
      this.settingsModal.classList.remove('visible');
      return true;
    }
    if (this.controlsModal.classList.contains('visible')) {
      this.controlsModal.classList.remove('visible');
      return true;
    }
    this.setPaused(!this.isPaused);
    return this.isPaused;
  }

  public advanceTutorial(): void {
    if (this.tutorialDismissed) return;
    if (this.tutorialIndex < TUTORIAL_STEPS.length - 1) {
      this.tutorialIndex++;
      this.renderTutorial();
    } else {
      this.dismissTutorial();
    }
  }

  public notifyTutorialCondition(stepIndex: number): void {
    if (this.tutorialDismissed || this.isMainMenuActive) return;
    if (this.tutorialIndex === stepIndex) {
      this.advanceTutorial();
    }
  }

  public dismissTutorial(): void {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.tutorialDismissed = true;
    this.tutorialBanner.classList.remove('visible');
  }

  private renderTutorial(): void {
    const item = TUTORIAL_STEPS[this.tutorialIndex];
    this.tutorialBanner.querySelector('#tut-step-label')!.textContent = item.step;
    this.tutorialBanner.querySelector('#tut-body-text')!.innerHTML = item.text;
    const nextBtn = this.tutorialBanner.querySelector('#tut-next-btn')!;
    nextBtn.textContent =
      this.tutorialIndex === TUTORIAL_STEPS.length - 1 ? 'Selesai' : 'Lanjut';
  }
}
