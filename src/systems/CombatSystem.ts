import * as THREE from 'three';
import { COMBAT_BALANCE, HOUSE_BALANCE } from '../config/balance';
import type { EventBus } from '../core/EventBus';
import type { InputManager } from '../core/InputManager';
import type { AISystem } from './AISystem';
import type { NPC } from '../entities/NPC';
import type { Player } from '../entities/Player';
import type { NeedsHud } from '../ui/NeedsHud';

interface PunchWaveVfx {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
}

interface FloatingPopupVfx {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  age: number;
  maxAge: number;
}

export interface CombatSnapshot {
  playerHp: number;
  playerMaxHp: number;
  comboStep: number;
  comboTimerRatio: number;
  isKnockedOut: boolean;
  knockoutRemainingSec: number;
  hurtFlashAlpha: number;
  targetName: string | null;
  targetHp: number;
  targetMaxHp: number;
  activeHostilesCount: number;
}

function createPopupSprite(text: string, color: string): {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.font = '900 42px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.strokeText(text, 128, 48);

  ctx.fillStyle = color;
  ctx.fillText(text, 128, 48);

  const texture = new THREE.CanvasTexture(canvas);
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.5, 0.56, 1);
  return { sprite, material };
}

export class CombatSystem {
  private scene: THREE.Scene;
  private eventBus: EventBus;
  private aiSystem: AISystem;

  private playerHp: number = COMBAT_BALANCE.playerMaxHp;
  private timeSinceLastHitTaken = 99;
  private punchCooldown = 0;
  private comboStep = 0;
  private comboWindowTimer = 0;
  private queuedMousePunch = false;

  private knockedOut = false;
  private knockoutTimer = 0;
  private knockoutCount = 0;
  private hurtFlashAlpha = 0;

  private lastTargetNpc: NPC | null = null;
  private lastTargetTimer = 0;

  private punchWaves: PunchWaveVfx[] = [];
  private floatingPopups: FloatingPopupVfx[] = [];

  constructor(
    scene: THREE.Scene,
    canvas: HTMLCanvasElement,
    eventBus: EventBus,
    aiSystem: AISystem
  ) {
    this.scene = scene;
    this.eventBus = eventBus;
    this.aiSystem = aiSystem;

    canvas.addEventListener('mousedown', (e: MouseEvent) => {
      if (e.button === 0 && document.pointerLockElement === canvas) {
        this.queuedMousePunch = true;
      }
    });
  }

  public isPlayerKnockedOut(): boolean {
    return this.knockedOut;
  }

  public healPlayerFull(): void {
    this.playerHp = COMBAT_BALANCE.playerMaxHp;
  }

  private spawnPunchWave(
    origin: { x: number; y: number; z: number },
    heading: number,
    comboStep: number
  ): void {
    const color =
      comboStep === 3 ? 0xfacc15 : comboStep === 2 ? 0x38bdf8 : 0xf8fafc;
    const radius = comboStep === 3 ? 0.85 : 0.62;
    const geo = new THREE.RingGeometry(radius * 0.45, radius, 20);
    const material = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(
      origin.x + Math.sin(heading) * 1.15,
      origin.y + 0.25,
      origin.z + Math.cos(heading) * 1.15
    );
    mesh.rotation.y = heading;
    this.scene.add(mesh);

    this.punchWaves.push({
      mesh,
      material,
      age: 0,
      maxAge: 0.22,
    });
  }

  private spawnDamagePopup(
    pos: { x: number; y: number; z: number },
    text: string,
    color: string
  ): void {
    const { sprite, material } = createPopupSprite(text, color);
    sprite.position.set(
      pos.x + (Math.random() - 0.5) * 0.35,
      pos.y + 1.35,
      pos.z + (Math.random() - 0.5) * 0.35
    );
    this.scene.add(sprite);
    this.floatingPopups.push({
      sprite,
      material,
      age: 0,
      maxAge: 0.85,
    });
  }

