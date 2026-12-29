import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export const KENNEY_ASSET_PATHS = {
  // Gourmet Food & Ingredients (Kenney Food Kit CC0)
  burger: 'food/burger.glb',
  burger_cheese: 'food/burger-cheese.glb',
  pizza: 'food/pizza.glb',
  dim_sum: 'food/dim-sum.glb',
  steamer: 'food/steamer.glb',
  sushi_salmon: 'food/sushi-salmon.glb',
  maki_salmon: 'food/maki-salmon.glb',
  maki_vegetable: 'food/maki-vegetable.glb',
  rice_ball: 'food/rice-ball.glb',
  bowl_soup: 'food/bowl-soup.glb',
  pot_stew: 'food/pot-stew.glb',
  egg: 'food/egg.glb',
  egg_cooked: 'food/egg-cooked.glb',
  tomato: 'food/tomato.glb',
  tomato_slice: 'food/tomato-slice.glb',
  cabbage: 'food/cabbage.glb',
  cheese: 'food/cheese.glb',
  cheese_cut: 'food/cheese-cut.glb',
  mushroom: 'food/mushroom.glb',
  fish: 'food/fish.glb',

  // Outer World Scenery (per-kit folders so each GLB resolves its own Textures/colormap.png!)
  tree_detailed: 'nature/tree_detailed.glb',
  tree_oak: 'nature/tree_oak.glb',
  tree_oak_fall: 'nature/tree_oak_fall.glb',
  bamboo: 'nature/bamboo.glb',
  bush: 'nature/bush.glb',
  flower_red: 'nature/flower_red.glb',
  fence_planks: 'nature/fence_planks.glb',
  rock_tall: 'nature/rock_tall.glb',
  statue_column: 'nature/statue_column.glb',
  tent_open: 'nature/tent_open.glb',
  snowman: 'holiday/snowman.glb',
  tree_snow_a: 'holiday/tree_snow_a.glb',
  lantern: 'holiday/lantern.glb',
  reindeer: 'holiday/reindeer.glb',
  taxi: 'car/taxi.glb',
  hatchback: 'car/hatchback.glb',
  delivery_van: 'car/delivery_van.glb',
  boat_row: 'watercraft/boat_row.glb',
  boat_fishing: 'watercraft/boat_fishing.glb',

  // Hero Sculpted Animals & Rigged Stylized Characters (Plan B!)
  animal_cat: 'cube-pets/animal_cat.glb',
  animal_panda: 'cube-pets/animal_panda.glb',
  animal_dog: 'cube-pets/animal_dog.glb',
  animal_penguin: 'cube-pets/animal_penguin.glb',
  char_male: 'mini-characters/char_male.glb',
  char_female: 'mini-characters/char_female.glb',
} as const;

export type KenneyAssetName = keyof typeof KENNEY_ASSET_PATHS;

interface CachedKenneyModel {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  size: THREE.Vector3;
  center: THREE.Vector3;
  minY: number;
  hasSkinnedMesh: boolean;
}

export interface CloneKenneyOptions {
  tintHex?: number;
  tintMix?: number;
  emissiveHex?: number;
  emissiveIntensity?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

class KenneyAssetRegistry {
  private loader = new GLTFLoader();
  private cache = new Map<KenneyAssetName, CachedKenneyModel>();
  private loadingPromise: Promise<void> | null = null;
  ready = false;

  preload(): Promise<void> {
    if (this.loadingPromise) return this.loadingPromise;
    this.loadingPromise = this.loadAll();
    return this.loadingPromise;
  }

  private async loadAll(): Promise<void> {
    if (typeof window === 'undefined') return;
    const entries = Object.entries(KENNEY_ASSET_PATHS) as Array<[KenneyAssetName, string]>;
    const CONCURRENCY = 8;
    let idx = 0;

    const worker = async () => {
      while (idx < entries.length) {
        const [name, relPath] = entries[idx++];
        try {
          const gltf = await this.loader.loadAsync(`/assets/kenney/${relPath}`);
          const root = gltf.scene;
          let hasSkinnedMesh = false;
          root.traverse((obj) => {
            if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
              hasSkinnedMesh = true;
            }
            if ((obj as THREE.Mesh).isMesh) {
              const mesh = obj as THREE.Mesh;
              mesh.castShadow = true;
              mesh.receiveShadow = true;
              const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              for (const m of mats) {
                const std = m as THREE.MeshStandardMaterial;
                if (std && 'envMapIntensity' in std) {
                  std.envMapIntensity = 0.7;
                  if (std.roughness > 0.78) std.roughness = 0.62;
                  if (std.map) {
                    std.map.anisotropy = 8;
                    std.map.needsUpdate = true;
                  }
                  std.needsUpdate = true;
                }
              }
            }
          });
          root.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(root);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          if (size.y < 1e-4) size.y = 1;

          this.cache.set(name, {
            scene: root,
            animations: gltf.animations ?? [],
            size,
            center,
            minY: box.min.y,
            hasSkinnedMesh,
          });
        } catch {
          // Graceful procedural fallback if any single model fails
        }
      }
    };

    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
    this.ready = this.cache.size > 0;
  }

  has(name: KenneyAssetName): boolean {
    return this.cache.has(name);
  }

  getAnimations(name: KenneyAssetName): THREE.AnimationClip[] {
    return this.cache.get(name)?.animations ?? [];
  }

  /**
   * Returns a wrapper Group whose bottom rests flush at y = 0, centered on X/Z,
   * scaled uniformly to match `targetHeight` in world units.
   */
  cloneNormalized(
    name: KenneyAssetName,
    targetHeight: number,
    opts: CloneKenneyOptions = {}
  ): THREE.Group | null {
    const entry = this.cache.get(name);
    if (!entry) return null;

    const cloned = entry.hasSkinnedMesh
      ? (SkeletonUtils.clone(entry.scene) as THREE.Group)
      : entry.scene.clone(true);

    const scale = targetHeight / Math.max(0.05, entry.size.y);
    cloned.scale.setScalar(scale);
    cloned.position.set(
      -entry.center.x * scale,
      -entry.minY * scale,
      -entry.center.z * scale
    );

    const needMatClone = opts.tintHex !== undefined || opts.emissiveHex !== undefined;
    const tintColor = opts.tintHex !== undefined ? new THREE.Color(opts.tintHex) : null;
    const mix = opts.tintMix ?? 0.65;

    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (opts.castShadow !== undefined) mesh.castShadow = opts.castShadow;
        if (opts.receiveShadow !== undefined) mesh.receiveShadow = opts.receiveShadow;
        if (needMatClone) {
          const patchMat = (m: THREE.Material) => {
            const copy = m.clone() as THREE.MeshStandardMaterial;
            if (tintColor && copy.color) {
              copy.color.lerp(tintColor, mix);
            }
            if (opts.emissiveHex !== undefined && copy.emissive) {
              copy.emissive.setHex(opts.emissiveHex);
              copy.emissiveIntensity = opts.emissiveIntensity ?? 0.35;
            }
            return copy;
          };
          mesh.material = Array.isArray(mesh.material)
            ? mesh.material.map(patchMat)
            : patchMat(mesh.material);
        }
      }
    });

    const wrap = new THREE.Group();
    wrap.add(cloned);
    return wrap;
  }
}

export const kenneyAssets = new KenneyAssetRegistry();
