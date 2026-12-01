import * as THREE from 'three';
import type { EventBus } from '../core/EventBus';

interface ActiveParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  gravity: number;
  spinSpeed: number;
  orbitCenter?: THREE.Vector3;
  orbitAngle?: number;
}

export class ParticleSystem {
  private scene: THREE.Scene;
  private particles: ActiveParticle[] = [];
  private dustGeo = new THREE.DodecahedronGeometry(0.11, 0);
  private sparkGeo = new THREE.BoxGeometry(0.07, 0.07, 0.16);
  private starGeo = new THREE.OctahedronGeometry(0.13, 0);
  private sparkCooldown = 0;

  constructor(scene: THREE.Scene, eventBus: EventBus) {
    this.scene = scene;

    eventBus.on('player:landed', ({ x, y, z }) => {
      this.emitBurst({ x, y: y - 0.65, z }, 7, 0xd6d3d1, 2.4, 0.45, 'dust');
    });

    eventBus.on('trick:landed', ({ rating }) => {
      // Ledakan partikel akan dipicu dari posisi sepeda pada update jika perlu
      void rating;
    });
  }

  public emitBurst(
    origin: { x: number; y: number; z: number },
    count: number,
    colorHex: number,
    speed: number,
    maxAge: number,
    kind: 'dust' | 'spark' | 'star' = 'dust'
  ): void {
    if (this.particles.length > 140) return;

    const geo =
      kind === 'spark'
        ? this.sparkGeo
        : kind === 'star'
        ? this.starGeo
        : this.dustGeo;

    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(
        origin.x + (Math.random() - 0.5) * 0.35,
        origin.y + Math.random() * 0.25,
        origin.z + (Math.random() - 0.5) * 0.35
      );
      this.scene.add(mesh);

      const angle = Math.random() * Math.PI * 2;
      const horiz = (0.35 + Math.random() * 0.65) * speed;
      const vel = new THREE.Vector3(
        Math.cos(angle) * horiz,
        (0.45 + Math.random() * 0.75) * speed,
        Math.sin(angle) * horiz
      );

      this.particles.push({
        mesh,
        vel,
        age: 0,
        maxAge: maxAge * (0.8 + Math.random() * 0.4),
        gravity: kind === 'spark' ? 11.0 : 5.5,
        spinSpeed: (Math.random() - 0.5) * 10,
      });
    }
  }

  public emitKoStars(headPos: { x: number; y: number; z: number }): void {
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 1.0,
      });
      const mesh = new THREE.Mesh(this.starGeo, mat);
      const orbitAngle = (i / 3) * Math.PI * 2;
      const center = new THREE.Vector3(headPos.x, headPos.y + 0.55, headPos.z);
      mesh.position.set(
        center.x + Math.cos(orbitAngle) * 0.48,
        center.y,
        center.z + Math.sin(orbitAngle) * 0.48
      );
      this.scene.add(mesh);

      this.particles.push({
        mesh,
        vel: new THREE.Vector3(0, 0.12, 0),
        age: 0,
        maxAge: 2.2,
        gravity: 0,
        spinSpeed: 6.0,
        orbitCenter: center,
        orbitAngle,
      });
    }
  }

  public emitRailSpark(pos: { x: number; y: number; z: number }, dt: number): void {
    this.sparkCooldown -= dt;
    if (this.sparkCooldown > 0) return;
    this.sparkCooldown = 0.05;
    this.emitBurst(
      { x: pos.x, y: pos.y - 0.45, z: pos.z },
      2,
      0xfbbf24,
      2.6,
      0.28,
      'spark'
    );
  }

  public update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      const t = p.age / p.maxAge;

      if (t >= 1) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }

      if (p.orbitCenter !== undefined && p.orbitAngle !== undefined) {
        p.orbitAngle += dt * 4.5;
        p.orbitCenter.y += p.vel.y * dt;
        p.mesh.position.set(
          p.orbitCenter.x + Math.cos(p.orbitAngle) * 0.48,
          p.orbitCenter.y,
          p.orbitCenter.z + Math.sin(p.orbitAngle) * 0.48
        );
      } else {
        p.vel.y -= p.gravity * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
      }

      p.mesh.rotation.x += p.spinSpeed * dt;
      p.mesh.rotation.y += p.spinSpeed * dt;

      const scale = Math.max(0.05, 1 - t * 0.75);
      p.mesh.scale.set(scale, scale, scale);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity =
        t > 0.65 ? (1 - t) / 0.35 : 0.95;
    }
  }
}
