import { OUTFIT_CATALOG } from '../config/m9Balance';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {
  CAMERA_BALANCE,
  HOUSE_BALANCE,
  PHYSICS_CONFIG,
  PLAYER_BALANCE,
  type CameraViewMode,
} from '../config/balance';
import { CAMERA_CONTROLS, DEFAULT_CONTROLS } from '../config/controls';
import type { InputManager } from '../core/InputManager';
import type { EventBus } from '../core/EventBus';
import type { PhysicsSystem } from '../systems/PhysicsSystem';
import type { AssetLoader } from '../core/AssetLoader';
import type { Bike } from './Bike';

export type PlayerActionState = 'Diam' | 'Jalan' | 'Lari' | 'Lompat' | 'Bersepeda' | 'Jatuh';

interface LimbRig {
  hipOrShoulder: THREE.Group;
  upperMesh: THREE.Mesh;
  elbowOrKnee: THREE.Group;
  lowerMesh: THREE.Mesh;
  endTip: THREE.Object3D;
}

export class Player {
  private outfitIndex = 0;
  private punchAnimTimer = 0;
  private punchAnimDuration = 0.28;
  private punchAnimStep = 1;
  private hitFlinchTimer = 0;
  private hitFlinchDuration = 0.28;
  public readonly rootMesh: THREE.Group;
  private proceduralBody: THREE.Group;
  private upperTorso: THREE.Group;
  private leftLeg: LimbRig;
  private rightLeg: LimbRig;
  private leftArm: LimbRig;
  private rightArm: LimbRig;
  private usingExternalGlb = false;

  private rigidBody: RAPIER.RigidBody;
  private collider: RAPIER.Collider;
  private controller: RAPIER.KinematicCharacterController;
  private physics: PhysicsSystem;

  private velocity = new THREE.Vector3(0, 0, 0);
  private isGrounded = false;
  private wasGrounded = false;
  private walkCycleTime = 0;
  private actionState: PlayerActionState = 'Diam';
  private mountedBike: Bike | null = null;
  private knockedDown = false;
  private knockedHeading = 0;
  private knockedSide = 1;

  private cameraMode: CameraViewMode = 'thirdPerson';
  private currentCamDistance = CAMERA_BALANCE.followDistance;
  private yaw = CAMERA_BALANCE.initialYawRad;
  private pitch = CAMERA_BALANCE.initialPitchRad;
  private cameraTarget = new THREE.Vector3();

  private tmpSeatPos = new THREE.Vector3();
  private tmpSeatQuat = new THREE.Quaternion();
  private tmpTargetWorld = new THREE.Vector3();
  private tmpTargetLocal = new THREE.Vector3();
  private tmpDir = new THREE.Vector3();

  private eventBus: EventBus;

  constructor(
    scene: THREE.Scene,
    physics: PhysicsSystem,
    eventBus: EventBus,
    assetLoader?: AssetLoader
  ) {
    this.physics = physics;
    this.eventBus = eventBus;

    const parts = this.createArticulatedCharacterRig();
    this.rootMesh = parts.root;
    this.proceduralBody = parts.proceduralBody;
    this.upperTorso = parts.upperTorso;
    this.leftLeg = parts.leftLeg;
    this.rightLeg = parts.rightLeg;
    this.leftArm = parts.leftArm;
    this.rightArm = parts.rightArm;
    scene.add(this.rootMesh);

    if (assetLoader) {
      void this.loadOptionalGlbModel(assetLoader);
    }

    const spawn = PLAYER_BALANCE.spawnPosition;
    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
      spawn.x,
      spawn.y,
      spawn.z
    );
    this.rigidBody = physics.world.createRigidBody(bodyDesc);

    const colliderDesc = RAPIER.ColliderDesc.capsule(
      PLAYER_BALANCE.capsuleHalfHeight,
      PLAYER_BALANCE.capsuleRadius
    );
    this.collider = physics.world.createCollider(colliderDesc, this.rigidBody);

    this.controller = physics.world.createCharacterController(
      PLAYER_BALANCE.characterOffset
    );
    this.controller.enableAutostep(
      PLAYER_BALANCE.autoStepMaxHeight,
      PLAYER_BALANCE.autoStepMinWidth,
      true
    );
    this.controller.enableSnapToGround(PLAYER_BALANCE.snapToGroundDistance);
    this.controller.setMaxSlopeClimbAngle(
      (PLAYER_BALANCE.maxSlopeClimbAngleDeg * Math.PI) / 180
    );
    this.controller.setMinSlopeSlideAngle(
      (PLAYER_BALANCE.minSlopeSlideAngleDeg * Math.PI) / 180
    );

