import { MODEL_PATHS, MODEL_TRANSFORMS } from '../../config/models.config.ts';
import { ModelSlot } from './ModelSlot.tsx';

function ProceduralChair({ highlightColor }: { highlightColor?: string }) {
  return (
    <group name="procedural_chair">
      {/* Seat Cushion */}
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.56, 0.075, 0.56]} />
        <meshStandardMaterial color="#5c3317" roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.495, 0]} receiveShadow>
        <boxGeometry args={[0.48, 0.035, 0.48]} />
        <meshStandardMaterial color={highlightColor ?? '#7c2d12'} roughness={0.88} />
      </mesh>
      {/* Backrest */}
      <mesh position={[0, 0.85, -0.24]} castShadow receiveShadow>
        <boxGeometry args={[0.54, 0.72, 0.06]} />
        <meshStandardMaterial color="#4a2811" roughness={0.75} />
      </mesh>
      {/* Brass top rail */}
      <mesh position={[0, 1.21, -0.24]}>
        <boxGeometry args={[0.56, 0.035, 0.07]} />
        <meshStandardMaterial color="#d49b38" roughness={0.35} metalness={0.72} />
      </mesh>
      {/* Legs */}
      {[
        [-0.22, -0.22],
        [0.22, -0.22],
        [-0.22, 0.22],
        [0.22, 0.22],
      ].map(([lx, lz], i) => (
        <mesh key={i} position={[lx, 0.22, lz]} castShadow>
          <boxGeometry args={[0.065, 0.44, 0.065]} />
          <meshStandardMaterial color="#3b1f0d" roughness={0.8} />
        </mesh>
      ))}
    </group>
  );
}

export function ChairMesh({
  highlightColor,
  glbUrl = MODEL_PATHS.chair,
}: {
  highlightColor?: string;
  glbUrl?: string;
}) {
  return (
    <ModelSlot
      url={glbUrl}
      transform={MODEL_TRANSFORMS.chair}
      fallback={<ProceduralChair highlightColor={highlightColor} />}
    />
  );
}
