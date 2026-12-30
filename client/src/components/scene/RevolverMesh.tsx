import { MODEL_PATHS, MODEL_TRANSFORMS } from '../../config/models.config.ts';
import { ModelSlot } from './ModelSlot.tsx';

function ProceduralRevolver() {
  return (
    <group name="procedural_revolver">
      {/* Curved ergonomic walnut grip */}
      <mesh position={[0, -0.115, 0.125]} rotation={[0.38, 0, 0]} castShadow>
        <capsuleGeometry args={[0.036, 0.155, 8, 12]} />
        <meshStandardMaterial color="#6b3410" roughness={0.58} metalness={0.08} />
      </mesh>
      {/* Brass butt cap at base of grip */}
      <mesh position={[0, -0.195, 0.158]} rotation={[0.38, 0, 0]}>
        <cylinderGeometry args={[0.034, 0.038, 0.024, 12]} />
        <meshStandardMaterial color="#d49b38" metalness={0.8} roughness={0.28} />
      </mesh>
      {/* Decorative brass medallion on both grip sides */}
      {[-0.035, 0.035].map((x, i) => (
        <mesh key={i} position={[x, -0.125, 0.13]} rotation={[0, Math.PI / 2, 0]}>
          <cylinderGeometry args={[0.012, 0.012, 0.008, 10]} />
          <meshStandardMaterial color="#eab308" metalness={0.85} roughness={0.24} />
        </mesh>
      ))}

      {/* Sculpted brushed-steel frame body */}
      <mesh position={[0, 0.012, 0.015]} castShadow>
        <boxGeometry args={[0.068, 0.105, 0.23]} />
        <meshStandardMaterial color="#475569" metalness={0.84} roughness={0.24} />
      </mesh>
      {/* Smooth curved backstrap shoulder */}
      <mesh position={[0, 0.005, 0.125]} rotation={[0.32, 0, 0]} scale={[0.9, 1, 0.9]}>
        <sphereGeometry args={[0.044, 12, 10]} />
        <meshStandardMaterial color="#334155" metalness={0.82} roughness={0.26} />
      </mesh>

      {/* Fluted 6-chamber revolving drum cylinder */}
      <group position={[0, 0.02, 0.01]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.058, 0.058, 0.118, 18]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.18} />
        </mesh>
        {/* 6 chamber recesses */}
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const a = (i / 6) * Math.PI * 2;
          return (
            <mesh
              key={i}
              position={[Math.cos(a) * 0.036, Math.sin(a) * 0.036, -0.058]}
              rotation={[Math.PI / 2, 0, 0]}
            >
              <cylinderGeometry args={[0.013, 0.013, 0.012, 10]} />
              <meshStandardMaterial color="#0f172a" roughness={0.6} />
            </mesh>
          );
        })}
      </group>

      {/* Tapered steel barrel pointing straight forward (-Z) */}
      <mesh position={[0, 0.042, -0.24]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.025, 0.032, 0.34, 14]} />
        <meshStandardMaterial color="#334155" metalness={0.88} roughness={0.2} />
      </mesh>
      {/* Ventilated top rib */}
      <mesh position={[0, 0.068, -0.23]}>
        <boxGeometry args={[0.024, 0.018, 0.31]} />
        <meshStandardMaterial color="#475569" metalness={0.86} roughness={0.24} />
      </mesh>
      {/* Under-barrel ejector rod housing */}
      <mesh position={[0, 0.008, -0.195]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.014, 0.016, 0.24, 10]} />
        <meshStandardMaterial color="#64748b" metalness={0.88} roughness={0.22} />
      </mesh>
      {/* Crisp dark muzzle bore */}
      <mesh position={[0, 0.042, -0.411]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.016, 0.016, 0.008, 12]} />
        <meshStandardMaterial color="#090d16" roughness={0.8} />
      </mesh>
      {/* Brass-tipped front iron sight */}
      <mesh position={[0, 0.088, -0.375]}>
        <boxGeometry args={[0.016, 0.028, 0.028]} />
        <meshStandardMaterial color="#f59e0b" metalness={0.65} roughness={0.28} />
      </mesh>

      {/* Sculpted steel hammer */}
      <mesh position={[0, 0.075, 0.13]} rotation={[-0.48, 0, 0]}>
        <boxGeometry args={[0.022, 0.055, 0.036]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
      </mesh>

      {/* Trigger guard & curved trigger */}
      <mesh position={[0, -0.055, -0.015]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[0.046, 0.009, 8, 16, Math.PI]} />
        <meshStandardMaterial color="#334155" metalness={0.85} roughness={0.26} />
      </mesh>
      <mesh position={[0, -0.052, 0.0]} rotation={[0.35, 0, 0]}>
        <capsuleGeometry args={[0.007, 0.035, 4, 8]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.88} roughness={0.22} />
      </mesh>
    </group>
  );
}

/**
 * Modular stylized revolver prop wrapped in `ModelSlot`.
 * Drop `/client/public/models/revolver.glb` to swap with a custom model.
 */
export function RevolverMesh({
  glbUrl = MODEL_PATHS.revolver,
  scale = 1,
}: {
  glbUrl?: string;
  scale?: number;
}) {
  return (
    <group scale={scale}>
      <ModelSlot
        url={glbUrl}
        transform={MODEL_TRANSFORMS.revolver}
        fallback={<ProceduralRevolver />}
      />
    </group>
  );
}
