import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { HOUSE_BALANCE } from '../config/balance';
import type { PhysicsSystem } from '../systems/PhysicsSystem';

export type HouseInteractionAction =
  | 'enter'
  | 'exit'
  | 'eat'
  | 'drink'
  | 'sleep'
  | 'blocked_bike' | 'wardrobe';

export interface HouseInteraction {
  action: HouseInteractionAction;
  prompt: string;
}

export class PlayerHouse {
  private sceneRef!: THREE.Scene;
  private porchLight: THREE.PointLight;
  private interiorLight: THREE.PointLight;
  private exteriorWindowMat: THREE.MeshStandardMaterial;
  private interiorWindowMat: THREE.MeshStandardMaterial;

  private readonly exteriorDoorPos = new THREE.Vector3(
    HOUSE_BALANCE.exteriorDoorPos.x,
    HOUSE_BALANCE.exteriorDoorPos.y,
    HOUSE_BALANCE.exteriorDoorPos.z
  );
  private readonly interiorOrigin = new THREE.Vector3(
    HOUSE_BALANCE.interiorOrigin.x,
    HOUSE_BALANCE.interiorOrigin.y,
    HOUSE_BALANCE.interiorOrigin.z
  );

  private readonly exitDoorPos: THREE.Vector3;
  private readonly bedInteractPos: THREE.Vector3;
  private readonly foodInteractPos: THREE.Vector3;
  private readonly waterInteractPos: THREE.Vector3;

