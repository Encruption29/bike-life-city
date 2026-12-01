import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { COMBAT_BALANCE, NPC_BALANCE } from '../config/balance';
import type { EventBus } from '../core/EventBus';
import type { PhysicsSystem } from './PhysicsSystem';
import type { AssetLoader } from '../core/AssetLoader';
import {
  NPC,
  type NpcArchetype,
  type NpcSpec,
} from '../entities/NPC';

interface ZoneWaypoints {
  zoneName: string;
  points: THREE.Vector3[];
}

export interface DialogViewModel {
  npcName: string;
  archetypeLabel: string;
  archetype: NpcArchetype;
  line: string;
  lineNumber: number;
  totalLines: number;
  hasNext: boolean;
  canReceiveVendorSnack: boolean;
}

export interface BikeNpcCollisionResult {
  type: 'pedestrian' | 'cyclist';
  npcName: string;
  bothFall: boolean;
}

const NPC_FIRST_NAMES = [
  'Budi',
  'Siti',
  'Rizky',
  'Nadia',
  'Dimas',
  'Ayu',
  'Fajar',
  'Putri',
  'Agus',
  'Tari',
  'Gilang',
  'Rani',
  'Hendra',
  'Maya',
  'Kevin',
  'Dina',
  'Bagas',
  'Laras',
  'Reza',
  'Nisa',
  'Yoga',
  'Sari',
  'Andi',
  'Citra',
  'Ilham',
  'Vina',
  'Bayu',
  'Wulan',
  'Doni',
  'Mega',
  'Rama',
  'Bella',
  'Arif',
  'Intan',
  'Galih',
  'Tiara',
  'Eko',
  'Devi',
  'Taufik',
  'Anisa',
];

function getRayToi(hit: unknown): number | null {
  if (!hit || typeof hit !== 'object') return null;
  const obj = hit as { timeOfImpact?: number; toi?: number };
  if (typeof obj.timeOfImpact === 'number') return obj.timeOfImpact;
  if (typeof obj.toi === 'number') return obj.toi;
  return null;
}

function pointToSegmentDistSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const abx = bx - ax;
  const abz = bz - az;
  const apx = px - ax;
  const apz = pz - az;
  const abLenSq = abx * abx + abz * abz;
  if (abLenSq <= 0.0001) return apx * apx + apz * apz;
  const t = THREE.MathUtils.clamp((apx * abx + apz * abz) / abLenSq, 0, 1);
  const cx = ax + abx * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dz = pz - cz;
  return dx * dx + dz * dz;
}

export class AISystem {
  private readonly warungSlots: Array<{
    x: number;
    z: number;
    occupantId: string | number | null;
    timer: number;
    travelTimer: number;
  }> = [
    { x: 11.45, z: 22.7, occupantId: null, timer: 0, travelTimer: 0 },
    { x: 11.25, z: 24.0, occupantId: null, timer: 0, travelTimer: 0 },
    { x: 11.45, z: 25.3, occupantId: null, timer: 0, travelTimer: 0 },
  ];
  private readonly warungCooldowns = new Map<string | number, number>();
  private readonly cityDispersePoints: Array<{ x: number; z: number }> = [
    { x: -46, z: -42 },
    { x: 52, z: -44 },
    { x: -48, z: 48 },
    { x: 56, z: 52 },
    { x: -92, z: -14 },
    { x: 92, z: 16 },
    { x: -16, z: -88 },
    { x: 18, z: 88 },
  ];
  private npcs: NPC[] = [];
  private zoneWaypoints: ZoneWaypoints[] = [];
  private physics: PhysicsSystem;
  private eventBus: EventBus;
  private nearestTalkableNpc: NPC | null = null;
  private activeDialogNpc: NPC | null = null;
  private vendorSnackCooldown = 0;
  private prevBikePos: THREE.Vector3 | null = null;

