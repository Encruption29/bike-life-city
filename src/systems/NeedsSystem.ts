import { NEEDS_BALANCE, TIME_BALANCE } from '../config/balance';
import type { EventBus } from '../core/EventBus';
import type { PlayerActionState } from '../entities/Player';

export class NeedsSystem {
  private energy: number = NEEDS_BALANCE.initialEnergy;
  private hunger: number = NEEDS_BALANCE.initialHunger;
  private thirst: number = NEEDS_BALANCE.initialThirst;
  private eventBus: EventBus;

  constructor(eventBus: EventBus) {
    this.eventBus = eventBus;
  }

  public update(
    dt: number,
    isFastForward: boolean,
    actionState: PlayerActionState,
    isBikeBoosting: boolean
  ): void {
    const timeScale = isFastForward ? TIME_BALANCE.fastForwardMultiplier : 1;
    const inGameHours =
      ((dt * timeScale) / TIME_BALANCE.dayDurationSeconds) * 24;

    let energyDrain = NEEDS_BALANCE.passiveEnergyDrainPerHour * inGameHours;
    let hungerDrain = NEEDS_BALANCE.passiveHungerDrainPerHour * inGameHours;
    let thirstDrain = NEEDS_BALANCE.passiveThirstDrainPerHour * inGameHours;

    if (actionState === 'Lari') {
      energyDrain += NEEDS_BALANCE.sprintEnergyDrainPerSec * dt;
      hungerDrain += NEEDS_BALANCE.activeHungerDrainPerSec * dt;
      thirstDrain += NEEDS_BALANCE.activeThirstDrainPerSec * dt;
    } else if (actionState === 'Jalan') {
      energyDrain += NEEDS_BALANCE.walkEnergyDrainPerSec * dt;
    } else if (actionState === 'Bersepeda') {
      if (isBikeBoosting) {
        energyDrain += NEEDS_BALANCE.bikeBoostEnergyDrainPerSec * dt;
        hungerDrain += NEEDS_BALANCE.activeHungerDrainPerSec * 1.25 * dt;
        thirstDrain += NEEDS_BALANCE.activeThirstDrainPerSec * 1.45 * dt;
      } else {
        energyDrain += NEEDS_BALANCE.bikePedalEnergyDrainPerSec * dt;
        hungerDrain += NEEDS_BALANCE.activeHungerDrainPerSec * 0.75 * dt;
        thirstDrain += NEEDS_BALANCE.activeThirstDrainPerSec * 0.95 * dt;
      }
    }

    if (this.hunger <= 0 || this.thirst <= 0) {
      energyDrain += 0.45 * dt;
    }

    this.energy = Math.max(0, Math.min(100, this.energy - energyDrain));
    this.hunger = Math.max(0, Math.min(100, this.hunger - hungerDrain));
    this.thirst = Math.max(0, Math.min(100, this.thirst - thirstDrain));

    this.eventBus.emit('needs:updated', {
      energy: this.energy,
      hunger: this.hunger,
      thirst: this.thirst,
    });
  }

  public eat(): void {
    this.hunger = Math.min(100, this.hunger + NEEDS_BALANCE.eatHungerRestore);
    this.energy = Math.min(100, this.energy + NEEDS_BALANCE.eatEnergyRestore);
    this.eventBus.emit('player:ate', {
      hunger: Math.round(this.hunger),
      energy: Math.round(this.energy),
    });
  }

  public drink(): void {
    this.thirst = Math.min(100, this.thirst + NEEDS_BALANCE.drinkThirstRestore);
    this.energy = Math.min(100, this.energy + NEEDS_BALANCE.drinkEnergyRestore);
    this.eventBus.emit('player:drank', {
      thirst: Math.round(this.thirst),
      energy: Math.round(this.energy),
    });
  }

  public sleep(hoursSlept: number = NEEDS_BALANCE.sleepHours): number {
    const roundedHours = Math.max(1, Math.round(hoursSlept));
    this.energy = NEEDS_BALANCE.sleepEnergyRestore;
    this.hunger = Math.max(8, this.hunger - NEEDS_BALANCE.sleepHungerCost);
    this.thirst = Math.max(8, this.thirst - NEEDS_BALANCE.sleepThirstCost);
    this.eventBus.emit('player:slept', {
      hoursSlept: roundedHours,
      energy: Math.round(this.energy),
    });
    return roundedHours;
  }

  public getEnergy(): number {
    return Math.round(this.energy);
  }

  public getHunger(): number {
    return Math.round(this.hunger);
  }

  public getThirst(): number {
    return Math.round(this.thirst);
  }

  public getWarningText(): string | null {
    const warnings: string[] = [];
    if (this.energy <= NEEDS_BALANCE.lowWarningThreshold) {
      warnings.push('Energi menipis (Tidur di rumah)');
    }
    if (this.hunger <= NEEDS_BALANCE.lowWarningThreshold) {
      warnings.push('Lapar (Makan di rumah)');
    }
    if (this.thirst <= NEEDS_BALANCE.lowWarningThreshold) {
      warnings.push('Haus (Minum di rumah)');
    }
    return warnings.length > 0 ? warnings.join(' • ') : null;
  }
}
