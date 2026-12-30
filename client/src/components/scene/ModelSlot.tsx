import {
  Component,
  Suspense,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useAnimations, useGLTF } from '@react-three/drei';
import type { Group } from 'three';
import type { ModelSlotTransform } from '../../config/models.config.ts';

interface ModelSlotProps {
  /** Path under /client/public/models/, e.g. "./models/avatar.glb" */
  url?: string;
  /** Optional transform adjustment applied when rendering the loaded GLB */
  transform?: ModelSlotTransform;
  /** Optional animation clip name to play if the GLB includes animations */
  animationName?: string;
  /** Procedural mesh rendered seamlessly whenever the GLB is absent or fails to load */
  fallback: ReactNode;
  /** Optional callback giving access to the cloned GLB root group */
  onSceneReady?: (root: Group) => void;
}

const availabilityCache = new Map<string, Promise<boolean>>();

/**
 * Checks whether a real binary `.glb` asset exists at `url`.
 * Guards against Vite/SPA fallback returning `index.html` with HTTP 200.
 */
function checkModelExists(url: string): Promise<boolean> {
  const cached = availabilityCache.get(url);
  if (cached) return cached;

  const promise = fetch(url, { method: 'HEAD' })
    .then((res) => {
      if (!res.ok) return false;
      const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
      if (contentType.includes('text/html')) return false;
      return true;
    })
    .catch(() => false);

  availabilityCache.set(url, promise);
  return promise;
}

class ModelErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function LoadedGltfMesh({
  url,
  transform,
  animationName,
  onSceneReady,
}: {
  url: string;
  transform?: ModelSlotTransform;
  animationName?: string;
  onSceneReady?: (root: Group) => void;
}) {
  const gltf = useGLTF(url);
  const clonedScene = useMemo(() => gltf.scene.clone(true), [gltf.scene]);
  const { actions } = useAnimations(gltf.animations, clonedScene);

  useEffect(() => {
    clonedScene.traverse((obj) => {
      if ('castShadow' in obj) obj.castShadow = true;
      if ('receiveShadow' in obj) obj.receiveShadow = true;
    });
    onSceneReady?.(clonedScene);
  }, [clonedScene, onSceneReady]);

  useEffect(() => {
    if (!animationName || !actions) return;
    const action = actions[animationName] ?? Object.values(actions)[0];
    if (!action) return;
    action.reset().fadeIn(0.2).play();
    return () => {
      action.fadeOut(0.2);
    };
  }, [actions, animationName]);

  return (
    <group
      position={transform?.position}
      rotation={transform?.rotation}
      scale={transform?.scale}
    >
      <primitive object={clonedScene} />
    </group>
  );
}

/**
 * Clean drop-in wrapper for optional custom `.glb` models.
 * Automatically renders `fallback` (procedural mesh) if no `.glb` exists,
 * so custom Blender/Mixamo assets can be added later without editing game logic.
 */
export function ModelSlot({
  url,
  transform,
  animationName,
  fallback,
  onSceneReady,
}: ModelSlotProps) {
  const [exists, setExists] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    if (!url) {
      setExists(false);
      return;
    }
    void checkModelExists(url).then((ok) => {
      if (active) setExists(ok);
    });
    return () => {
      active = false;
    };
  }, [url]);

  if (!url || !exists) {
    return <>{fallback}</>;
  }

  return (
    <ModelErrorBoundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <LoadedGltfMesh
          url={url}
          transform={transform}
          animationName={animationName}
          onSceneReady={onSceneReady}
        />
      </Suspense>
    </ModelErrorBoundary>
  );
}