  private performPlayerPunch(player: Player, needsHud: NeedsHud): void {
    if (this.punchCooldown > 0 || this.knockedOut) return;

    const nextStep =
      this.comboWindowTimer > 0 && this.comboStep < 3 ? this.comboStep + 1 : 1;
    this.comboStep = nextStep;
    this.comboWindowTimer = COMBAT_BALANCE.comboResetWindowSec;

    const damage =
      nextStep === 3
        ? COMBAT_BALANCE.hit3Damage
        : nextStep === 2
        ? COMBAT_BALANCE.hit2Damage
        : COMBAT_BALANCE.hit1Damage;

    this.punchCooldown =
      nextStep === 3
        ? COMBAT_BALANCE.hit3Cooldown
        : nextStep === 2
        ? COMBAT_BALANCE.hit2Cooldown
        : COMBAT_BALANCE.hit1Cooldown;

    const pPos = player.getPosition();
    const heading = player.getHeading();
    const fwdX = Math.sin(heading);
    const fwdZ = Math.cos(heading);

    player.triggerPunchAnimation(nextStep);
    this.spawnPunchWave(pPos, heading, nextStep);

    // Cari NPC terdekat di dalam kerucut pukulan depan pemain
    let bestTarget: NPC | null = null;
    let bestScore = Infinity;

    for (const npc of this.aiSystem.getActiveNpcs()) {
      if (npc.getState() === 'knockedOut') continue;
      const nPos = npc.getPosition();
      if (Math.abs(nPos.y - pPos.y) > 1.8) continue;

      const dx = nPos.x - pPos.x;
      const dz = nPos.z - pPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > COMBAT_BALANCE.punchRange) continue;

      const dot = dist > 0.05 ? (dx * fwdX + dz * fwdZ) / dist : 1.0;
      if (dot < COMBAT_BALANCE.punchConeCos) continue;

      const priority = npc.getState() === 'fight' ? dist - 0.35 : dist;
      if (priority < bestScore) {
        bestScore = priority;
        bestTarget = npc;
      }
    }

    if (!bestTarget) {
      this.eventBus.emit('combat:playerAttacked', {
        comboStep: nextStep,
        hitConnected: false,
      });
      return;
    }

    const knockback = nextStep === 3 ? 7.8 : nextStep === 2 ? 4.4 : 3.2;
    const isKo = bestTarget.takeDamage(damage, pPos, knockback);

    this.lastTargetNpc = bestTarget;
    this.lastTargetTimer = 5.0;

    const popupColor = isKo
      ? '#facc15'
      : nextStep === 3
      ? '#fb923c'
      : '#f8fafc';
    const popupLabel = isKo
      ? `-${damage} KO!`
      : nextStep === 3
      ? `-${damage}!`
      : `-${damage}`;
    this.spawnDamagePopup(bestTarget.getPosition(), popupLabel, popupColor);

    this.eventBus.emit('combat:playerAttacked', {
      comboStep: nextStep,
      hitConnected: true,
    });
    this.eventBus.emit('combat:npcHit', {
      npcId: bestTarget.id,
      npcName: bestTarget.name,
      damage,
      comboStep: nextStep,
      remainingHp: bestTarget.getHp(),
    });

    if (isKo) {
      this.eventBus.emit('combat:npcKnockedOut', {
        npcId: bestTarget.id,
        npcName: bestTarget.name,
        source: 'punch',
      });
      needsHud.showToast(`${bestTarget.name} tumbang (Knockout)!`);
    }