  constructor(scene: THREE.Scene, physics: PhysicsSystem) {
    this.sceneRef = scene;
    const ox = this.interiorOrigin.x;
    const oy = this.interiorOrigin.y;
    const oz = this.interiorOrigin.z;

    this.exitDoorPos = new THREE.Vector3(ox + 3.4, oy, oz);
    this.bedInteractPos = new THREE.Vector3(ox - 2.3, oy, oz - 2.0);
    this.waterInteractPos = new THREE.Vector3(ox + 1.1, oy, oz - 2.5);
    this.foodInteractPos = new THREE.Vector3(ox + 1.6, oy, oz + 1.9);

    this.exteriorWindowMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0xfef08a,
      emissiveIntensity: 0.25,
      roughness: 0.2,
    });

    this.interiorWindowMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.45,
      roughness: 0.2,
    });

    this.porchLight = new THREE.PointLight(0xfef08a, 1.8, 14);
    this.interiorLight = new THREE.PointLight(0xffedd5, 2.4, 18);

    this.buildExteriorBuilding(scene, physics);
    this.buildInteriorRoom(scene, physics);
  
    this.buildWardrobe();
  }

  private addStaticCollider(
    physics: PhysicsSystem,
    cx: number,
    cy: number,
    cz: number,
    hx: number,
    hy: number,
    hz: number
  ): void {
    const body = physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(cx, cy, cz)
    );
    physics.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz), body);
  }

  private buildExteriorBuilding(
    scene: THREE.Scene,
    physics: PhysicsSystem
  ): void {
    const group = new THREE.Group();

    // Posisi bangunan utama berada tepat di belakang pintu depan (x = -162.65 sampai -171.25)
    const frontWallX = -162.65;
    const houseDepthX = 8.6;
    const houseWidthZ = 10.4;
    const wallHeight = 3.4;
    const centerX = frontWallX - houseDepthX / 2; // -166.95
    const centerZ = 147.0;

    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.9,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      roughness: 0.85,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x78350f,
      roughness: 0.72,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      roughness: 0.78,
    });
    const brickMat = new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      roughness: 0.85,
    });
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.55,
    });
    const doorMat = new THREE.MeshStandardMaterial({
      color: 0x9a3412,
      roughness: 0.55,
    });
    const pathStoneMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.85,
    });
    const bushMat = new THREE.MeshStandardMaterial({
      color: 0x15803d,
      roughness: 0.9,
    });
    const matBeacon = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.65,
      roughness: 0.4,
    });

    // 1. Pondasi Batu Rumah
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(houseDepthX + 0.35, 0.28, houseWidthZ + 0.35),
      plinthMat
    );
    plinth.position.set(centerX, 0.14, centerZ);
    plinth.receiveShadow = true;
    group.add(plinth);

    // 2. Badan Utama Dinding Rumah
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(houseDepthX, wallHeight, houseWidthZ),
      wallMat
    );
    body.position.set(centerX, 0.28 + wallHeight / 2, centerZ);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Collider utama bangunan rumah agar pemain/sepeda/kamera tidak tembus dinding luar
    this.addStaticCollider(
      physics,
      centerX,
      1.95,
      centerZ,
      houseDepthX / 2,
      1.95,
      houseWidthZ / 2
    );

    // Pilar kayu sudut rumah
    const cornerOffsets: Array<[number, number]> = [
      [frontWallX - 0.08, centerZ - houseWidthZ / 2 + 0.08],
      [frontWallX - 0.08, centerZ + houseWidthZ / 2 - 0.08],
      [frontWallX - houseDepthX + 0.08, centerZ - houseWidthZ / 2 + 0.08],
      [frontWallX - houseDepthX + 0.08, centerZ + houseWidthZ / 2 - 0.08],
    ];
    for (const [cx, cz] of cornerOffsets) {
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, wallHeight + 0.06, 0.26),
        trimMat
      );
      post.position.set(cx, 0.28 + wallHeight / 2, cz);
      post.castShadow = true;
      group.add(post);
    }

    // 3. Atap Pelana (Pitched Roof) + Dinding Segitiga Gable
    const roofBaseY = 0.28 + wallHeight; // 3.68
    const roofPeakHeight = 2.05;
    const roofOverhangX = 0.55;
    const roofOverhangZ = 0.55;
    const halfSpanX = houseDepthX / 2 + roofOverhangX; // 4.85
    const slopeLen = Math.hypot(halfSpanX, roofPeakHeight);
    const slopeAngle = Math.atan2(roofPeakHeight, halfSpanX);

    const eastSlope = new THREE.Mesh(
      new THREE.BoxGeometry(slopeLen, 0.22, houseWidthZ + roofOverhangZ * 2),
      roofMat
    );
    eastSlope.position.set(
      centerX + halfSpanX / 2,
      roofBaseY + roofPeakHeight / 2,
      centerZ
    );
    eastSlope.rotation.z = -slopeAngle;
    eastSlope.castShadow = true;
    group.add(eastSlope);

    const westSlope = new THREE.Mesh(
      new THREE.BoxGeometry(slopeLen, 0.22, houseWidthZ + roofOverhangZ * 2),
      roofMat
    );
    westSlope.position.set(
      centerX - halfSpanX / 2,
      roofBaseY + roofPeakHeight / 2,
      centerZ
    );
    westSlope.rotation.z = slopeAngle;
    westSlope.castShadow = true;
    group.add(westSlope);

    // Balok bubungan atap
    const ridge = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.24, houseWidthZ + roofOverhangZ * 2 + 0.08),
      trimMat
    );
    ridge.position.set(centerX, roofBaseY + roofPeakHeight + 0.04, centerZ);
    group.add(ridge);

    // Dinding segitiga penutup ujung Utara & Selatan atap
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-houseDepthX / 2, 0);
    gableShape.lineTo(houseDepthX / 2, 0);
    gableShape.lineTo(0, roofPeakHeight - 0.06);
    gableShape.closePath();

    const gableGeo = new THREE.ExtrudeGeometry(gableShape, {
      depth: 0.24,
      bevelEnabled: false,
    });
    for (const sideZ of [-1, 1]) {
      const gable = new THREE.Mesh(gableGeo, wallMat);
      gable.position.set(
        centerX,
        roofBaseY - 0.02,
        centerZ + sideZ * (houseWidthZ / 2 - 0.12) - 0.12
      );
      gable.castShadow = true;
      group.add(gable);
    }

    // Cerobong asap bata di atap
    const chimney = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 1.55, 0.75),
      brickMat
    );
    chimney.position.set(centerX - 1.6, roofBaseY + 1.55, centerZ - 2.6);
    chimney.castShadow = true;
    group.add(chimney);

    // 4. Teras Depan, Kanopi & Pintu Utama (Menempel rapat di dinding depan rumah)
    const porch = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.22, 3.1),
      trimMat
    );
    porch.position.set(frontWallX + 0.85, 0.11, centerZ);
    porch.receiveShadow = true;
    group.add(porch);
    this.addStaticCollider(physics, frontWallX + 0.85, 0.11, centerZ, 0.87, 0.11, 1.55);

    const welcomeMat = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.04, 1.35),
      matBeacon
    );
    welcomeMat.position.set(frontWallX + 0.72, 0.24, centerZ);
    group.add(welcomeMat);

    const doorFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 2.35, 1.45),
      frameMat
    );
    doorFrame.position.set(frontWallX + 0.04, 1.4, centerZ);
    group.add(doorFrame);

    const doorLeaf = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 2.18, 1.22),
      doorMat
    );
    doorLeaf.position.set(frontWallX + 0.06, 1.33, centerZ);
    group.add(doorLeaf);

    const handle = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 8, 8),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        metalness: 0.8,
        roughness: 0.2,
      })
    );
    handle.position.set(frontWallX + 0.2, 1.26, centerZ + 0.42);
    group.add(handle);

    // Kanopi teras & 2 tiang penyangga
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(1.85, 0.16, 3.2),
      roofMat
    );
    canopy.position.set(frontWallX + 0.9, 2.82, centerZ);
    canopy.castShadow = true;
    group.add(canopy);

    for (const sideZ of [-1, 1]) {
      const pillar = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 2.62, 0.16),
        frameMat
      );
      pillar.position.set(frontWallX + 1.62, 1.5, centerZ + sideZ * 1.38);
      pillar.castShadow = true;
      group.add(pillar);
    }

    this.porchLight.position.set(frontWallX + 1.05, 2.6, centerZ);
    group.add(this.porchLight);

    // 5. Jendela Depan & Samping Rumah
    const addWindow = (wx: number, wy: number, wz: number, rotY: number) => {
      const winGroup = new THREE.Group();
      winGroup.position.set(wx, wy, wz);
      winGroup.rotation.y = rotY;

      const outerFrame = new THREE.Mesh(
        new THREE.BoxGeometry(1.45, 1.25, 0.14),
        frameMat
      );
      winGroup.add(outerFrame);

      const glass = new THREE.Mesh(
        new THREE.BoxGeometry(1.26, 1.06, 0.16),
        this.exteriorWindowMat
      );
      winGroup.add(glass);

      const crossV = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 1.1, 0.18),
        frameMat
      );
      winGroup.add(crossV);

      const crossH = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 0.06, 0.18),
        frameMat
      );
      winGroup.add(crossH);

      const sill = new THREE.Mesh(
        new THREE.BoxGeometry(1.58, 0.09, 0.24),
        trimMat
      );
      sill.position.y = -0.65;
      winGroup.add(sill);

      group.add(winGroup);
    };

    // Dua jendela di dinding depan (mengapit pintu utama)
    addWindow(frontWallX + 0.03, 1.85, centerZ - 2.85, Math.PI / 2);
    addWindow(frontWallX + 0.03, 1.85, centerZ + 2.85, Math.PI / 2);
    // Jendela dinding samping utara & selatan
    addWindow(centerX + 0.8, 1.85, centerZ - houseWidthZ / 2 - 0.03, 0);
    addWindow(centerX + 0.8, 1.85, centerZ + houseWidthZ / 2 + 0.03, 0);

    // 6. Jalan Setapak Batu, Semak Taman & Pagar Halaman Depan
    for (let i = 0; i < 4; i++) {
      const stepStone = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 0.05, 1.2),
        pathStoneMat
      );
      stepStone.position.set(frontWallX + 2.25 + i * 0.95, 0.025, centerZ);
      stepStone.receiveShadow = true;
      group.add(stepStone);
    }

    for (const sideZ of [-1, 1]) {
      const bush = new THREE.Mesh(
        new THREE.SphereGeometry(0.52, 10, 8),
        bushMat
      );
      bush.scale.set(1.1, 0.85, 1.3);
      bush.position.set(frontWallX + 0.65, 0.35, centerZ + sideZ * 2.35);
      bush.castShadow = true;
      group.add(bush);
    }

    scene.add(group);
  }

  private buildInteriorRoom(scene: THREE.Scene, physics: PhysicsSystem): void {
    const group = new THREE.Group();
    const ox = this.interiorOrigin.x;
    const oy = this.interiorOrigin.y;
    const oz = this.interiorOrigin.z;

    const roomW = 8.4;
    const roomD = 7.6;
    const roomH = 3.2;

    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xb45309,
      roughness: 0.72,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      roughness: 0.88,
    });
    const ceilingMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.9,
    });
    const woodDarkMat = new THREE.MeshStandardMaterial({
      color: 0x451a03,
      roughness: 0.65,
    });
    const bedSheetMat = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      roughness: 0.85,
    });
    const pillowMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.8,
    });
    const counterMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.45,
    });
    const waterJugMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.25,
      roughness: 0.2,
    });

    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(roomW, 0.4, roomD),
      floorMat
    );
    floor.position.set(ox, oy - 0.2, oz);
    floor.receiveShadow = true;
    group.add(floor);
    this.addStaticCollider(physics, ox, oy - 0.25, oz, roomW / 2, 0.25, roomD / 2);

    const ceiling = new THREE.Mesh(
      new THREE.BoxGeometry(roomW, 0.3, roomD),
      ceilingMat
    );
    ceiling.position.set(ox, oy + roomH + 0.15, oz);
    group.add(ceiling);
    this.addStaticCollider(physics, ox, oy + roomH + 0.2, oz, roomW / 2, 0.2, roomD / 2);

    const wallThickness = 0.4;
    const northWall = new THREE.Mesh(
      new THREE.BoxGeometry(roomW, roomH, wallThickness),
      wallMat
    );
    northWall.position.set(ox, oy + roomH / 2, oz - roomD / 2);
    northWall.receiveShadow = true;
    group.add(northWall);
    this.addStaticCollider(physics, ox, oy + roomH / 2, oz - roomD / 2, roomW / 2, roomH / 2, wallThickness / 2);

    const southWall = new THREE.Mesh(
      new THREE.BoxGeometry(roomW, roomH, wallThickness),
      wallMat
    );
    southWall.position.set(ox, oy + roomH / 2, oz + roomD / 2);
    southWall.receiveShadow = true;
    group.add(southWall);
    this.addStaticCollider(physics, ox, oy + roomH / 2, oz + roomD / 2, roomW / 2, roomH / 2, wallThickness / 2);

    const westWall = new THREE.Mesh(
      new THREE.BoxGeometry(wallThickness, roomH, roomD),
      wallMat
    );
    westWall.position.set(ox - roomW / 2, oy + roomH / 2, oz);
    westWall.receiveShadow = true;
    group.add(westWall);
    this.addStaticCollider(physics, ox - roomW / 2, oy + roomH / 2, oz, wallThickness / 2, roomH / 2, roomD / 2);

    const windowPane = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 1.25, 2.2),
      this.interiorWindowMat
    );
    windowPane.position.set(ox - roomW / 2 + 0.21, oy + 1.65, oz);
    group.add(windowPane);

    const eastWall = new THREE.Mesh(
      new THREE.BoxGeometry(wallThickness, roomH, roomD),
      wallMat
    );
    eastWall.position.set(ox + roomW / 2, oy + roomH / 2, oz);
    eastWall.receiveShadow = true;
    group.add(eastWall);
    this.addStaticCollider(physics, ox + roomW / 2, oy + roomH / 2, oz, wallThickness / 2, roomH / 2, roomD / 2);

    const exitDoor = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 2.15, 1.2),
      woodDarkMat
    );
    exitDoor.position.set(ox + roomW / 2 - 0.22, oy + 1.08, oz);
    group.add(exitDoor);

    const exitMat = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.03, 1.3),
      new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x0284c7,
        emissiveIntensity: 0.45,
      })
    );
    exitMat.position.set(ox + roomW / 2 - 0.75, oy + 0.015, oz);
    group.add(exitMat);

    // 1. KASUR TIDUR
    const bedX = ox - 2.85;
    const bedZ = oz - 2.35;
    const bedFrame = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.36, 1.45),
      woodDarkMat
    );
    bedFrame.position.set(bedX, oy + 0.18, bedZ);
    bedFrame.castShadow = true;
    group.add(bedFrame);

    const mattress = new THREE.Mesh(
      new THREE.BoxGeometry(1.98, 0.22, 1.34),
      bedSheetMat
    );
    mattress.position.set(bedX, oy + 0.45, bedZ);
    mattress.castShadow = true;
    group.add(mattress);

    const pillow = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.14, 0.85),
      pillowMat
    );
    pillow.position.set(bedX - 0.68, oy + 0.6, bedZ);
    group.add(pillow);
    this.addStaticCollider(physics, bedX, oy + 0.3, bedZ, 1.05, 0.3, 0.75);

    // 2. DAPUR & DISPENSER AIR
    const counterX = ox + 0.8;
    const counterZ = oz - 3.15;
    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.9, 0.75),
      counterMat
    );
    counter.position.set(counterX, oy + 0.45, counterZ);
    counter.castShadow = true;
    group.add(counter);
    this.addStaticCollider(physics, counterX, oy + 0.45, counterZ, 1.2, 0.45, 0.38);

    const dispX = ox + 1.55;
    const dispBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.52, 0.42),
      pillowMat
    );
    dispBody.position.set(dispX, oy + 1.16, counterZ);
    group.add(dispBody);

    const waterJug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.17, 0.46, 12),
      waterJugMat
    );
    waterJug.position.set(dispX, oy + 1.64, counterZ);
    group.add(waterJug);

    // 3. MEJA MAKAN & HIDANGAN
    const tableX = ox + 1.6;
    const tableZ = oz + 1.9;
    const tableTop = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.1, 1.1),
      woodDarkMat
    );
    tableTop.position.set(tableX, oy + 0.78, tableZ);
    tableTop.castShadow = true;
    group.add(tableTop);

    const tableBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.35, 0.75, 10),
      woodDarkMat
    );
    tableBase.position.set(tableX, oy + 0.38, tableZ);
    group.add(tableBase);
    this.addStaticCollider(physics, tableX, oy + 0.42, tableZ, 0.75, 0.42, 0.55);

    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.2, 0.04, 14),
      pillowMat
    );
    plate.position.set(tableX - 0.25, oy + 0.85, tableZ);
    group.add(plate);

    const meal = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 })
    );
    meal.position.set(tableX - 0.25, oy + 0.86, tableZ);
    group.add(meal);

    const lampFixture = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.38, 0.16, 12),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfde047,
        emissiveIntensity: 0.8,
      })
    );
    lampFixture.position.set(ox, oy + roomH - 0.12, oz);
    group.add(lampFixture);

    this.interiorLight.position.set(ox, oy + roomH - 0.35, oz);
    group.add(this.interiorLight);

    scene.add(group);
  }

  public setNightMode(isNight: boolean): void {
    this.porchLight.intensity = isNight ? 3.5 : 1.0;
    this.interiorLight.intensity = isNight ? 2.8 : 2.1;
    this.exteriorWindowMat.emissiveIntensity = isNight ? 0.85 : 0.22;
    this.interiorWindowMat.color.setHex(isNight ? 0x0f172a : 0xbae6fd);
    this.interiorWindowMat.emissive.setHex(isNight ? 0x1e293b : 0x38bdf8);
    this.interiorWindowMat.emissiveIntensity = isNight ? 0.25 : 0.5;
  }

  public isInside(pos: { x: number; y: number; z: number }): boolean {
    return pos.y > 20;
  }

  public getInteriorSpawn(): { x: number; y: number; z: number } {
    return {
      x: this.interiorOrigin.x + 2.5,
      y: this.interiorOrigin.y + 1.1,
      z: this.interiorOrigin.z,
    };
  }

  public getExteriorExitSpawn(): { x: number; y: number; z: number } {
    return { ...HOUSE_BALANCE.exteriorExitSpawn };
  }

  public getInteraction(
    playerPos: { x: number; y: number; z: number },
    isRidingBike: boolean
  ): HouseInteraction | null {
    if (this.isInside(playerPos)) {
      const distWardrobe = Math.hypot(playerPos.x - -446.9, playerPos.z - -453.1);
      if (distWardrobe <= 1.85) {
        return {
          action: 'wardrobe',
          prompt: 'Tekan <strong>E</strong> ganti pakaian di Lemari',
        };
      }
    }
    const r = HOUSE_BALANCE.interactRadius;

    if (!this.isInside(playerPos)) {
      const distDoor = Math.hypot(
        playerPos.x - this.exteriorDoorPos.x,
        playerPos.z - this.exteriorDoorPos.z
      );
      if (distDoor <= r) {
        if (isRidingBike) {
          return {
            action: 'blocked_bike',
            prompt: 'Turun dari sepeda (<strong>E</strong>) untuk masuk ke rumah',
          };
        }
        return {
          action: 'enter',
          prompt: 'Tekan <strong>E</strong> untuk masuk ke Rumah Pemain',
        };
      }
      return null;
    }

    const candidates: Array<{
      action: HouseInteractionAction;
      dist: number;
      prompt: string;
    }> = [
      {
        action: 'sleep',
        dist: Math.hypot(
          playerPos.x - this.bedInteractPos.x,
          playerPos.z - this.bedInteractPos.z
        ),
        prompt: 'Tekan <strong>E</strong> untuk Tidur (Pulihkan Energi 100%)',
      },
      {
        action: 'eat',
        dist: Math.hypot(
          playerPos.x - this.foodInteractPos.x,
          playerPos.z - this.foodInteractPos.z
        ),
        prompt: 'Tekan <strong>E</strong> untuk Makan (+45% Kenyang)',
      },
      {
        action: 'drink',
        dist: Math.hypot(
          playerPos.x - this.waterInteractPos.x,
          playerPos.z - this.waterInteractPos.z
        ),
        prompt: 'Tekan <strong>E</strong> untuk Minum Air (+55% Hidrasi)',
      },
      {
        action: 'exit',
        dist: Math.hypot(
          playerPos.x - this.exitDoorPos.x,
          playerPos.z - this.exitDoorPos.z
        ),
        prompt: 'Tekan <strong>E</strong> untuk Keluar Rumah',
      },
    ];

    let best: (typeof candidates)[number] | null = null;
    for (const item of candidates) {
      if (item.dist <= r && (!best || item.dist < best.dist)) {
        best = item;
      }
    }

    return best ? { action: best.action, prompt: best.prompt } : null;
  }

    
  private buildWardrobe(): void {
    const wardrobeGroup = new THREE.Group();
    wardrobeGroup.name = 'PlayerWardrobe';
    wardrobeGroup.userData.isHouse = true;

    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x78350f,
      roughness: 0.65,
      side: THREE.DoubleSide,
    });
    const doorTrimMat = new THREE.MeshStandardMaterial({
      color: 0x92400e,
      roughness: 0.55,
      side: THREE.DoubleSide,
    });
    const mirrorMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      roughness: 0.15,
      metalness: 0.75,
      side: THREE.DoubleSide,
    });
    const knobMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      metalness: 0.7,
      roughness: 0.3,
    });

    const wBody = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 0.64), woodMat);
    wBody.position.y = 1.1;
    wBody.castShadow = true;
    wBody.receiveShadow = true;

    const wDoorL = new THREE.Mesh(new THREE.BoxGeometry(0.64, 2.02, 0.06), doorTrimMat);
    wDoorL.position.set(-0.34, 1.1, 0.33);
    const wDoorR = new THREE.Mesh(new THREE.BoxGeometry(0.64, 2.02, 0.06), doorTrimMat);
    wDoorR.position.set(0.34, 1.1, 0.33);

    const wMirror = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.35, 0.03), mirrorMat);
    wMirror.position.set(0.34, 1.18, 0.365);

    const knobL = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), knobMat);
    knobL.position.set(-0.08, 1.08, 0.38);
    const knobR = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), knobMat);
    knobR.position.set(0.08, 1.08, 0.38);

    wardrobeGroup.add(wBody, wDoorL, wDoorR, wMirror, knobL, knobR);
    wardrobeGroup.position.set(-446.9, 30, -453.1);
    wardrobeGroup.rotation.y = -Math.PI / 4;
    this.sceneRef.add(wardrobeGroup);
  }

}
