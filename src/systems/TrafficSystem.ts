import * as THREE from 'three';
import { TrafficCar, type RoadAxis, type RoadDir } from '../entities/TrafficCar';
import type { NPC } from '../entities/NPC';

export interface TrafficUpdateContext {
  dt: number;
  playerPos: { x: number; y: number; z: number };
  bikePos: { x: number; y: number; z: number };
  isRidingBike: boolean;
  bikeSpeed: number;
  npcs: NPC[];
  isNight: boolean;
  onHonk?: () => void;
  onBikeCrashCar?: (pushOut: { x: number; z: number }) => void;
  onPlayerPushOut?: (pushOut: { x: number; z: number }) => void;
}

export class TrafficSystem {
  private cars: TrafficCar[] = [];
  private readonly roadXCoords: number[];
  private readonly roadZCoords: number[];
  private readonly laneOffset: number;
  private readonly minBound: number;
  private readonly maxBound: number;

  constructor(
    scene: THREE.Scene,
    roadXCoords: number[] = [-120,0,120],
    roadZCoords: number[] = [-120,0,120],
    roadWidth = 12,
    roadHalfSpan = 160
  ) {
    this.roadXCoords = [...roadXCoords].sort((a, b) => a - b);
    this.roadZCoords = [...roadZCoords].sort((a, b) => a - b);
    this.laneOffset = Math.max(2.1, Math.min(roadWidth * 0.24, roadWidth * 0.5 - 1.4));
    this.minBound = -Math.max(60, roadHalfSpan - 8);
    this.maxBound = Math.max(60, roadHalfSpan - 8);
    this.spawnTrafficOnAsphalt(scene);
  }

  private getLaneCoord(roadCenter: number, axis: RoadAxis, dir: RoadDir): number {
    if (axis === 'x') {
      return dir === 1
        ? roadCenter - this.laneOffset
        : roadCenter + this.laneOffset;
    }
    return dir === 1
      ? roadCenter + this.laneOffset
      : roadCenter - this.laneOffset;
  }

  private spawnTrafficOnAsphalt(scene: THREE.Scene): void {
    let idCounter = 1;
    const span = this.maxBound - this.minBound;
    const fractions = [0.16, 0.42, 0.68, 0.86];

    // Spawn mobil hanya di atas jalan aspal horizontal (sumbu X)
    this.roadZCoords.forEach((roadZ, idx) => {
      const dirA: RoadDir = idx % 2 === 0 ? 1 : -1;
      const laneA = this.getLaneCoord(roadZ, 'x', dirA);
      const posA = this.minBound + span * fractions[idx % fractions.length];
      this.cars.push(new TrafficCar(scene, idCounter++, 'x', dirA, laneA, posA));

      if (idx % 2 === 1) {
        const dirB: RoadDir = (-dirA) as RoadDir;
        const laneB = this.getLaneCoord(roadZ, 'x', dirB);
        const posB = this.minBound + span * fractions[(idx + 2) % fractions.length];
        this.cars.push(new TrafficCar(scene, idCounter++, 'x', dirB, laneB, posB));
      }
    });

    // Spawn mobil hanya di atas jalan aspal vertikal (sumbu Z)
    this.roadXCoords.forEach((roadX, idx) => {
      const dirA: RoadDir = idx % 2 === 0 ? -1 : 1;
      const laneA = this.getLaneCoord(roadX, 'z', dirA);
      const posA = this.minBound + span * fractions[(idx + 1) % fractions.length];
      this.cars.push(new TrafficCar(scene, idCounter++, 'z', dirA, laneA, posA));
    });
  }

