import * as THREE from 'three';
import { TRICK_BALANCE } from '../config/balance';
import { DEFAULT_CONTROLS, TRICK_CONTROLS } from '../config/controls';
import type { InputManager } from '../core/InputManager';
import type { EventBus } from '../core/EventBus';
import type { Bike } from '../entities/Bike';
import type { GrindRailDef, SkatePark } from '../world/SkatePark';

interface TrickParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export interface TrickHudSnapshot {
  totalScore: number;
  highScore: number;
  pendingScore: number;
  multiplier: number;
  comboTricks: string[];
  activeTrickLabel: string | null;
  lastLandingBanner: {
    text: string;
    points: number;
    tone: 'clean' | 'sketchy' | 'crash';
  } | null;
  nearRailLabel: string | null;
  isGrinding: boolean;
}

export class TrickSystem {
  private eventBus: EventBus;
  private totalScore = 0;
  private highScore = 0;

  private pendingScore = 0;
  private multiplier = 1;
  private comboTricks: string[] = [];
  private activeTrickLabel: string | null = null;

  private trickPitch = 0;
  private trickYaw = 0;
  private trickRoll = 0;
  private barspinYaw = 0;
  private flipAccumRad = 0;
  private spinAccumRad = 0;
  private barspinAccumRad = 0;

  private lastSpinTapDir = 0;
  private lastSpinTapTimer = 0;

  private activeRail: GrindRailDef | null = null;
  private railProgress = 0;
  private railDirSign = 1;
  private railSpeed = 8.0;
  private railScoreAccum = 0;
  private nearRailLabel: string | null = null;

  private isManual = false;
  private manualScoreAccum = 0;
  private wasGrounded = true;

  private landingBannerTimer = 0;
  private lastLandingBanner: TrickHudSnapshot['lastLandingBanner'] = null;

  private particles: TrickParticle[] = [];
  private sparkTimer = 0;

  constructor(scene: THREE.Scene, eventBus: EventBus) {
    this.eventBus = eventBus;
    this.highScore = this.loadHighScore();
    this.initParticles(scene);
  }

  private loadHighScore(): number {
    try {
      const raw = window.localStorage.getItem(TRICK_BALANCE.storageKey);
      const parsed = Number(raw);
      return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
    } catch {
      return 0;
    }
  }

  private saveHighScore(score: number): void {
    try {
      window.localStorage.setItem(TRICK_BALANCE.storageKey, String(score));
    } catch {
      // Abaikan jika storage diblokir
    }
  }

