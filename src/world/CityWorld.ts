import * as THREE from 'three';
import { CITY_BALANCE  , NPC_BALANCE } from '../config/balance';
import type { PhysicsSystem } from '../systems/PhysicsSystem';

interface BuildingSpec {
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  color: number;
  roofColor?: number;
}

export class CityWorld {
  private lampBulbMaterial: THREE.MeshStandardMaterial;

  constructor(scene: THREE.Scene, physics: PhysicsSystem) {
    this.lampBulbMaterial = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 0.0,
      roughness: 0.2,
    });

    this.buildBaseTerrain(scene, physics);
    this.buildRoadsAndSidewalks(scene, physics);
    this.buildDistrictsAndBuildings(scene, physics);
    this.buildHillsAndSkateparkPad(scene, physics);
    this.buildStreetLampsAndTrees(scene, physics);
    this.buildWorldBoundaries(scene, physics);
  }

  public setNightLights(isNight: boolean): void {
    this.lampBulbMaterial.emissiveIntensity = isNight ? 2.4 : 0.0;
  }

  public getZoneName(x: number, z: number): string {
    if (x < -45 && z > 45) return 'Perumahan (Rumah Pemain)';
    if (x < -45 && z < -45) return 'Taman Kota';
    if (x > 45 && z > 45) return 'Skate Park';
    if (x > 45 && z < -45) return 'Jalur Tanah & Perbukitan';
    return 'Pusat Kota';
  }

  private buildBaseTerrain(scene: THREE.Scene, physics: PhysicsSystem): void {
    const size = CITY_BALANCE.size;
    const thickness = 2;

    const groundGeo = new THREE.BoxGeometry(size, thickness, size);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x5da143,
      roughness: 0.9,
    });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.position.set(0, -thickness / 2, 0);
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);

    physics.createStaticBox(0, -thickness / 2, 0, size, thickness, size);
  }

  private buildRoadsAndSidewalks(
    scene: THREE.Scene,
    physics: PhysicsSystem
  ): void {
    const size = CITY_BALANCE.size;
    const rw = CITY_BALANCE.roadWidth;
    const sw = CITY_BALANCE.sidewalkWidth;
    const sh = CITY_BALANCE.sidewalkHeight;

    const roadMat = new THREE.MeshStandardMaterial({
      color: 0x27272a,
      roughness: 0.85,
    });
    const sidewalkMat = new THREE.MeshStandardMaterial({
      color: 0xd4d4d8,
      roughness: 0.8,
    });
    const lineMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      roughness: 0.5,
    });
    const zebraMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.6,
    });

    // Jaringan jalan utama (Utara-Selatan dan Timur-Barat di -120, 0, +120)
    const roadCoords = [-120, 0, 120];
    const roadSpan = size - 40;

    for (const coord of roadCoords) {
      // Jalan arah Utara-Selatan (sepanjang Z)
      const nsRoad = new THREE.Mesh(
        new THREE.BoxGeometry(rw, 0.04, roadSpan),
        roadMat
      );
      nsRoad.position.set(coord, 0.02, 0);
      nsRoad.receiveShadow = true;
      scene.add(nsRoad);

      // Trotoar kiri & kanan jalan NS (dengan fisik auto-step)
      for (const side of [-1, 1]) {
        const sx = coord + side * (rw / 2 + sw / 2);
        const swMesh = new THREE.Mesh(
          new THREE.BoxGeometry(sw, sh, roadSpan),
          sidewalkMat
        );
        swMesh.position.set(sx, sh / 2, 0);
        swMesh.receiveShadow = true;
        scene.add(swMesh);
        physics.createStaticBox(sx, sh / 2, 0, sw, sh, roadSpan);
      }

      // Jalan arah Timur-Barat (sepanjang X)
      const ewRoad = new THREE.Mesh(
        new THREE.BoxGeometry(roadSpan, 0.05, rw),
        roadMat
      );
      ewRoad.position.set(0, 0.025, coord);
      ewRoad.receiveShadow = true;
      scene.add(ewRoad);

      // Trotoar atas & bawah jalan EW
      for (const side of [-1, 1]) {
        const sz = coord + side * (rw / 2 + sw / 2);
        const swMesh = new THREE.Mesh(
          new THREE.BoxGeometry(roadSpan, sh, sw),
          sidewalkMat
        );
        swMesh.position.set(0, sh / 2, sz);
        swMesh.receiveShadow = true;
        scene.add(swMesh);
        physics.createStaticBox(0, sh / 2, sz, roadSpan, sh, sw);
      }
    }

    // Marka garis tengah jalan (InstancedMesh agar ringan di GPU)
    const dashGeo = new THREE.BoxGeometry(0.28, 0.02, 3.2);
    const dashPositions: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();

    for (const coord of roadCoords) {
      for (let z = -260; z <= 260; z += 10) {
        if (roadCoords.some((rc) => Math.abs(z - rc) < 9)) continue;
        dummy.position.set(coord, 0.055, z);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        dashPositions.push(dummy.matrix.clone());

        dummy.position.set(z, 0.06, coord);
        dummy.rotation.set(0, Math.PI / 2, 0);
        dummy.updateMatrix();
        dashPositions.push(dummy.matrix.clone());
      }
    }

    const dashInstanced = new THREE.InstancedMesh(
      dashGeo,
      lineMat,
      dashPositions.length
    );
    dashPositions.forEach((mat, i) => dashInstanced.setMatrixAt(i, mat));
    scene.add(dashInstanced);

    // Zebra cross di setiap persimpangan jalan
    const zebraGeo = new THREE.BoxGeometry(0.65, 0.02, 2.6);
    const zebraMatrices: THREE.Matrix4[] = [];
    for (const ix of roadCoords) {
      for (const iz of roadCoords) {
        for (let offset = -4.2; offset <= 4.2; offset += 1.4) {
          for (const dir of [-1, 1]) {
            dummy.position.set(ix + offset, 0.065, iz + dir * 7.8);
            dummy.rotation.set(0, 0, 0);
            dummy.updateMatrix();
            zebraMatrices.push(dummy.matrix.clone());

            dummy.position.set(ix + dir * 7.8, 0.065, iz + offset);
            dummy.rotation.set(0, Math.PI / 2, 0);
            dummy.updateMatrix();
            zebraMatrices.push(dummy.matrix.clone());
          }
        }
      }
    }

    const zebraInstanced = new THREE.InstancedMesh(
      zebraGeo,
      zebraMat,
      zebraMatrices.length
    );
    zebraMatrices.forEach((mat, i) => zebraInstanced.setMatrixAt(i, mat));
    scene.add(zebraInstanced);
  }

  private buildDistrictsAndBuildings(
    scene: THREE.Scene,
    physics: PhysicsSystem
  ): void {
    const buildings: BuildingSpec[] = [
      // === ZONA PERUMAHAN (Barat Daya) ===
      // Rumah Pemain (krem hangat + atap terakota)
      { x: -155, z: 162, w: 14, h: 6.5, d: 12, color: 0xfef3c7, roofColor: 0xb45309 },
      // Rumah-rumah tetangga
      { x: -185, z: 162, w: 13, h: 6.0, d: 11, color: 0xe0f2fe, roofColor: 0x0369a1 },
      { x: -215, z: 162, w: 14, h: 7.0, d: 12, color: 0xfce7f3, roofColor: 0x9d174d },
      { x: -155, z: 205, w: 15, h: 6.5, d: 12, color: 0xdcfce7, roofColor: 0x15803d },
      { x: -190, z: 205, w: 14, h: 6.0, d: 11, color: 0xffedd5, roofColor: 0xc2410c },
      { x: -75, z: 165, w: 14, h: 6.5, d: 12, color: 0xf1f5f9, roofColor: 0x334155 },
      { x: -45, z: 165, w: 13, h: 6.0, d: 11, color: 0xfef9c3, roofColor: 0x854d0e },

      // === ZONA PUSAT KOTA (Tengah) ===
      // Minimarket (biru-merah cerah)
      { x: -32, z: -26, w: 18, h: 6.5, d: 14, color: 0x38bdf8, roofColor: 0x0284c7 },
      // Warung / Kafe Santai (oranye hangat)
      { x: 32, z: -26, w: 16, h: 5.5, d: 13, color: 0xfb923c, roofColor: 0x9a3412 },
      // Bike Shop (hijau emerald)
      { x: -32, z: 28, w: 18, h: 7.0, d: 14, color: 0x34d399, roofColor: 0x065f46 },
      // Gedung Perkantoran & Ruko Pusat Kota
      { x: 34, z: 30, w: 20, h: 16.0, d: 18, color: 0x94a3b8, roofColor: 0x475569 },
      { x: -78, z: -30, w: 22, h: 20.0, d: 20, color: 0xcbd5e1, roofColor: 0x64748b },
      { x: 78, z: -30, w: 20, h: 18.0, d: 18, color: 0xe2e8f0, roofColor: 0x475569 },
      { x: 78, z: 32, w: 22, h: 14.0, d: 20, color: 0xfde68a, roofColor: 0xb45309 },
      { x: -78, z: 32, w: 18, h: 12.0, d: 16, color: 0xbae6fd, roofColor: 0x0369a1 },
    ];

    for (const b of buildings) {
      const bodyGeo = new THREE.BoxGeometry(b.w, b.h, b.d);
      const bodyMat = new THREE.MeshStandardMaterial({
        color: b.color,
        roughness: 0.75,
      });
      const mesh = new THREE.Mesh(bodyGeo, bodyMat);
      mesh.position.set(b.x, b.h / 2, b.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);

      if (b.roofColor) {
        const roofGeo = new THREE.BoxGeometry(b.w + 0.8, 0.7, b.d + 0.8);
        const roofMat = new THREE.MeshStandardMaterial({
          color: b.roofColor,
          roughness: 0.7,
        });
        const roof = new THREE.Mesh(roofGeo, roofMat);
        roof.position.set(b.x, b.h + 0.35, b.z);
        roof.castShadow = true;
        scene.add(roof);
      }

      physics.createStaticBox(b.x, b.h / 2, b.z, b.w, b.h, b.d);
    }

    // Pelataran parkir sepeda di depan Rumah Pemain
    const padMesh = new THREE.Mesh(
      new THREE.BoxGeometry(8, 0.06, 6),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 })
    );
    padMesh.position.set(NPC_BALANCE.warungPosition.x, 0.03, NPC_BALANCE.warungPosition.z);
    padMesh.rotation.y = -1.5707963267948966;
    padMesh.receiveShadow = true;
    scene.add(padMesh);

    // === ZONA TAMAN KOTA (Barat Laut) ===
    const pondMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(14, 14, 0.12, 24),
      new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        roughness: 0.2,
      })
    );
    pondMesh.position.set(-185, 0.06, -185);
    pondMesh.receiveShadow = true;
    scene.add(pondMesh);
  }

  private buildHillsAndSkateparkPad(
    scene: THREE.Scene,
    physics: PhysicsSystem
  ): void {
    // Pelataran beton Skate Park di Tenggara (siap untuk ramp & rail di M5)
    const skatePad = new THREE.Mesh(
      new THREE.BoxGeometry(76, 0.25, 76),
      new THREE.MeshStandardMaterial({ color: 0xa1a1aa, roughness: 0.75 })
    );
    skatePad.position.set(46, 0.125, 46);
    skatePad.receiveShadow = true;
    scene.add(skatePad);
    physics.createStaticBox(180, 0.125, 180, 76, 0.25, 76);

    // Bukit / Tanjakan uji elevasi di Timur Laut (Jalur Tanah)
    const dirtMat = new THREE.MeshStandardMaterial({
      color: 0xa16207,
      roughness: 0.9,
    });

    const rampSpecs = [
      { x: 175, y: 1.5, z: -165, w: 28, h: 3.0, d: 34, rotX: -0.18 },
      { x: 175, y: 3.0, z: -195, w: 28, h: 6.0, d: 28, rotX: 0 },
      { x: 175, y: 1.5, z: -225, w: 28, h: 3.0, d: 34, rotX: 0.18 },
    ];

    for (const r of rampSpecs) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(r.w, r.h, r.d), dirtMat);
      mesh.position.set(r.x, r.y, r.z);
      mesh.rotation.x = r.rotX;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);

      // Kolisi miring dengan quaternion Rapier
      const q = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(r.rotX, 0, 0)
      );
      const bodyDesc = physics.world.createRigidBody(
        physics.getFixedBodyDesc(r.x, r.y, r.z, q)
      );
      const colDesc = physics.getCuboidColliderDesc(r.w / 2, r.h / 2, r.d / 2);
      physics.world.createCollider(colDesc, bodyDesc);
    }
  }

  private buildStreetLampsAndTrees(
    scene: THREE.Scene,
    physics: PhysicsSystem
  ): void {
    const roadCoords = [-120, 0, 120];
    const lampPositions: Array<{ x: number; z: number }> = [];

    for (const coord of roadCoords) {
      for (let pos = -240; pos <= 240; pos += CITY_BALANCE.lampSpacing) {
        if (roadCoords.some((rc) => Math.abs(pos - rc) < 12)) continue;
        lampPositions.push({ x: coord + 8.2, z: pos });
      }
    }

    const poleGeo = new THREE.CylinderGeometry(0.11, 0.15, 5.5, 6);
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.6,
    });
    const bulbGeo = new THREE.BoxGeometry(0.7, 0.22, 0.45);

    const poleInstanced = new THREE.InstancedMesh(
      poleGeo,
      poleMat,
      lampPositions.length
    );
    const bulbInstanced = new THREE.InstancedMesh(
      bulbGeo,
      this.lampBulbMaterial,
      lampPositions.length
    );

    const dummy = new THREE.Object3D();
    lampPositions.forEach((lp, idx) => {
      dummy.position.set(lp.x, 2.75, lp.z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      poleInstanced.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(lp.x - 0.35, 5.45, lp.z);
      dummy.updateMatrix();
      bulbInstanced.setMatrixAt(idx, dummy.matrix);

      physics.createStaticBox(lp.x, 2.75, lp.z, 0.35, 5.5, 0.35);
    });

    scene.add(poleInstanced);
    scene.add(bulbInstanced);

    // Pohon Taman Kota & Perumahan (InstancedMesh)
    const treeCoords = [
      { x: -160, z: -160 },
      { x: -210, z: -165 },
      { x: -165, z: -215 },
      { x: -215, z: -210 },
      { x: -145, z: -185 },
      { x: -225, z: -185 },
      { x: -170, z: 142 },
      { x: -200, z: 142 },
      { x: -60, z: 142 },
      { x: 60, z: 142 },
    ];

    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.38, 2.6, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f });
    const crownGeo = new THREE.ConeGeometry(2.1, 4.2, 7);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x15803d });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCoords.length);

    treeCoords.forEach((tc, i) => {
      dummy.position.set(tc.x, 1.3, tc.z);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tc.x, 4.2, tc.z);
      dummy.updateMatrix();
      crowns.setMatrixAt(i, dummy.matrix);

      physics.createStaticBox(tc.x, 1.5, tc.z, 0.8, 3.0, 0.8);
    });

    scene.add(trunks);
    scene.add(crowns);
  }

  private buildWorldBoundaries(
    scene: THREE.Scene,
    physics: PhysicsSystem
  ): void {
    const half = CITY_BALANCE.size / 2;
    const h = CITY_BALANCE.boundaryHeight;
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x57534e,
      roughness: 0.9,
    });

    const walls = [
      { x: 0, z: -half, w: CITY_BALANCE.size, d: 4 },
      { x: 0, z: half, w: CITY_BALANCE.size, d: 4 },
      { x: -half, z: 0, w: 4, d: CITY_BALANCE.size },
      { x: half, z: 0, w: 4, d: CITY_BALANCE.size },
    ];

    for (const w of walls) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w.w, h, w.d),
        wallMat
      );
      mesh.position.set(w.x, h / 2, w.z);
      scene.add(mesh);
      physics.createStaticBox(w.x, h / 2, w.z, w.w, h, w.d);
    }
  }
}