  private checkPathBlocked(
    car: TrafficCar,
    ctx: TrafficUpdateContext
  ): { blocked: boolean; byLivingEntity: boolean } {
    const fx = Math.sin(car.heading);
    const fz = Math.cos(car.heading);
    const rx = Math.cos(car.heading);
    const rz = -Math.sin(car.heading);

    const isInCorridor = (
      tx: number,
      tz: number,
      minFwd: number,
      maxFwd: number,
      maxLat: number
    ): boolean => {
      const dx = tx - car.x;
      const dz = tz - car.z;
      const fwd = dx * fx + dz * fz;
      if (fwd < minFwd || fwd > maxFwd) return false;
      const lat = Math.abs(dx * rx + dz * rz);
      return lat < maxLat;
    };

    if (ctx.playerPos.y < 4.0) {
      if (isInCorridor(ctx.playerPos.x, ctx.playerPos.z, 1.8, 12.0, 2.0)) {
        return { blocked: true, byLivingEntity: true };
      }
    }

    if (ctx.bikePos.y < 4.0) {
      if (isInCorridor(ctx.bikePos.x, ctx.bikePos.z, 1.8, 11.5, 1.9)) {
        return { blocked: true, byLivingEntity: ctx.isRidingBike };
      }
    }

    for (const npc of ctx.npcs) {
      if (npc.getState() === 'knockedOut') continue;
      const nPos = npc.getPosition();
      if (isInCorridor(nPos.x, nPos.z, 1.6, 11.0, 1.85)) {
        return { blocked: true, byLivingEntity: true };
      }
    }

    for (const other of this.cars) {
      if (other.id === car.id) continue;
      if (isInCorridor(other.x, other.z, 3.8, 13.0, 2.0)) {
        return { blocked: true, byLivingEntity: false };
      }
    }

    return { blocked: false, byLivingEntity: false };
  }

  private handleIntersectionTurn(car: TrafficCar): void {
    const along = car.axis === 'x' ? car.x : car.z;
    const crossList = car.axis === 'x' ? this.roadXCoords : this.roadZCoords;

    for (const crossCenter of crossList) {
      if (Math.abs(along - crossCenter) > 0.75) continue;

      const key = `${car.axis}:${crossCenter}:${car.dir}`;
      if (car.lastIntersectionKey === key) return;
      car.lastIntersectionKey = key;

      const nearEnd =
        (car.dir === 1 && along >= this.maxBound - 18) ||
        (car.dir === -1 && along <= this.minBound + 18);

      const candidates: Array<{ axis: RoadAxis; dir: RoadDir; center: number }> = [];

      if (!nearEnd) {
        candidates.push({
          axis: car.axis,
          dir: car.dir,
          center:
            car.axis === 'x'
              ? car.laneCoord + car.dir * this.laneOffset
              : car.laneCoord - car.dir * this.laneOffset,
        });
      }

      const nextAxis: RoadAxis = car.axis === 'x' ? 'z' : 'x';
      if (crossCenter > this.minBound + 12 && crossCenter < this.maxBound - 12) {
        candidates.push({ axis: nextAxis, dir: 1, center: crossCenter });
        candidates.push({ axis: nextAxis, dir: -1, center: crossCenter });
      }

      if (candidates.length === 0) return;
      const picked = candidates[Math.floor(Math.random() * candidates.length)];

      if (picked.axis !== car.axis) {
        car.axis = picked.axis;
        car.dir = picked.dir;
        car.laneCoord = this.getLaneCoord(picked.center, picked.axis, picked.dir);
        if (car.axis === 'x') {
          car.z = car.laneCoord;
          car.heading = car.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
        } else {
          car.x = car.laneCoord;
          car.heading = car.dir === 1 ? 0 : Math.PI;
        }
      }
      return;
    }
  }

