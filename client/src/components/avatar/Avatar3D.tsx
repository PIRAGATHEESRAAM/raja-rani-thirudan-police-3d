import { Component, Suspense, type ReactNode } from 'react';
import {
  ProceduralAvatar,
  type ProceduralAvatarProps,
} from './ProceduralAvatar.tsx';
import { RiggedAvatar } from './RiggedAvatar.tsx';

export interface Avatar3DProps extends ProceduralAvatarProps {
  glbUrl?: string;
}

class AvatarErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/**
 * Industry-grade rigged GLB Avatar entry point (Quaternius CC0 male/female 49–51 bone rigs).
 * Gracefully falls back to `ProceduralAvatar` while loading or if WebGL fails to load the GLB.
 */
export function Avatar3D(props: Avatar3DProps) {
  const fallback = props.ghost ? null : <ProceduralAvatar {...props} />;
  return (
    <AvatarErrorBoundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <RiggedAvatar {...props} />
      </Suspense>
    </AvatarErrorBoundary>
  );
}