  constructor(
    scene: THREE.Scene,
    physics: PhysicsSystem,
    eventBus: EventBus,
    skateParkCenter: { x: number; z: number },
    assetLoader?: AssetLoader
  ) {
    this.physics = physics;
    this.eventBus = eventBus;
    this.buildWaypoints(skateParkCenter);
    this.buildWarungStand(scene, physics);
    this.populateCityNpcs(scene, physics, skateParkCenter, assetLoader);
  }

  private isClearGround(x: number, z: number): boolean {
    if (x < -280 || x > 280 || z < -280 || z > 280) return false;

    const sampleOffsets: Array<[number, number]> = [
      [0, 0],
      [0.85, 0],
      [-0.85, 0],
      [0, 0.85],
      [0, -0.85],
    ];

    for (const [ox, oz] of sampleOffsets) {
      const ray = new RAPIER.Ray(
        { x: x + ox, y: 55.0, z: z + oz },
        { x: 0, y: -1, z: 0 }
      );
      const hit = this.physics.world.castRay(
        ray,
        60.0,
        true,
        RAPIER.QueryFilterFlags.EXCLUDE_SENSORS
      );
      const toi = getRayToi(hit);
      if (toi === null || toi <= 0.01) return false;
      const surfaceY = 55.0 - toi;
      if (surfaceY < -0.2 || surfaceY > 0.45) {
        return false;
      }
    }

    return true;
  }

  private findNearestClearGround(
    x: number,
    z: number,
    maxRadius = 24
  ): { x: number; z: number } {
    const clampedX = THREE.MathUtils.clamp(x, -275, 275);
    const clampedZ = THREE.MathUtils.clamp(z, -275, 275);

    if (this.isClearGround(clampedX, clampedZ)) {
      return { x: clampedX, z: clampedZ };
    }

    for (let r = 2; r <= maxRadius; r += 2) {
      const steps = 16;
      for (let i = 0; i < steps; i++) {
        const angle = (i / steps) * Math.PI * 2;
        const cx = THREE.MathUtils.clamp(
          clampedX + Math.cos(angle) * r,
          -275,
          275
        );
        const cz = THREE.MathUtils.clamp(
          clampedZ + Math.sin(angle) * r,
          -275,
          275
        );
        if (this.isClearGround(cx, cz)) {
          return { x: cx, z: cz };
        }
      }
    }

    return { x: NPC_BALANCE.warungPosition.x, z: NPC_BALANCE.warungPosition.z };
  }

  private buildWaypoints(skateParkCenter: { x: number; z: number }): void {
    const residentialPts: THREE.Vector3[] = [];
    for (let x = -195; x <= -115; x += 24) {
      for (let z = 105; z <= 195; z += 24) {
        const safe = this.findNearestClearGround(x, z, 14);
        residentialPts.push(new THREE.Vector3(safe.x, 1.0, safe.z));
      }
    }

    const downtownPts: THREE.Vector3[] = [];
    for (let x = -65; x <= 65; x += 24) {
      for (let z = -65; z <= 65; z += 24) {
        const safe = this.findNearestClearGround(x, z, 14);
        downtownPts.push(new THREE.Vector3(safe.x, 1.0, safe.z));
      }
    }

    const parkPts: THREE.Vector3[] = [];
    for (let x = -190; x <= -100; x += 26) {
      for (let z = -190; z <= -100; z += 26) {
        const safe = this.findNearestClearGround(x, z, 14);
        parkPts.push(new THREE.Vector3(safe.x, 1.0, safe.z));
      }
    }

    const sx = skateParkCenter.x;
    const sz = skateParkCenter.z;
    const rawSkatePts = [
      { x: sx - 14, z: sz + 26 },
      { x: sx + 14, z: sz + 26 },
      { x: sx - 18, z: sz + 10 },
      { x: sx + 18, z: sz + 14 },
      { x: sx, z: sz + 32 },
      { x: sx - 25, z: sz + 22 },
    ];
    const skatePts = rawSkatePts.map((pt) => {
      const safe = this.findNearestClearGround(pt.x, pt.z, 12);
      return new THREE.Vector3(safe.x, 1.0, safe.z);
    });

    this.zoneWaypoints = [
      { zoneName: 'Perumahan', points: residentialPts },
      { zoneName: 'Pusat Kota', points: downtownPts },
      { zoneName: 'Taman Kota', points: parkPts },
      { zoneName: 'Skate Park', points: skatePts },
    ];
  }