  private resolveBodyPushOut(car: TrafficCar, ctx: TrafficUpdateContext): void {
    const targetPos = ctx.isRidingBike ? ctx.bikePos : ctx.playerPos;
    if (targetPos.y > 3.2) return;

    const fx = Math.sin(car.heading);
    const fz = Math.cos(car.heading);
    const rx = Math.cos(car.heading);
    const rz = -Math.sin(car.heading);

    const dx = targetPos.x - car.x;
    const dz = targetPos.z - car.z;

    const localFwd = dx * fx + dz * fz;
    const localRight = dx * rx + dz * rz;

    const halfL = 2.45;
    const halfW = 1.25;

    if (Math.abs(localFwd) < halfL && Math.abs(localRight) < halfW) {
      const penFwd = halfL - Math.abs(localFwd);
      const penRight = halfW - Math.abs(localRight);

      let pushX = targetPos.x;
      let pushZ = targetPos.z;

      if (penRight < penFwd) {
        const sign = localRight >= 0 ? 1 : -1;
        pushX += rx * sign * (penRight + 0.08);
        pushZ += rz * sign * (penRight + 0.08);
      } else {
        const sign = localFwd >= 0 ? 1 : -1;
        pushX += fx * sign * (penFwd + 0.08);
        pushZ += fz * sign * (penFwd + 0.08);
      }

      if (ctx.isRidingBike && ctx.bikeSpeed > 9.5 && ctx.onBikeCrashCar) {
        ctx.onBikeCrashCar({ x: pushX, z: pushZ });
      } else if (ctx.onPlayerPushOut) {
        ctx.onPlayerPushOut({ x: pushX, z: pushZ });
      }
    }
  }

  public update(ctx: TrafficUpdateContext): void {
    const { dt } = ctx;

    for (const car of this.cars) {
      if (car.hornCooldown > 0) {
        car.hornCooldown = Math.max(0, car.hornCooldown - dt);
      }

      const { blocked, byLivingEntity } = this.checkPathBlocked(car, ctx);
      car.isBraking = blocked;

      if (blocked) {
        car.currentSpeed = Math.max(0, car.currentSpeed - 26.0 * dt);
        if (byLivingEntity && car.currentSpeed < 0.8 && car.hornCooldown <= 0) {
          car.hornCooldown = 4.5;
          ctx.onHonk?.();
        }
      } else {
        car.currentSpeed = Math.min(car.cruiseSpeed, car.currentSpeed + 7.5 * dt);
      }

      if (car.currentSpeed > 0.001) {
        const step = car.currentSpeed * car.dir * dt;
        if (car.axis === 'x') {
          car.x += step;
          // Kunci posisi Z tetap berada tepat di atas lajur jalan aspal
          car.z = car.laneCoord;

          if (car.x >= this.maxBound) {
            car.x = this.maxBound;
            const roadCenter = car.laneCoord + this.laneOffset;
            car.dir = -1;
            car.laneCoord = this.getLaneCoord(roadCenter, 'x', -1);
            car.z = car.laneCoord;
            car.heading = -Math.PI / 2;
            car.lastIntersectionKey = '';
          } else if (car.x <= this.minBound) {
            car.x = this.minBound;
            const roadCenter = car.laneCoord - this.laneOffset;
            car.dir = 1;
            car.laneCoord = this.getLaneCoord(roadCenter, 'x', 1);
            car.z = car.laneCoord;
            car.heading = Math.PI / 2;
            car.lastIntersectionKey = '';
          }
        } else {
          car.z += step;
          // Kunci posisi X tetap berada tepat di atas lajur jalan aspal
          car.x = car.laneCoord;

          if (car.z >= this.maxBound) {
            car.z = this.maxBound;
            const roadCenter = car.laneCoord - this.laneOffset;
            car.dir = -1;
            car.laneCoord = this.getLaneCoord(roadCenter, 'z', -1);
            car.x = car.laneCoord;
            car.heading = Math.PI;
            car.lastIntersectionKey = '';
          } else if (car.z <= this.minBound) {
            car.z = this.minBound;
            const roadCenter = car.laneCoord + this.laneOffset;
            car.dir = 1;
            car.laneCoord = this.getLaneCoord(roadCenter, 'z', 1);
            car.x = car.laneCoord;
            car.heading = 0;
            car.lastIntersectionKey = '';
          }
        }

        this.handleIntersectionTurn(car);
      }

      this.resolveBodyPushOut(car, ctx);
      car.syncVisual(dt, ctx.isNight);
    }
  }
}
