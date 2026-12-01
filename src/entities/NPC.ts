import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { COMBAT_BALANCE, NPC_BALANCE } from '../config/balance';
import type { PhysicsSystem } from '../systems/PhysicsSystem';
import type { AssetLoader } from '../core/AssetLoader';

export type NpcArchetype = 'ramah' | 'cuek' | 'penjual' | 'skater';

export type NpcAiState =
  | 'idle'
  | 'walk'
  | 'talk'
  | 'ride'
  | 'flee'
  | 'fight'
  | 'knockedOut';

export interface NpcOutfitVariant {
  label: string;
  shirtHex: number;
  pantsHex: number;
  skinHex: number;
  hairHex: number;
  hasCap: boolean;
  capHex: number;
  hasApron: boolean;
}

export const NPC_OUTFIT_VARIANTS: NpcOutfitVariant[] = [
  {
    label: 'Kaos Biru Santai',
    shirtHex: 0x2563eb,
    pantsHex: 0x1e293b,
    skinHex: 0xfdba74,
    hairHex: 0x0f172a,
    hasCap: false,
    capHex: 0x2563eb,
    hasApron: false,
  },
  {
    label: 'Hoodie Skater Merah',
    shirtHex: 0xdc2626,
    pantsHex: 0x18181b,
    skinHex: 0xfed7aa,
    hairHex: 0x27272a,
    hasCap: true,
    capHex: 0xfacc15,
    hasApron: false,
  },
  {
    label: 'Celemek Pedagang Warung',
    shirtHex: 0xf8fafc,
    pantsHex: 0x334155,
    skinHex: 0xfdba74,
    hairHex: 0x1c1917,
    hasCap: false,
    capHex: 0x16a34a,
    hasApron: true,
  },
  {
    label: 'Kemeja Kuning Cerah',
    shirtHex: 0xeab308,
    pantsHex: 0x475569,
    skinHex: 0xe0ac69,
    hairHex: 0x1e1b4b,
    hasCap: false,
    capHex: 0x0f172a,
    hasApron: false,
  },
  {
    label: 'Kaos Hitam Streetwear',
    shirtHex: 0x18181b,
    pantsHex: 0x57534e,
    skinHex: 0xf1c27d,
    hairHex: 0x09090b,
    hasCap: true,
    capHex: 0xef4444,
    hasApron: false,
  },
  {
    label: 'Sweater Ungu Kota',
    shirtHex: 0x7c3aed,
    pantsHex: 0xd6d3d1,
    skinHex: 0xffdbac,
    hairHex: 0x3f2e21,
    hasCap: false,
    capHex: 0x7c3aed,
    hasApron: false,
  },
  {
    label: 'Jersey Oranye Sepeda',
    shirtHex: 0xea580c,
    pantsHex: 0x0f172a,
    skinHex: 0xe0ac69,
    hairHex: 0x18181b,
    hasCap: true,
    capHex: 0x0ea5e9,
    hasApron: false,
  },
  {
    label: 'Jaket Teal Kasual',
    shirtHex: 0x0d9488,
    pantsHex: 0x1e293b,
    skinHex: 0xfdba74,
    hairHex: 0x292524,
    hasCap: false,
    capHex: 0x0d9488,
    hasApron: false,
  },
];

const DIALOGUE_POOLS: Record<NpcArchetype, string[][]> = {
  ramah: [
    [
      'Halo! Cuaca di Bike Life City hari ini enak banget buat gowes keliling kota.',
      'Kalau energi mulai habis, jangan lupa mampir ke rumahmu di Perumahan untuk makan, minum, dan tidur.',
    ],
    [
      'Selamat datang di lingkungan kami! Jalanan di Pusat Kota ramai tiap siang hari.',
      'Hati-hati saat ngebut di tikungan ya, kalau terlalu miring saat pelan sepedamu bisa oleng.',
    ],
    [
      'Aku sering jalan pagi ke Taman Kota di sisi barat laut. Udaranya segar sekali!',
      'Tantangan kecil buatmu: coba temukan Skate Park dan cetak skor trik pertamamu!',
    ],
  ],
  cuek: [
    [
      'Hmm? Lagi sibuk cek pesan di HP nih, jangan lama-lama ya.',
      'Kalau mau pamer atraksi, langsung saja ke Skate Park sana.',
    ],
    [
      'Aku cuma lewat. Jalan kaki di trotoar jauh lebih aman daripada ngebut di jalan.',
      'Jangan sampai cari ribut di sekitar sini, beberapa warga punya temperamen tinggi.',
    ],
    [
      'Sepedamu lumayan juga. Tapi aku lebih suka santai saja hari ini.',
      'Katanya rekor skor di papan Skate Park belum ada yang bisa ngalahin.',
    ],
  ],
  penjual: [
    [
      'Mari mampir! Warung kami sedia es teh manis dingin dan gorengan hangat buat pesepeda.',
      'Kalau lapar atau haus di tengah kota, mampir saja ke stand ini kapan pun!',
    ],
    [
      'Selamat siang! Baru pulang gowes jauh ya? Wajahmu kelihatan butuh minum segar.',
      'Tips dari pedagang: jaga bar Kenyang dan Hidrasi di atas 25% supaya stamina tetap prima.',
    ],
  ],
  skater: [
    [
      'Yo! Lagi latihan line di area trik nih. Quarter pipe dan fun box di Skate Park mantap banget!',
      'Tantangan Skater: coba gabungkan Backflip + Barspin lalu mendarat Clean buat dapat 2x multiplier!',
    ],
    [
      'Kunci mendarat mulus di BMX itu lepas tombol flip sebelum roda menyentuh beton.',
      'Kalau berani, coba tekan X di dekat rail kuning buat melakukan Rail Grind panjang!',
    ],
    [
      'Keren juga gaya bersepedamu! Coba tahan C di darat setelah lompat untuk menyambung combo dengan Manual.',
      'Semua rekor tertinggimu langsung tercatat di papan leaderboard pintu masuk Skate Park.',
    ],
  ],
};

export interface NpcSpec {
  id: string;
  name: string;
  archetype: NpcArchetype;
  variantIndex: number;
  homePos: { x: number; z: number };
  isCyclist?: boolean;
  isStationaryVendor?: boolean;
  aggressive?: boolean;
}

interface NpcBikeRig {
  group: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  crankGroup: THREE.Group;
}

function getRayToi(hit: unknown): number | null {
  if (!hit || typeof hit !== 'object') return null;
  const obj = hit as { timeOfImpact?: number; toi?: number };
  if (typeof obj.timeOfImpact === 'number') return obj.timeOfImpact;
  if (typeof obj.toi === 'number') return obj.toi;
  return null;
}

