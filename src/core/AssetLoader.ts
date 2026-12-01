import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

export class AssetLoader {
  private loader = new GLTFLoader();
  private cache: Map<string, GLTF> = new Map();

  public async tryLoadModel(url: string): Promise<THREE.Group | null> {
    try {
      let gltf = this.cache.get(url);
      if (!gltf) {
        gltf = await this.loader.loadAsync(url);
        this.cache.set(url, gltf);
      }

      const clone = gltf.scene.clone(true);
      clone.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
      return clone;
    } catch {
      return null;
    }
  }
}
