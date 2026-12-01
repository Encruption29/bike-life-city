import * as THREE from 'three';
import { PhysicsSystem } from '../systems/PhysicsSystem';

interface ObstacleSpec {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  color: number;
}

export class TestArena {
  constructor(scene: THREE.Scene, physics: PhysicsSystem) {
    this.buildGround(scene, physics);
    this.buildObstacles(scene, physics);
  }

  private buildGround(scene: THREE.Scene, physics: PhysicsSystem): void {
    const size = 120;
    const thickness = 2;

    const geo = new THREE.BoxGeometry(size, thickness, size);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x6ab04c,
      roughness: 0.85,
    });
    const groundMesh = new THREE.Mesh(geo, mat);
    groundMesh.position.set(0, -thickness / 2, 0);
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);

    const grid = new THREE.GridHelper(size, 60, 0x3f6212, 0x4d7c0f);
    grid.position.y = 0.01;
    scene.add(grid);

    physics.createStaticBox(0, -thickness / 2, 0, size, thickness, size);
  }

  private buildObstacles(scene: THREE.Scene, physics: PhysicsSystem): void {
    const obstacles: ObstacleSpec[] = [
      // Tangga uji auto-step & lompat bertingkat
      { x: 0, y: 0.2, z: -4, w: 4, h: 0.4, d: 2, color: 0x94a3b8 },
      { x: 0, y: 0.5, z: -6, w: 4, h: 1.0, d: 2, color: 0x64748b },
      { x: 0, y: 0.9, z: -8, w: 4, h: 1.8, d: 2, color: 0x475569 },
      { x: 0, y: 1.3, z: -11, w: 5, h: 2.6, d: 4, color: 0x334155 },

      // Balok rintangan lompat rendah
      { x: -6, y: 0.45, z: 0, w: 3, h: 0.9, d: 1.2, color: 0xf59e0b },
      { x: -6, y: 0.75, z: -5, w: 3.5, h: 1.5, d: 2.5, color: 0xea580c },

      // Pilar tinggi uji tabrakan dinding
      { x: 6, y: 2.0, z: -2, w: 2.2, h: 4.0, d: 2.2, color: 0xef4444 },
      { x: 9, y: 1.5, z: 4, w: 3.0, h: 3.0, d: 1.5, color: 0x3b82f6 },

      // Pagar batas arena
      { x: 0, y: 1.0, z: -60, w: 120, h: 2.0, d: 1, color: 0x78716c },
      { x: 0, y: 1.0, z: 60, w: 120, h: 2.0, d: 1, color: 0x78716c },
      { x: -60, y: 1.0, z: 0, w: 1, h: 2.0, d: 120, color: 0x78716c },
      { x: 60, y: 1.0, z: 0, w: 1, h: 2.0, d: 120, color: 0x78716c },
    ];

    for (const item of obstacles) {
      const geo = new THREE.BoxGeometry(item.w, item.h, item.d);
      const mat = new THREE.MeshStandardMaterial({
        color: item.color,
        roughness: 0.7,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(item.x, item.y, item.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);

      physics.createStaticBox(item.x, item.y, item.z, item.w, item.h, item.d);
    }
  }
}
