import { ECONOMY_BALANCE, WEATHER_BALANCE } from '../config/m9Balance';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {
  BIKE_BALANCE,
  CAMERA_BALANCE,
  PHYSICS_CONFIG,
  type CameraViewMode,
} from '../config/balance';
import { CAMERA_CONTROLS, DEFAULT_CONTROLS } from '../config/controls';
import type { InputManager } from '../core/InputManager';
import type { EventBus } from '../core/EventBus';
import type { PhysicsSystem } from '../systems/PhysicsSystem';
import type { AssetLoader } from '../core/AssetLoader';

export type BikeStatus =
  | 'Parkir'
  | 'Kayuh'
  | 'Boost'
  | 'Rem/Skid'
  | 'Udara'
  | 'Grind'
  | 'Manual'
  | 'Terjatuh';

export interface BikeTrickVisualOverride {
  active: boolean;
  trickPitch: number;
  trickYaw: number;
  trickRoll: number;
  barspinYaw: number;
  isGrinding: boolean;
  isManual: boolean;
}

export class Bike {
  private frameMaterials: THREE.MeshStandardMaterial[] | null = null;
  private customUpgradeLevel = 0;
  private isWetRoad = false;
  public readonly rootMesh: THREE.Group;
  private tiltGroup: THREE.Group;
  private suspensionGroup: THREE.Group;
  private proceduralBike: THREE.Group;
  private frontWheel: THREE.Group;
  private rearWheel: THREE.Group;
  private handlebarGroup: THREE.Group;
  private crankGroup: THREE.Group;
  private leftPedal: THREE.Mesh;
  private rightPedal: THREE.Mesh;

  public readonly seatAnchor: THREE.Object3D;
  public readonly leftGripAnchor: THREE.Object3D;
  public readonly rightGripAnchor: THREE.Object3D;
  public readonly leftPedalAnchor: THREE.Object3D;
  public readonly rightPedalAnchor: THREE.Object3D;

  private rigidBody: RAPIER.RigidBody;
  private collider: RAPIER.Collider;
  private controller: RAPIER.KinematicCharacterController;
  private physics: PhysicsSystem;
  private eventBus: EventBus;

  private heading = 0;
  private forwardSpeed = 0;
  private verticalVelocity = 0;
  private visualY = BIKE_BALANCE.spawnPosition.y;
  private currentLean = 0;
  private groundPitch = 0;
  private wheelSpinAngle = 0;
  private crankAngle = 0;
  private wobbleTime = 0;
  private suspensionOffset = 0;
  private suspensionVelocity = 0;

  private isGrounded = false;
  private wasGrounded = false;
  private isOccupied = false;
  private isPedaling = false;
  private fallen = false;
  private fallSide = 1;
  private fallReason = '';
  private isBoosting = false;
  private hopCharge = 0;
  private status: BikeStatus = 'Parkir';

  private trickVisual: BikeTrickVisualOverride = {
    active: false,
    trickPitch: 0,
    trickYaw: 0,
    trickRoll: 0,
    barspinYaw: 0,
    isGrinding: false,
    isManual: false,
  };

  private cameraMode: CameraViewMode = 'thirdPerson';
  private currentCamDistance = BIKE_BALANCE.cameraDistance;
  private fpLookYawOffset = 0;
  private yaw = CAMERA_BALANCE.initialYawRad;
  private pitch = CAMERA_BALANCE.initialPitchRad;
  private cameraTarget = new THREE.Vector3();

  private skidPool: THREE.Mesh[] = [];
  private skidIndex = 0;
  private skidSpawnTimer = 0;

  constructor(
    scene: THREE.Scene,
    physics: PhysicsSystem,
    eventBus: EventBus,
    assetLoader?: AssetLoader
  ) {
    this.physics = physics;
    this.eventBus = eventBus;

    const rig = this.createProceduralBikeRig();
    this.rootMesh = rig.root;
    this.tiltGroup = rig.tiltGroup;
    this.suspensionGroup = rig.suspensionGroup;
    this.proceduralBike = rig.proceduralBike;
    this.frontWheel = rig.frontWheel;
    this.rearWheel = rig.rearWheel;
    this.handlebarGroup = rig.handlebarGroup;
    this.crankGroup = rig.crankGroup;
    this.leftPedal = rig.leftPedal;
    this.rightPedal = rig.rightPedal;
    this.seatAnchor = rig.seatAnchor;
    this.leftGripAnchor = rig.leftGripAnchor;
    this.rightGripAnchor = rig.rightGripAnchor;
    this.leftPedalAnchor = rig.leftPedalAnchor;
    this.rightPedalAnchor = rig.rightPedalAnchor;
    scene.add(this.rootMesh);

    this.initSkidPool(scene);

    if (assetLoader) {
      void this.loadOptionalGlbModel(assetLoader);
    }

    const spawn = BIKE_BALANCE.spawnPosition;
    this.visualY = spawn.y;

    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
      spawn.x,
      spawn.y,
      spawn.z
    );
    this.rigidBody = physics.world.createRigidBody(bodyDesc);

    const colliderDesc = RAPIER.ColliderDesc.capsule(
      BIKE_BALANCE.colliderHalfHeight,
      BIKE_BALANCE.colliderRadius
    );
    this.collider = physics.world.createCollider(colliderDesc, this.rigidBody);