    this.cameraTarget.set(
      spawn.x,
      spawn.y + CAMERA_BALANCE.targetHeightOffset,
      spawn.z
    );
  }

  private async loadOptionalGlbModel(assetLoader: AssetLoader): Promise<void> {
    const glbModel = await assetLoader.tryLoadModel('/assets/models/player.glb');
    if (glbModel) {
      glbModel.position.y = -0.86;
      this.proceduralBody.visible = false;
      this.rootMesh.add(glbModel);
      this.usingExternalGlb = true;
    }
  }

  private buildTwoSegmentLimb(
    upperLen: number,
    lowerLen: number,
    upperRadius: number,
    lowerRadius: number,
    upperMat: THREE.Material,
    lowerMat: THREE.Material,
    footMat?: THREE.Material
  ): LimbRig {
    const hipOrShoulder = new THREE.Group();

    const upperGeo = new THREE.CapsuleGeometry(upperRadius, upperLen, 4, 8);
    upperGeo.translate(0, -upperLen / 2, 0);
    const upperMesh = new THREE.Mesh(upperGeo, upperMat);
    upperMesh.castShadow = true;
    hipOrShoulder.add(upperMesh);

    const elbowOrKnee = new THREE.Group();
    elbowOrKnee.position.set(0, -upperLen, 0);
    hipOrShoulder.add(elbowOrKnee);

    const lowerGeo = new THREE.CapsuleGeometry(lowerRadius, lowerLen, 4, 8);
    lowerGeo.translate(0, -lowerLen / 2, 0);
    const lowerMesh = new THREE.Mesh(lowerGeo, lowerMat);
    lowerMesh.castShadow = true;
    elbowOrKnee.add(lowerMesh);

    const endTip = new THREE.Object3D();
    endTip.position.set(0, -lowerLen - lowerRadius * 0.6, 0);
    elbowOrKnee.add(endTip);

    if (footMat) {
      const shoe = new THREE.Mesh(
        new THREE.BoxGeometry(lowerRadius * 2.1, 0.08, 0.2),
        footMat
      );
      shoe.position.set(0, -lowerLen - 0.03, 0.045);
      shoe.castShadow = true;
      elbowOrKnee.add(shoe);
    }

    return { hipOrShoulder, upperMesh, elbowOrKnee, lowerMesh, endTip };
  }

  private createArticulatedCharacterRig() {
    const root = new THREE.Group();
    const proceduralBody = new THREE.Group();
    root.add(proceduralBody);

    const shirtMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x334155 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xfdba74 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e293b });
    const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
    const pupilMat = new THREE.MeshStandardMaterial({ color: 0x0f172a });
    const mouthMat = new THREE.MeshStandardMaterial({ color: 0x991b1b });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x111827 });

    const pelvis = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.17, 0.14, 10),
      pantsMat
    );
    pelvis.position.y = -0.22;
    pelvis.castShadow = true;
    proceduralBody.add(pelvis);

    const upperTorso = new THREE.Group();
    upperTorso.position.set(0, -0.18, 0);
    proceduralBody.add(upperTorso);

    const torso = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.22, 0.3, 4, 10),
      shirtMat
    );
    torso.position.y = 0.22;
    torso.castShadow = true;
    upperTorso.add(torso);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 14, 12),
      skinMat
    );
    head.position.y = 0.62;
    head.castShadow = true;
    upperTorso.add(head);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.228, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
      hairMat
    );
    hair.position.set(0, 0.64, -0.01);
    hair.castShadow = true;
    upperTorso.add(hair);

    for (const side of [-1, 1]) {
      const eyeWhite = new THREE.Mesh(
        new THREE.SphereGeometry(0.038, 8, 8),
        eyeWhiteMat
      );
      eyeWhite.position.set(side * 0.075, 0.64, 0.195);
      upperTorso.add(eyeWhite);

      const pupil = new THREE.Mesh(
        new THREE.SphereGeometry(0.02, 8, 8),
        pupilMat
      );
      pupil.position.set(side * 0.075, 0.64, 0.225);
      upperTorso.add(pupil);
    }

    const mouth = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.022, 0.02),
      mouthMat
    );
    mouth.position.set(0, 0.55, 0.205);
    upperTorso.add(mouth);

    const leftArm = this.buildTwoSegmentLimb(
      0.24,
      0.24,
      0.068,
      0.058,
      shirtMat,
      skinMat
    );
    leftArm.hipOrShoulder.position.set(-0.27, 0.36, 0);
    upperTorso.add(leftArm.hipOrShoulder);

    const rightArm = this.buildTwoSegmentLimb(
      0.24,
      0.24,
      0.068,
      0.058,
      shirtMat,
      skinMat
    );
    rightArm.hipOrShoulder.position.set(0.27, 0.36, 0);
    upperTorso.add(rightArm.hipOrShoulder);

    const leftLeg = this.buildTwoSegmentLimb(
      0.3,
      0.3,
      0.082,
      0.068,
      pantsMat,
      pantsMat,
      shoeMat
    );
    leftLeg.hipOrShoulder.position.set(-0.12, -0.24, 0);
    proceduralBody.add(leftLeg.hipOrShoulder);

    const rightLeg = this.buildTwoSegmentLimb(
      0.3,
      0.3,
      0.082,
      0.068,
      pantsMat,
      pantsMat,
      shoeMat
    );
    rightLeg.hipOrShoulder.position.set(0.12, -0.24, 0);
    proceduralBody.add(rightLeg.hipOrShoulder);

    return {
      root,
      proceduralBody,
      upperTorso,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
    };
  }

  private solveLimbTwoBoneIK(
    limb: LimbRig,
    worldTarget: THREE.Vector3,
    upperLen: number,
    lowerLen: number
  ): void {
    const parent = limb.hipOrShoulder.parent;
    if (!parent) return;

    parent.updateMatrixWorld(true);
    this.tmpTargetLocal.copy(worldTarget);
    parent.worldToLocal(this.tmpTargetLocal);

    this.tmpDir.subVectors(this.tmpTargetLocal, limb.hipOrShoulder.position);
    const maxReach = upperLen + lowerLen - 0.01;
    const minReach = Math.abs(upperLen - lowerLen) + 0.02;
    const dist = THREE.MathUtils.clamp(this.tmpDir.length(), minReach, maxReach);

    const pitchToTarget = Math.atan2(-this.tmpDir.z, -this.tmpDir.y);
    const sideRoll = Math.atan2(
      this.tmpDir.x,
      Math.hypot(this.tmpDir.y, this.tmpDir.z)
    );

    const cosAngleA = THREE.MathUtils.clamp(
      (upperLen * upperLen + dist * dist - lowerLen * lowerLen) /
        (2 * upperLen * dist),
      -1,
      1
    );
    const angleA = Math.acos(cosAngleA);

    const cosAngleB = THREE.MathUtils.clamp(
      (upperLen * upperLen + lowerLen * lowerLen - dist * dist) /
        (2 * upperLen * lowerLen),
      -1,
      1
    );
    const jointBend = Math.PI - Math.acos(cosAngleB);

    limb.hipOrShoulder.rotation.set(pitchToTarget - angleA, 0, sideRoll);
    limb.elbowOrKnee.rotation.set(jointBend, 0, 0);
  }

  private syncMeshVisibilityForCameraMode(): void {
    if (this.cameraMode === 'thirdPerson' || this.knockedDown) {
      this.rootMesh.visible = true;
      this.upperTorso.visible = true;
      return;
    }

    if (this.mountedBike) {
      // Di sepeda POV orang pertama: sembunyikan kepala/dada agar tidak menghalangi kamera,
      // tapi biarkan lengan & kaki terlihat mengayuh dan memegang setang
      this.rootMesh.visible = true;
      this.upperTorso.visible = false;
    } else {
      // Jalan kaki POV orang pertama: sembunyikan mesh diri sendiri agar tidak tembus kepala
      this.rootMesh.visible = false;
      this.upperTorso.visible = true;
    }
  }

  public setCameraMode(mode: CameraViewMode): void {
    this.cameraMode = mode;
    if (mode === 'firstPerson') {
      this.pitch = THREE.MathUtils.clamp(
        this.pitch,
        CAMERA_BALANCE.firstPersonMinPitchRad,
        CAMERA_BALANCE.firstPersonMaxPitchRad
      );
    } else {
      this.pitch = THREE.MathUtils.clamp(
        this.pitch,
        CAMERA_BALANCE.minPitchRad,
        CAMERA_BALANCE.maxPitchRad
      );
    }
    this.syncMeshVisibilityForCameraMode();
  }

  public mountBike(bike: Bike): void {
    if (this.knockedDown || bike.isFallen()) return;
    this.mountedBike = bike;
    this.velocity.set(0, 0, 0);
    this.rigidBody.setEnabled(false);
    this.actionState = 'Bersepeda';
    this.syncMeshVisibilityForCameraMode();
    bike.mount(this.yaw);
  }

  public dismountBike(): void {
    if (!this.mountedBike) return;
    const exitPos = this.mountedBike.dismount();
    this.mountedBike = null;

    this.rootMesh.quaternion.identity();
    this.proceduralBody.position.set(0, 0, 0);
    this.proceduralBody.rotation.set(0, 0, 0);
    this.upperTorso.rotation.set(0, 0, 0);
    this.resetLimbRotations();

    this.rigidBody.setEnabled(true);
    this.rigidBody.setTranslation(exitPos, true);
    this.actionState = 'Diam';
    this.syncMeshVisibilityForCameraMode();
  }

  public fallOffBike(bike: Bike): void {
    this.mountedBike = null;
    this.knockedDown = true;
    this.knockedHeading = bike.getHeading();
    this.knockedSide = bike.getFallSide();
    this.actionState = 'Jatuh';

    const bikePos = bike.getPosition();
    const sideOffset = new THREE.Vector3(
      this.knockedSide * 1.25,
      0.35,
      0.85
    ).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.knockedHeading);

    this.rootMesh.quaternion.identity();
    this.proceduralBody.position.set(0, 0, 0);
    this.proceduralBody.rotation.set(0, 0, 0);
    this.upperTorso.rotation.set(0, 0, 0);
    this.resetLimbRotations();

    this.velocity.set(0, -1.2, 0);
    this.rigidBody.setEnabled(true);
    this.rigidBody.setTranslation(
      {
        x: bikePos.x + sideOffset.x,
        y: bikePos.y + sideOffset.y,
        z: bikePos.z + sideOffset.z,
      },
      true
    );
    this.syncMeshVisibilityForCameraMode();
  }

  public standUp(): void {
    if (!this.knockedDown) return;
    this.knockedDown = false;
    this.actionState = 'Diam';
    this.rootMesh.rotation.set(0, this.knockedHeading, 0);
    this.proceduralBody.position.set(0, 0, 0);
    this.proceduralBody.rotation.set(0, 0, 0);
    this.upperTorso.rotation.set(0, 0, 0);
    this.resetLimbRotations();
    this.syncMeshVisibilityForCameraMode();

    const pos = this.rigidBody.translation();
    this.eventBus.emit('player:stoodUp', { x: pos.x, y: pos.y, z: pos.z });
  }

  public teleportTo(
    pos: { x: number; y: number; z: number },
    headingRad?: number
  ): void {
    if (this.mountedBike) {
      this.dismountBike();
    }
    this.knockedDown = false;
    this.velocity.set(0, PLAYER_BALANCE.groundedBiasVelocity, 0);
    this.rigidBody.setEnabled(true);
    this.rigidBody.setTranslation({ x: pos.x, y: pos.y, z: pos.z }, true);

    if (typeof headingRad === 'number') {
      this.rootMesh.rotation.set(0, headingRad, 0);
      this.yaw = headingRad + Math.PI;
    }

    this.rootMesh.position.set(pos.x, pos.y, pos.z);
    this.cameraTarget.set(
      pos.x,
      pos.y + CAMERA_BALANCE.targetHeightOffset,
      pos.z
    );
    this.currentCamDistance = 1.5;
    this.actionState = 'Diam';
    this.syncMeshVisibilityForCameraMode();
  }

  private resetLimbRotations(): void {
    for (const limb of [this.leftArm, this.rightArm, this.leftLeg, this.rightLeg]) {
      limb.hipOrShoulder.rotation.set(0, 0, 0);
      limb.elbowOrKnee.rotation.set(0, 0, 0);
    }
  }

  public isRidingBike(): boolean {
    return this.mountedBike !== null;
  }

  public isKnockedDown(): boolean {
    return this.knockedDown;
  }

  public resetToSpawn(): void {
    this.teleportTo(PLAYER_BALANCE.spawnPosition, 0);
  }

  public update(
    dt: number,
    input: InputManager,
    camera: THREE.PerspectiveCamera
  ): void {
    if (this.punchAnimTimer > 0) {
      this.punchAnimTimer = Math.max(0, this.punchAnimTimer - dt);
    }
    if (this.hitFlinchTimer > 0) {
      this.hitFlinchTimer = Math.max(0, this.hitFlinchTimer - dt);
    }
    if (input.isKeyJustPressed(DEFAULT_CONTROLS.resetPosition)) {
      this.resetToSpawn();
    }

    if (this.mountedBike) {
      this.syncRidingPose(dt);
      return;
    }

    const targetDefaultFov = this.cameraMode === 'firstPerson' ? 72 : 65;
    if (Math.abs(camera.fov - targetDefaultFov) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(
        camera.fov,
        targetDefaultFov,
        1 - Math.exp(-8 * dt)
      );
      camera.updateProjectionMatrix();
    }

    this.updateCameraAngles(input);

    if (this.knockedDown) {
      this.updateKnockedDownState(dt);
      this.updateCameraPosition(dt, camera);
      return;
    }

    this.updateMovement(dt, input);
    this.syncVisualAndAnimate(dt);
    this.updateCameraPosition(dt, camera);
  
    this.applyCombatPose();
  }

  private updateKnockedDownState(dt: number): void {
    this.actionState = 'Jatuh';

    if (this.isGrounded) {
      this.velocity.y = PLAYER_BALANCE.groundedBiasVelocity;
    } else {
      this.velocity.y += PHYSICS_CONFIG.gravity * dt;
    }

    this.controller.computeColliderMovement(this.collider, {
      x: 0,
      y: this.velocity.y * dt,
      z: 0,
    });
    const corrected = this.controller.computedMovement();
    this.isGrounded = this.controller.computedGrounded();

    const pos = this.rigidBody.translation();
    this.rigidBody.setNextKinematicTranslation({
      x: pos.x + corrected.x,
      y: pos.y + corrected.y,
      z: pos.z + corrected.z,
    });

    this.rootMesh.position.set(
      pos.x + corrected.x,
      pos.y + corrected.y - 0.58,
      pos.z + corrected.z
    );
    this.rootMesh.rotation.set(
      Math.PI / 2,
      this.knockedHeading,
      this.knockedSide * 0.35
    );

    if (!this.usingExternalGlb) {
      this.leftArm.hipOrShoulder.rotation.set(-0.4, 0, -0.5);
      this.rightArm.hipOrShoulder.rotation.set(0.3, 0, 0.6);
      this.leftLeg.hipOrShoulder.rotation.set(-0.2, 0, -0.15);
      this.leftLeg.elbowOrKnee.rotation.set(0.35, 0, 0);
      this.rightLeg.hipOrShoulder.rotation.set(0.15, 0, 0.2);
    }
  }

  private syncRidingPose(dt: number): void {
    if (!this.mountedBike) return;

    this.mountedBike.updateWorldMatrices();
    this.mountedBike.seatAnchor.getWorldPosition(this.tmpSeatPos);
    this.mountedBike.seatAnchor.getWorldQuaternion(this.tmpSeatQuat);

    this.rootMesh.position.copy(this.tmpSeatPos);
    this.rootMesh.quaternion.copy(this.tmpSeatQuat);
    this.proceduralBody.position.set(0, 0.22, 0);

    this.actionState = 'Bersepeda';
    if (this.usingExternalGlb) return;

    const forwardLean = this.mountedBike.getIsBoosting() ? 0.52 : 0.34;
    this.upperTorso.rotation.x = THREE.MathUtils.lerp(
      this.upperTorso.rotation.x,
      forwardLean,
      1 - Math.exp(-12 * dt)
    );

    this.rootMesh.updateMatrixWorld(true);

    this.mountedBike.leftGripAnchor.getWorldPosition(this.tmpTargetWorld);
    this.solveLimbTwoBoneIK(this.leftArm, this.tmpTargetWorld, 0.24, 0.24);

    this.mountedBike.rightGripAnchor.getWorldPosition(this.tmpTargetWorld);
    this.solveLimbTwoBoneIK(this.rightArm, this.tmpTargetWorld, 0.24, 0.24);

    this.mountedBike.leftPedalAnchor.getWorldPosition(this.tmpTargetWorld);
    this.solveLimbTwoBoneIK(this.leftLeg, this.tmpTargetWorld, 0.3, 0.3);

    this.mountedBike.rightPedalAnchor.getWorldPosition(this.tmpTargetWorld);
    this.solveLimbTwoBoneIK(this.rightLeg, this.tmpTargetWorld, 0.3, 0.3);
  }

  private updateCameraAngles(input: InputManager): void {
    const mouse = input.consumeMouseDelta();
    const ySign = CAMERA_CONTROLS.invertY ? -1 : 1;

    const minPitch =
      this.cameraMode === 'firstPerson'
        ? CAMERA_BALANCE.firstPersonMinPitchRad
        : CAMERA_BALANCE.minPitchRad;
    const maxPitch =
      this.cameraMode === 'firstPerson'
        ? CAMERA_BALANCE.firstPersonMaxPitchRad
        : CAMERA_BALANCE.maxPitchRad;

    this.yaw -= mouse.x * CAMERA_CONTROLS.mouseSensitivity;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch + mouse.y * CAMERA_CONTROLS.mouseSensitivity * ySign,
      minPitch,
      maxPitch
    );
  }

  private updateMovement(dt: number, input: InputManager): void {
    let moveForwardInput = 0;
    let moveRightInput = 0;

    if (input.isKeyDown(DEFAULT_CONTROLS.moveForward)) moveForwardInput += 1;
    if (input.isKeyDown(DEFAULT_CONTROLS.moveBackward)) moveForwardInput -= 1;
    if (input.isKeyDown(DEFAULT_CONTROLS.moveRight)) moveRightInput += 1;
    if (input.isKeyDown(DEFAULT_CONTROLS.moveLeft)) moveRightInput -= 1;

    const forward = new THREE.Vector3(
      -Math.sin(this.yaw),
      0,
      -Math.cos(this.yaw)
    );
    const right = new THREE.Vector3(
      Math.cos(this.yaw),
      0,
      -Math.sin(this.yaw)
    );

    const wishDir = new THREE.Vector3()
      .addScaledVector(forward, moveForwardInput)
      .addScaledVector(right, moveRightInput);

    const hasMoveInput = wishDir.lengthSq() > 0;
    if (hasMoveInput) {
      wishDir.normalize();
    }

    const isSprinting =
      hasMoveInput && input.isKeyDown(DEFAULT_CONTROLS.sprint);
    const targetSpeed = isSprinting
      ? PLAYER_BALANCE.sprintSpeed
      : PLAYER_BALANCE.walkSpeed;

    const targetVx = wishDir.x * targetSpeed;
    const targetVz = wishDir.z * targetSpeed;

    const accel = hasMoveInput
      ? PLAYER_BALANCE.groundAcceleration *
        (this.isGrounded ? 1 : PLAYER_BALANCE.airControlFactor)
      : PLAYER_BALANCE.groundDeceleration *
        (this.isGrounded ? 1 : PLAYER_BALANCE.airControlFactor);

    this.velocity.x = THREE.MathUtils.lerp(
      this.velocity.x,
      targetVx,
      1 - Math.exp(-accel * dt)
    );
    this.velocity.z = THREE.MathUtils.lerp(
      this.velocity.z,
      targetVz,
      1 - Math.exp(-accel * dt)
    );

    if (this.isGrounded) {
      if (input.isKeyJustPressed(DEFAULT_CONTROLS.jump)) {
        this.velocity.y = PLAYER_BALANCE.jumpForce;
        this.isGrounded = false;
        const pos = this.rigidBody.translation();
        this.eventBus.emit('player:jumped', { x: pos.x, y: pos.y, z: pos.z });
      } else {
        this.velocity.y = PLAYER_BALANCE.groundedBiasVelocity;
      }
    } else {
      this.velocity.y += PHYSICS_CONFIG.gravity * dt;
    }

    const desiredTranslation = {
      x: this.velocity.x * dt,
      y: this.velocity.y * dt,
      z: this.velocity.z * dt,
    };

    this.controller.computeColliderMovement(this.collider, desiredTranslation);
    const corrected = this.controller.computedMovement();
    this.wasGrounded = this.isGrounded;
    this.isGrounded = this.controller.computedGrounded();

    const pos = this.rigidBody.translation();
    if (!this.wasGrounded && this.isGrounded) {
      this.eventBus.emit('player:landed', { x: pos.x, y: pos.y, z: pos.z });
    }

    this.rigidBody.setNextKinematicTranslation({
      x: pos.x + corrected.x,
      y: pos.y + corrected.y,
      z: pos.z + corrected.z,
    });

    const horizontalSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (!this.isGrounded) {
      this.actionState = 'Lompat';
    } else if (horizontalSpeed > PLAYER_BALANCE.walkSpeed + 1.0) {
      this.actionState = 'Lari';
    } else if (horizontalSpeed > 0.35) {
      this.actionState = 'Jalan';
    } else {
      this.actionState = 'Diam';
    }
  }

  private syncVisualAndAnimate(dt: number): void {
    const pos = this.rigidBody.translation();
    this.rootMesh.position.set(pos.x, pos.y, pos.z);
    this.rootMesh.rotation.set(0, this.rootMesh.rotation.y, 0);
    this.proceduralBody.position.set(0, 0, 0);
    this.upperTorso.rotation.x = THREE.MathUtils.lerp(
      this.upperTorso.rotation.x,
      0,
      1 - Math.exp(-12 * dt)
    );

    if (this.cameraMode === 'firstPerson') {
      this.rootMesh.rotation.y = this.yaw + Math.PI;
    } else {
      const horizontalSpeed = Math.hypot(this.velocity.x, this.velocity.z);
      if (horizontalSpeed > 0.25) {
        const targetAngle = Math.atan2(this.velocity.x, this.velocity.z);
        const currentAngle = this.rootMesh.rotation.y;
        const diff = Math.atan2(
          Math.sin(targetAngle - currentAngle),
          Math.cos(targetAngle - currentAngle)
        );
        this.rootMesh.rotation.y += diff * Math.min(1, 14 * dt);
      }
    }

    if (this.usingExternalGlb || !this.rootMesh.visible) return;

    const horizontalSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (!this.isGrounded) {
      this.leftLeg.hipOrShoulder.rotation.set(-0.45, 0, 0);
      this.leftLeg.elbowOrKnee.rotation.set(0.65, 0, 0);
      this.rightLeg.hipOrShoulder.rotation.set(0.35, 0, 0);
      this.rightLeg.elbowOrKnee.rotation.set(0.3, 0, 0);
      this.leftArm.hipOrShoulder.rotation.set(0.5, 0, 0.15);
      this.rightArm.hipOrShoulder.rotation.set(0.5, 0, -0.15);
    } else if (horizontalSpeed > 0.35) {
      const swingSpeed = horizontalSpeed * 2.1;
      this.walkCycleTime += dt * swingSpeed;
      const swingAmplitude = Math.min(0.85, horizontalSpeed * 0.11);
      const swing = Math.sin(this.walkCycleTime) * swingAmplitude;

      this.leftLeg.hipOrShoulder.rotation.set(swing, 0, 0);
      this.leftLeg.elbowOrKnee.rotation.set(Math.max(0, -swing * 0.9), 0, 0);
      this.rightLeg.hipOrShoulder.rotation.set(-swing, 0, 0);
      this.rightLeg.elbowOrKnee.rotation.set(Math.max(0, swing * 0.9), 0, 0);

      this.leftArm.hipOrShoulder.rotation.set(-swing * 0.85, 0, 0);
      this.leftArm.elbowOrKnee.rotation.set(-Math.max(0, swing * 0.5), 0, 0);
      this.rightArm.hipOrShoulder.rotation.set(swing * 0.85, 0, 0);
      this.rightArm.elbowOrKnee.rotation.set(-Math.max(0, -swing * 0.5), 0, 0);
    } else {
      this.walkCycleTime = 0;
      for (const limb of [this.leftLeg, this.rightLeg, this.leftArm, this.rightArm]) {
        limb.hipOrShoulder.rotation.x = THREE.MathUtils.lerp(
          limb.hipOrShoulder.rotation.x,
          0,
          12 * dt
        );
        limb.hipOrShoulder.rotation.z = THREE.MathUtils.lerp(
          limb.hipOrShoulder.rotation.z,
          0,
          12 * dt
        );
        limb.elbowOrKnee.rotation.x = THREE.MathUtils.lerp(
          limb.elbowOrKnee.rotation.x,
          0,
          12 * dt
        );
      }
    }
  }

  private resolveSafeCameraDistance(
    origin: THREE.Vector3,
    desiredDir: THREE.Vector3,
    maxDist: number
  ): number {
    let allowedDist = maxDist;
    const margin = CAMERA_BALANCE.collisionMargin;

    const rightVec = new THREE.Vector3()
      .crossVectors(desiredDir, new THREE.Vector3(0, 1, 0))
      .normalize();
    const upVec = new THREE.Vector3()
      .crossVectors(rightVec, desiredDir)
      .normalize();

    const offsets = [
      new THREE.Vector3(0, 0, 0),
      rightVec.clone().multiplyScalar(0.18),
      rightVec.clone().multiplyScalar(-0.18),
      upVec.clone().multiplyScalar(0.14),
      upVec.clone().multiplyScalar(-0.14),
    ];

    for (const offset of offsets) {
      const rayOrigin = origin.clone().add(offset);
      const ray = new RAPIER.Ray(
        { x: rayOrigin.x, y: rayOrigin.y, z: rayOrigin.z },
        { x: desiredDir.x, y: desiredDir.y, z: desiredDir.z }
      );
      const hit = this.physics.world.castRay(
        ray,
        maxDist + margin,
        true,
        undefined,
        undefined,
        this.collider
      );
      if (hit) {
        const toi =
          (hit as unknown as { timeOfImpact?: number; toi?: number })
            .timeOfImpact ?? (hit as unknown as { toi?: number }).toi;
        if (typeof toi === 'number') {
          allowedDist = Math.min(allowedDist, Math.max(0.28, toi - margin));
        }
      }
    }

    return allowedDist;
  }

  private updateCameraPosition(
    dt: number,
    camera: THREE.PerspectiveCamera
  ): void {
    const pos = this.rigidBody.translation();

    // === MODE ORANG PERTAMA (FIRST-PERSON) ===
    if (this.cameraMode === 'firstPerson' && !this.knockedDown) {
      const eyeY = pos.y + CAMERA_BALANCE.firstPersonEyeOffset;
      camera.position.set(pos.x, eyeY, pos.z);

      const lookX =
        pos.x - Math.sin(this.yaw) * Math.cos(this.pitch);
      const lookY = eyeY - Math.sin(this.pitch);
      const lookZ =
        pos.z - Math.cos(this.yaw) * Math.cos(this.pitch);

      camera.lookAt(lookX, lookY, lookZ);
      return;
    }

    // === MODE ORANG KETIGA (THIRD-PERSON + ANTI-TEMBUS OBJEK/DINDING) ===
    const desiredTarget = new THREE.Vector3(
      pos.x,
      pos.y + CAMERA_BALANCE.targetHeightOffset,
      pos.z
    );

    this.cameraTarget.lerp(
      desiredTarget,
      1 - Math.exp(-CAMERA_BALANCE.followSmoothness * dt)
    );

    const maxDist = CAMERA_BALANCE.followDistance;
    const rawOffset = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch)
    ).normalize();

    const safeDist = this.resolveSafeCameraDistance(
      this.cameraTarget,
      rawOffset,
      maxDist
    );

    const lerpRate = safeDist < this.currentCamDistance ? 28.0 : 10.0;
    this.currentCamDistance = THREE.MathUtils.lerp(
      this.currentCamDistance,
      safeDist,
      1 - Math.exp(-lerpRate * dt)
    );

    const isInsideHouse = pos.y > 20;
    const minY = isInsideHouse
      ? HOUSE_BALANCE.interiorOrigin.y + 0.35
      : CAMERA_BALANCE.minGroundClearance;
    const maxY = isInsideHouse
      ? HOUSE_BALANCE.interiorOrigin.y + 2.85
      : Number.POSITIVE_INFINITY;

    const camX = this.cameraTarget.x + rawOffset.x * this.currentCamDistance;
    const camY = THREE.MathUtils.clamp(
      this.cameraTarget.y + rawOffset.y * this.currentCamDistance,
      minY,
      maxY
    );
    const camZ = this.cameraTarget.z + rawOffset.z * this.currentCamDistance;

    camera.position.set(camX, camY, camZ);
    camera.lookAt(this.cameraTarget);
  }

  public getActionState(): PlayerActionState {
    return this.actionState;
  }

  public getHeading(): number {
    return this.rootMesh.rotation.y;
  }

  public getPosition(): { x: number; y: number; z: number } {
    if (this.mountedBike) {
      return this.mountedBike.getPosition();
    }
    return this.rigidBody.translation();
  }

  public triggerPunchAnimation(comboStep: number): void {
    this.punchAnimStep = comboStep;
    this.punchAnimDuration = comboStep === 3 ? 0.36 : 0.26;
    this.punchAnimTimer = this.punchAnimDuration;
  }

  public triggerHitReaction(): void {
    this.hitFlinchDuration = 0.28;
    this.hitFlinchTimer = this.hitFlinchDuration;
  }

  private applyCombatPose(): void {
    if (this.isRidingBike() || this.isKnockedDown()) return;

    this.leftArm.hipOrShoulder.rotation.y = 0;
    this.leftArm.hipOrShoulder.rotation.z = 0;
    this.rightArm.hipOrShoulder.rotation.y = 0;
    this.rightArm.hipOrShoulder.rotation.z = 0;
    this.proceduralBody.rotation.y = 0;
    this.proceduralBody.rotation.z = 0;
    this.leftArm.upperMesh.rotation.x = 0;
    this.rightArm.upperMesh.rotation.x = 0;

    if (this.hitFlinchTimer > 0) {
      const p = 1 - this.hitFlinchTimer / this.hitFlinchDuration;
      const flinch = Math.sin(p * Math.PI);
      this.proceduralBody.rotation.x = -0.34 * flinch;
      this.proceduralBody.rotation.z = 0.12 * flinch;
      this.leftArm.hipOrShoulder.rotation.x = -0.95 * flinch;
      this.leftArm.hipOrShoulder.rotation.z = 0.35 * flinch;
      this.rightArm.hipOrShoulder.rotation.x = -0.85 * flinch;
      this.rightArm.hipOrShoulder.rotation.z = -0.35 * flinch;
      this.leftArm.upperMesh.rotation.x = -0.55 * flinch;
      this.rightArm.upperMesh.rotation.x = -0.55 * flinch;
      return;
    }

    if (this.punchAnimTimer > 0) {
      const p = 1 - this.punchAnimTimer / this.punchAnimDuration;
      const strike = p < 0.38 ? p / 0.38 : Math.max(0, 1 - (p - 0.38) / 0.62);

      if (this.punchAnimStep === 1) {
        // Combo 1: Jab Kanan Lurus + Rotasi Bahu
        this.proceduralBody.rotation.y = -0.42 * strike;
        this.proceduralBody.rotation.x = 0.14 * strike;
        this.rightArm.hipOrShoulder.rotation.x = -1.62 * strike;
        this.rightArm.hipOrShoulder.rotation.y = -0.18 * strike;
        this.leftArm.hipOrShoulder.rotation.x = -0.85 * strike;
        this.leftArm.hipOrShoulder.rotation.z = 0.22 * strike;
        this.rightArm.upperMesh.rotation.x = -0.15 * strike;
        this.leftArm.upperMesh.rotation.x = -1.25 * strike;
      } else if (this.punchAnimStep === 2) {
        // Combo 2: Hook Kiri Menyamping
        this.proceduralBody.rotation.y = 0.48 * strike;
        this.proceduralBody.rotation.x = 0.16 * strike;
        this.leftArm.hipOrShoulder.rotation.x = -1.38 * strike;
        this.leftArm.hipOrShoulder.rotation.y = 0.55 * strike;
        this.leftArm.hipOrShoulder.rotation.z = -0.35 * strike;
        this.rightArm.hipOrShoulder.rotation.x = -0.85 * strike;
        this.rightArm.hipOrShoulder.rotation.z = -0.22 * strike;
        this.leftArm.upperMesh.rotation.x = -0.95 * strike;
        this.rightArm.upperMesh.rotation.x = -1.25 * strike;
      } else {
        // Combo 3: Uppercut Finisher Kanan
        this.proceduralBody.rotation.y = -0.52 * strike;
        this.proceduralBody.rotation.x = -0.12 + 0.32 * strike;
        this.rightArm.hipOrShoulder.rotation.x = -1.95 * strike;
        this.rightArm.hipOrShoulder.rotation.z = -0.18 * strike;
        this.leftArm.hipOrShoulder.rotation.x = -0.95 * strike;
        this.leftArm.hipOrShoulder.rotation.z = 0.28 * strike;
        this.rightArm.upperMesh.rotation.x = -1.15 * strike;
        this.leftArm.upperMesh.rotation.x = -1.25 * strike;
      }
    }
  }


  public getOutfitIndex(): number {
    return this.outfitIndex;
  }

  public applyOutfit(index?: number): { name: string } {
    if (typeof index === 'number') {
      this.outfitIndex = ((index % OUTFIT_CATALOG.length) + OUTFIT_CATALOG.length) % OUTFIT_CATALOG.length;
    } else {
      this.outfitIndex = (this.outfitIndex + 1) % OUTFIT_CATALOG.length;
    }
    const chosen = OUTFIT_CATALOG[this.outfitIndex];

    // Cari objek 3D utama Player dari properti yang tersedia
    const selfRecord = this as unknown as Record<string, unknown>;
    let root: THREE.Object3D | null = this.rootMesh;
    if (!root) {
      for (const val of Object.values(selfRecord)) {
        if (val && typeof val === 'object' && (val as THREE.Object3D).isObject3D) {
          root = val as THREE.Object3D;
          break;
        }
      }
    }

    if (root) {
      root.updateMatrixWorld(true);
      const rootBox = new THREE.Box3().setFromObject(root);
      const minY = rootBox.min.y;
      const totalHeight = Math.max(0.1, rootBox.max.y - minY);
      const partBox = new THREE.Box3();
      const partCenter = new THREE.Vector3();

      root.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          const mat = mesh.material as THREE.MeshStandardMaterial;
          if (!mat || !mat.color) return;

          const hex = mat.color.getHex();
          // Lewati bagian kulit, topi/rambut gelap, mata putih, & sepatu
          if (
            hex === 0xf1c27d ||
            hex === 0xe0ac69 ||
            hex === 0xd2a679 ||
            hex === 0xffffff ||
            hex === 0x111827 ||
            hex === 0x0f172a
          ) {
            return;
          }

          partBox.setFromObject(mesh);
          partBox.getCenter(partCenter);
          // Hitung rasio ketinggian relatif dari telapak kaki (0.0) sampai puncak kepala (1.0)
          const heightRatio = (partCenter.y - minY) / totalHeight;

          if (heightRatio >= 0.44 && heightRatio <= 0.77) {
            mat.color.setHex(chosen.shirtHex);
            mat.needsUpdate = true;
          } else if (heightRatio >= 0.14 && heightRatio < 0.44) {
            mat.color.setHex(chosen.pantsHex);
            mat.needsUpdate = true;
          }
        }
      });
    }
    return { name: chosen.name };
  }

}
