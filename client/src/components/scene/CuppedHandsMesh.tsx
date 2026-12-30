import { MODEL_PATHS, MODEL_TRANSFORMS } from '../../config/models.config.ts';
import { ModelSlot } from './ModelSlot.tsx';

export interface CuppedHandsMeshProps {
  skinTone?: string;
  /** 0 = closed cupped bowl, 1 = wide open releasing chits */
  openness?: number;
  glbUrl?: string;
}

function SmoothPalmHalf({
  side,
  skinTone,
  openness,
}: {
  side: -1 | 1;
  skinTone: string;
  openness: number;
}) {
  const spread = openness * 0.27;
  const tilt = openness * 0.72;

  return (
    <group
      position={[side * (0.125 + spread), 0, 0]}
      rotation={[0.08, side * -0.14, side * (0.58 + tilt)]}
    >
      {/* Rounded palm */}
      <mesh castShadow receiveShadow scale={[1.05, 0.34, 1.38]}>
        <sphereGeometry args={[0.13, 18, 14]} />
        <meshStandardMaterial color={skinTone} roughness={0.62} />
      </mesh>
      {/* Wrist tapering behind palm */}
      <mesh position={[0, -0.01, 0.19]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <capsuleGeometry args={[0.062, 0.12, 8, 14]} />
        <meshStandardMaterial color={skinTone} roughness={0.65} />
      </mesh>
      {/* Curved outer ridge / cupped fingers */}
      <mesh position={[side * 0.11, 0.04, -0.02]} rotation={[0.08, 0, side * 0.55]} castShadow scale={[0.6, 0.38, 1.25]}>
        <sphereGeometry args={[0.095, 14, 12]} />
        <meshStandardMaterial color={skinTone} roughness={0.62} />
      </mesh>
      {/* 4 soft rounded finger tips curving upward */}
      {[-0.075, -0.025, 0.025, 0.075].map((x, idx) => (
        <mesh
          key={idx}
          position={[x * 0.65 + side * 0.08, 0.055, -0.155 + Math.abs(idx - 1.5) * 0.015]}
          rotation={[-0.65, 0, side * 0.25]}
          castShadow
        >
          <capsuleGeometry args={[0.022, 0.085, 6, 10]} />
          <meshStandardMaterial color={skinTone} roughness={0.62} />
        </mesh>
      ))}
      {/* Thumb wrapping forward slightly */}
      <mesh position={[-side * 0.06, 0.06, 0.05]} rotation={[0.65, side * 0.25, -side * 0.6]} castShadow>
        <capsuleGeometry args={[0.026, 0.085, 6, 10]} />
        <meshStandardMaterial color={skinTone} roughness={0.62} />
      </mesh>
    </group>
  );
}

function ProceduralCuppedHands({
  skinTone = '#C68642',
  openness = 0,
}: {
  skinTone?: string;
  openness?: number;
}) {
  return (
    <group name="procedural_cupped_hands">
      <SmoothPalmHalf side={-1} skinTone={skinTone} openness={openness} />
      <SmoothPalmHalf side={1} skinTone={skinTone} openness={openness} />
    </group>
  );
}

export function CuppedHandsMesh({
  skinTone,
  openness,
  glbUrl = MODEL_PATHS.hands,
}: CuppedHandsMeshProps) {
  return (
    <ModelSlot
      url={glbUrl}
      transform={MODEL_TRANSFORMS.hands}
      fallback={<ProceduralCuppedHands skinTone={skinTone} openness={openness} />}
    />
  );
}
