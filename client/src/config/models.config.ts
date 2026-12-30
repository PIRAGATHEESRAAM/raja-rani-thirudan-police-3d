/**
 * Drop-in GLB model registry.
 *
 * Place custom Mixamo / Blender `.glb` files in `/client/public/models/`
 * matching the paths below. When a file is absent, `ModelSlot` automatically
 * falls back to the stylized low-poly procedural mesh without errors.
 */
export const MODEL_PATHS = {
  avatar: './models/avatar.glb',
  hands: './models/hands.glb',
  table: './models/table.glb',
  chair: './models/chair.glb',
  revolver: './models/revolver.glb',
} as const;

export type ModelSlotKey = keyof typeof MODEL_PATHS;

export interface ModelSlotTransform {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
}

export const MODEL_TRANSFORMS: Record<ModelSlotKey, ModelSlotTransform> = {
  avatar: { position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 },
  hands: { position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 },
  table: { position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 },
  chair: { position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 },
  revolver: { position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 },
};
