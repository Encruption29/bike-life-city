import * as THREE from 'three';
import { DELIVERY_DESTINATIONS } from '../config/m9Balance';

export interface ActiveDeliveryMission {
  label: string;
  targetX: number;
  targetZ: number;
  reward: number;
  timeRemaining: number;
  distanceMeters: number;
}

export class DeliverySystem {
  private activeMission: ActiveDeliveryMission | null = null;
  private beaconGroup: THREE.Group;
  private ringMesh: THREE.Mesh;
  private lastIndex = -1;
  private pulseTime = 0;

  constructor(scene: THREE.Scene) {
    this.beaconGroup = new THREE.Group();
    this.beaconGroup.visible = false;

    const beamGeo = new THREE.CylinderGeometry(1.1, 1.4, 14, 16, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.y = 7;

    const ringGeo = new THREE.RingGeometry(1.3, 2.0, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x4ade80,
      side: THREE.DoubleSide,
    });
    this.ringMesh = new THREE.Mesh(ringGeo, ringMat);
    this.ringMesh.position.y = 0.08;

    this.beaconGroup.add(beam, this.ringMesh);
    scene.add(this.beaconGroup);
  }

  public hasActiveMission(): boolean {
    return this.activeMission !== null;
  }

  public getActiveMission(): ActiveDeliveryMission | null {
    return this.activeMission ? { ...this.activeMission } : null;
  }

  public startNewMission(playerPos: { x: number; z: number }): ActiveDeliveryMission {
    let idx = Math.floor(Math.random() * DELIVERY_DESTINATIONS.length);
    if (idx === this.lastIndex) {
      idx = (idx + 1) % DELIVERY_DESTINATIONS.length;
    }
    this.lastIndex = idx;

    const dest = DELIVERY_DESTINATIONS[idx];
    const dist = Math.hypot(dest.x - playerPos.x, dest.z - playerPos.z);

    this.activeMission = {
      label: dest.label,
      targetX: dest.x,
      targetZ: dest.z,
      reward: dest.reward + Math.round((dist * 45) / 1000) * 1000,
      timeRemaining: dest.timeLimit,
      distanceMeters: Math.round(dist),
    };

    this.beaconGroup.position.set(dest.x, 0, dest.z);
    this.beaconGroup.visible = true;
    return { ...this.activeMission };
  }

  public cancelMission(): void {
    this.activeMission = null;
    this.beaconGroup.visible = false;
  }

  public update(
    dt: number,
    playerPos: { x: number; z: number }
  ): { completedReward?: number; completedLabel?: string; failed?: boolean } {
    if (!this.activeMission) return {};

    this.pulseTime += dt * 4;
    const scale = 1 + Math.sin(this.pulseTime) * 0.14;
    this.ringMesh.scale.set(scale, scale, 1);

    this.activeMission.timeRemaining = Math.max(
      0,
      this.activeMission.timeRemaining - dt
    );
    const dist = Math.hypot(
      this.activeMission.targetX - playerPos.x,
      this.activeMission.targetZ - playerPos.z
    );
    this.activeMission.distanceMeters = Math.round(dist);

    if (dist <= 3.6) {
      const reward = this.activeMission.reward;
      const label = this.activeMission.label;
      this.cancelMission();
      return { completedReward: reward, completedLabel: label };
    }

    if (this.activeMission.timeRemaining <= 0) {
      this.cancelMission();
      return { failed: true };
    }

    return {};
  }
}
