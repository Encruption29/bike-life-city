import * as THREE from 'three';
import { WANTED_BALANCE } from '../config/m9Balance';

interface PoliceUnit {
  group: THREE.Group;
  sirenMesh: THREE.Mesh;
  sirenMat: THREE.MeshBasicMaterial;
  x: number;
  z: number;
  walkPhase: number;
}

export class WantedSystem {
  private stars = 0;
  private decayTimer = 0;
  private sirenTimer = 0;
  private units: PoliceUnit[] = [];
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public getStars(): number {
    return this.stars;
  }

  public reportCrime(playerPos: { x: number; z: number }): number {
    const prev = this.stars;
    this.stars = Math.min(WANTED_BALANCE.maxStars, this.stars + 1);
    this.decayTimer = WANTED_BALANCE.decaySecondsPerStar;
    if (this.stars > prev) {
      this.ensurePoliceCount(this.stars, playerPos);
    }
    return this.stars;
  }

  public clearWanted(): void {
    this.stars = 0;
    this.decayTimer = 0;
    for (const u of this.units) {
      this.scene.remove(u.group);
    }
    this.units = [];
  }

  private createPoliceMesh(spawnX: number, spawnZ: number): PoliceUnit {
    const group = new THREE.Group();
    const uniformMat = new THREE.MeshStandardMaterial({
      color: 0x1e3a8a,
      roughness: 0.6,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xf1c27d,
      roughness: 0.7,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.8,
    });

    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.75, 0.28), darkMat);
    legs.position.y = 0.375;
    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.72, 0.32),
      uniformMat
    );
    torso.position.y = 1.1;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.36), skinMat);
    head.position.y = 1.66;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.14, 12), uniformMat);
    cap.position.y = 1.88;

    const sirenMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const sirenMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.1, 0.18),
      sirenMat
    );
    sirenMesh.position.y = 2.02;

    group.add(legs, torso, head, cap, sirenMesh);
    group.position.set(spawnX, 0, spawnZ);
    group.castShadow = true;
    this.scene.add(group);

    return {
      group,
      sirenMesh,
      sirenMat,
      x: spawnX,
      z: spawnZ,
      walkPhase: Math.random() * Math.PI * 2,
    };
  }

  private ensurePoliceCount(
    count: number,
    playerPos: { x: number; z: number }
  ): void {
    while (this.units.length < count) {
      const angle = (this.units.length * 2.1) + Math.random();
      const dist = 24 + this.units.length * 6;
      const sx = THREE.MathUtils.clamp(
        playerPos.x + Math.cos(angle) * dist,
        -145,
        145
      );
      const sz = THREE.MathUtils.clamp(
        playerPos.z + Math.sin(angle) * dist,
        -145,
        145
      );
      this.units.push(this.createPoliceMesh(sx, sz));
    }
  }

  public update(
    dt: number,
    playerPos: { x: number; y: number; z: number },
    isInsideHouse: boolean
  ): { busted: boolean; escaped: boolean } {
    if (this.stars <= 0) return { busted: false, escaped: false };

    this.sirenTimer += dt * 8;
    const isRed = Math.sin(this.sirenTimer) >= 0;

    // Jika masuk rumah, waktu kabur berjalan 2x lebih cepat
    this.decayTimer -= isInsideHouse ? dt * 2.0 : dt;
    if (this.decayTimer <= 0) {
      this.stars--;
      if (this.stars <= 0) {
        this.clearWanted();
        return { busted: false, escaped: true };
      }
      this.decayTimer = WANTED_BALANCE.decaySecondsPerStar;
      while (this.units.length > this.stars) {
        const removed = this.units.pop();
        if (removed) this.scene.remove(removed.group);
      }
    }

    if (isInsideHouse) {
      return { busted: false, escaped: false };
    }

    for (const unit of this.units) {
      unit.sirenMat.color.setHex(isRed ? 0xef4444 : 0x3b82f6);

      const dx = playerPos.x - unit.x;
      const dz = playerPos.z - unit.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 0.05) {
        const speed = WANTED_BALANCE.policeChaseSpeed + this.stars * 0.45;
        unit.x += (dx / dist) * speed * dt;
        unit.z += (dz / dist) * speed * dt;
        unit.walkPhase += dt * 11;
        unit.group.position.set(
          unit.x,
          Math.abs(Math.sin(unit.walkPhase)) * 0.08,
          unit.z
        );
        unit.group.rotation.y = Math.atan2(dx, dz);
      }

      if (dist <= WANTED_BALANCE.arrestRadius && playerPos.y < 3.0) {
        this.clearWanted();
        return { busted: true, escaped: false };
      }
    }

    return { busted: false, escaped: false };
  }
}
