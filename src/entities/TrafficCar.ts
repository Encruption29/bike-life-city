import * as THREE from 'three';

export type RoadAxis = 'x' | 'z';
export type RoadDir = 1 | -1;

const CAR_PALETTE = [
  0xf8fafc, // Putih mutiara
  0x1e293b, // Hitam metalik
  0x94a3b8, // Silver
  0xdc2626, // Merah marun
  0x2563eb, // Biru kota
  0xfacc15, // Kuning taksi
  0x0d9488, // Hijau tosca
  0xea580c, // Oranye hangat
];

export class TrafficCar {
  public readonly id: number;
  public readonly group: THREE.Group;

  public x: number;
  public z: number;
  public heading: number;
  public axis: RoadAxis;
  public dir: RoadDir;
  public laneCoord: number;

  public currentSpeed: number;
  public readonly cruiseSpeed: number;
  public isBraking = false;
  public hornCooldown = 0;
  public lastIntersectionKey = '';

  private wheels: THREE.Mesh[] = [];
  private headlightMat: THREE.MeshStandardMaterial;
  private brakeLightMat: THREE.MeshStandardMaterial;

  constructor(
    scene: THREE.Scene,
    id: number,
    axis: RoadAxis,
    dir: RoadDir,
    laneCoord: number,
    alongPos: number
  ) {
    this.id = id;
    this.axis = axis;
    this.dir = dir;
    this.laneCoord = laneCoord;

    if (axis === 'x') {
      this.x = alongPos;
      this.z = laneCoord;
      this.heading = dir === 1 ? Math.PI / 2 : -Math.PI / 2;
    } else {
      this.x = laneCoord;
      this.z = alongPos;
      this.heading = dir === 1 ? 0 : Math.PI;
    }

    this.cruiseSpeed = 10.5 + (id % 4) * 1.1;
    this.currentSpeed = this.cruiseSpeed;

    this.group = new THREE.Group();
    this.group.name = `TrafficCar_${id}`;
    this.group.userData.isCar = true;

    const bodyColor = CAR_PALETTE[id % CAR_PALETTE.length];
    const bodyMat = new THREE.MeshStandardMaterial({
      color: bodyColor,
      roughness: 0.35,
      metalness: 0.25,
    });
    const cabinMat = new THREE.MeshStandardMaterial({
      color: bodyColor,
      roughness: 0.38,
      metalness: 0.2,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.15,
      metalness: 0.75,
    });
    const bumperMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.7,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.85,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.3,
      metalness: 0.6,
    });

    this.headlightMat = new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfef08a,
      emissiveIntensity: 0.8,
    });
    this.brakeLightMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.5,
    });

    // Sasis bawah mobil
    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(1.92, 0.68, 4.25),
      bodyMat
    );
    chassis.position.y = 0.66;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    this.group.add(chassis);

    // Kabin atas mobil
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.66, 0.56, 2.25),
      cabinMat
    );
    cabin.position.set(0, 1.24, -0.15);
    cabin.castShadow = true;
    this.group.add(cabin);

    // Kaca depan & belakang
    const windshield = new THREE.Mesh(
      new THREE.BoxGeometry(1.56, 0.44, 2.31),
      glassMat
    );
    windshield.position.set(0, 1.23, -0.15);
    this.group.add(windshield);

    // Kaca samping
    const sideGlass = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.42, 1.92),
      glassMat
    );
    sideGlass.position.set(0, 1.23, -0.15);
    this.group.add(sideGlass);

    // Bemper depan & belakang
    const frontBumper = new THREE.Mesh(
      new THREE.BoxGeometry(1.98, 0.28, 0.24),
      bumperMat
    );
    frontBumper.position.set(0, 0.44, 2.12);
    this.group.add(frontBumper);

    const rearBumper = new THREE.Mesh(
      new THREE.BoxGeometry(1.98, 0.28, 0.24),
      bumperMat
    );
    rearBumper.position.set(0, 0.44, -2.12);
    this.group.add(rearBumper);

    // Lampu depan (+Z adalah arah depan mobil)
    const hlGeo = new THREE.BoxGeometry(0.36, 0.18, 0.08);
    const hlLeft = new THREE.Mesh(hlGeo, this.headlightMat);
    hlLeft.position.set(-0.64, 0.72, 2.13);
    const hlRight = new THREE.Mesh(hlGeo, this.headlightMat);
    hlRight.position.set(0.64, 0.72, 2.13);
    this.group.add(hlLeft, hlRight);

    // Lampu rem belakang (-Z adalah belakang mobil)
    const blGeo = new THREE.BoxGeometry(0.4, 0.18, 0.08);
    const blLeft = new THREE.Mesh(blGeo, this.brakeLightMat);
    blLeft.position.set(-0.64, 0.74, -2.13);
    const blRight = new THREE.Mesh(blGeo, this.brakeLightMat);
    blRight.position.set(0.64, 0.74, -2.13);
    this.group.add(blLeft, blRight);

    // 4 Roda
    const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 14);
    wheelGeo.rotateZ(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.26, 10);
    hubGeo.rotateZ(Math.PI / 2);

    const wheelOffsets: Array<[number, number, number]> = [
      [-0.94, 0.36, 1.32],
      [0.94, 0.36, 1.32],
      [-0.94, 0.36, -1.32],
      [0.94, 0.36, -1.32],
    ];

    for (const [wx, wy, wz] of wheelOffsets) {
      const wheel = new THREE.Mesh(wheelGeo, tireMat);
      wheel.position.set(wx, wy, wz);
      const hub = new THREE.Mesh(hubGeo, rimMat);
      wheel.add(hub);
      this.group.add(wheel);
      this.wheels.push(wheel);
    }

    this.syncVisual(0, false);
    scene.add(this.group);
  }

  public syncVisual(dt: number, isNight: boolean): void {
    this.group.position.set(this.x, 0.02, this.z);
    this.group.rotation.y = this.heading;

    if (this.currentSpeed > 0.05 && dt > 0) {
      const spin = (this.currentSpeed * dt) / 0.36;
      for (const w of this.wheels) {
        w.rotation.x += spin;
      }
    }

    this.headlightMat.emissiveIntensity = isNight ? 2.8 : 0.75;
    this.brakeLightMat.emissiveIntensity = this.isBraking ? 3.2 : 0.45;
  }
}
