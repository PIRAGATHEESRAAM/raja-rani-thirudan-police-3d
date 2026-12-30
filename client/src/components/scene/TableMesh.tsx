import { TABLE_RADIUS, TABLE_TOP_Y } from '@raja-rani/shared';
import { MODEL_PATHS, MODEL_TRANSFORMS } from '../../config/models.config.ts';
import { ModelSlot } from './ModelSlot.tsx';

function ProceduralTable() {
  return (
    <group name="procedural_table">
      {/* Main Round Teak Tabletop */}
      <mesh position={[0, TABLE_TOP_Y - 0.05, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[TABLE_RADIUS, TABLE_RADIUS * 0.96, 0.1, 36]} />
        <meshStandardMaterial color="#8b4d27" roughness={0.55} metalness={0.05} />
      </mesh>
      {/* Subtle inlaid center ring */}
      <mesh position={[0, TABLE_TOP_Y + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[0.45, 0.49, 36]} />
        <meshStandardMaterial color="#c9933b" roughness={0.4} metalness={0.65} />
      </mesh>
      {/* Brass decorative outer rim */}
      <mesh position={[0, TABLE_TOP_Y - 0.04, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[TABLE_RADIUS, 0.028, 10, 48]} />
        <meshStandardMaterial color="#d49b38" roughness={0.32} metalness={0.78} />
      </mesh>
      {/* Table Pedestal & Base */}
      <mesh position={[0, (TABLE_TOP_Y - 0.08) / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.24, 0.34, TABLE_TOP_Y - 0.08, 16]} />
        <meshStandardMaterial color="#4a2811" roughness={0.72} />
      </mesh>
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <cylinderGeometry args={[0.88, 0.98, 0.08, 24]} />
        <meshStandardMaterial color="#3b1f0d" roughness={0.78} />
      </mesh>
    </group>
  );
}

export function TableMesh({ glbUrl = MODEL_PATHS.table }: { glbUrl?: string }) {
  return (
    <ModelSlot
      url={glbUrl}
      transform={MODEL_TRANSFORMS.table}
      fallback={<ProceduralTable />}
    />
  );
}