  private buildWarungStand(scene: THREE.Scene, physics: PhysicsSystem): void {
    const safeWarung = this.findNearestClearGround(
      NPC_BALANCE.warungPosition.x,
      NPC_BALANCE.warungPosition.z,
      16
    );
    const wx = safeWarung.x;
    const wz = safeWarung.z;
    const group = new THREE.Group();

    const counterMat = new THREE.MeshStandardMaterial({
      color: 0x92400e,
      roughness: 0.75,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0x16a34a,
      roughness: 0.65,
    });
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.6,
      roughness: 0.3,
    });

    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 1.05, 1.2),
      counterMat
    );
    counter.position.set(wx, 0.525, wz);
    counter.castShadow = true;
    counter.receiveShadow = true;
    group.add(counter);

    const body = physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(wx, 0.525, wz)
    );
    physics.world.createCollider(RAPIER.ColliderDesc.cuboid(1.6, 0.525, 0.6), body);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.16, 2.2),
      canopyMat
    );
    roof.position.set(wx, 2.55, wz);
    roof.castShadow = true;
    group.add(roof);

    for (const dx of [-1.5, 1.5]) {
      for (const dz of [-0.85, 0.85]) {
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.05, 2.5, 8),
          poleMat
        );
        pole.position.set(wx + dx, 1.25, wz + dz);
        group.add(pole);
      }
    }

    const lantern = new THREE.PointLight(0xfef08a, 1.6, 12);
    lantern.position.set(wx, 2.3, wz + 0.5);
    group.add(lantern);

    scene.add(group);
  }

  private populateCityNpcs(
    scene: THREE.Scene,
    physics: PhysicsSystem,
    skateParkCenter: { x: number; z: number },
    assetLoader?: AssetLoader
  ): void {
    const specs: NpcSpec[] = [];

    const safeWarung = this.findNearestClearGround(
      NPC_BALANCE.warungPosition.x,
      NPC_BALANCE.warungPosition.z,
      16
    );
    specs.push({
      id: 'npc_vendor_1',
      name: 'Pak Joko (Warung)',
      archetype: 'penjual',
      variantIndex: 2,
      homePos: {
        x: safeWarung.x,
        z: safeWarung.z - 1.15,
      },
      isStationaryVendor: true,
    });

    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const safePos = this.findNearestClearGround(
        skateParkCenter.x + Math.cos(angle) * 18,
        skateParkCenter.z + 20 + Math.sin(angle) * 10,
        16
      );
      specs.push({
        id: `npc_skater_${i + 1}`,
        name: `${NPC_FIRST_NAMES[i]} (Skater)`,
        archetype: 'skater',
        variantIndex: i % 2 === 0 ? 1 : 6,
        homePos: safePos,
        isCyclist: i < 3,
        aggressive: i % 2 === 1,
      });
    }

    const zoneSeeds: Array<{ x: number; z: number; radius: number }> = [
      { x: -155, z: 148, radius: 38 },
      { x: 0, z: 0, radius: 55 },
      { x: -145, z: -145, radius: 42 },
      { x: 95, z: 85, radius: 45 },
    ];

    for (let i = 7; i < NPC_BALANCE.totalPopulation; i++) {
      const seed = zoneSeeds[i % zoneSeeds.length];
      const angle = (i * 2.39996) % (Math.PI * 2);
      const dist = 8 + ((i * 11) % seed.radius);
      const archetype: NpcArchetype =
        i % 4 === 0 ? 'cuek' : i % 9 === 0 ? 'penjual' : 'ramah';

      const safePos = this.findNearestClearGround(
        seed.x + Math.cos(angle) * dist,
        seed.z + Math.sin(angle) * dist,
        22
      );

      specs.push({
        id: `npc_citizen_${i + 1}`,
        name: NPC_FIRST_NAMES[i % NPC_FIRST_NAMES.length],
        archetype,
        variantIndex: i,
        homePos: safePos,
        isCyclist: i % 7 === 0,
        aggressive: i % 4 === 1,
      });
    }

    for (const spec of specs) {
      const npc = new NPC(spec, scene, physics, assetLoader);
      npc.currentWaypoint = this.pickWaypointForRoutine(npc, 8.0);
      this.npcs.push(npc);
    }
  }

  private pickWaypointForRoutine(npc: NPC, currentHour: number): THREE.Vector3 {
    if (npc.archetype === 'skater') {
      const skateZone = this.zoneWaypoints[3];
      const base =
        skateZone.points[Math.floor(Math.random() * skateZone.points.length)];
      const safe = this.findNearestClearGround(
        base.x + (Math.random() - 0.5) * 6,
        base.z + (Math.random() - 0.5) * 6,
        10
      );
      return new THREE.Vector3(safe.x, 1.0, safe.z);
    }

    let preferredIndex = 1;
    const roll = Math.random();
    if (currentHour >= 6 && currentHour < 11) {
      preferredIndex = roll < 0.6 ? 2 : 0;
    } else if (currentHour >= 11 && currentHour < 17) {
      preferredIndex = roll < 0.65 ? 1 : 2;
    } else {
      preferredIndex = roll < 0.65 ? 0 : 1;
    }

    const zone = this.zoneWaypoints[preferredIndex];
    const basePt =
      zone.points[Math.floor(Math.random() * zone.points.length)];
    const safe = this.findNearestClearGround(
      basePt.x + (Math.random() - 0.5) * 10,
      basePt.z + (Math.random() - 0.5) * 10,
      14
    );
    return new THREE.Vector3(safe.x, 1.0, safe.z);
  }

  public getActiveNpcs(): NPC[] {
    return this.npcs.filter((n) => n.isActive());
  }

  public alertBystanders(
    origin: { x: number; z: number },
    radius = COMBAT_BALANCE.bystanderAlertRadius,
    excludeId?: string
  ): void {
    for (const npc of this.npcs) {
      if (
        !npc.isActive() ||
        npc.id === excludeId ||
        npc.getState() === 'knockedOut'
      ) {
        continue;
      }
      const dist = Math.hypot(
        npc.getPosition().x - origin.x,
        npc.getPosition().z - origin.z
      );
      if (dist <= radius) {
        if (npc.aggressive) {
          npc.triggerFight();
        } else {
          npc.triggerFlee(origin);
        }
      }
    }
  }

  public calmDownFighters(): void {
    for (const npc of this.npcs) {
      npc.calmDown();
    }
  }

  public handleBikeCollisions(
    dt: number,
    bikePos: { x: number; y: number; z: number },
    bikeHeading: number,
    isRidingBike: boolean,
    isBikeFallen: boolean
  ): BikeNpcCollisionResult | null {
    if (!isRidingBike || isBikeFallen) {
      this.prevBikePos = new THREE.Vector3(bikePos.x, bikePos.y, bikePos.z);
      return null;
    }

    let speed = 0;
    let moveDirX = Math.sin(bikeHeading);
    let moveDirZ = Math.cos(bikeHeading);

    if (this.prevBikePos && dt > 0.0001) {
      const vx = (bikePos.x - this.prevBikePos.x) / dt;
      const vz = (bikePos.z - this.prevBikePos.z) / dt;
      speed = Math.hypot(vx, vz);
      if (speed > 0.25) {
        moveDirX = vx / speed;
        moveDirZ = vz / speed;
      }
    }
    this.prevBikePos = new THREE.Vector3(bikePos.x, bikePos.y, bikePos.z);

    if (speed < 1.8) return null;

    const rearX = bikePos.x - moveDirX * 0.6;
    const rearZ = bikePos.z - moveDirZ * 0.6;
    const frontX = bikePos.x + moveDirX * 0.78;
    const frontZ = bikePos.z + moveDirZ * 0.78;
    const hitRadius = 0.78;
    const hitRadiusSq = hitRadius * hitRadius;

    for (const npc of this.npcs) {
      if (!npc.isActive() || npc.getState() === 'knockedOut') continue;
      const nPos = npc.getPosition();
      if (Math.abs(nPos.y - bikePos.y) > 1.8) continue;

      const distSq = pointToSegmentDistSq(
        nPos.x,
        nPos.z,
        rearX,
        rearZ,
        frontX,
        frontZ
      );

      if (distSq <= hitRadiusSq) {
        const toNpcX = nPos.x - bikePos.x;
        const toNpcZ = nPos.z - bikePos.z;
        const sideDot = toNpcX * -moveDirZ + toNpcZ * moveDirX;
        const lateralSign = sideDot >= 0 ? 1 : -1;
        const launchX = moveDirX * 0.8 + -moveDirZ * 0.6 * lateralSign;
        const launchZ = moveDirZ * 0.8 + moveDirX * 0.6 * lateralSign;

        npc.knockOutFromVehicle(launchX, launchZ, speed);
        this.eventBus.emit('combat:npcKnockedOut', {
          npcId: npc.id,
          npcName: npc.name,
          source: 'bike',
        });

        this.alertBystanders(nPos, COMBAT_BALANCE.bystanderAlertRadius, npc.id);

        if (npc.isCyclist) {
          return {
            type: 'cyclist',
            npcName: npc.name,
            bothFall: true,
          };
        }

        return {
          type: 'pedestrian',
          npcName: npc.name,
          bothFall: false,
        };
      }
    }

    return null;
  }

  public update(
    dt: number,
    playerPos: { x: number; y: number; z: number 
  },
    isInsideHouse: boolean,
    currentHour: number,
    onNpcAttackPlayer?: (npc: NPC, damage: number) => void
  ): void {
    if (this.vendorSnackCooldown > 0) {
      this.vendorSnackCooldown = Math.max(0, this.vendorSnackCooldown - dt);
    }

    if (isInsideHouse) {
      if (this.activeDialogNpc) {
        this.closeDialog();
      }
      this.nearestTalkableNpc = null;
      return;
    }

    const activeList: NPC[] = [];
    for (const npc of this.npcs) {
      const dist = Math.hypot(
        npc.getPosition().x - playerPos.x,
        npc.getPosition().z - playerPos.z
      );

      if (!npc.isActive()) {
        if (
          dist <= NPC_BALANCE.spawnRadius &&
          activeList.length < NPC_BALANCE.maxActiveTarget
        ) {
          const safe = this.findNearestClearGround(
            npc.getPosition().x,
            npc.getPosition().z,
            18
          );
          npc.getPosition().set(safe.x, 1.0, safe.z);
          npc.setActive(true);
          activeList.push(npc);
        }
      } else {
        if (
          dist > NPC_BALANCE.despawnRadius &&
          npc !== this.activeDialogNpc &&
          npc.getState() !== 'fight'
        ) {
          npc.setActive(false);
        } else {
          activeList.push(npc);
        }
      }
    }

    if (activeList.length < NPC_BALANCE.minActiveTarget) {
      for (const npc of this.npcs) {
        if (!npc.isActive()) {
          const angle = Math.random() * Math.PI * 2;
          const r = 38 + Math.random() * 65;
          const safeSpawn = this.findNearestClearGround(
            playerPos.x + Math.cos(angle) * r,
            playerPos.z + Math.sin(angle) * r,
            24
          );
          npc.getPosition().set(safeSpawn.x, 1.0, safeSpawn.z);
          npc.currentWaypoint = this.pickWaypointForRoutine(npc, currentHour);
          npc.setActive(true);
          activeList.push(npc);
          if (activeList.length >= NPC_BALANCE.minActiveTarget) break;
        }
      }
    }

    let closestNpc: NPC | null = null;
    let closestDist = NPC_BALANCE.interactDistance;

    for (const npc of activeList) {
      npc.update(
        dt,
        playerPos,
        activeList,
        (targetNpc) => this.pickWaypointForRoutine(targetNpc, currentHour),
        onNpcAttackPlayer
      );

      const st = npc.getState();
      if (st !== 'knockedOut' && st !== 'flee' && st !== 'fight') {
        const d = Math.hypot(
          npc.getPosition().x - playerPos.x,
          npc.getPosition().z - playerPos.z
        );
        if (d <= closestDist) {
          closestDist = d;
          closestNpc = npc;
        }
      }
    }

    this.nearestTalkableNpc = closestNpc;

    if (this.activeDialogNpc) {
      const talkDist = Math.hypot(
        this.activeDialogNpc.getPosition().x - playerPos.x,
        this.activeDialogNpc.getPosition().z - playerPos.z
      );
      if (talkDist > NPC_BALANCE.interactDistance + 1.5) {
        this.closeDialog();
      }
    }

    this.eventBus.emit('npc:spawnStats', {
      activeCount: activeList.length,
      totalCount: this.npcs.length,
    });
  
    this.updateWarungVisitors(dt);
  }

  public getNearestTalkableNpc(): NPC | null {
    return this.nearestTalkableNpc;
  }

  public isDialogOpen(): boolean {
    return this.activeDialogNpc !== null;
  }

  public startOrAdvanceDialog(playerPos: {
    x: number;
    y: number;
    z: number;
  }): boolean {
    if (this.activeDialogNpc) {
      const hasMore = this.activeDialogNpc.advanceDialogue();
      if (!hasMore) {
        this.closeDialog();
      }
      return true;
    }

    if (this.nearestTalkableNpc) {
      this.activeDialogNpc = this.nearestTalkableNpc;
      this.activeDialogNpc.startTalking(playerPos);
      this.eventBus.emit('npc:talkStarted', {
        npcId: this.activeDialogNpc.id,
        npcName: this.activeDialogNpc.name,
        archetype: this.activeDialogNpc.archetype,
      });
      return true;
    }

    return false;
  }

  public consumeVendorSnack(): boolean {
    if (
      !this.activeDialogNpc ||
      this.activeDialogNpc.archetype !== 'penjual' ||
      this.vendorSnackCooldown > 0
    ) {
      return false;
    }
    this.vendorSnackCooldown = 25;
    return true;
  }

  public closeDialog(): void {
    if (!this.activeDialogNpc) return;
    const endedId = this.activeDialogNpc.id;
    this.activeDialogNpc.stopTalking();
    this.activeDialogNpc = null;
    this.eventBus.emit('npc:talkEnded', { npcId: endedId });
  }

  public getActiveDialogViewModel(): DialogViewModel | null {
    if (!this.activeDialogNpc) return null;
    const npc = this.activeDialogNpc;
    const lineData = npc.getCurrentDialogueLine();

    const archetypeLabels: Record<NpcArchetype, string> = {
      ramah: 'Warga Ramah',
      cuek: 'Warga Cuek',
      penjual: 'Pedagang Warung',
      skater: 'Skater & BMX',
    };

    return {
      npcName: npc.name,
      archetypeLabel: archetypeLabels[npc.archetype],
      archetype: npc.archetype,
      line: lineData.line,
      lineNumber: lineData.lineNumber,
      totalLines: lineData.totalLines,
      hasNext: lineData.hasNext,
      canReceiveVendorSnack:
        npc.archetype === 'penjual' && this.vendorSnackCooldown <= 0,
    };
  }

  public getActiveCount(): number {
    let count = 0;
    for (const npc of this.npcs) {
      if (npc.isActive()) count++;
    }
    return count;
  }

  private pickRandomDispersePoint(): THREE.Vector3 {
    const pt =
      this.cityDispersePoints[
        Math.floor(Math.random() * this.cityDispersePoints.length)
      ];
    return new THREE.Vector3(
      pt.x + (Math.random() - 0.5) * 14,
      0,
      pt.z + (Math.random() - 0.5) * 14
    );
  }

  private tryAssignWarungSlot(npc: NPC): THREE.Vector3 | null {
    if (npc.isVendorNpc() || npc.isCyclistNpc()) return null;
    if ((this.warungCooldowns.get(npc.id) ?? 0) > 0) return null;

    const existing = this.warungSlots.find((s) => s.occupantId === npc.id);
    if (existing) {
      return new THREE.Vector3(existing.x, 0, existing.z);
    }

    const freeSlot = this.warungSlots.find((s) => s.occupantId === null);
    if (!freeSlot) {
      return null;
    }

    freeSlot.occupantId = npc.id;
    freeSlot.timer = 12 + Math.random() * 6;
    freeSlot.travelTimer = 25;
    return new THREE.Vector3(freeSlot.x, 0, freeSlot.z);
  }

  private updateWarungVisitors(dt: number): void {
    // 1. Kurangi timer cooldown warga yang baru selesai dari warung
    for (const [id, cd] of this.warungCooldowns.entries()) {
      if (cd - dt <= 0) {
        this.warungCooldowns.delete(id);
      } else {
        this.warungCooldowns.set(id, cd - dt);
      }
    }

    const activeNpcs = this.getActiveNpcs();
    const npcById = new Map<string | number, NPC>();
    for (const n of activeNpcs) {
      npcById.set(n.id, n);
    }

    // 2. Kelola maksimal 3 slot pengunjung aktif di depan meja warung
    for (const slot of this.warungSlots) {
      if (slot.occupantId === null) continue;

      const visitor = npcById.get(slot.occupantId);
      if (
        !visitor ||
        visitor.isCyclistNpc() ||
        (visitor.getState() !== 'walk' && visitor.getState() !== 'idle')
      ) {
        slot.occupantId = null;
        slot.timer = 0;
        slot.travelTimer = 0;
        continue;
      }

      const pos = visitor.getPosition();
      const distToSlot = Math.hypot(pos.x - slot.x, pos.z - slot.z);

      if (distToSlot <= 1.05) {
        // Sudah tiba di depan warung: hadap ke meja pedagang (+X) dan hitung durasi mampir
        visitor.setFacingAngle(Math.PI / 2);
        slot.timer -= dt;
        if (slot.timer <= 0) {
          slot.occupantId = null;
          slot.timer = 0;
          this.warungCooldowns.set(visitor.id, 60);
          const leavePt = this.pickRandomDispersePoint();
          visitor.redirectWalkTarget(leavePt.x, leavePt.z);
        }
      } else {
        slot.travelTimer -= dt;
        if (slot.travelTimer <= 0) {
          // Batalkan jika perjalanan terhalang terlalu lama
          slot.occupantId = null;
          this.warungCooldowns.set(visitor.id, 30);
        } else {
          visitor.redirectWalkTarget(slot.x, slot.z);
        }
      }
    }

    // 3. Cegah kerumunan liar: arahkan warga non-slot & pesepeda menjauh dari area warung
    const wx = NPC_BALANCE.warungPosition.x;
    const wz = NPC_BALANCE.warungPosition.z;
    for (const npc of activeNpcs) {
      if (npc.isVendorNpc()) continue;
      const hasSlot = this.warungSlots.some((s) => s.occupantId === npc.id);
      if (hasSlot) continue;

      const pos = npc.getPosition();
      const distToWarung = Math.hypot(pos.x - wx, pos.z - wz);
      if (distToWarung < 9.5 && (npc.getState() === 'idle' || npc.getState() === 'walk')) {
        const assigned = this.tryAssignWarungSlot(npc);
        if (assigned) {
          npc.redirectWalkTarget(assigned.x, assigned.z);
          continue;
        }
        this.warungCooldowns.set(npc.id, 45);
        const disperse = this.pickRandomDispersePoint();
        npc.redirectWalkTarget(disperse.x, disperse.z);
      }
    }
  }

}
