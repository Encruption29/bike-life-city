import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { PHYSICS_CONFIG } from '../config/balance';

export class PhysicsSystem {
  public world!: RAPIER.World;

  public async init(): Promise<void> {
    await RAPIER.init();
    this.world = new RAPIER.World({
      x: 0.0,
      y: PHYSICS_CONFIG.gravity,
      z: 0.0,
    });
  }

  public step(): void {
    this.world.step();
  }

  public getFixedBodyDesc(
    x: number,
    y: number,
    z: number,
    quat?: THREE.Quaternion
  ): RAPIER.RigidBodyDesc {
    const desc = RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z);
    if (quat) {
      desc.setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w });
    }
    return desc;
  }

  public getCuboidColliderDesc(
    hx: number,
    hy: number,
    hz: number
  ): RAPIER.ColliderDesc {
    return RAPIER.ColliderDesc.cuboid(hx, hy, hz);
  }

  public createStaticBox(
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number
  ): RAPIER.Collider {
    const bodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z);
    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = RAPIER.ColliderDesc.cuboid(
      width / 2,
      height / 2,
      depth / 2
    );
    return this.world.createCollider(colliderDesc, body);
  }
}
