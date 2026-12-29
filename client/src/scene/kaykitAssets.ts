import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const KAYKIT_MODELS = [
  'kitchencounter_straight_A',
  'kitchencounter_straight_A_decorated',
  'kitchencounter_straight_B',
  'kitchencounter_straight_A_backsplash',
  'kitchencounter_outercorner',
  'kitchencounter_innercorner',
  'kitchencounter_sink',
  'kitchencounter_sink_backsplash',
  'stove_single',
  'stove_multi_decorated',
  'oven',
  'extractorhood',
  'fridge_A_decorated',
  'cuttingboard',
  'knife',
  'dishrack_plates',
  'crate',
  'crate_lid',
  'crate_buns',
  'crate_steak',
  'crate_lettuce',
  'crate_tomatoes',
  'crate_cheese',
  'crate_ham',
  'crate_onions',
  'crate_carrots',
  'plate',
  'plate_dirty',
  'pan_A',
  'pot_A',
  'pot_A_stew',
  'stew_bowl',
  'food_burger',
  'food_vegetableburger',
  'food_stew',
  'food_dinner',
  'food_ingredient_bun',
  'food_ingredient_burger_uncooked',
  'food_ingredient_burger_cooked',
  'food_ingredient_burger_trash',
  'food_ingredient_lettuce',
  'food_ingredient_lettuce_chopped',
  'food_ingredient_tomato',
  'food_ingredient_tomato_slices',
  'food_ingredient_cheese',
  'food_ingredient_cheese_chopped',
  'food_ingredient_steak',
  'food_ingredient_steak_pieces',
  'table_round_A_decorated',
  'table_round_A_small_decorated',
  'chair_A',
  'chair_B',
  'wall_decorated',
  'wall_window_open',
  'wall_orderwindow_decorated',
  'shelf_papertowel_decorated',
  'towelrail',
  'ketchup',
  'mustard',
  'menu',
] as const;

export type KayKitModelName = (typeof KAYKIT_MODELS)[number];

// Only actively rendered models are preloaded at boot (halves initial requests on mobile).
const ACTIVE_PRELOAD_MODELS: readonly KayKitModelName[] = [
  'kitchencounter_straight_A',
  'kitchencounter_straight_A_decorated',
  'kitchencounter_straight_B',
  'kitchencounter_sink',
  'stove_single',
  'oven',
  'extractorhood',
  'fridge_A_decorated',
  'cuttingboard',
  'knife',
  'plate',
  'plate_dirty',
  'pan_A',
  'pot_A',
  'pot_A_stew',
  'food_burger',
  'food_vegetableburger',
  'food_ingredient_bun',
  'food_ingredient_burger_uncooked',
  'food_ingredient_burger_cooked',
  'food_ingredient_burger_trash',
  'food_ingredient_lettuce',
  'food_ingredient_lettuce_chopped',
  'food_ingredient_tomato',
  'food_ingredient_tomato_slices',
  'food_ingredient_cheese',
  'food_ingredient_cheese_chopped',
  'food_ingredient_steak',
  'food_ingredient_steak_pieces',
  'table_round_A_decorated',
  'chair_A',
  'ketchup',
  'mustard',
  'menu',
];

class KayKitAssetRegistry {
  private templates = new Map<KayKitModelName, THREE.Group>();
  private loadingPromise: Promise<void> | null = null;
  private readyCallbacks: Array<() => void> = [];
  ready = false;

  preload(): Promise<void> {
    if (this.loadingPromise) return this.loadingPromise;
    const loader = new GLTFLoader();
    loader.setPath('/assets/kaykit/');

    // Load the shared KayKit atlas ONCE so all 28 GLTF models reuse one GPU Texture!
    const sharedAtlasPromise = new Promise<THREE.Texture | null>((resolve) => {
      new THREE.TextureLoader().load(
        '/assets/kaykit/restaurantbits_texture.png',
        (tex) => {
          tex.flipY = false;
          tex.colorSpace = THREE.SRGBColorSpace;
          resolve(tex);
        },
        undefined,
        () => resolve(null)
      );
    });

    this.loadingPromise = sharedAtlasPromise.then((sharedAtlas) =>
      Promise.allSettled(
        ACTIVE_PRELOAD_MODELS.map(
          (name) =>
            new Promise<void>((resolve) => {
              loader.load(
                `${name}.gltf`,
                (gltf) => {
                  const root = gltf.scene;
                  root.traverse((obj) => {
                    if ((obj as THREE.Mesh).isMesh) {
                      const mesh = obj as THREE.Mesh;
                      mesh.castShadow = true;
                      mesh.receiveShadow = true;
                      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
                      for (const m of mats) {
                        if (m && 'roughness' in m) {
                          const std = m as THREE.MeshStandardMaterial;
                          std.roughness = 0.52;
                          std.envMapIntensity = 0.55;
                          if (std.map) {
                            if (sharedAtlas) {
                              if (std.map !== sharedAtlas) std.map.dispose();
                              std.map = sharedAtlas;
                            } else {
                              std.map.colorSpace = THREE.SRGBColorSpace;
                            }
                          }
                        }
                      }
                    }
                  });
                  this.templates.set(name, root);
                  resolve();
                },
                undefined,
                () => resolve()
              );
            })
        )
      )
    ).then(() => {
      this.ready = this.templates.size > 0;
      for (const cb of this.readyCallbacks) cb();
      this.readyCallbacks = [];
    });

    return this.loadingPromise;
  }

  onReady(cb: () => void): void {
    if (this.ready) cb();
    else this.readyCallbacks.push(cb);
  }

  clone(name: KayKitModelName): THREE.Group | null {
    const tpl = this.templates.get(name);
    return tpl ? tpl.clone(true) : null;
  }
}

export const kayKitAssets = new KayKitAssetRegistry();