    this.controller = physics.world.createCharacterController(
      BIKE_BALANCE.characterOffset
    );
    this.controller.enableAutostep(
      BIKE_BALANCE.autoStepMaxHeight,
      BIKE_BALANCE.autoStepMinWidth,
      true
    );
    this.controller.enableSnapToGround(BIKE_BALANCE.snapToGroundDistance);
    this.controller.setMaxSlopeClimbAngle(
      (BIKE_BALANCE.maxSlopeClimbAngleDeg * Math.PI) / 180
    );
    this.controller.setMinSlopeSlideAngle(
      (BIKE_BALANCE.minSlopeSlideAngleDeg * Math.PI) / 180
    );

    this.cameraTarget.set(
      spawn.x,
      spawn.y + BIKE_BALANCE.cameraTargetHeight,
      spawn.z
    );
  }

  private async loadOptionalGlbModel(assetLoader: AssetLoader): Promise<void> {
    const glbModel = await assetLoader.tryLoadModel('/assets/models/bike.glb');
    if (glbModel) {
      glbModel.position.y = -0.62;
      this.proceduralBike.visible = false;
      this.suspensionGroup.add(glbModel);
    }
  }

  private initSkidPool(scene: THREE.Scene): void {
    const skidGeo = new THREE.BoxGeometry(0.16, 0.015, 0.55);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x111827,
      transparent: true,
      opacity: 0.72,
    });

    for (let i = 0; i < BIKE_BALANCE.maxSkidMarks; i++) {
      const mesh = new THREE.Mesh(skidGeo, skidMat);
      mesh.visible = false;
      scene.add(mesh);
      this.skidPool.push(mesh);
    }
  }

  private spawnSkidMark(x: number, y: number, z: number, heading: number): void {
    const mark = this.skidPool[this.skidIndex];
    this.skidIndex = (this.skidIndex + 1) % this.skidPool.length;
    mark.position.set(x, y + 0.02, z);
    mark.rotation.set(0, heading, 0);
    mark.visible = true;
  }

  private createProceduralBikeRig() {
    const root = new THREE.Group();
    const tiltGroup = new THREE.Group();
    const suspensionGroup = new THREE.Group();
    const proceduralBike = new THREE.Group();

    root.add(tiltGroup);
    tiltGroup.add(suspensionGroup);
    suspensionGroup.add(proceduralBike);

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      roughness: 0.35,
      metalness: 0.3,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.5,
      metalness: 0.6,
    });
    const gripMat = new THREE.MeshStandardMaterial({
      color: 0x09090b,
      roughness: 0.9,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.85,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.3,
      metalness: 0.7,
    });

    const wheelRadius = BIKE_BALANCE.wheelRadius;
    const buildWheel = () => {
      const wheel = new THREE.Group();
      const tire = new THREE.Mesh(
        new THREE.TorusGeometry(wheelRadius - 0.045, 0.05, 8, 20),
        tireMat
      );
      tire.rotation.y = Math.PI / 2;
      tire.castShadow = true;
      wheel.add(tire);

      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(wheelRadius - 0.095, 0.02, 6, 18),
        rimMat
      );
      rim.rotation.y = Math.PI / 2;
      wheel.add(rim);

      for (let i = 0; i < 4; i++) {
        const spoke = new THREE.Mesh(
          new THREE.BoxGeometry(0.014, (wheelRadius - 0.09) * 2, 0.014),
          rimMat
        );
        spoke.rotation.x = (i * Math.PI) / 4;
        wheel.add(spoke);
      }
      return wheel;
    };

    const addTube = (
      parent: THREE.Object3D,
      p1: THREE.Vector3,
      p2: THREE.Vector3,
      radius: number,
      mat: THREE.Material
    ) => {
      const dir = new THREE.Vector3().subVectors(p2, p1);
      const len = dir.length();
      const tube = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, len, 8),
        mat
      );
      tube.position.copy(p1).add(p2).multiplyScalar(0.5);
      tube.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        dir.normalize()
      );
      tube.castShadow = true;
      parent.add(tube);
    };

    const wheelY = -0.32;
    const rearAxle = new THREE.Vector3(0, wheelY, -0.58);
    const bbPos = new THREE.Vector3(0, -0.22, -0.06);
    const seatTop = new THREE.Vector3(0, 0.34, -0.24);
    const headTop = new THREE.Vector3(0, 0.42, 0.38);
    const headBot = new THREE.Vector3(0, 0.14, 0.44);

    const rearWheel = buildWheel();
    rearWheel.position.copy(rearAxle);
    proceduralBike.add(rearWheel);

    addTube(proceduralBike, bbPos, seatTop, 0.034, frameMat);
    addTube(proceduralBike, bbPos, headBot, 0.036, frameMat);
    addTube(proceduralBike, seatTop, headTop, 0.032, frameMat);
    addTube(proceduralBike, headBot, headTop, 0.038, frameMat);
    addTube(proceduralBike, bbPos, rearAxle, 0.026, frameMat);
    addTube(proceduralBike, seatTop, rearAxle, 0.024, frameMat);

    addTube(
      proceduralBike,
      seatTop,
      new THREE.Vector3(0, 0.41, -0.26),
      0.024,
      darkMetalMat
    );
    const seat = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.065, 0.28),
      gripMat
    );
    seat.position.set(0, 0.43, -0.26);
    seat.castShadow = true;
    proceduralBike.add(seat);

    const handlebarGroup = new THREE.Group();
    handlebarGroup.position.copy(headTop);
    proceduralBike.add(handlebarGroup);

    const frontAxleLocal = new THREE.Vector3(
      0,
      wheelY - headTop.y,
      0.62 - headTop.z
    );
    const forkCrownLocal = new THREE.Vector3(
      0,
      headBot.y - headTop.y,
      headBot.z - headTop.z
    );

    addTube(
      handlebarGroup,
      new THREE.Vector3(-0.075, forkCrownLocal.y, forkCrownLocal.z),
      new THREE.Vector3(-0.075, frontAxleLocal.y, frontAxleLocal.z),
      0.024,
      darkMetalMat
    );
    addTube(
      handlebarGroup,
      new THREE.Vector3(0.075, forkCrownLocal.y, forkCrownLocal.z),
      new THREE.Vector3(0.075, frontAxleLocal.y, frontAxleLocal.z),
      0.024,
      darkMetalMat
    );

    const frontWheel = buildWheel();
    frontWheel.position.copy(frontAxleLocal);
    handlebarGroup.add(frontWheel);

    addTube(
      handlebarGroup,
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.16, 0.02),
      0.026,
      darkMetalMat
    );

    const bar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.66, 8),
      darkMetalMat
    );
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 0.18, 0.02);
    bar.castShadow = true;
    handlebarGroup.add(bar);

    const gripGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.13, 8);
    gripGeo.rotateZ(Math.PI / 2);

    const leftGripMesh = new THREE.Mesh(gripGeo, gripMat);
    leftGripMesh.position.set(-0.27, 0.18, 0.02);
    handlebarGroup.add(leftGripMesh);

    const rightGripMesh = new THREE.Mesh(gripGeo, gripMat);
    rightGripMesh.position.set(0.27, 0.18, 0.02);
    handlebarGroup.add(rightGripMesh);

    const leftGripAnchor = new THREE.Object3D();
    leftGripAnchor.position.set(-0.27, 0.18, 0.02);
    handlebarGroup.add(leftGripAnchor);

    const rightGripAnchor = new THREE.Object3D();
    rightGripAnchor.position.set(0.27, 0.18, 0.02);
    handlebarGroup.add(rightGripAnchor);

    const crankGroup = new THREE.Group();
    crankGroup.position.copy(bbPos);
    proceduralBike.add(crankGroup);

    const chainring = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.095, 0.02, 12),
      rimMat
    );
    chainring.rotation.z = Math.PI / 2;
    chainring.position.x = 0.06;
    crankGroup.add(chainring);

    const crankArmGeo = new THREE.BoxGeometry(0.024, 0.17, 0.032);
    const leftArm = new THREE.Mesh(crankArmGeo, darkMetalMat);
    leftArm.position.set(-0.08, -0.075, 0);
    crankGroup.add(leftArm);

    const rightArm = new THREE.Mesh(crankArmGeo, darkMetalMat);
    rightArm.position.set(0.08, 0.075, 0);
    crankGroup.add(rightArm);

    const pedalGeo = new THREE.BoxGeometry(0.1, 0.026, 0.09);
    const leftPedal = new THREE.Mesh(pedalGeo, darkMetalMat);
    leftPedal.position.set(-0.13, -0.15, 0);
    crankGroup.add(leftPedal);

    const rightPedal = new THREE.Mesh(pedalGeo, darkMetalMat);
    rightPedal.position.set(0.13, 0.15, 0);
    crankGroup.add(rightPedal);

    const leftPedalAnchor = new THREE.Object3D();
    leftPedalAnchor.position.set(0, 0.03, 0);
    leftPedal.add(leftPedalAnchor);

    const rightPedalAnchor = new THREE.Object3D();
    rightPedalAnchor.position.set(0, 0.03, 0);
    rightPedal.add(rightPedalAnchor);

    const seatAnchor = new THREE.Object3D();
    seatAnchor.position.set(0, 0.46, -0.25);
    suspensionGroup.add(seatAnchor);

    return {
      root,
      tiltGroup,
      suspensionGroup,
      proceduralBike,
      frontWheel,
      rearWheel,
      handlebarGroup,
      crankGroup,
      leftPedal,
      rightPedal,
      seatAnchor,
      leftGripAnchor,
      rightGripAnchor,
      leftPedalAnchor,
      rightPedalAnchor,
    };
  }

  public setTrickVisualOverride(override: BikeTrickVisualOverride): void {
    this.trickVisual = override;
  }

  public snapToRailPose(
    pos: { x: number; y: number; z: number },
    headingRad: number,
    speed: number
  ): void {
    this.heading = headingRad;
    this.forwardSpeed = Math.max(5.2, speed);
    this.verticalVelocity = 0;
    this.isGrounded = false;
    this.rigidBody.setTranslation(pos, true);
    this.visualY = pos.y;
  }

  public hopOffRail(upwardImpulse: number): void {
    this.verticalVelocity = upwardImpulse;
    this.isGrounded = false;
  }

  public setCameraMode(mode: CameraViewMode): void {
    this.cameraMode = mode;
    this.fpLookYawOffset = 0;
    if (mode === 'firstPerson') {
      this.pitch = 0.12;
    } else {
      this.pitch = CAMERA_BALANCE.initialPitchRad;
    }
  }

  public mount(initialYaw: number): void {
    if (this.fallen) return;
    this.isOccupied = true;
    this.yaw = initialYaw;
    this.fpLookYawOffset = 0;
    this.pitch =
      this.cameraMode === 'firstPerson' ? 0.12 : CAMERA_BALANCE.initialPitchRad;
    this.hopCharge = 0;
    const pos = this.rigidBody.translation();
    this.eventBus.emit('bike:mounted', { x: pos.x, y: pos.y, z: pos.z });
  }

  public dismount(): { x: number; y: number; z: number } {
    this.isOccupied = false;
    this.isBoosting = false;
    this.isPedaling = false;
    this.hopCharge = 0;
    this.trickVisual.active = false;

    const pos = this.rigidBody.translation();
    const exitOffset = new THREE.Vector3(-1.15, 0.35, 0).applyAxisAngle(
      new THREE.Vector3(0, 1, 0),
      this.heading
    );
    const exitPos = {
      x: pos.x + exitOffset.x,
      y: pos.y + exitOffset.y,
      z: pos.z + exitOffset.z,
    };
    this.eventBus.emit('bike:dismounted', exitPos);
    return exitPos;
  }

  public triggerFall(reason: string, side = 1): void {
    if (this.fallen) return;
    const impactSpeed = Math.abs(this.forwardSpeed);
    this.fallen = true;
    this.isOccupied = false;
    this.isBoosting = false;
    this.isPedaling = false;
    this.hopCharge = 0;
    this.trickVisual.active = false;
    this.fallReason = reason;
    this.fallSide = side >= 0 ? 1 : -1;
    this.status = 'Terjatuh';
    this.forwardSpeed = Math.min(this.forwardSpeed, 2.5);
    this.eventBus.emit('bike:fallen', { reason, speed: impactSpeed });
  }

  public pickUp(): void {
    this.fallen = false;
    this.fallReason = '';
    this.forwardSpeed = 0;
    this.currentLean = 0.14;
    this.status = 'Parkir';
    const pos = this.rigidBody.translation();
    this.eventBus.emit('bike:pickedUp', { x: pos.x, y: pos.y, z: pos.z });
  }

  public summonNear(
    targetPos: { x: number; y: number; z: number },
    headingRad: number
  ): void {
    const offset = new THREE.Vector3(1.5, 0.5, -1.8).applyAxisAngle(
      new THREE.Vector3(0, 1, 0),
      headingRad
    );
    const spawnX = targetPos.x + offset.x;
    const spawnY = targetPos.y + offset.y;
    const spawnZ = targetPos.z + offset.z;

    this.forwardSpeed = 0;
    this.verticalVelocity = 0;
    this.visualY = spawnY;
    this.fallen = false;
    this.fallReason = '';
    this.status = 'Parkir';
    this.heading = headingRad;
    this.rigidBody.setTranslation({ x: spawnX, y: spawnY, z: spawnZ }, true);
  }

  public updateIdle(rawDt: number): void {
    const dt = Math.min(rawDt, PHYSICS_CONFIG.maxDeltaTime);
    this.isPedaling = false;
    const frictionRate = this.fallen ? 5.5 : 3.5;
    this.forwardSpeed = THREE.MathUtils.lerp(
      this.forwardSpeed,
      0,
      1 - Math.exp(-frictionRate * dt)
    );

    if (this.isGrounded) {
      this.verticalVelocity = -1.2;
    } else {
      this.verticalVelocity += PHYSICS_CONFIG.gravity * dt;
    }

    const forwardVec = new THREE.Vector3(
      Math.sin(this.heading),
      0,
      Math.cos(this.heading)
    );

    const desired = {
      x: forwardVec.x * this.forwardSpeed * dt,
      y: this.verticalVelocity * dt,
      z: forwardVec.z * this.forwardSpeed * dt,
    };

    this.controller.computeColliderMovement(this.collider, desired);
    const corrected = this.controller.computedMovement();
    this.isGrounded = this.controller.computedGrounded();

    const pos = this.rigidBody.translation();
    this.rigidBody.setNextKinematicTranslation({
      x: pos.x + corrected.x,
      y: pos.y + corrected.y,
      z: pos.z + corrected.z,
    });

    this.status = this.fallen ? 'Terjatuh' : 'Parkir';
    this.syncVisuals(dt, 0);
  }

  public updateActive(
    rawDt: number,
    input: InputManager,
    camera: THREE.PerspectiveCamera
  ): void {
    const dt = Math.min(rawDt, PHYSICS_CONFIG.maxDeltaTime);
    this.updateCameraAngles(dt, input);

    if (this.fallen) {
      this.updateIdle(dt);
      this.updateCameraPosition(dt, camera);
      return;
    }

    if (this.trickVisual.isGrinding) {
      this.status = 'Grind';
      this.syncVisuals(dt, 0);
      this.updateCameraPosition(dt, camera);
      return;
    }

    const throttle = input.isKeyDown(DEFAULT_CONTROLS.moveForward);
    const brake = input.isKeyDown(DEFAULT_CONTROLS.moveBackward);
    this.isPedaling = throttle;

    let steerInput = 0;
    if (input.isKeyDown(DEFAULT_CONTROLS.moveLeft)) steerInput += 1;
    if (input.isKeyDown(DEFAULT_CONTROLS.moveRight)) steerInput -= 1;

    this.isBoosting =
      throttle &&
      this.isGrounded &&
      input.isKeyDown(DEFAULT_CONTROLS.sprint);

    const prevGroundPitch = this.groundPitch;
    const slopeSin = this.measureGroundSlope();

    if (this.isGrounded) {
      this.forwardSpeed += -slopeSin * BIKE_BALANCE.slopeGravityFactor * dt;

      if (throttle) {
        const accel = this.isBoosting
          ? BIKE_BALANCE.boostAcceleration
          : BIKE_BALANCE.pedalAcceleration;
        const topSpeed = this.isBoosting
          ? BIKE_BALANCE.boostMaxSpeed
          : BIKE_BALANCE.maxSpeed;

        if (this.forwardSpeed < topSpeed) {
          this.forwardSpeed = Math.min(
            topSpeed,
            this.forwardSpeed + accel * dt
          );
        } else if (!this.isBoosting && this.forwardSpeed > BIKE_BALANCE.maxSpeed) {
          this.forwardSpeed = THREE.MathUtils.lerp(
            this.forwardSpeed,
            BIKE_BALANCE.maxSpeed,
            1 - Math.exp(-1.8 * dt)
          );
        }
      }

      if (brake) {
        if (this.forwardSpeed > 0.4) {
          this.forwardSpeed = Math.max(
            0,
            this.forwardSpeed - BIKE_BALANCE.brakeDeceleration * dt
          );
        } else {
          this.forwardSpeed = Math.max(
            -BIKE_BALANCE.reverseMaxSpeed,
            this.forwardSpeed - BIKE_BALANCE.pedalAcceleration * 0.55 * dt
          );
        }
      }

      if (!throttle && !brake) {
        const friction = BIKE_BALANCE.rollingFriction * dt;
        if (Math.abs(this.forwardSpeed) <= friction) {
          this.forwardSpeed = 0;
        } else {
          this.forwardSpeed -= Math.sign(this.forwardSpeed) * friction;
        }
      }
    } else {
      this.forwardSpeed *= 1 - BIKE_BALANCE.airDrag * dt;
    }

    this.forwardSpeed = THREE.MathUtils.clamp(
      this.forwardSpeed,
      -BIKE_BALANCE.reverseMaxSpeed,
      BIKE_BALANCE.absoluteMaxSpeed
    );

    const absSpeed = Math.abs(this.forwardSpeed);
    if (absSpeed > 0.12 && steerInput !== 0) {
      const speedNorm = Math.min(1, absSpeed / BIKE_BALANCE.maxSpeed);
      const steerRate = THREE.MathUtils.lerp(
        BIKE_BALANCE.steerSpeedLow,
        BIKE_BALANCE.steerSpeedHigh,
        speedNorm
      );
      const reverseSign = this.forwardSpeed >= 0 ? 1 : -1;
      this.heading += steerInput * steerRate * reverseSign * dt;
    }

    if (this.isGrounded) {
      if (input.isKeyDown(DEFAULT_CONTROLS.jump)) {
        this.hopCharge = Math.min(
          1,
          this.hopCharge + dt / BIKE_BALANCE.maxHopChargeSeconds
        );
      } else if (this.hopCharge > 0) {
        const jumpPower = THREE.MathUtils.lerp(
          BIKE_BALANCE.minHopForce,
          BIKE_BALANCE.maxHopForce,
          this.hopCharge
        );
        this.verticalVelocity = jumpPower;
        this.isGrounded = false;
        this.hopCharge = 0;
      } else {
        this.verticalVelocity = -1.2;
      }
    } else {
      this.hopCharge = 0;
      this.verticalVelocity += PHYSICS_CONFIG.gravity * dt;
    }

    const forwardVec = new THREE.Vector3(
      Math.sin(this.heading),
      0,
      Math.cos(this.heading)
    );
    const desiredHorizontal = forwardVec
      .clone()
      .multiplyScalar(this.forwardSpeed * dt);

    this.controller.computeColliderMovement(this.collider, {
      x: desiredHorizontal.x,
      y: this.verticalVelocity * dt,
      z: desiredHorizontal.z,
    });

    const corrected = this.controller.computedMovement();
    this.wasGrounded = this.isGrounded;
    this.isGrounded = this.controller.computedGrounded();

    // Ramp Launch Boost saat melesat keluar dari bibir quarter pipe / kicker ramp!
    if (
      this.wasGrounded &&
      !this.isGrounded &&
      prevGroundPitch < -0.16 &&
      this.forwardSpeed > 5.0 &&
      this.verticalVelocity <= 0.5
    ) {
      this.verticalVelocity =
        Math.abs(Math.sin(prevGroundPitch)) *
        this.forwardSpeed *
        BIKE_BALANCE.rampLaunchBoostFactor +
        3.2;
    }

    if (!this.wasGrounded && this.isGrounded) {
      this.suspensionVelocity = -Math.min(
        2.5,
        Math.abs(this.verticalVelocity) * 0.22
      );
    }

    const pos = this.rigidBody.translation();
    this.rigidBody.setNextKinematicTranslation({
      x: pos.x + corrected.x,
      y: pos.y + corrected.y,
      z: pos.z + corrected.z,
    });

    const desiredDist = Math.hypot(desiredHorizontal.x, desiredHorizontal.z);
    const actualDist = Math.hypot(corrected.x, corrected.z);

    if (
      desiredDist > 0.005 &&
      actualDist < desiredDist * 0.45 &&
      this.checkFrontalWallObstacle()
    ) {
      if (this.forwardSpeed > BIKE_BALANCE.frontalCrashSpeedThreshold) {
        this.triggerFall(
          'Menabrak rintangan',
          steerInput !== 0 ? -steerInput : 1
        );
        this.syncVisuals(dt, steerInput);
        this.updateCameraPosition(dt, camera);
        return;
      }
      this.forwardSpeed = 0;
    }

    if (
      this.isGrounded &&
      this.forwardSpeed > BIKE_BALANCE.grazeCrashSpeedThreshold
    ) {
      const grazeSide = this.checkSideWallGraze();
      if (grazeSide !== 0) {
        this.triggerFall('Menyerempet dinding/objek', -grazeSide);
        this.syncVisuals(dt, steerInput);
        this.updateCameraPosition(dt, camera);
        return;
      }
    }

    const isSkidding =
      this.isGrounded &&
      brake &&
      this.forwardSpeed > BIKE_BALANCE.skidSpeedThreshold;
    if (isSkidding) {
      this.skidSpawnTimer += dt;
      if (this.skidSpawnTimer >= 0.04) {
        this.skidSpawnTimer = 0;
        const rearWorldPos = new THREE.Vector3(0, -0.68, -0.58)
          .applyAxisAngle(new THREE.Vector3(0, 1, 0), this.heading)
          .add(new THREE.Vector3(pos.x, pos.y, pos.z));
        this.spawnSkidMark(
          rearWorldPos.x,
          rearWorldPos.y,
          rearWorldPos.z,
          this.heading
        );
      }
    }

    if (!this.isGrounded) {
      this.status = 'Udara';
    } else if (this.trickVisual.isManual) {
      this.status = 'Manual';
    } else if (isSkidding) {
      this.status = 'Rem/Skid';
    } else if (this.isBoosting) {
      this.status = 'Boost';
    } else if (absSpeed > 0.35) {
      this.status = 'Kayuh';
    } else {
      this.status = 'Parkir';
    }

    this.syncVisuals(dt, steerInput);

    const leanDeg = Math.abs(THREE.MathUtils.radToDeg(this.currentLean));
    if (
      this.isGrounded &&
      !this.isPedaling &&
      absSpeed < BIKE_BALANCE.lowSpeedFallThreshold &&
      leanDeg > BIKE_BALANCE.fallLeanThresholdDeg
    ) {
      this.triggerFall(
        `Terlalu miring saat pelan (${Math.round(leanDeg)}°)`,
        Math.sign(this.currentLean) || 1
      );
    }

    this.updateCameraPosition(dt, camera);
  }

  private checkFrontalWallObstacle(): boolean {
    const pos = this.rigidBody.translation();
    const dir = { x: Math.sin(this.heading), y: 0, z: Math.cos(this.heading) };
    const origin = {
      x: pos.x + dir.x * 0.52,
      y: pos.y + 0.35,
      z: pos.z + dir.z * 0.52,
    };
    const ray = new RAPIER.Ray(origin, dir);
    const hit = this.physics.world.castRayAndGetNormal(
      ray,
      BIKE_BALANCE.frontalRayDistance,
      true
    );
    return hit !== null && Math.abs(hit.normal.y) < 0.35;
  }

  private checkSideWallGraze(): number {
    const pos = this.rigidBody.translation();
    const rayLen = BIKE_BALANCE.grazeRayDistance;

    for (const side of [-1, 1]) {
      const angle = this.heading + side * 0.72;
      const dir = { x: Math.sin(angle), y: 0, z: Math.cos(angle) };
      const origin = {
        x: pos.x + dir.x * 0.5,
        y: pos.y + 0.35,
        z: pos.z + dir.z * 0.5,
      };
      const ray = new RAPIER.Ray(origin, dir);
      const hit = this.physics.world.castRayAndGetNormal(ray, rayLen, true);
      if (hit && Math.abs(hit.normal.y) < 0.35) {
        return side;
      }
    }
    return 0;
  }

  private measureGroundSlope(): number {
    const pos = this.rigidBody.translation();
    const forward = new THREE.Vector3(
      Math.sin(this.heading),
      0,
      Math.cos(this.heading)
    );

    const castDown = (offsetZ: number): number | null => {
      const origin = {
        x: pos.x + forward.x * offsetZ,
        y: pos.y + 0.5,
        z: pos.z + forward.z * offsetZ,
      };
      const ray = new RAPIER.Ray(origin, { x: 0, y: -1, z: 0 });
      const hit = this.physics.world.castRay(ray, 2.5, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS);
      if (!hit) return null;
      const toi =
        (hit as unknown as { timeOfImpact?: number; toi?: number })
          .timeOfImpact ?? (hit as unknown as { toi?: number }).toi;
      if (typeof toi !== 'number') return null;
      return origin.y - toi;
    };

    const frontY = castDown(0.75);
    const rearY = castDown(-0.75);
    if (frontY === null || rearY === null) return 0;

    const dy = frontY - rearY;
    if (Math.abs(dy) < 0.16) {
      this.groundPitch = THREE.MathUtils.lerp(this.groundPitch, 0, 0.25);
      return 0;
    }

    const slopeSin = THREE.MathUtils.clamp(dy / 1.5, -0.78, 0.78);
    this.groundPitch = THREE.MathUtils.lerp(
      this.groundPitch,
      -Math.asin(slopeSin),
      0.24
    );
    return slopeSin;
  }

  private syncVisuals(dt: number, steerInput: number): void {
    const pos = this.rigidBody.translation();
    this.visualY = THREE.MathUtils.lerp(
      this.visualY,
      pos.y,
      1 - Math.exp(-26 * dt)
    );
    this.rootMesh.position.set(pos.x, this.visualY, pos.z);
    this.rootMesh.rotation.y = this.heading + this.trickVisual.trickYaw;

    const angularDelta = (this.forwardSpeed / BIKE_BALANCE.wheelRadius) * dt;
    this.wheelSpinAngle += angularDelta;
    this.frontWheel.rotation.x = this.wheelSpinAngle;
    this.rearWheel.rotation.x = this.wheelSpinAngle;

    if (this.forwardSpeed > 0.1 && this.isGrounded && !this.fallen) {
      this.crankAngle += angularDelta * 0.45;
      this.crankGroup.rotation.x = this.crankAngle;
      this.leftPedal.rotation.x = -this.crankAngle;
      this.rightPedal.rotation.x = -this.crankAngle;
    }

    const targetBarYaw = this.fallen
      ? 0.35 * this.fallSide
      : steerInput * BIKE_BALANCE.handlebarMaxTurnRad +
        this.trickVisual.barspinYaw;
    this.handlebarGroup.rotation.y = THREE.MathUtils.lerp(
      this.handlebarGroup.rotation.y,
      targetBarYaw,
      1 - Math.exp(-16 * dt)
    );

    let targetRoll = 0;
    if (this.fallen) {
      targetRoll = this.fallSide * (Math.PI / 2 - 0.1);
    } else if (this.isOccupied) {
      const absSpeed = Math.abs(this.forwardSpeed);
      if (!this.isPedaling && absSpeed < BIKE_BALANCE.lowSpeedFallThreshold) {
        const lowMaxRad = THREE.MathUtils.degToRad(
          BIKE_BALANCE.lowSpeedMaxLeanDeg
        );
        targetRoll = -steerInput * lowMaxRad;
      } else {
        const speedNorm = Math.min(1, absSpeed / BIKE_BALANCE.maxSpeed);
        const safeMaxRad = THREE.MathUtils.degToRad(
          BIKE_BALANCE.normalTurnMaxLeanDeg
        );
        targetRoll = -steerInput * speedNorm * safeMaxRad;
      }

      if (absSpeed > 0.15 && absSpeed < BIKE_BALANCE.lowSpeedWobbleThreshold) {
        this.wobbleTime += dt * 7.5;
        targetRoll +=
          Math.sin(this.wobbleTime) * BIKE_BALANCE.lowSpeedWobbleAmount;
      }
    } else {
      targetRoll = 0.14;
    }

    const leanLerpRate = this.fallen ? 11.0 : BIKE_BALANCE.leanSmoothness;
    this.currentLean = THREE.MathUtils.lerp(
      this.currentLean,
      targetRoll,
      1 - Math.exp(-leanLerpRate * dt)
    );

    this.tiltGroup.rotation.z = this.currentLean + this.trickVisual.trickRoll;
    this.tiltGroup.rotation.x = this.fallen
      ? 0
      : this.groundPitch + this.trickVisual.trickPitch;

    const hopSquash = -this.hopCharge * 0.08;
    const fallDrop = this.fallen ? -0.32 : 0;
    const springForce =
      -this.suspensionOffset * 65 - this.suspensionVelocity * 10;
    this.suspensionVelocity += springForce * dt;
    this.suspensionOffset += this.suspensionVelocity * dt;
    this.suspensionGroup.position.y =
      this.suspensionOffset + hopSquash + fallDrop;
  }

  private updateCameraAngles(dt: number, input: InputManager): void {
    const mouse = input.consumeMouseDelta();
    const ySign = CAMERA_CONTROLS.invertY ? -1 : 1;

    if (this.cameraMode === 'firstPerson' && !this.fallen) {
      this.fpLookYawOffset = THREE.MathUtils.clamp(
        this.fpLookYawOffset - mouse.x * CAMERA_CONTROLS.mouseSensitivity,
        -1.35,
        1.35
      );
      if (Math.abs(mouse.x) < 0.01 && Math.abs(this.forwardSpeed) > 1.2) {
        this.fpLookYawOffset = THREE.MathUtils.lerp(
          this.fpLookYawOffset,
          0,
          1 - Math.exp(-3.5 * dt)
        );
      }
      this.pitch = THREE.MathUtils.clamp(
        this.pitch + mouse.y * CAMERA_CONTROLS.mouseSensitivity * ySign,
        -0.75,
        0.85
      );
      return;
    }

    this.yaw -= mouse.x * CAMERA_CONTROLS.mouseSensitivity;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch + mouse.y * CAMERA_CONTROLS.mouseSensitivity * ySign,
      CAMERA_BALANCE.minPitchRad,
      CAMERA_BALANCE.maxPitchRad
    );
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
          allowedDist = Math.min(allowedDist, Math.max(0.32, toi - margin));
        }
      }
    }

    return allowedDist;
  }

  private updateCameraPosition(
    dt: number,
    camera: THREE.PerspectiveCamera
  ): void {
    this.rootMesh.updateMatrixWorld(true);

    if (this.cameraMode === 'firstPerson' && !this.fallen) {
      const eyeWorld = new THREE.Vector3(0, 1.02, -0.05);
      this.tiltGroup.localToWorld(eyeWorld);
      camera.position.copy(eyeWorld);

      const lookLocal = new THREE.Vector3(
        Math.sin(this.fpLookYawOffset) * Math.cos(this.pitch),
        1.02 - Math.sin(this.pitch),
        -0.05 + Math.cos(this.fpLookYawOffset) * Math.cos(this.pitch)
      );
      this.tiltGroup.localToWorld(lookLocal);
      camera.lookAt(lookLocal);

      const speedRatio = Math.min(
        1,
        Math.abs(this.forwardSpeed) / BIKE_BALANCE.boostMaxSpeed
      );
      const targetFov = THREE.MathUtils.lerp(70, 80, speedRatio);
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = THREE.MathUtils.lerp(
          camera.fov,
          targetFov,
          1 - Math.exp(-6 * dt)
        );
        camera.updateProjectionMatrix();
      }
      return;
    }

    const pos = this.rigidBody.translation();
    const desiredTarget = new THREE.Vector3(
      pos.x,
      this.visualY + BIKE_BALANCE.cameraTargetHeight,
      pos.z
    );

    this.cameraTarget.lerp(
      desiredTarget,
      1 - Math.exp(-CAMERA_BALANCE.followSmoothness * dt)
    );

    // Zoom kamera sedikit mundur saat melompat tinggi di udara (PRD 5.5)
    const airZoomExtra = !this.isGrounded ? 1.15 : 0;
    const maxDist = BIKE_BALANCE.cameraDistance + airZoomExtra;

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

    const lerpRate = safeDist < this.currentCamDistance ? 28.0 : 8.5;
    this.currentCamDistance = THREE.MathUtils.lerp(
      this.currentCamDistance,
      safeDist,
      1 - Math.exp(-lerpRate * dt)
    );

    const camX = this.cameraTarget.x + rawOffset.x * this.currentCamDistance;
    const camY = Math.max(
      CAMERA_BALANCE.minGroundClearance,
      this.cameraTarget.y + rawOffset.y * this.currentCamDistance
    );
    const camZ = this.cameraTarget.z + rawOffset.z * this.currentCamDistance;

    camera.position.set(camX, camY, camZ);
    camera.lookAt(this.cameraTarget);

    const speedRatio = Math.min(
      1,
      Math.abs(this.forwardSpeed) / BIKE_BALANCE.boostMaxSpeed
    );
    const targetFov = THREE.MathUtils.lerp(
      BIKE_BALANCE.cameraFovBase,
      BIKE_BALANCE.cameraFovBoost,
      speedRatio
    );
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(
        camera.fov,
        targetFov,
        1 - Math.exp(-6 * dt)
      );
      camera.updateProjectionMatrix();
    }
  }

  public getPosition(): { x: number; y: number; z: number } {
    return this.rigidBody.translation();
  }

  public getHeading(): number {
    return this.heading;
  }

  public getForwardSpeed(): number {
    return this.forwardSpeed;
  }

  public getSpeedKmh(): number {
    return Math.round(Math.abs(this.forwardSpeed) * 3.6);
  }

  public getIsGrounded(): boolean {
    return this.isGrounded;
  }

  public getCrankAngle(): number {
    return this.crankAngle;
  }

  public getIsBoosting(): boolean {
    return this.isBoosting;
  }

  public isFallen(): boolean {
    return this.fallen;
  }

  public triggerExternalFall(reason: string): void {
    if (this.fallen) return;
    this.fallen = true;
    this.fallReason = reason;
    this.eventBus.emit('bike:fallen', { reason, speed: 6.5 });
  }


  public getFallSide(): number {
    return this.fallSide;
  }

  public getFallReason(): string {
    return this.fallReason;
  }

  public getHopCharge(): number {
    return this.hopCharge;
  }

  public getStatus(): BikeStatus {
    return this.status;
  }

  public updateWorldMatrices(): void {
    this.rootMesh.updateMatrixWorld(true);
  }

  public applyCustomFrameColor(hex: number): void {
    const selfRecord = this as unknown as Record<string, unknown>;
    let root: THREE.Object3D | null = null;

    for (const val of Object.values(selfRecord)) {
      if (val && typeof val === 'object' && (val as THREE.Object3D).isObject3D) {
        root = val as THREE.Object3D;
        break;
      }
    }

    if (!root) return;

    if (!this.frameMaterials) {
      const collected = new Set<THREE.MeshStandardMaterial>();
      root.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          if (mesh.geometry instanceof THREE.TorusGeometry) return;

          const materials = Array.isArray(mesh.material)
            ? mesh.material
            : [mesh.material];

          for (const m of materials) {
            const mat = m as THREE.MeshStandardMaterial;
            if (!mat || !mat.color) continue;

            const initialHex = mat.color.getHex();
            // Saring hanya saat pertama kali: lewati ban/sadel gelap dan krom/silver
            if (
              initialHex <= 0x262626 ||
              initialHex === 0x334155 ||
              initialHex === 0x94a3b8 ||
              initialHex === 0xcbd5e1 ||
              initialHex === 0xe2e8f0 ||
              initialHex === 0xffffff
            ) {
              continue;
            }
            collected.add(mat);
          }
        }
      });
      this.frameMaterials = Array.from(collected);
    }

    for (const mat of this.frameMaterials) {
      mat.color.setHex(hex);
      mat.needsUpdate = true;
    }
  }


  public setUpgradeLevel(level: number): void {
    this.customUpgradeLevel = Math.max(0, level);
  }

  public setWeatherRain(isRaining: boolean): void {
    this.isWetRoad = isRaining;
  }

  public getEffectiveSpeedMultiplier(): number {
    return (
      (1 + (this.customUpgradeLevel * ECONOMY_BALANCE.bikeUpgradeSpeedBonusPerLevel) / 16) *
      (this.isWetRoad ? WEATHER_BALANCE.rainSpeedMultiplier : 1.0)
    );
  }

}