    this.aiSystem.alertBystanders(
      bestTarget.getPosition(),
      COMBAT_BALANCE.bystanderAlertRadius,
      bestTarget.id
    );
  }

  public handleNpcAttackPlayer(
    npc: NPC,
    damage: number,
    player: Player,
    needsHud: NeedsHud
  ): void {
    if (this.knockedOut || player.isRidingBike()) return;

    this.playerHp = Math.max(0, this.playerHp - damage);
    this.timeSinceLastHitTaken = 0;
    this.hurtFlashAlpha = 0.65;
    player.triggerHitReaction();
    this.lastTargetNpc = npc;
    this.lastTargetTimer = 5.0;

    this.eventBus.emit('combat:playerDamaged', {
      attackerName: npc.name,
      damage,
      remainingHp: this.playerHp,
    });

    if (this.playerHp <= 0) {
      this.knockedOut = true;
      this.knockoutTimer = COMBAT_BALANCE.playerKnockedOutDurationSec;
      this.knockoutCount++;
      this.comboStep = 0;
      this.comboWindowTimer = 0;
      this.aiSystem.calmDownFighters();

      this.eventBus.emit('combat:playerKnockedOut', {
        attackerName: npc.name,
      });
      needsHud.triggerFade(650);
      needsHud.showToast(`Kamu pingsan akibat serangan ${npc.name}!`);
    }
  }

  public update(
    dt: number,
    input: InputManager,
    player: Player,
    needsHud: NeedsHud,
    isInsideHouse: boolean
  ): void {
    // 1. Update efek gelombang pukulan & angka damage melayang
    for (let i = this.punchWaves.length - 1; i >= 0; i--) {
      const wave = this.punchWaves[i];
      wave.age += dt;
      const t = wave.age / wave.maxAge;
      if (t >= 1) {
        this.scene.remove(wave.mesh);
        wave.mesh.geometry.dispose();
        wave.material.dispose();
        this.punchWaves.splice(i, 1);
      } else {
        const s = 1 + t * 1.35;
        wave.mesh.scale.set(s, s, s);
        wave.material.opacity = (1 - t) * 0.9;
      }
    }

    for (let i = this.floatingPopups.length - 1; i >= 0; i--) {
      const pop = this.floatingPopups[i];
      pop.age += dt;
      const t = pop.age / pop.maxAge;
      if (t >= 1) {
        this.scene.remove(pop.sprite);
        pop.material.map?.dispose();
        pop.material.dispose();
        this.floatingPopups.splice(i, 1);
      } else {
        pop.sprite.position.y += dt * 1.15;
        pop.material.opacity = t > 0.65 ? (1 - t) / 0.35 : 1;
      }
    }

    if (this.hurtFlashAlpha > 0) {
      this.hurtFlashAlpha = Math.max(0, this.hurtFlashAlpha - dt * 1.8);
    }

    if (this.punchCooldown > 0) {
      this.punchCooldown = Math.max(0, this.punchCooldown - dt);
    }

    if (this.comboWindowTimer > 0) {
      this.comboWindowTimer = Math.max(0, this.comboWindowTimer - dt);
      if (this.comboWindowTimer === 0) {
        this.comboStep = 0;
      }
    }

    if (this.lastTargetTimer > 0) {
      this.lastTargetTimer = Math.max(0, this.lastTargetTimer - dt);
      if (this.lastTargetTimer === 0) {
        this.lastTargetNpc = null;
      }
    }

    // 2. Pemulihan jika pemain sedang Knockout
    if (this.knockedOut) {
      this.queuedMousePunch = false;
      this.knockoutTimer -= dt;
      if (this.knockoutTimer <= 0) {
        this.knockedOut = false;
        this.playerHp = 65;
        this.timeSinceLastHitTaken = 0;
        if (this.knockoutCount % 2 === 0) {
          player.teleportTo(HOUSE_BALANCE.exteriorExitSpawn, Math.PI / 2);
          needsHud.showToast('Siuman kembali di halaman rumah (HP 65%)');
        } else {
          needsHud.showToast('Kamu kembali siuman (HP 65%)');
        }
      }
      return;
    }

    // 3. Regenerasi HP bertahap di luar pertarungan
    this.timeSinceLastHitTaken += dt;
    if (
      this.playerHp < COMBAT_BALANCE.playerMaxHp &&
      this.timeSinceLastHitTaken >= COMBAT_BALANCE.regenDelaySec
    ) {
      this.playerHp = Math.min(
        COMBAT_BALANCE.playerMaxHp,
        this.playerHp + COMBAT_BALANCE.playerHpRegenPerSec * dt
      );
    }

    // 4. Cek input pukulan (tombol F atau Klik Kiri Mouse saat berjalan kaki)
    const punchTriggered =
      input.isKeyJustPressed('KeyF') || this.queuedMousePunch;
    this.queuedMousePunch = false;

    if (
      punchTriggered &&
      !isInsideHouse &&
      !this.aiSystem.isDialogOpen() &&
      !player.isRidingBike() &&
      !player.isKnockedDown()
    ) {
      this.performPlayerPunch(player, needsHud);
    }
  }

  public getSnapshot(): CombatSnapshot {
    const activeHostiles = this.aiSystem
      .getActiveNpcs()
      .filter((n) => n.getState() === 'fight');

    const targetValid =
      this.lastTargetNpc !== null &&
      this.lastTargetNpc.isActive() &&
      this.lastTargetNpc.getState() !== 'knockedOut';

    return {
      playerHp: Math.round(this.playerHp),
      playerMaxHp: COMBAT_BALANCE.playerMaxHp,
      comboStep: this.comboStep,
      comboTimerRatio:
        this.comboWindowTimer / COMBAT_BALANCE.comboResetWindowSec,
      isKnockedOut: this.knockedOut,
      knockoutRemainingSec: Math.max(0, this.knockoutTimer),
      hurtFlashAlpha: this.hurtFlashAlpha,
      targetName: targetValid ? this.lastTargetNpc!.name : null,
      targetHp: targetValid ? Math.round(this.lastTargetNpc!.getHp()) : 0,
      targetMaxHp: 100,
      activeHostilesCount: activeHostiles.length,
    };
  }
}
