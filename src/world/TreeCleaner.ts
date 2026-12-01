import * as THREE from 'three';
import type { PhysicsSystem } from '../systems/PhysicsSystem';

function isProtectedObject(obj: THREE.Object3D): boolean {
  let curr: THREE.Object3D | null = obj;
  while (curr) {
    const name = (curr.name || '').toLowerCase();
    if (
      curr.userData?.isHouse ||
      curr.userData?.isStreetLamp ||
      curr.userData?.isBuilding ||
      curr.userData?.isRoad ||
      curr.userData?.isSkatePark ||
      curr.userData?.isCar ||
      name.includes('house') ||
      name.includes('rumah') ||
      name.includes('lamp') ||
      name.includes('lampu') ||
      name.includes('skate') ||
      name.includes('road') ||
      name.includes('building')
    ) {
      return true;
    }
    curr = curr.parent;
  }
  return false;
}

export function cleanTreesNearBuildings(
  scene: THREE.Scene,
  _physics?: PhysicsSystem
): void {
  scene.updateMatrixWorld(true);

  const buildingBoxes: THREE.Box3[] = [];
  const treeCandidates: THREE.Object3D[] = [];

  scene.traverse((obj) => {
    if (isProtectedObject(obj)) return;

    const worldPos = new THREE.Vector3();
    obj.getWorldPosition(worldPos);

    // Jangan pernah menyentuh interior rumah di ketinggian y > 18
    if (worldPos.y > 18) return;

    const name = (obj.name || '').toLowerCase();
    if (obj.userData?.isTree || name.includes('tree') || name.includes('pohon')) {
      treeCandidates.push(obj);
      return;
    }

    if (obj instanceof THREE.Mesh) {
      const box = new THREE.Box3().setFromObject(obj);
      const size = new THREE.Vector3();
      box.getSize(size);

      // Kumpulkan bounding box bangunan besar di permukaan tanah
      if (
        box.min.y < 2.0 &&
        size.x >= 5.5 &&
        size.z >= 5.5 &&
        size.y >= 2.8 &&
        size.x <= 80 &&
        size.z <= 80
      ) {
        box.expandByScalar(1.2);
        buildingBoxes.push(box);
      }
    }
  });

  // Hapus seluruh grup pohon (batang + daun) hanya jika benar-benar menabrak bangunan
  for (const tree of treeCandidates) {
    const treeBox = new THREE.Box3().setFromObject(tree);
    const overlapsBuilding = buildingBoxes.some(
      (bBox) =>
        treeBox.max.x > bBox.min.x &&
        treeBox.min.x < bBox.max.x &&
        treeBox.max.z > bBox.min.z &&
        treeBox.min.z < bBox.max.z
    );

    if (overlapsBuilding && tree.parent) {
      tree.parent.remove(tree);
    }
  }
}