  private initParticles(scene: THREE.Scene): void {
    const geo = new THREE.BoxGeometry(0.09, 0.09, 0.09);
    for (let i = 0; i < 48; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.4,
      });
    }
  }

  private emitParticles(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
    speedScale: number
  ): void {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.life <= 0) {
        p.mesh.position.set(x, y, z);
        (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
        p.mesh.visible = true;
        p.vel.set(
          (Math.random() - 0.5) * 3.2 * speedScale,
          (1.2 + Math.random() * 2.4) * speedScale,
          (Math.random() - 0.5) * 3.2 * speedScale
        );
        p.maxLife = 0.25 + Math.random() * 0.25;
        p.life = p.maxLife;
        spawned++;
        if (spawned >= count) break;
      }
    }
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      if (p.life > 0) {
        p.life -= dt;
        if (p.life <= 0) {
          p.mesh.visible = false;
          continue;
        }
        p.vel.y -= 12 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        const s = Math.max(0.1, p.life / p.maxLife);
        p.mesh.scale.setScalar(s);
      }
    }
  }

  private registerTrick(name: string, basePoints: number): void {
    const lastTrick =
      this.comboTricks.length > 0
        ? this.comboTricks[this.comboTricks.length - 1]
        : null;

    if (this.comboTricks.length === 0) {
      this.multiplier = 1;
    } else if (lastTrick !== name) {
      this.multiplier += 1;
    } else {
      this.multiplier += 0.5;
    }

    this.comboTricks.push(name);
    this.pendingScore += Math.round(basePoints);
    this.activeTrickLabel = name;

    this.eventBus.emit('trick:performed', {
      name,
      points: basePoints,
      multiplier: this.multiplier,
    });
  }

  private findClosestRail(
    bikePos: { x: number; y: number; z: number },
    skatePark: SkatePark
  ): { rail: GrindRailDef; t: number; point: THREE.Vector3; dist: number } | null {
    const p = new THREE.Vector3(bikePos.x, bikePos.y, bikePos.z);
    let best: {
      rail: GrindRailDef;
      t: number;
      point: THREE.Vector3;
      dist: number;
    } | null = null;

    for (const rail of skatePark.rails) {
      const ab = new THREE.Vector3().subVectors(rail.end, rail.start);
      const lenSq = ab.lengthSq();
      if (lenSq < 0.01) continue;

      const t = THREE.MathUtils.clamp(
        new THREE.Vector3().subVectors(p, rail.start).dot(ab) / lenSq,
        0.04,
        0.96
      );
      const closest = rail.start.clone().addScaledVector(ab, t);
      const horizDist = Math.hypot(p.x - closest.x, p.z - closest.z);
      const vertDist = Math.abs(p.y - (closest.y + 0.35));

      if (
        horizDist <= TRICK_BALANCE.railSnapRadiusHorizontal &&
        vertDist <= TRICK_BALANCE.railSnapRadiusVertical
      ) {
        const totalDist = horizDist + vertDist;
        if (!best || totalDist < best.dist) {
          best = { rail, t, point: closest, dist: totalDist };
        }
      }
    }

    return best;
  }

  private startGrind(
    bike: Bike,
    candidate: { rail: GrindRailDef; t: number; point: THREE.Vector3 }
  ): void {
    this.activeRail = candidate.rail;
    this.railProgress = candidate.t;

    const railVec = new THREE.Vector3()
      .subVectors(candidate.rail.end, candidate.rail.start)
      .normalize();
    const bikeForward = new THREE.Vector3(
      Math.sin(bike.getHeading()),
      0,
      Math.cos(bike.getHeading())
    );

    this.railDirSign = bikeForward.dot(railVec) >= 0 ? 1 : -1;
    this.railSpeed = Math.max(6.2, Math.abs(bike.getForwardSpeed()));
    this.railScoreAccum = 0;

    this.trickPitch = 0;
    this.trickYaw = 0;
    this.trickRoll = 0;
    this.barspinYaw = 0;

    const railHeading = Math.atan2(
      railVec.x * this.railDirSign,
      railVec.z * this.railDirSign
    );
    bike.snapToRailPose(
      {
        x: candidate.point.x,
        y: candidate.point.y + 0.38,
        z: candidate.point.z,
      },
      railHeading,
      this.railSpeed
    );

    this.registerTrick(`Grind (${candidate.rail.label})`, 180);
  }

  private endGrind(bike: Bike, hopOff: boolean): void {
    this.activeRail = null;
    this.activeTrickLabel = null;
    if (hopOff) {
      bike.hopOffRail(TRICK_BALANCE.railExitHopForce);
    }
  }

  private normalizeAngle(rad: number): number {
    return Math.atan2(Math.sin(rad), Math.cos(rad));
  }

  private settleComboOnGround(bike: Bike): void {
    if (this.pendingScore <= 0 && Math.abs(this.trickPitch) < 0.25) {
      this.resetMidAirRotations();
      return;
    }

    const pitchDeg = Math.abs(THREE.MathUtils.radToDeg(this.normalizeAngle(this.trickPitch)));
    const rollDeg = Math.abs(THREE.MathUtils.radToDeg(this.normalizeAngle(this.trickRoll)));
    const worstDeg = Math.max(pitchDeg, rollDeg);
    const pos = bike.getPosition();

    if (worstDeg > TRICK_BALANCE.sketchyLandingMaxDeg) {
      const lost = Math.round(this.pendingScore * this.multiplier);
      this.lastLandingBanner = {
        text: `CRASH LANDING! (${Math.round(worstDeg)}°) — Combo Hangus`,
        points: lost,
        tone: 'crash',
      };
      this.landingBannerTimer = 2.6;
      this.eventBus.emit('trick:crashed', {
        lostPoints: lost,
        reason: 'Mendarat miring setelah trik',
      });
      this.clearComboState();
      bike.triggerFall('Mendarat miring saat atraksi', 1);
      return;
    }

    const isClean = worstDeg <= TRICK_BALANCE.cleanLandingMaxDeg;
    const rating: 'Clean' | 'Sketchy' = isClean ? 'Clean' : 'Sketchy';
    const qualityMult = isClean ? 1.0 : TRICK_BALANCE.sketchyMultiplierPenalty;
    const finalPoints = Math.round(
      this.pendingScore * this.multiplier * qualityMult
    );

    this.totalScore += finalPoints;
    if (this.totalScore > this.highScore) {
      this.highScore = this.totalScore;
      this.saveHighScore(this.highScore);
      this.eventBus.emit('highscore:updated', { highScore: this.highScore });
    }

    this.lastLandingBanner = {
      text: isClean
        ? `CLEAN LANDING! +${finalPoints.toLocaleString('id-ID')} PTS`
        : `SKETCHY LANDING! +${finalPoints.toLocaleString('id-ID')} PTS`,
      points: finalPoints,
      tone: isClean ? 'clean' : 'sketchy',
    };
    this.landingBannerTimer = 2.6;

    this.emitParticles(
      pos.x,
      pos.y - 0.55,
      pos.z,
      isClean ? 0xe2e8f0 : 0xf59e0b,
      isClean ? 14 : 9,
      1.0
    );

    this.eventBus.emit('trick:landed', {
      rating,
      totalPoints: finalPoints,
      multiplier: this.multiplier,
      tricks: [...this.comboTricks],
    });

    this.clearComboState();
  }

  private clearComboState(): void {
    this.pendingScore = 0;
    this.multiplier = 1;
    this.comboTricks = [];
    this.activeTrickLabel = null;
    this.isManual = false;
    this.manualScoreAccum = 0;
    this.resetMidAirRotations();
  }

  private resetMidAirRotations(): void {
    this.trickPitch = 0;
    this.trickYaw = 0;
    this.trickRoll = 0;
    this.barspinYaw = 0;
    this.flipAccumRad = 0;
    this.spinAccumRad = 0;
    this.barspinAccumRad = 0;
  }

  public update(
    dt: number,
    input: InputManager,
    bike: Bike,
    isRidingBike: boolean,
    skatePark: SkatePark
  ): void {
    this.updateParticles(dt);

    if (this.landingBannerTimer > 0) {
      this.landingBannerTimer -= dt;
      if (this.landingBannerTimer <= 0) {
        this.lastLandingBanner = null;
      }
    }

    if (!isRidingBike || bike.isFallen()) {
      if (this.pendingScore > 0) {
        this.clearComboState();
      }
      this.activeRail = null;
      this.nearRailLabel = null;
      bike.setTrickVisualOverride({
        active: false,
        trickPitch: 0,
        trickYaw: 0,
        trickRoll: 0,
        barspinYaw: 0,
        isGrinding: false,
        isManual: false,
      });
      return;
    }

    const bikePos = bike.getPosition();
    const closestRail = this.findClosestRail(bikePos, skatePark);
    this.nearRailLabel =
      !this.activeRail && closestRail ? closestRail.rail.label : null;

    // 1. LOGIKA SEDANG RAIL GRIND
    if (this.activeRail) {
      const railVec = new THREE.Vector3().subVectors(
        this.activeRail.end,
        this.activeRail.start
      );
      const railLen = railVec.length();
      const railDir = railVec.clone().normalize();

      this.railProgress +=
        ((this.railSpeed * dt) / Math.max(0.5, railLen)) * this.railDirSign;

      if (this.railProgress <= 0 || this.railProgress >= 1) {
        this.endGrind(bike, false);
      } else if (input.isKeyJustPressed(DEFAULT_CONTROLS.jump)) {
        this.endGrind(bike, true);
      } else {
        const currentPt = this.activeRail.start
          .clone()
          .addScaledVector(railVec, this.railProgress);
        const railHeading = Math.atan2(
          railDir.x * this.railDirSign,
          railDir.z * this.railDirSign
        );
        bike.snapToRailPose(
          { x: currentPt.x, y: currentPt.y + 0.38, z: currentPt.z },
          railHeading,
          this.railSpeed
        );

        this.railScoreAccum += TRICK_BALANCE.baseScores.grindPerSec * dt;
        if (this.railScoreAccum >= 35) {
          const chunk = Math.floor(this.railScoreAccum);
          this.pendingScore += chunk;
          this.railScoreAccum -= chunk;
        }

        this.sparkTimer += dt;
        if (this.sparkTimer >= 0.045) {
          this.sparkTimer = 0;
          this.emitParticles(
            currentPt.x,
            currentPt.y + 0.04,
            currentPt.z,
            0xfacc15,
            3,
            0.75
          );
        }

        bike.setTrickVisualOverride({
          active: true,
          trickPitch: 0,
          trickYaw: 0,
          trickRoll: 0.08,
          barspinYaw: 0,
          isGrinding: true,
          isManual: false,
        });
        this.wasGrounded = false;
        return;
      }
    }

    // Cek tombol X untuk mulai Rail Grind
    if (
      !this.activeRail &&
      closestRail &&
      input.isKeyJustPressed(TRICK_CONTROLS.grind)
    ) {
      this.startGrind(bike, closestRail);
      return;
    }

    const isGrounded = bike.getIsGrounded();
    const speed = Math.abs(bike.getForwardSpeed());

    // 2. LOGIKA DI DARAT (MANUAL / WHEELIE & PENDARATAN)
    if (isGrounded) {
      if (!this.wasGrounded) {
        this.settleComboOnGround(bike);
      }

      const holdingManual =
        input.isKeyDown(TRICK_CONTROLS.manual) &&
        speed > 2.2 &&
        !input.isKeyDown(DEFAULT_CONTROLS.moveBackward);

      if (holdingManual) {
        if (!this.isManual) {
          this.isManual = true;
          this.registerTrick('Manual (Wheelie)', 120);
        }
        this.trickPitch = THREE.MathUtils.lerp(
          this.trickPitch,
          TRICK_BALANCE.manualPitchRad,
          1 - Math.exp(-10 * dt)
        );
        this.manualScoreAccum += TRICK_BALANCE.baseScores.manualPerSec * dt;
        if (this.manualScoreAccum >= 25) {
          const chunk = Math.floor(this.manualScoreAccum);
          this.pendingScore += chunk;
          this.manualScoreAccum -= chunk;
        }
      } else {
        if (this.isManual) {
          this.isManual = false;
          this.settleComboOnGround(bike);
        }
        this.trickPitch = THREE.MathUtils.lerp(
          this.trickPitch,
          0,
          1 - Math.exp(-14 * dt)
        );
      }

      this.trickYaw = 0;
      this.trickRoll = 0;
      this.barspinYaw = 0;
      this.lastSpinTapTimer = Math.max(0, this.lastSpinTapTimer - dt);

      bike.setTrickVisualOverride({
        active: this.isManual,
        trickPitch: this.trickPitch,
        trickYaw: 0,
        trickRoll: 0,
        barspinYaw: 0,
        isGrinding: false,
        isManual: this.isManual,
      });

      this.wasGrounded = true;
      return;
    }

    // 3. LOGIKA DI UDARA (BACKFLIP, FRONTFLIP, BARSPIN, 360 SPIN, SUPERMAN)
    this.isManual = false;
    this.wasGrounded = false;
    this.lastSpinTapTimer = Math.max(0, this.lastSpinTapTimer - dt);

    // Backflip (Panah Atas)
    if (input.isKeyDown(TRICK_CONTROLS.backflip)) {
      const delta = -TRICK_BALANCE.flipSpeedRadPerSec * dt;
      this.trickPitch += delta;
      this.flipAccumRad += Math.abs(delta);
      if (this.flipAccumRad >= Math.PI * 1.75) {
        this.flipAccumRad = 0;
        this.registerTrick('Backflip', TRICK_BALANCE.baseScores.backflip);
      }
    }

    // Frontflip (Panah Bawah)
    if (input.isKeyDown(TRICK_CONTROLS.frontflip)) {
      const delta = TRICK_BALANCE.flipSpeedRadPerSec * dt;
      this.trickPitch += delta;
      this.flipAccumRad += Math.abs(delta);
      if (this.flipAccumRad >= Math.PI * 1.75) {
        this.flipAccumRad = 0;
        this.registerTrick('Frontflip', TRICK_BALANCE.baseScores.frontflip);
      }
    }

    // Deteksi tap cepat Kiri lalu Kanan untuk 360 Spin (PRD 4.3) + Barspin/Tailwhip
    if (input.isKeyJustPressed(TRICK_CONTROLS.spinLeft)) {
      if (this.lastSpinTapDir === 1 && this.lastSpinTapTimer > 0) {
        this.spinAccumRad += Math.PI * 2;
        this.registerTrick('360 Spin', TRICK_BALANCE.baseScores.spin360);
        this.lastSpinTapDir = 0;
      } else {
        this.lastSpinTapDir = -1;
        this.lastSpinTapTimer = TRICK_BALANCE.spinComboWindowSec;
      }
    }

    if (input.isKeyJustPressed(TRICK_CONTROLS.spinRight)) {
      if (this.lastSpinTapDir === -1 && this.lastSpinTapTimer > 0) {
        this.spinAccumRad += Math.PI * 2;
        this.registerTrick('360 Spin', TRICK_BALANCE.baseScores.spin360);
        this.lastSpinTapDir = 0;
      } else {
        this.lastSpinTapDir = 1;
        this.lastSpinTapTimer = TRICK_BALANCE.spinComboWindowSec;
      }
    }

    // 360 Spin (tahan Q di udara)
    if (input.isKeyDown(TRICK_CONTROLS.quickSpin360)) {
      const delta = TRICK_BALANCE.spinSpeedRadPerSec * dt;
      this.trickYaw += delta;
      this.spinAccumRad += delta;
      if (this.spinAccumRad >= Math.PI * 1.75) {
        this.spinAccumRad = 0;
        this.registerTrick('360 Spin', TRICK_BALANCE.baseScores.spin360);
      }
    }

    // Barspin / Tailwhip (tahan Panah Kiri / Kanan di udara)
    if (
      input.isKeyDown(TRICK_CONTROLS.spinLeft) ||
      input.isKeyDown(TRICK_CONTROLS.spinRight)
    ) {
      const dir = input.isKeyDown(TRICK_CONTROLS.spinLeft) ? 1 : -1;
      const delta = dir * TRICK_BALANCE.barspinSpeedRadPerSec * dt;
      this.barspinYaw += delta;
      this.barspinAccumRad += Math.abs(delta);
      if (this.barspinAccumRad >= Math.PI * 1.85) {
        this.barspinAccumRad = 0;
        this.registerTrick(
          dir > 0 ? 'Barspin' : 'Tailwhip',
          dir > 0
            ? TRICK_BALANCE.baseScores.barspin
            : TRICK_BALANCE.baseScores.tailwhip
        );
      }
    }

    // Superman / Nac-Nac (tahan Z di udara)
    if (input.isKeyDown(TRICK_CONTROLS.superman)) {
      this.trickRoll = THREE.MathUtils.lerp(
        this.trickRoll,
        0.38,
        1 - Math.exp(-10 * dt)
      );
      if (input.isKeyJustPressed(TRICK_CONTROLS.superman)) {
        this.registerTrick('Superman Pose', TRICK_BALANCE.baseScores.superman);
      }
    } else {
      this.trickRoll = THREE.MathUtils.lerp(
        this.trickRoll,
        0,
        1 - Math.exp(-10 * dt)
      );
    }

    bike.setTrickVisualOverride({
      active: true,
      trickPitch: this.trickPitch,
      trickYaw: this.trickYaw,
      trickRoll: this.trickRoll,
      barspinYaw: this.barspinYaw,
      isGrinding: false,
      isManual: false,
    });
  }

  public getSnapshot(): TrickHudSnapshot {
    return {
      totalScore: this.totalScore,
      highScore: this.highScore,
      pendingScore: this.pendingScore,
      multiplier: this.multiplier,
      comboTricks: this.comboTricks,
      activeTrickLabel: this.activeTrickLabel,
      lastLandingBanner: this.lastLandingBanner,
      nearRailLabel: this.nearRailLabel,
      isGrinding: this.activeRail !== null,
    };
  }
}