function createTubeBetween(
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  radius: number,
  material: THREE.Material
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(radius, radius, len, 8);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.copy(p1).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.normalize()
  );
  mesh.castShadow = true;
  return mesh;
}

export class NPC {
  public readonly id: string;
  public readonly name: string;
  public readonly archetype: NpcArchetype;
  public readonly variant: NpcOutfitVariant;
  public readonly homePos: THREE.Vector3;
  public readonly isCyclist: boolean;
  public readonly isStationaryVendor: boolean;
  public readonly aggressive: boolean;

  public readonly rootMesh: THREE.Group;
  private torsoGroup: THREE.Group;
  private leftArm: THREE.Group;
  private rightArm: THREE.Group;
  private leftLeg: THREE.Group;
  private rightLeg: THREE.Group;
  private phoneMesh: THREE.Mesh;
  private bikeRig: NpcBikeRig | null = null;
  private hpBarBg: THREE.Sprite;
  private hpBarFill: THREE.Sprite;
  private hpBarMat: THREE.SpriteMaterial;

  private rigidBody: RAPIER.RigidBody;
  private collider: RAPIER.Collider;
  private physics: PhysicsSystem;

  private active = false;
  private state: NpcAiState = 'idle';
  private previousState: NpcAiState = 'walk';
  private position = new THREE.Vector3();
  private heading = 0;
  private walkCycle = Math.random() * Math.PI * 2;
  private pedalAngle = Math.random() * Math.PI * 2;
  private stateTimer = 1 + Math.random() * 3;
  private idleCheckingPhone = false;
  private blockedFrames = 0;
  private knockbackVel = new THREE.Vector3();

  // Variabel pertarungan M7
  private hp = NPC_BALANCE.maxHp;
  private hpBarVisibleTimer = 0;
  private hurtFlashTimer = 0;
  private hurtFlinchDuration = 0.32;
  private hurtSide = 1;
  private attackCooldownTimer = 0.5;
  private punchSwingTimer = 0;
  private punchSwingDuration = 0.34;
  private punchHand: 'left' | 'right' = 'right';

  public currentWaypoint: THREE.Vector3 | null = null;
  public targetZone = 'Pusat Kota';

  private dialogueSetIndex = 0;
  private dialogueLineIndex = 0;

