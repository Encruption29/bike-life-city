import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import type { PhysicsSystem } from '../systems/PhysicsSystem';

export interface GrindRailDef {
  id: string;
  label: string;
  start: THREE.Vector3;
  end: THREE.Vector3;
}

export class SkatePark {
  public readonly center: THREE.Vector3;
  public readonly halfSize = 36;
  public readonly rails: GrindRailDef[] = [];

  private leaderboardCanvas: HTMLCanvasElement;
  private leaderboardCtx: CanvasRenderingContext2D;
  private leaderboardTexture: THREE.CanvasTexture;

  constructor(
    scene: THREE.Scene,
    physics: PhysicsSystem,
    centerPos: { x: number; z: number },
    initialHighScore = 0
  ) {
    this.center = new THREE.Vector3(centerPos.x, 0, centerPos.z);

    this.leaderboardCanvas = document.createElement('canvas');
    this.leaderboardCanvas.width = 512;
    this.leaderboardCanvas.height = 256;
    this.leaderboardCtx = this.leaderboardCanvas.getContext('2d')!;
    this.leaderboardTexture = new THREE.CanvasTexture(this.leaderboardCanvas);

    this.buildArena(scene, physics);
    this.updateLeaderboard(initialHighScore);
  }

  private addBoxCollider(
    physics: PhysicsSystem,
    cx: number,
    cy: number,
    cz: number,
    hx: number,
    hy: number,
    hz: number,
    rotX = 0,
    rotY = 0,
    rotZ = 0
  ): void {
    const euler = new THREE.Euler(rotX, rotY, rotZ, 'YXZ');
    const quat = new THREE.Quaternion().setFromEuler(euler);

    const bodyDesc = RAPIER.RigidBodyDesc.fixed()
      .setTranslation(cx, cy, cz)
      .setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w });
    const body = physics.world.createRigidBody(bodyDesc);
    physics.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz), body);
  }

  private buildCurvedQuarterPipe(
    group: THREE.Group,
    physics: PhysicsSystem,
    wx: number,
    wz: number,
    width: number,
    radius: number,
    maxAngleRad: number,
    yawRad: number,
    mat: THREE.Material,
    copingMat: THREE.Material
  ): void {
    const segments = 10;
    const stepAngle = maxAngleRad / segments;
    const baseDir = new THREE.Vector3(Math.sin(yawRad), 0, Math.cos(yawRad));
    const sideDir = new THREE.Vector3(Math.cos(yawRad), 0, -Math.sin(yawRad));

    for (let i = 0; i < segments; i++) {
      const a0 = i * stepAngle;
      const a1 = (i + 1) * stepAngle;
      const aMid = (a0 + a1) * 0.5;

      const d0 = radius * Math.sin(a0);
      const h0 = radius * (1 - Math.cos(a0));
      const d1 = radius * Math.sin(a1);
      const h1 = radius * (1 - Math.cos(a1));

      const segLen = Math.hypot(d1 - d0, h1 - h0) + 0.08;
      const dMid = (d0 + d1) * 0.5;
      const hMid = (h0 + h1) * 0.5;

      const posX = wx + baseDir.x * dMid;
      const posY = 0.05 + hMid - 0.09 * Math.cos(aMid);
      const posZ = wz + baseDir.z * dMid;

      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(width, 0.2, segLen),
        mat
      );
      slab.position.set(posX, posY, posZ);
      slab.rotation.set(-aMid, yawRad, 0, 'YXZ');
      slab.castShadow = true;
      slab.receiveShadow = true;
      group.add(slab);

      this.addBoxCollider(
        physics,
        posX,
        posY,
        posZ,
        width / 2,
        0.1,
        segLen / 2,
        -aMid,
        yawRad,
        0
      );
    }

    // Top deck platform di puncak quarter pipe
    const topDist = radius * Math.sin(maxAngleRad) + 1.1;
    const topHeight = radius * (1 - Math.cos(maxAngleRad)) + 0.05;
    const deckX = wx + baseDir.x * topDist;
    const deckZ = wz + baseDir.z * topDist;

    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(width, topHeight, 2.2),
      mat
    );
    deck.position.set(deckX, topHeight / 2, deckZ);
    deck.castShadow = true;
    deck.receiveShadow = true;
    group.add(deck);
    this.addBoxCollider(
      physics,
      deckX,
      topHeight / 2,
      deckZ,
      width / 2,
      topHeight / 2,
      1.1,
      0,
      yawRad,
      0
    );

    // Pipa besi coping di bibir atas quarter pipe (bisa di-grind!)
    const lipDist = radius * Math.sin(maxAngleRad);
    const lipX = wx + baseDir.x * lipDist;
    const lipZ = wz + baseDir.z * lipDist;

    const coping = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, width, 10),
      copingMat
    );
    coping.position.set(lipX, topHeight + 0.03, lipZ);
    coping.rotation.set(0, yawRad, Math.PI / 2, 'YXZ');
    group.add(coping);

    this.rails.push({
      id: `qp_coping_${Math.round(wx)}_${Math.round(wz)}`,
      label: 'Quarter Pipe Coping',
      start: new THREE.Vector3(
        lipX - sideDir.x * (width * 0.48),
        topHeight + 0.05,
        lipZ - sideDir.z * (width * 0.48)
      ),
      end: new THREE.Vector3(
        lipX + sideDir.x * (width * 0.48),
        topHeight + 0.05,
        lipZ + sideDir.z * (width * 0.48)
      ),
    });
  }

  private buildWedgeRamp(
    group: THREE.Group,
    physics: PhysicsSystem,
    wx: number,
    wz: number,
    width: number,
    length: number,
    height: number,
    yawRad: number,
    mat: THREE.Material
  ): void {
    const slopeAngle = Math.atan2(height, length);
    const slopeLen = Math.hypot(length, height);
    const baseDir = new THREE.Vector3(Math.sin(yawRad), 0, Math.cos(yawRad));

    const midX = wx + baseDir.x * (length * 0.5);
    const midY = 0.05 + height * 0.5 - 0.08;
    const midZ = wz + baseDir.z * (length * 0.5);

    const rampMesh = new THREE.Mesh(
      new THREE.BoxGeometry(width, 0.22, slopeLen),
      mat
    );
    rampMesh.position.set(midX, midY, midZ);
    rampMesh.rotation.set(-slopeAngle, yawRad, 0, 'YXZ');
    rampMesh.castShadow = true;
    rampMesh.receiveShadow = true;
    group.add(rampMesh);

    this.addBoxCollider(
      physics,
      midX,
      midY,
      midZ,
      width / 2,
      0.11,
      slopeLen / 2,
      -slopeAngle,
      yawRad,
      0
    );

    // Dinding penyangga belakang ramp
    const backX = wx + baseDir.x * (length - 0.15);
    const backZ = wz + baseDir.z * (length - 0.15);
    const backWall = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, 0.3),
      mat
    );
    backWall.position.set(backX, 0.05 + height / 2, backZ);
    backWall.rotation.y = yawRad;
    group.add(backWall);
    this.addBoxCollider(
      physics,
      backX,
      0.05 + height / 2,
      backZ,
      width / 2,
      height / 2,
      0.15,
      0,
      yawRad,
      0
    );
  }

  private buildGrindRail(
    group: THREE.Group,
    id: string,
    label: string,
    start: THREE.Vector3,
    end: THREE.Vector3,
    mat: THREE.Material
  ): void {
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);

    const railTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, len, 10),
      mat
    );
    railTube.position.copy(mid);
    railTube.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.clone().normalize()
    );
    railTube.castShadow = true;
    group.add(railTube);

    for (const p of [start, mid, end]) {
      const postH = p.y - 0.05;
      if (postH > 0.05) {
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.04, postH, 8),
          mat
        );
        post.position.set(p.x, 0.05 + postH / 2, p.z);
        post.castShadow = true;
        group.add(post);
      }
    }

    this.rails.push({
      id,
      label,
      start: start.clone(),
      end: end.clone(),
    });
  }

  private buildArena(scene: THREE.Scene, physics: PhysicsSystem): void {
    const group = new THREE.Group();
    const cx = this.center.x;
    const cz = this.center.z;
    const size = this.halfSize * 2; // 72m

    const concreteMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.78,
    });
    const darkConcreteMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.85,
    });
    const accentPaintMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.6,
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      roughness: 0.55,
    });
    const steelRailMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      metalness: 0.75,
      roughness: 0.25,
    });
    const copingMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.8,
      roughness: 0.2,
    });

    // 1. Lantai Beton Utama Skate Park
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(size, 0.1, size),
      concreteMat
    );
    floor.position.set(cx, 0.05, cz);
    floor.receiveShadow = true;
    group.add(floor);
    this.addBoxCollider(physics, cx, 0.05, cz, this.halfSize, 0.05, this.halfSize);

    // Garis arena & perimeter pembatas rendah
    const borderThick = 0.6;
    const borderH = 0.45;
    const walls: Array<[number, number, number, number]> = [
      [cx, cz - this.halfSize + 0.3, size, borderThick],
      [cx - this.halfSize + 0.3, cz, borderThick, size],
      [cx + this.halfSize - 0.3, cz, borderThick, size],
      // Sisi selatan menyisakan gerbang masuk lebar 12m di tengah
      [cx - 21, cz + this.halfSize - 0.3, 30, borderThick],
      [cx + 21, cz + this.halfSize - 0.3, 30, borderThick],
    ];
    for (const [wx, wz, w, d] of walls) {
      const curb = new THREE.Mesh(
        new THREE.BoxGeometry(w, borderH, d),
        darkConcreteMat
      );
      curb.position.set(wx, 0.05 + borderH / 2, wz);
      curb.castShadow = true;
      group.add(curb);
      this.addBoxCollider(physics, wx, 0.05 + borderH / 2, wz, w / 2, borderH / 2, d / 2);
    }

    // 2. QUARTER PIPES (Utara & Selatan) + HALF PIPE (Barat)
    // Quarter Pipe Utara (menghadap Selatan)
    this.buildCurvedQuarterPipe(
      group,
      physics,
      cx,
      cz - 24,
      18,
      4.4,
      0.95,
      Math.PI,
      concreteMat,
      copingMat
    );

    // Half Pipe di sisi Barat (2 Quarter Pipe saling berhadapan)
    this.buildCurvedQuarterPipe(
      group,
      physics,
      cx - 22,
      cz - 2,
      14,
      3.8,
      0.92,
      -Math.PI / 2,
      darkConcreteMat,
      copingMat
    );
    this.buildCurvedQuarterPipe(
      group,
      physics,
      cx - 12,
      cz - 2,
      14,
      3.8,
      0.92,
      Math.PI / 2,
      darkConcreteMat,
      copingMat
    );

    // 3. FUN BOX TENGAH + LEDGE GRIND
    const fbW = 8.4;
    const fbD = 6.4;
    const fbH = 1.05;
    const fbDeck = new THREE.Mesh(
      new THREE.BoxGeometry(fbW, fbH, fbD),
      darkConcreteMat
    );
    fbDeck.position.set(cx + 2, 0.05 + fbH / 2, cz - 2);
    fbDeck.castShadow = true;
    fbDeck.receiveShadow = true;
    group.add(fbDeck);
    this.addBoxCollider(physics, cx + 2, 0.05 + fbH / 2, cz - 2, fbW / 2, fbH / 2, fbD / 2);

    // 4 Ramp kemiringan Fun Box (Utara, Selatan, Barat, Timur)
    this.buildWedgeRamp(group, physics, cx + 2, cz - 2 + fbD / 2 + 3.4, fbW, 3.4, fbH, Math.PI, accentPaintMat);
    this.buildWedgeRamp(group, physics, cx + 2, cz - 2 - fbD / 2 - 3.4, fbW, 3.4, fbH, 0, accentPaintMat);
    this.buildWedgeRamp(group, physics, cx + 2 - fbW / 2 - 3.2, cz - 2, fbD, 3.2, fbH, Math.PI / 2, stripeMat);
    this.buildWedgeRamp(group, physics, cx + 2 + fbW / 2 + 3.2, cz - 2, fbD, 3.2, fbH, -Math.PI / 2, stripeMat);

    // Ledge Grind di tepi kanan Fun Box
    this.buildGrindRail(
      group,
      'funbox_ledge',
      'Fun Box Ledge',
      new THREE.Vector3(cx + 2 + fbW / 2 - 0.12, 0.05 + fbH + 0.05, cz - 2 - fbD / 2),
      new THREE.Vector3(cx + 2 + fbW / 2 - 0.12, 0.05 + fbH + 0.05, cz - 2 + fbD / 2),
      steelRailMat
    );

    // 4. KICKER RAMPS + GAP BESAR (Sisi Timur Arena)
    const kickerX = cx + 19;
    this.buildWedgeRamp(group, physics, kickerX, cz + 12, 5.2, 4.2, 1.45, Math.PI, accentPaintMat);
    // Gap 5.2 meter di tengah!
    const gapStripe = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 0.03, 5.2),
      stripeMat
    );
    gapStripe.position.set(kickerX, 0.11, cz + 5.2);
    group.add(gapStripe);
    // Landing ramp setelah gap
    this.buildWedgeRamp(group, physics, kickerX, cz - 1.6, 5.2, 4.2, 1.45, 0, accentPaintMat);

    // 5. GRIND RAILS (Flat Street Rail & Down Sloped Rail)
    // Flat Street Rail dekat pintu masuk
    this.buildGrindRail(
      group,
      'street_flat_rail',
      'Street Flat Rail',
      new THREE.Vector3(cx - 7, 0.62, cz + 15),
      new THREE.Vector3(cx - 7, 0.62, cz + 25),
      steelRailMat
    );

    // Down Sloped Rail di sebelah timur
    this.buildGrindRail(
      group,
      'down_sloped_rail',
      'Down Sloped Rail',
      new THREE.Vector3(cx + 12, 1.25, cz - 14),
      new THREE.Vector3(cx + 12, 0.45, cz - 4),
      steelRailMat
    );

    // 6. SUNKEN BOWL / CEKUNGAN TRIK (Sudut Tenggara Skate Park)
    const bowlX = cx + 19;
    const bowlZ = cz + 23;
    const bowlW = 11;
    const bowlD = 10;
    const bowlH = 1.15;
    this.buildWedgeRamp(group, physics, bowlX, bowlZ + bowlD / 2 + 2.8, bowlW, 2.8, bowlH, Math.PI, stripeMat);
    this.buildWedgeRamp(group, physics, bowlX, bowlZ - bowlD / 2 - 2.8, bowlW, 2.8, bowlH, 0, stripeMat);
    this.buildWedgeRamp(group, physics, bowlX - bowlW / 2 - 2.8, bowlZ, bowlD, 2.8, bowlH, Math.PI / 2, stripeMat);
    this.buildWedgeRamp(group, physics, bowlX + bowlW / 2 + 2.8, bowlZ, bowlD, 2.8, bowlH, -Math.PI / 2, stripeMat);

    // 7. GERBANG MASUK & PAPAN SKOR LEADERBOARD LOKAL
    const gateZ = cz + this.halfSize - 0.5;
    for (const sideX of [-6.2, 6.2]) {
      const pillar = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 4.4, 0.65),
        accentPaintMat
      );
      pillar.position.set(cx + sideX, 2.2, gateZ);
      pillar.castShadow = true;
      group.add(pillar);
      this.addBoxCollider(physics, cx + sideX, 2.2, gateZ, 0.33, 2.2, 0.33);
    }

    const archBeam = new THREE.Mesh(
      new THREE.BoxGeometry(13.2, 0.65, 0.75),
      darkConcreteMat
    );
    archBeam.position.set(cx, 4.4, gateZ);
    group.add(archBeam);

    // Papan Skor / Leaderboard di sebelah kiri pintu masuk
    const boardPostL = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 3.0, 8),
      copingMat
    );
    boardPostL.position.set(cx - 10.6, 1.5, gateZ - 0.6);
    group.add(boardPostL);

    const boardPostR = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 3.0, 8),
      copingMat
    );
    boardPostR.position.set(cx - 7.4, 1.5, gateZ - 0.6);
    group.add(boardPostR);

    const boardPanel = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 1.85, 0.16),
      new THREE.MeshBasicMaterial({ map: this.leaderboardTexture })
    );
    boardPanel.position.set(cx - 9.0, 2.25, gateZ - 0.6);
    group.add(boardPanel);

    scene.add(group);
  }

  public updateLeaderboard(highScore: number): void {
    const ctx = this.leaderboardCtx;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 240);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SKATE PARK LEADERBOARD', 256, 54);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '20px sans-serif';
    ctx.fillText('REKOR SKOR TERTINGGI LOKAL', 256, 98);

    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 58px monospace';
    ctx.fillText(`${highScore.toLocaleString('id-ID')} PTS`, 256, 168);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '18px sans-serif';
    ctx.fillText('Lakukan Combo Trik & Mendarat Bersih!', 256, 218);

    this.leaderboardTexture.needsUpdate = true;
  }

  public isInsidePark(pos: { x: number; y: number; z: number }): boolean {
    return (
      pos.y < 15 &&
      Math.abs(pos.x - this.center.x) <= this.halfSize &&
      Math.abs(pos.z - this.center.z) <= this.halfSize
    );
  }

  public getEntranceSpawn(): { x: number; y: number; z: number } {
    return {
      x: this.center.x,
      y: 1.35,
      z: this.center.z + this.halfSize - 3.5,
    };
  }
}
