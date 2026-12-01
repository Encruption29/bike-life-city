import type { EventBus } from '../core/EventBus';

export interface AudioSettings {
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  muted: boolean;
}

export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private settings: AudioSettings = {
    masterVolume: 0.75,
    musicVolume: 0.45,
    sfxVolume: 0.8,
    muted: false,
  };

  private stepTimer = 0;
  private pedalTimer = 0;
  private grindTimer = 0;
  private musicBeatTimer = 0;
  private musicStep = 0;
  private inSkatePark = false;
  private paused = false;

  constructor(eventBus: EventBus, initialSettings?: Partial<AudioSettings>) {
    if (initialSettings) {
      this.settings = { ...this.settings, ...initialSettings };
    }
    this.bindEvents(eventBus);
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyVolumes();
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const master = this.settings.muted ? 0 : this.settings.masterVolume;
    this.masterGain.gain.setTargetAtTime(master, now, 0.03);
    this.musicGain.gain.setTargetAtTime(
      this.settings.musicVolume * 0.22,
      now,
      0.05
    );
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume, now, 0.03);
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  public setMasterVolume(val: number): void {
    this.settings.masterVolume = Math.max(0, Math.min(1, val));
    this.applyVolumes();
  }

  public setMusicVolume(val: number): void {
    this.settings.musicVolume = Math.max(0, Math.min(1, val));
    this.applyVolumes();
  }

  public setSfxVolume(val: number): void {
    this.settings.sfxVolume = Math.max(0, Math.min(1, val));
    this.applyVolumes();
  }

  public setMuted(muted: boolean): void {
    this.settings.muted = muted;
    this.applyVolumes();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
  }

  private bindEvents(eventBus: EventBus): void {
    eventBus.on('player:jumped', () => this.playJump());
    eventBus.on('player:landed', () => this.playLand());
    eventBus.on('bike:mounted', () => this.playBikeMount());
    eventBus.on('bike:dismounted', () => this.playUiClick(360));
    eventBus.on('bike:fallen', () => this.playCrash());
    eventBus.on('house:entered', () => this.playDoor());
    eventBus.on('house:exited', () => this.playDoor());
    eventBus.on('player:ate', () => this.playEat());
    eventBus.on('player:drank', () => this.playDrink());
    eventBus.on('player:slept', () => this.playSleepChime());
    eventBus.on('trick:performed', ({ multiplier }) =>
      this.playTrickChime(multiplier)
    );
    eventBus.on('trick:landed', ({ rating }) =>
      this.playTrickLand(rating === 'Clean')
    );
    eventBus.on('trick:crashed', () => this.playCrash());
    eventBus.on('combat:playerAttacked', ({ comboStep, hitConnected }) => {
      if (!hitConnected) this.playPunchWhoosh(comboStep);
    });
    eventBus.on('combat:npcHit', ({ comboStep }) =>
      this.playPunchImpact(comboStep)
    );
    eventBus.on('combat:npcKnockedOut', () => this.playKoChime());
    eventBus.on('combat:playerDamaged', () => this.playPunchImpact(2));
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    gainPeak: number,
    target: 'sfx' | 'music' = 'sfx',
    delay = 0
  ): void {
    if (!this.ctx || !this.sfxGain || !this.musicGain) return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, freqEnd),
        now + duration
      );
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.02, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(target === 'music' ? this.musicGain : this.sfxGain);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playUiClick(freq = 540): void {
    this.unlock();
    this.playTone(freq, freq * 1.25, 0.07, 'triangle', 0.25);
  }

  public playFootstep(sprinting: boolean): void {
    const base = sprinting ? 135 : 105;
    this.playTone(
      base + Math.random() * 25,
      55,
      0.065,
      'triangle',
      sprinting ? 0.16 : 0.11
    );
  }

  public playJump(): void {
    this.playTone(180, 420, 0.16, 'sine', 0.24);
  }

  public playLand(): void {
    this.playTone(130, 48, 0.14, 'triangle', 0.28);
  }

  public playBikeMount(): void {
    this.playTone(320, 480, 0.09, 'triangle', 0.2);
    this.playTone(520, 660, 0.09, 'sine', 0.18, 'sfx', 0.07);
  }

  public playCrash(): void {
    this.playTone(160, 38, 0.34, 'sawtooth', 0.42);
    this.playTone(95, 32, 0.38, 'square', 0.26);
  }

  public playDoor(): void {
    this.playTone(210, 140, 0.16, 'triangle', 0.24);
    this.playTone(150, 240, 0.16, 'triangle', 0.2, 'sfx', 0.14);
  }

  public playEat(): void {
    this.playTone(340, 210, 0.08, 'square', 0.16);
    this.playTone(390, 230, 0.08, 'square', 0.16, 'sfx', 0.11);
    this.playTone(460, 580, 0.14, 'sine', 0.2, 'sfx', 0.22);
  }

  public playDrink(): void {
    this.playTone(280, 520, 0.11, 'sine', 0.22);
    this.playTone(320, 610, 0.12, 'sine', 0.22, 'sfx', 0.12);
  }

  public playSleepChime(): void {
    const notes = [392.0, 493.88, 587.33, 783.99];
    notes.forEach((n, idx) => {
      this.playTone(n, n, 0.45, 'sine', 0.22, 'sfx', idx * 0.14);
    });
  }

  public playTrickChime(multiplier: number): void {
    const base = 440 + Math.min(6, multiplier) * 55;
    this.playTone(base, base * 1.25, 0.14, 'triangle', 0.24);
  }

  public playTrickLand(clean: boolean): void {
    if (clean) {
      this.playTone(523.25, 523.25, 0.18, 'triangle', 0.26);
      this.playTone(659.25, 659.25, 0.22, 'triangle', 0.26, 'sfx', 0.08);
      this.playTone(783.99, 783.99, 0.28, 'sine', 0.28, 'sfx', 0.16);
    } else {
      this.playTone(330, 293.66, 0.2, 'triangle', 0.22);
    }
  }

  public playPunchWhoosh(step: number): void {
    const start = step === 3 ? 280 : 220;
    this.playTone(start, 85, 0.12, 'sine', 0.22);
  }

  public playPunchImpact(step: number): void {
    const punchFreq = step === 3 ? 175 : 145;
    this.playTone(punchFreq, 42, 0.18, 'sawtooth', 0.38);
    this.playTone(95, 36, 0.2, 'triangle', 0.35);
  }

  public playKoChime(): void {
    this.playTone(587.33, 587.33, 0.12, 'sine', 0.24);
    this.playTone(880, 880, 0.24, 'sine', 0.24, 'sfx', 0.1);
  }

  public update(
    dt: number,
    state: {
      isWalking: boolean;
      isSprinting: boolean;
      isRidingBike: boolean;
      bikeSpeed: number;
      isGrinding: boolean;
      inSkatePark: boolean;
    }
  ): void {
    this.inSkatePark = state.inSkatePark;
    if (this.paused || !this.ctx || this.ctx.state !== 'running') return;

    // 1. Suara langkah kaki saat jalan/lari
    if (!state.isRidingBike && state.isWalking) {
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        this.playFootstep(state.isSprinting);
        this.stepTimer = state.isSprinting ? 0.27 : 0.44;
      }
    } else {
      this.stepTimer = 0.08;
    }

    // 2. Suara rantai sepeda & gesekan rail grind
    if (state.isRidingBike && state.isGrinding) {
      this.grindTimer -= dt;
      if (this.grindTimer <= 0) {
        this.playTone(
          1150 + Math.random() * 450,
          900 + Math.random() * 300,
          0.07,
          'sawtooth',
          0.11
        );
        this.grindTimer = 0.075;
      }
    } else if (state.isRidingBike && state.bikeSpeed > 2.2) {
      this.pedalTimer -= dt;
      if (this.pedalTimer <= 0) {
        this.playTone(720, 620, 0.03, 'triangle', 0.05);
        this.pedalTimer = Math.max(0.14, 0.55 - state.bikeSpeed * 0.025);
      }
    }

    // 3. Musik latar lo-fi / skate-chill prosedural lembut
    this.musicBeatTimer -= dt;
    if (this.musicBeatTimer <= 0) {
      const cityChords = [
        [261.63, 329.63, 392.0], // Cmaj
        [220.0, 261.63, 329.63],  // Am
        [174.61, 220.0, 261.63],  // Fmaj
        [196.0, 246.94, 293.66],  // G
      ];
      const skateChords = [
        [293.66, 349.23, 440.0],  // Dm
        [220.0, 261.63, 329.63],  // Am
        [246.94, 293.66, 392.0],  // G/B
        [261.63, 329.63, 392.0],  // C
      ];

      const progression = this.inSkatePark ? skateChords : cityChords;
      const chord = progression[this.musicStep % progression.length];
      const beatDuration = this.inSkatePark ? 1.45 : 1.85;

      this.playTone(chord[0] * 0.5, chord[0] * 0.5, beatDuration * 0.9, 'sine', 0.35, 'music');
      this.playTone(chord[1], chord[1], beatDuration * 0.75, 'triangle', 0.22, 'music', 0.08);
      this.playTone(chord[2], chord[2], beatDuration * 0.75, 'sine', 0.2, 'music', 0.16);

      this.musicStep++;
      this.musicBeatTimer = beatDuration;
    }
  }

  public playCarHorn(): void {
    this.playTone(392.0, 392.0, 0.11, 'sawtooth', 0.12);
    this.playTone(493.88, 493.88, 0.14, 'sawtooth', 0.12, 'sfx', 0.13);
  }

}