  constructor(
    spec: NpcSpec,
    scene: THREE.Scene,
    physics: PhysicsSystem,
    assetLoader?: AssetLoader
  ) {
    this.id = spec.id;
    this.name = spec.name;
    this.archetype = spec.archetype;
    this.variant =
      NPC_OUTFIT_VARIANTS[spec.variantIndex % NPC_OUTFIT_VARIANTS.length];
    this.homePos = new THREE.Vector3(spec.homePos.x, 1.0, spec.homePos.z);
    this.isCyclist = Boolean(spec.isCyclist);
    this.isStationaryVendor = Boolean(spec.isStationaryVendor);
    this.aggressive = Boolean(spec.aggressive);
    this.physics = physics;

    this.position.copy(this.homePos);
    this.dialogueSetIndex = Math.floor(
      Math.random() * DIALOGUE_POOLS[this.archetype].length
    );

    const rig = this.createHumanoidRig();
    this.rootMesh = rig.root;
    this.torsoGroup = rig.torsoGroup;
    this.leftArm = rig.leftArm;
    this.rightArm = rig.rightArm;
    this.leftLeg = rig.leftLeg;
    this.rightLeg = rig.rightLeg;
    this.phoneMesh = rig.phoneMesh;
    this.bikeRig = rig.bikeRig;

    // Bilah HP mengambang di atas kepala NPC saat terluka/bertarung
    this.hpBarBg = new THREE.Sprite(
      new THREE.SpriteMaterial({
        color: 0x0f172a,
        transparent: true,
        opacity: 0.85,
      })
    );
    this.hpBarBg.scale.set(0.92, 0.12, 1);
    this.hpBarBg.position.set(0, 1.16, 0);
    this.hpBarBg.visible = false;
    this.rootMesh.add(this.hpBarBg);

    this.hpBarMat = new THREE.SpriteMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.95,
    });
    this.hpBarFill = new THREE.Sprite(this.hpBarMat);
    this.hpBarFill.scale.set(0.86, 0.075, 1);
    this.hpBarFill.position.set(0, 1.16, 0.01);
    this.hpBarFill.visible = false;
    this.rootMesh.add(this.hpBarFill);

    this.rootMesh.visible = false;
    scene.add(this.rootMesh);

    if (assetLoader) {
      void this.tryLoadExternalGlb(assetLoader);
    }

    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
      this.position.x,
      this.position.y,
      this.position.z
    );
    this.rigidBody = physics.world.createRigidBody(bodyDesc);
    this.rigidBody.setEnabled(false);

    const colliderDesc = RAPIER.ColliderDesc.capsule(0.5, 0.32).setSensor(true);
    this.collider = physics.world.createCollider(colliderDesc, this.rigidBody);
  }

  private async tryLoadExternalGlb(assetLoader: AssetLoader): Promise<void> {
    const model = await assetLoader.tryLoadModel('/assets/models/npc.glb');
    if (model) {
      model.position.y = -0.84;
      this.rootMesh.add(model);
    }
  }

  private buildDetailedBikeRig(): NpcBikeRig {
    const group = new THREE.Group();

    const frameMat = new THREE.MeshStandardMaterial({
      color: this.variant.shirtHex,
      metalness: 0.45,
      roughness: 0.35,
    });
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.75,
      roughness: 0.25,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.65,
      roughness: 0.35,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.85,
    });
    const saddleMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.7,
    });

    const createWheel = (zPos: number): THREE.Group => {
      const wheelGroup = new THREE.Group();
      wheelGroup.position.set(0, -0.49, zPos);

      const tire = new THREE.Mesh(
        new THREE.TorusGeometry(0.32, 0.042, 8, 22),
        tireMat
      );
      tire.rotation.y = Math.PI / 2;
      tire.castShadow = true;
      wheelGroup.add(tire);

      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(0.275, 0.015, 6, 22),
        metalMat
      );
      rim.rotation.y = Math.PI / 2;
      wheelGroup.add(rim);

      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.032, 0.11, 10),
        darkMetalMat
      );
      hub.rotation.z = Math.PI / 2;
      wheelGroup.add(hub);

      for (let i = 0; i < 4; i++) {
        const spoke = new THREE.Mesh(
          new THREE.CylinderGeometry(0.006, 0.006, 0.54, 4),
          metalMat
        );
        spoke.rotation.x = (i * Math.PI) / 4;
        wheelGroup.add(spoke);
      }

      return wheelGroup;
    };

    const rearWheel = createWheel(-0.56);
    const frontWheel = createWheel(0.56);
    group.add(rearWheel, frontWheel);

    const bb = new THREE.Vector3(0, -0.5, -0.06);
    const seatCluster = new THREE.Vector3(0, -0.06, -0.22);
    const headTop = new THREE.Vector3(0, 0.03, 0.36);
    const headBottom = new THREE.Vector3(0, -0.15, 0.42);

    group.add(createTubeBetween(seatCluster, headTop, 0.023, frameMat));
    group.add(createTubeBetween(bb, headBottom, 0.026, frameMat));
    group.add(createTubeBetween(bb, seatCluster, 0.023, frameMat));
    group.add(createTubeBetween(headBottom, headTop, 0.03, frameMat));

    for (const side of [-1, 1]) {
      const rearDrop = new THREE.Vector3(side * 0.055, -0.49, -0.56);
      const bbSide = new THREE.Vector3(side * 0.035, -0.5, -0.06);
      const seatSide = new THREE.Vector3(side * 0.032, -0.08, -0.22);
      group.add(createTubeBetween(rearDrop, bbSide, 0.015, frameMat));
      group.add(createTubeBetween(rearDrop, seatSide, 0.014, frameMat));

      const frontDrop = new THREE.Vector3(side * 0.055, -0.49, 0.56);
      const forkCrown = new THREE.Vector3(side * 0.048, -0.15, 0.42);
      group.add(createTubeBetween(frontDrop, forkCrown, 0.018, frameMat));
    }
    group.add(
      createTubeBetween(
        new THREE.Vector3(-0.052, -0.15, 0.42),
        new THREE.Vector3(0.052, -0.15, 0.42),
        0.02,
        frameMat
      )
    );

    const stemTop = new THREE.Vector3(0, 0.15, 0.33);
    group.add(createTubeBetween(headTop, stemTop, 0.019, darkMetalMat));
    group.add(
      createTubeBetween(
        new THREE.Vector3(-0.27, 0.16, 0.31),
        new THREE.Vector3(0.27, 0.16, 0.31),
        0.017,
        metalMat
      )
    );
    for (const side of [-1, 1]) {
      const grip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.024, 0.024, 0.11, 8),
        saddleMat
      );
      grip.rotation.z = Math.PI / 2;
      grip.position.set(side * 0.23, 0.16, 0.31);
      group.add(grip);
    }

    const saddlePostTop = new THREE.Vector3(0, 0.05, -0.25);
    group.add(createTubeBetween(seatCluster, saddlePostTop, 0.018, metalMat));
    const saddleRear = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.05, 0.18),
      saddleMat
    );
    saddleRear.position.set(0, 0.075, -0.27);
    saddleRear.castShadow = true;
    const saddleNose = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.045, 0.12),
      saddleMat
    );
    saddleNose.position.set(0, 0.075, -0.16);
    group.add(saddleRear, saddleNose);

    const chainring = new THREE.Mesh(
      new THREE.CylinderGeometry(0.082, 0.082, 0.014, 16),
      metalMat
    );
    chainring.rotation.z = Math.PI / 2;
    chainring.position.set(0.052, -0.5, -0.06);
    group.add(chainring);

    const crankGroup = new THREE.Group();
    crankGroup.position.set(0, -0.5, -0.06);
    for (const side of [-1, 1]) {
      const armDir = side === 1 ? 1 : -1;
      const crankArm = new THREE.Mesh(
        new THREE.BoxGeometry(0.022, 0.13, 0.026),
        darkMetalMat
      );
      crankArm.position.set(side * 0.068, armDir * 0.055, 0);
      crankGroup.add(crankArm);

      const pedal = new THREE.Mesh(
        new THREE.BoxGeometry(0.085, 0.022, 0.075),
        saddleMat
      );
      pedal.position.set(side * 0.11, armDir * 0.115, 0);
      crankGroup.add(pedal);
    }
    group.add(crankGroup);

    return { group, frontWheel, rearWheel, crankGroup };
  }

  private createHumanoidRig() {
    const root = new THREE.Group();

    const shirtMat = new THREE.MeshStandardMaterial({
      color: this.variant.shirtHex,
      roughness: 0.75,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: this.variant.pantsHex,
      roughness: 0.85,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: this.variant.skinHex,
      roughness: 0.65,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: this.variant.hairHex,
      roughness: 0.9,
    });
    const shoeMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.8,
    });

    const torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, -0.22, 0);
    root.add(torsoGroup);

    const torso = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.21, 0.34, 4, 10),
      shirtMat
    );
    torso.position.y = 0.27;
    torso.castShadow = true;
    torsoGroup.add(torso);

    if (this.variant.hasApron) {
      const apron = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.56, 0.08),
        new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.75 })
      );
      apron.position.set(0, 0.17, 0.19);
      torsoGroup.add(apron);
    }

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 12, 10),
      skinMat
    );
    head.position.y = 0.76;
    head.castShadow = true;
    torsoGroup.add(head);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.208, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
      hairMat
    );
    hair.position.set(0, 0.78, -0.01);
    torsoGroup.add(hair);

    if (this.variant.hasCap) {
      const capMat = new THREE.MeshStandardMaterial({
        color: this.variant.capHex,
        roughness: 0.6,
      });
      const capDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.215, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45),
        capMat
      );
      capDome.position.set(0, 0.8, 0);
      torsoGroup.add(capDome);

      const visor = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.03, 0.16),
        capMat
      );
      visor.position.set(0, 0.83, 0.22);
      torsoGroup.add(visor);
    }

    const makeLimb = (
      radius: number,
      len: number,
      mat: THREE.Material,
      withShoe: boolean
    ): THREE.Group => {
      const pivot = new THREE.Group();
      const geo = new THREE.CapsuleGeometry(radius, len, 4, 8);
      geo.translate(0, -len / 2, 0);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      pivot.add(mesh);

      if (withShoe) {
        const shoe = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.08, 0.22),
          shoeMat
        );
        shoe.position.set(0, -len - 0.02, 0.04);
        pivot.add(shoe);
      }
      return pivot;
    };

    const leftArm = makeLimb(0.06, 0.44, skinMat, false);
    leftArm.position.set(-0.25, 0.48, 0);
    torsoGroup.add(leftArm);

    const rightArm = makeLimb(0.06, 0.44, skinMat, false);
    rightArm.position.set(0.25, 0.48, 0);
    torsoGroup.add(rightArm);

    const phoneMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.14, 0.02),
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.65,
      })
    );
    phoneMesh.position.set(0, -0.44, 0.06);
    phoneMesh.visible = false;
    rightArm.add(phoneMesh);

    const leftLeg = makeLimb(0.075, 0.52, pantsMat, true);
    leftLeg.position.set(-0.11, -0.22, 0);
    root.add(leftLeg);

    const rightLeg = makeLimb(0.075, 0.52, pantsMat, true);
    rightLeg.position.set(0.11, -0.22, 0);
    root.add(rightLeg);

    let bikeRig: NpcBikeRig | null = null;
    if (this.isCyclist) {
      bikeRig = this.buildDetailedBikeRig();
      root.add(bikeRig.group);
    }

    return {
      root,
      torsoGroup,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      phoneMesh,
      bikeRig,
    };
  }

  private updateHpBarVisual(dt: number): void {
    if (this.hpBarVisibleTimer > 0) {
      this.hpBarVisibleTimer = Math.max(0, this.hpBarVisibleTimer - dt);
    }
    if (this.hurtFlashTimer > 0) {
      this.hurtFlashTimer = Math.max(0, this.hurtFlashTimer - dt);
    }

    const shouldShow =
      this.active &&
      this.state !== 'knockedOut' &&
      (this.hpBarVisibleTimer > 0 || this.state === 'fight');

    this.hpBarBg.visible = shouldShow;
    this.hpBarFill.visible = shouldShow;

    if (shouldShow) {
      const ratio = THREE.MathUtils.clamp(this.hp / NPC_BALANCE.maxHp, 0.02, 1);
      this.hpBarFill.scale.set(0.86 * ratio, 0.075, 1);
      if (ratio > 0.5) {
        this.hpBarMat.color.setHex(0x22c55e);
      } else if (ratio > 0.25) {
        this.hpBarMat.color.setHex(0xeab308);
      } else {
        this.hpBarMat.color.setHex(0xef4444);
      }
    }
  }

  private getGroundSurfaceY(x: number, z: number): number | null {
    const ray = new RAPIER.Ray({ x, y: 55.0, z }, { x: 0, y: -1, z: 0 });
    const hit = this.physics.world.castRay(
      ray,
      60.0,
      true,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined,
      this.collider
    );
    const toi = getRayToi(hit);
    if (toi === null || toi <= 0.01) return null;
    return 55.0 - toi;
  }

  private castStaticHorizontalRay(
    originX: number,
    originY: number,
    originZ: number,
    dirX: number,
    dirZ: number,
    maxDistance: number
  ): number | null {
    const ray = new RAPIER.Ray(
      { x: originX, y: originY, z: originZ },
      { x: dirX, y: 0, z: dirZ }
    );
    const hit = this.physics.world.castRay(
      ray,
      maxDistance,
      true,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined,
      this.collider,
      undefined,
      (col) => {
        const parent = col.parent();
        if (!parent) return true;
        return parent.bodyType() === RAPIER.RigidBodyType.Fixed;
      }
    );
    return getRayToi(hit);
  }

  private isSegmentBlockedByStatic(
    fromX: number,
    fromZ: number,
    toX: number,
    toZ: number
  ): boolean {
    const dx = toX - fromX;
    const dz = toZ - fromZ;
    const stepLen = Math.hypot(dx, dz);
    if (stepLen < 0.0001) return false;

    const dirX = dx / stepLen;
    const dirZ = dz / stepLen;
    const sideX = -dirZ;
    const sideZ = dirX;
    const clearance = this.isCyclist && this.state === 'ride' ? 0.56 : 0.44;
    const checkDist = stepLen + clearance;

    const groundY = Math.max(0, this.position.y - 0.85);
    const rayHeights = [groundY + 0.52, groundY + 1.25];
    const lateralOffsets = [0, -0.34, 0.34];

    for (const ry of rayHeights) {
      for (const offset of lateralOffsets) {
        const ox = fromX + sideX * offset;
        const oz = fromZ + sideZ * offset;
        const hitDist = this.castStaticHorizontalRay(
          ox,
          ry,
          oz,
          dirX,
          dirZ,
          checkDist
        );
        if (hitDist !== null) {
          return true;
        }
      }
    }

    const destGroundY = this.getGroundSurfaceY(toX, toZ);
    if (destGroundY === null || destGroundY > 0.65) {
      return true;
    }

    return false;
  }

  public snapToGround(): void {
    const surfaceY = this.getGroundSurfaceY(this.position.x, this.position.z);
    if (surfaceY !== null && surfaceY >= -0.2 && surfaceY <= 0.65) {
      this.position.y = surfaceY + 0.85;
      return;
    }
    this.position.y = 1.02;
  }

  public setActive(active: boolean): void {
    if (this.active === active) return;
    this.active = active;
    this.rootMesh.visible = active;
    this.rigidBody.setEnabled(active);

    if (active) {
      this.snapToGround();
      this.rigidBody.setTranslation(
        { x: this.position.x, y: this.position.y, z: this.position.z },
        true
      );
      if (this.isStationaryVendor) {
        this.state = 'idle';
      } else if (this.isCyclist) {
        this.state = 'ride';
        if (this.bikeRig) this.bikeRig.group.visible = true;
      } else {
        this.state = 'walk';
      }
    }
  }

  public isActive(): boolean {
    return this.active;
  }

  public getState(): NpcAiState {
    return this.state;
  }

  public getPosition(): THREE.Vector3 {
    return this.position;
  }

  public getHp(): number {
    return this.hp;
  }

  public startTalking(playerPos: { x: number; y: number; z: number }): void {
    if (this.state === 'knockedOut' || this.state === 'fight') return;
    if (this.state !== 'talk') {
      this.previousState = this.state;
    }
    this.state = 'talk';
    this.idleCheckingPhone = false;
    this.phoneMesh.visible = false;

    const dx = playerPos.x - this.position.x;
    const dz = playerPos.z - this.position.z;
    if (Math.hypot(dx, dz) > 0.05) {
      this.heading = Math.atan2(dx, dz);
    }

    this.dialogueSetIndex = Math.floor(
      Math.random() * DIALOGUE_POOLS[this.archetype].length
    );
    this.dialogueLineIndex = 0;
  }

  public getCurrentDialogueLine(): {
    line: string;
    lineNumber: number;
    totalLines: number;
    hasNext: boolean;
  } {
    const lines = DIALOGUE_POOLS[this.archetype][this.dialogueSetIndex];
    return {
      line: lines[this.dialogueLineIndex],
      lineNumber: this.dialogueLineIndex + 1,
      totalLines: lines.length,
      hasNext: this.dialogueLineIndex < lines.length - 1,
    };
  }

  public advanceDialogue(): boolean {
    const lines = DIALOGUE_POOLS[this.archetype][this.dialogueSetIndex];
    if (this.dialogueLineIndex < lines.length - 1) {
      this.dialogueLineIndex++;
      return true;
    }
    return false;
  }

  public stopTalking(): void {
    if (this.state === 'talk') {
      this.state = this.isStationaryVendor
        ? 'idle'
        : this.isCyclist
        ? 'ride'
        : this.previousState === 'talk'
        ? 'walk'
        : this.previousState;
      this.stateTimer = 2.0 + Math.random() * 2.5;
    }
  }

  public triggerFlee(threatPos: { x: number; z: number }): void {
    if (this.state === 'knockedOut' || this.isStationaryVendor) return;
    if (this.bikeRig) this.bikeRig.group.visible = false;
    this.state = 'flee';
    this.stateTimer = 7.0;
    const dx = this.position.x - threatPos.x;
    const dz = this.position.z - threatPos.z;
    if (Math.hypot(dx, dz) > 0.05) {
      this.heading = Math.atan2(dx, dz);
    }
  }

  public triggerFight(): void {
    if (this.state === 'knockedOut') return;
    if (this.bikeRig) this.bikeRig.group.visible = false;
    this.state = 'fight';
    this.stateTimer = 14.0;
    this.hpBarVisibleTimer = 6.0;
  }

  public calmDown(): void {
    if (this.state === 'fight' || this.state === 'flee') {
      if (this.isStationaryVendor) {
        this.state = 'idle';
      } else if (this.isCyclist) {
        this.state = 'ride';
        if (this.bikeRig) this.bikeRig.group.visible = true;
      } else {
        this.state = 'walk';
      }
      this.stateTimer = 2.5;
    }
  }

  public knockOutFromVehicle(
    impactDirX: number,
    impactDirZ: number,
    impactSpeed: number
  ): void {
    if (this.state === 'knockedOut') return;
    this.hp = 0;
    this.state = 'knockedOut';
    this.stateTimer = COMBAT_BALANCE.npcKnockedOutDurationSec;
    this.phoneMesh.visible = false;
    if (this.bikeRig) this.bikeRig.group.visible = true;

    const len = Math.hypot(impactDirX, impactDirZ);
    const nx = len > 0.01 ? impactDirX / len : Math.sin(this.heading);
    const nz = len > 0.01 ? impactDirZ / len : Math.cos(this.heading);
    const launchSpeed = THREE.MathUtils.clamp(impactSpeed * 0.72, 4.5, 9.5);
    this.knockbackVel.set(nx * launchSpeed, 0, nz * launchSpeed);
  }

  public takeDamage(
    amount: number,
    attackerPos: { x: number; z: number },
    knockbackImpulse = 4.2
  ): boolean {
    if (this.state === 'knockedOut') return false;
    this.hp = Math.max(0, this.hp - amount);
    this.hpBarVisibleTimer = 5.0;
    this.hurtFlinchDuration = knockbackImpulse > 5.5 ? 0.42 : 0.32;
    this.hurtFlashTimer = this.hurtFlinchDuration;
    this.hurtSide = Math.random() < 0.5 ? 1 : -1;

    const dx = this.position.x - attackerPos.x;
    const dz = this.position.z - attackerPos.z;
    const len = Math.hypot(dx, dz) || 1;
    this.knockbackVel.set(
      (dx / len) * knockbackImpulse,
      0,
      (dz / len) * knockbackImpulse
    );

    if (this.hp <= 0) {
      this.state = 'knockedOut';
      this.stateTimer = COMBAT_BALANCE.npcKnockedOutDurationSec;
      this.phoneMesh.visible = false;
      return true;
    }

    if (this.aggressive) {
      this.triggerFight();
    } else {
      this.triggerFlee(attackerPos);
    }
    return false;
  }

  public update(
    dt: number,
    playerPos: { x: number; y: number; z: number },
    nearbyNpcs: NPC[],
    requestNewWaypoint: (npc: NPC) => THREE.Vector3,
    onAttackPlayer?: (npc: NPC, damage: number) => void
  ): void {
    if (!this.active) return;

    this.stateTimer -= dt;
    this.updateHpBarVisual(dt);

    if (this.attackCooldownTimer > 0) {
      this.attackCooldownTimer = Math.max(0, this.attackCooldownTimer - dt);
    }
    if (this.punchSwingTimer > 0) {
      this.punchSwingTimer = Math.max(0, this.punchSwingTimer - dt);
    }

    // Terapkan sisa dorongan knockback
    if (this.knockbackVel.lengthSq() > 0.02) {
      const nextX = THREE.MathUtils.clamp(
        this.position.x + this.knockbackVel.x * dt,
        -285,
        285
      );
      const nextZ = THREE.MathUtils.clamp(
        this.position.z + this.knockbackVel.z * dt,
        -285,
        285
      );
      if (
        !this.isSegmentBlockedByStatic(
          this.position.x,
          this.position.z,
          nextX,
          nextZ
        )
      ) {
        this.position.x = nextX;
        this.position.z = nextZ;
      } else {
        this.knockbackVel.set(0, 0, 0);
      }
      this.knockbackVel.multiplyScalar(Math.max(0, 1 - 7.5 * dt));
    }

    if (this.state === 'knockedOut') {
      this.snapToGround();
      this.rootMesh.rotation.set(Math.PI / 2, this.heading, 0);
      this.rootMesh.position.set(
        this.position.x,
        this.position.y - 0.56,
        this.position.z
      );

      if (this.bikeRig && this.bikeRig.group.visible) {
        this.bikeRig.group.position.set(0.55, 0.25, 0.2);
        this.bikeRig.group.rotation.set(0, 0.35, 0.15);
      }

      this.rigidBody.setNextKinematicTranslation({
        x: this.position.x,
        y: this.position.y,
        z: this.position.z,
      });

      if (this.stateTimer <= 0) {
        this.hp = NPC_BALANCE.maxHp;
        this.knockbackVel.set(0, 0, 0);
        if (this.bikeRig) {
          this.bikeRig.group.position.set(0, 0, 0);
          this.bikeRig.group.rotation.set(0, 0, 0);
          this.bikeRig.group.visible = this.isCyclist;
        }
        this.state = this.isStationaryVendor
          ? 'idle'
          : this.isCyclist
          ? 'ride'
          : 'walk';
      }
      return;
    }

    if (this.state === 'talk') {
      const dx = playerPos.x - this.position.x;
      const dz = playerPos.z - this.position.z;
      const targetAngle = Math.atan2(dx, dz);
      const diff = Math.atan2(
        Math.sin(targetAngle - this.heading),
        Math.cos(targetAngle - this.heading)
      );
      this.heading += diff * Math.min(1, 8 * dt);
      if (this.isCyclist && this.bikeRig && this.bikeRig.group.visible) {
        this.animateCyclist(dt, 0, true);
      } else {
        this.animateStanding(dt, true);
      }
      this.syncTransform();
      return;
    }

    // Logika AI Pertarungan (Mengejar & Memukul Pemain)
    if (this.state === 'fight') {
      const toPlayerX = playerPos.x - this.position.x;
      const toPlayerZ = playerPos.z - this.position.z;
      const distToPlayer = Math.hypot(toPlayerX, toPlayerZ);

      if (
        distToPlayer > COMBAT_BALANCE.npcGiveUpDistance ||
        this.stateTimer <= 0
      ) {
        this.calmDown();
        return;
      }

      const faceAngle = Math.atan2(toPlayerX, toPlayerZ);
      const angleDiff = Math.atan2(
        Math.sin(faceAngle - this.heading),
        Math.cos(faceAngle - this.heading)
      );
      this.heading += angleDiff * Math.min(1, 10 * dt);

      if (distToPlayer > COMBAT_BALANCE.npcAttackRange - 0.15) {
        this.moveTowardsDirection(
          dt,
          toPlayerX / Math.max(0.01, distToPlayer),
          toPlayerZ / Math.max(0.01, distToPlayer),
          COMBAT_BALANCE.npcChaseSpeed,
          playerPos,
          nearbyNpcs,
          requestNewWaypoint
        );
      } else {
        this.snapToGround();
        if (this.attackCooldownTimer <= 0) {
          this.attackCooldownTimer = COMBAT_BALANCE.npcAttackCooldown;
          this.punchSwingDuration = 0.34;
          this.punchSwingTimer = this.punchSwingDuration;
          this.punchHand = this.punchHand === 'right' ? 'left' : 'right';
          if (onAttackPlayer) {
            onAttackPlayer(this, COMBAT_BALANCE.npcAttackDamage);
          }
        }
        this.animateFightingStance(dt);
        this.syncTransform();
      }
      return;
    }

    if (this.isStationaryVendor) {
      this.state = 'idle';
      this.idleCheckingPhone = false;
      this.animateStanding(dt, false);
      this.syncTransform();
      return;
    }

    if (!this.isCyclist && this.state === 'flee' && this.stateTimer <= 0) {
      this.calmDown();
    }

    if (!this.isCyclist && this.state !== 'flee' && this.stateTimer <= 0) {
      if (this.state === 'walk') {
        this.state = 'idle';
        this.idleCheckingPhone = Math.random() < 0.6;
        this.stateTimer =
          NPC_BALANCE.minIdleSeconds +
          Math.random() *
            (NPC_BALANCE.maxIdleSeconds - NPC_BALANCE.minIdleSeconds);
      } else {
        this.state = 'walk';
        this.idleCheckingPhone = false;
        this.currentWaypoint = requestNewWaypoint(this);
        this.stateTimer = 8.0 + Math.random() * 10.0;
      }
    }

    if (this.state === 'idle') {
      this.animateStanding(dt, false);
      this.syncTransform();
      return;
    }

    if (!this.currentWaypoint) {
      this.currentWaypoint = requestNewWaypoint(this);
    }

    const toWpX = this.currentWaypoint.x - this.position.x;
    const toWpZ = this.currentWaypoint.z - this.position.z;
    const distToWp = Math.hypot(toWpX, toWpZ);

    if (distToWp <= NPC_BALANCE.waypointReachRadius) {
      this.currentWaypoint = requestNewWaypoint(this);
    }

    const baseDirX =
      this.state === 'flee'
        ? (this.position.x - playerPos.x) /
          Math.max(0.1, Math.hypot(this.position.x - playerPos.x, this.position.z - playerPos.z))
        : toWpX / Math.max(0.01, distToWp);
    const baseDirZ =
      this.state === 'flee'
        ? (this.position.z - playerPos.z) /
          Math.max(0.1, Math.hypot(this.position.x - playerPos.x, this.position.z - playerPos.z))
        : toWpZ / Math.max(0.01, distToWp);

    const moveSpeed =
      this.state === 'flee'
        ? NPC_BALANCE.fleeSpeed
        : this.state === 'ride'
        ? NPC_BALANCE.rideSpeed
        : NPC_BALANCE.walkSpeed;

    this.moveTowardsDirection(
      dt,
      baseDirX,
      baseDirZ,
      moveSpeed,
      playerPos,
      nearbyNpcs,
      requestNewWaypoint
    );
  }

  private moveTowardsDirection(
    dt: number,
    baseDirX: number,
    baseDirZ: number,
    moveSpeed: number,
    playerPos: { x: number; y: number; z: number },
    nearbyNpcs: NPC[],
    requestNewWaypoint: (npc: NPC) => THREE.Vector3
  ): void {
    let desiredDirX = baseDirX;
    let desiredDirZ = baseDirZ;

    const groundY = Math.max(0, this.position.y - 0.85);
    const sensorY = groundY + 0.62;
    const feelerDist = this.isCyclist && this.state === 'ride' ? 2.6 : 2.0;
    const fwdX = Math.sin(this.heading);
    const fwdZ = Math.cos(this.heading);
    const leftAngle = this.heading + 0.55;
    const rightAngle = this.heading - 0.55;

    const hitCenter = this.castStaticHorizontalRay(
      this.position.x,
      sensorY,
      this.position.z,
      fwdX,
      fwdZ,
      feelerDist
    );
    const hitLeft = this.castStaticHorizontalRay(
      this.position.x,
      sensorY,
      this.position.z,
      Math.sin(leftAngle),
      Math.cos(leftAngle),
      feelerDist * 0.9
    );
    const hitRight = this.castStaticHorizontalRay(
      this.position.x,
      sensorY,
      this.position.z,
      Math.sin(rightAngle),
      Math.cos(rightAngle),
      feelerDist * 0.9
    );

    if (hitCenter !== null || hitLeft !== null || hitRight !== null) {
      const leftSpace = hitLeft ?? feelerDist;
      const rightSpace = hitRight ?? feelerDist;
      const turnDir = leftSpace >= rightSpace ? 1 : -1;
      const steerAngle = this.heading + turnDir * 1.15;
      const avoidWeight = hitCenter !== null ? 2.4 : 1.5;
      desiredDirX += Math.sin(steerAngle) * avoidWeight;
      desiredDirZ += Math.cos(steerAngle) * avoidWeight;
    }

    if (this.state !== 'fight') {
      const avoidR = NPC_BALANCE.avoidanceRadius;
      const pDx = this.position.x - playerPos.x;
      const pDz = this.position.z - playerPos.z;
      const pDist = Math.hypot(pDx, pDz);
      if (pDist > 0.01 && pDist < avoidR + 0.5) {
        const push = (avoidR + 0.5 - pDist) * 1.8;
        desiredDirX += (pDx / pDist) * push;
        desiredDirZ += (pDz / pDist) * push;
      }
    }

    const avoidR = NPC_BALANCE.avoidanceRadius;
    for (const other of nearbyNpcs) {
      if (other === this || !other.active) continue;
      const oDx = this.position.x - other.position.x;
      const oDz = this.position.z - other.position.z;
      const oDist = Math.hypot(oDx, oDz);
      if (oDist > 0.01 && oDist < avoidR) {
        const push = (avoidR - oDist) * 1.5;
        desiredDirX += (oDx / oDist) * push;
        desiredDirZ += (oDz / oDist) * push;
      }
    }

    const normLen = Math.hypot(desiredDirX, desiredDirZ);
    if (normLen > 0.01) {
      desiredDirX /= normLen;
      desiredDirZ /= normLen;

      const targetHeading = Math.atan2(desiredDirX, desiredDirZ);
      const angleDiff = Math.atan2(
        Math.sin(targetHeading - this.heading),
        Math.cos(targetHeading - this.heading)
      );
      this.heading += angleDiff * Math.min(1, 7.5 * dt);
    }

    const stepX = Math.sin(this.heading) * moveSpeed * dt;
    const stepZ = Math.cos(this.heading) * moveSpeed * dt;
    const targetX = THREE.MathUtils.clamp(this.position.x + stepX, -285, 285);
    const targetZ = THREE.MathUtils.clamp(this.position.z + stepZ, -285, 285);

    let actualMovedSpeed = 0;
    if (
      !this.isSegmentBlockedByStatic(
        this.position.x,
        this.position.z,
        targetX,
        targetZ
      )
    ) {
      this.position.x = targetX;
      this.position.z = targetZ;
      actualMovedSpeed = moveSpeed;
      this.blockedFrames = 0;
    } else if (
      Math.abs(stepX) > 0.0005 &&
      !this.isSegmentBlockedByStatic(
        this.position.x,
        this.position.z,
        targetX,
        this.position.z
      )
    ) {
      this.position.x = targetX;
      actualMovedSpeed = moveSpeed * 0.75;
      this.blockedFrames = 0;
    } else if (
      Math.abs(stepZ) > 0.0005 &&
      !this.isSegmentBlockedByStatic(
        this.position.x,
        this.position.z,
        this.position.x,
        targetZ
      )
    ) {
      this.position.z = targetZ;
      actualMovedSpeed = moveSpeed * 0.75;
      this.blockedFrames = 0;
    } else {
      this.blockedFrames++;
      this.heading += (Math.random() < 0.5 ? 1 : -1) * 1.45;
      if (this.blockedFrames > 10) {
        this.currentWaypoint = requestNewWaypoint(this);
        this.blockedFrames = 0;
      }
    }

    this.snapToGround();

    if (actualMovedSpeed > 0.05) {
      this.animateLocomotion(dt, actualMovedSpeed);
    } else if (this.state === 'fight') {
      this.animateFightingStance(dt);
    } else if (this.isCyclist && this.bikeRig && this.bikeRig.group.visible) {
      this.animateCyclist(dt, 0, false);
    } else {
      this.animateStanding(dt, false);
    }
    this.syncTransform();
  }

  private applyHurtFlinchPose(): boolean {
    if (this.hurtFlashTimer <= 0) return false;
    const p = 1 - this.hurtFlashTimer / this.hurtFlinchDuration;
    const flinch = Math.sin(p * Math.PI);

    this.torsoGroup.position.set(0, -0.22 - 0.04 * flinch, -0.06 * flinch);
    this.torsoGroup.rotation.set(
      -0.38 * flinch,
      0.24 * this.hurtSide * flinch,
      0.16 * this.hurtSide * flinch
    );
    this.leftArm.rotation.set(-1.15 * flinch, 0, 0.42 * flinch);
    this.rightArm.rotation.set(-1.05 * flinch, 0, -0.42 * flinch);
    this.leftLeg.rotation.x = 0.18 * flinch;
    this.rightLeg.rotation.x = -0.18 * flinch;
    return true;
  }

  private animateFightingStance(dt: number): void {
    this.phoneMesh.visible = false;
    if (this.applyHurtFlinchPose()) return;

    this.leftLeg.position.set(-0.12, -0.22, -0.07);
    this.rightLeg.position.set(0.12, -0.22, 0.07);
    this.leftLeg.rotation.x = -0.18;
    this.rightLeg.rotation.x = 0.18;

    this.walkCycle += dt * 7.5;
    const guardBob = Math.sin(this.walkCycle) * 0.08;

    if (this.punchSwingTimer > 0) {
      const p = 1 - this.punchSwingTimer / this.punchSwingDuration;
      // Fase tarik lengan (0..0.25) lalu melesat lurus memukul (0.25..1)
      const strike =
        p < 0.25
          ? -(p / 0.25) * 0.25
          : Math.sin(((p - 0.25) / 0.75) * Math.PI);

      if (this.punchHand === 'right') {
        this.torsoGroup.position.set(0, -0.22, 0.05 * Math.max(0, strike));
        this.torsoGroup.rotation.set(0.18 * strike, -0.45 * strike, 0);
        this.rightArm.rotation.set(-1.68 * strike, -0.15 * strike, -0.1);
        this.leftArm.rotation.set(-1.15, 0, 0.22);
      } else {
        this.torsoGroup.position.set(0, -0.22, 0.05 * Math.max(0, strike));
        this.torsoGroup.rotation.set(0.18 * strike, 0.45 * strike, 0);
        this.leftArm.rotation.set(-1.68 * strike, 0.15 * strike, 0.1);
        this.rightArm.rotation.set(-1.15, 0, -0.22);
      }
    } else {
      this.torsoGroup.position.set(0, -0.22 + Math.abs(guardBob) * 0.08, 0);
      this.torsoGroup.rotation.set(0.14, 0.12, 0);
      this.leftArm.rotation.set(-1.18 + guardBob, 0, 0.2);
      this.rightArm.rotation.set(-1.05 - guardBob, 0, -0.2);
    }
  }

  private animateStanding(dt: number, isTalking: boolean): void {
    if (this.applyHurtFlinchPose()) return;

    this.torsoGroup.position.set(0, -0.22, 0);
    this.torsoGroup.rotation.set(0, 0, 0);
    this.leftLeg.position.set(-0.11, -0.22, 0);
    this.rightLeg.position.set(0.11, -0.22, 0);
    this.leftArm.rotation.y = 0;
    this.leftArm.rotation.z = 0;
    this.rightArm.rotation.y = 0;
    this.rightArm.rotation.z = 0;

    this.phoneMesh.visible = !isTalking && this.idleCheckingPhone;

    this.leftLeg.rotation.x = THREE.MathUtils.lerp(
      this.leftLeg.rotation.x,
      0,
      10 * dt
    );
    this.rightLeg.rotation.x = THREE.MathUtils.lerp(
      this.rightLeg.rotation.x,
      0,
      10 * dt
    );

    if (isTalking) {
      this.walkCycle += dt * 4.5;
      this.rightArm.rotation.x = -0.45 + Math.sin(this.walkCycle) * 0.18;
      this.leftArm.rotation.x = THREE.MathUtils.lerp(
        this.leftArm.rotation.x,
        -0.15,
        8 * dt
      );
    } else if (this.idleCheckingPhone) {
      this.rightArm.rotation.x = THREE.MathUtils.lerp(
        this.rightArm.rotation.x,
        -0.85,
        8 * dt
      );
      this.leftArm.rotation.x = THREE.MathUtils.lerp(
        this.leftArm.rotation.x,
        0,
        8 * dt
      );
    } else {
      this.leftArm.rotation.x = THREE.MathUtils.lerp(
        this.leftArm.rotation.x,
        0,
        8 * dt
      );
      this.rightArm.rotation.x = THREE.MathUtils.lerp(
        this.rightArm.rotation.x,
        0,
        8 * dt
      );
    }
  }

  private animateCyclist(
    dt: number,
    speed: number,
    isTalking: boolean
  ): void {
    if (!this.bikeRig) return;
    this.phoneMesh.visible = false;

    this.torsoGroup.position.set(0, 0.06, -0.23);
    this.torsoGroup.rotation.set(0.28, 0, 0);

    this.leftArm.rotation.set(-1.12, 0, -0.08);
    if (isTalking) {
      this.walkCycle += dt * 4.5;
      this.rightArm.rotation.set(
        -0.55 + Math.sin(this.walkCycle) * 0.18,
        0,
        0.08
      );
    } else {
      this.rightArm.rotation.set(-1.12, 0, 0.08);
    }

    this.leftLeg.position.set(-0.115, 0.04, -0.22);
    this.rightLeg.position.set(0.115, 0.04, -0.22);

    if (speed > 0.05) {
      const wheelAngularVel = speed / 0.34;
      this.bikeRig.frontWheel.rotation.x += wheelAngularVel * dt;
      this.bikeRig.rearWheel.rotation.x += wheelAngularVel * dt;
      this.pedalAngle += dt * speed * 2.3;
      this.bikeRig.crankGroup.rotation.x = this.pedalAngle;
    }

    this.leftLeg.rotation.x = -0.3 + Math.sin(this.pedalAngle) * 0.22;
    this.rightLeg.rotation.x = -0.3 - Math.sin(this.pedalAngle) * 0.22;
  }

  private animateLocomotion(dt: number, speed: number): void {
    this.phoneMesh.visible = false;

    if (this.state === 'ride' && this.bikeRig && this.bikeRig.group.visible) {
      this.animateCyclist(dt, speed, false);
      return;
    }

    if (this.applyHurtFlinchPose()) return;

    this.torsoGroup.position.set(0, -0.22, 0);
    this.torsoGroup.rotation.set(0.08, 0, 0);
    this.leftLeg.position.set(-0.11, -0.22, 0);
    this.rightLeg.position.set(0.11, -0.22, 0);
    this.leftArm.rotation.y = 0;
    this.leftArm.rotation.z = 0;
    this.rightArm.rotation.y = 0;
    this.rightArm.rotation.z = 0;

    this.walkCycle += dt * speed * 3.2;
    const swing = Math.sin(this.walkCycle) * 0.55;
    this.leftLeg.rotation.x = swing;
    this.rightLeg.rotation.x = -swing;

    if (this.state === 'fight') {
      this.torsoGroup.rotation.x = 0.14;
      this.leftArm.rotation.set(-1.15, 0, 0.2);
      this.rightArm.rotation.set(-1.05, 0, -0.2);
    } else if (this.state === 'flee') {
      this.leftArm.rotation.x = -1.2 + swing * 0.5;
      this.rightArm.rotation.x = -1.2 - swing * 0.5;
    } else {
      this.leftArm.rotation.x = -swing * 0.8;
      this.rightArm.rotation.x = swing * 0.8;
    }
  }

  private syncTransform(): void {
    this.rootMesh.position.set(
      this.position.x,
      this.position.y,
      this.position.z
    );
    this.rootMesh.rotation.set(0, this.heading, 0);
    this.rigidBody.setNextKinematicTranslation({
      x: this.position.x,
      y: this.position.y,
      z: this.position.z,
    });
  }

  public isVendorNpc(): boolean {
    return this.name.toLowerCase().includes('joko') || this.name.toLowerCase().includes('pedagang');
  }

  public isCyclistNpc(): boolean {
    return this.getState() === 'ride' || Boolean(this.isCyclist);
  }

  public redirectWalkTarget(x: number, z: number): void {
    if (this.currentWaypoint) {
      this.currentWaypoint.set(x, 0, z);
    } else {
      this.currentWaypoint = new THREE.Vector3(x, 0, z);
    }
    if (this.getState() === 'idle' && typeof (this as unknown as { setState?: (s: 'walk') => void }).setState === 'function') {
      (this as unknown as { setState: (s: 'walk') => void }).setState('walk');
    }
  }

  public setFacingAngle(angle: number): void {
    this.heading = angle;
    const rootObj = (this as unknown as { group?: THREE.Object3D; mesh?: THREE.Object3D }).group
      ?? (this as unknown as { mesh?: THREE.Object3D }).mesh;
    if (rootObj) {
      rootObj.rotation.y = angle;
    }
  }

}
