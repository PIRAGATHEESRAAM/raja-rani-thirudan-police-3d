import { Suspense, useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows, Environment, OrbitControls } from '@react-three/drei';
import { Physics, RigidBody } from '@react-three/rapier';
import { getSeatPose, TABLE_RADIUS, TABLE_TOP_Y } from '@raja-rani/shared';

interface TabletopPreviewSceneProps {
  playerCount: number;
  dropSeed: number;
}

function FoldedChit({
  position,
  rotation,
  color,
}: {
  position: [number, number, number];
  rotation: [number, number, number];
  color: string;
}) {
  return (
    <RigidBody
      position={position}
      rotation={rotation}
      restitution={0.32}
      friction={0.72}
      linearDamping={0.4}
      angularDamping={0.5}
    >
      <mesh castShadow receiveShadow>
        <boxGeometry args={[0.24, 0.04, 0.18]} />
        <meshStandardMaterial color={color} roughness={0.85} metalness={0.02} />
      </mesh>
      {/* Subtle crease ridge on top of folded paper chit */}
      <mesh position={[0, 0.022, 0]} castShadow>
        <boxGeometry args={[0.22, 0.008, 0.02]} />
        <meshStandardMaterial color="#e6d5b8" roughness={0.9} />
      </mesh>
    </RigidBody>
  );
}

function Chair({ x, z, yaw }: { x: number; z: number; yaw: number }) {
  return (
    <group position={[x, 0, z]} rotation={[0, yaw, 0]}>
      {/* Seat */}
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.52, 0.07, 0.52]} />
        <meshStandardMaterial color="#5c3317" roughness={0.75} />
      </mesh>
      {/* Backrest */}
      <mesh position={[0, 0.82, -0.22]} castShadow receiveShadow>
        <boxGeometry args={[0.52, 0.68, 0.06]} />
        <meshStandardMaterial color="#4a2811" roughness={0.75} />
      </mesh>
      {/* Legs */}
      {[
        [-0.21, -0.21],
        [0.21, -0.21],
        [-0.21, 0.21],
        [0.21, 0.21],
      ].map(([lx, lz], i) => (
        <mesh key={i} position={[lx, 0.22, lz]} castShadow>
          <boxGeometry args={[0.06, 0.44, 0.06]} />
          <meshStandardMaterial color="#3b1f0d" roughness={0.8} />
        </mesh>
      ))}
    </group>
  );
}

function TabletopWorld({ playerCount, dropSeed }: TabletopPreviewSceneProps) {
  const seats = useMemo(
    () =>
      Array.from({ length: Math.max(4, Math.min(8, playerCount)) }, (_, idx) =>
        getSeatPose(idx, Math.max(4, Math.min(8, playerCount))),
      ),
    [playerCount],
  );

  const chits = useMemo(() => {
    const count = Math.max(4, Math.min(8, playerCount));
    return Array.from({ length: count }, (_, idx) => {
      const angle = (idx / count) * Math.PI * 2 + dropSeed * 0.65;
      const dist = 0.22 + ((idx * 37 + dropSeed * 19) % 10) * 0.04;
      const colors = ['#fdf6e3', '#faf0d7', '#fef8e8', '#f5ebd1'];
      return {
        key: `${dropSeed}-${idx}`,
        position: [
          Math.cos(angle) * dist,
          TABLE_TOP_Y + 0.55 + idx * 0.16,
          Math.sin(angle) * dist,
        ] as [number, number, number],
        rotation: [
          ((idx + dropSeed) % 3) * 0.35,
          angle + 0.5,
          ((idx * 2 + dropSeed) % 4) * 0.28,
        ] as [number, number, number],
        color: colors[idx % colors.length],
      };
    });
  }, [playerCount, dropSeed]);

  return (
    <>
      <color attach="background" args={['#24160e']} />
      <fog attach="fog" args={['#24160e', 8, 18]} />

      <ambientLight intensity={0.45} color="#ffecd2" />
      <hemisphereLight args={['#ffe4b5', '#3b2416', 0.55]} />
      <directionalLight
        position={[4, 7, 4]}
        intensity={1.35}
        color="#fff4dc"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />

      <Physics gravity={[0, -9.81, 0]}>
        {/* Wooden Room Floor */}
        <RigidBody type="fixed" friction={0.85}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <circleGeometry args={[12, 32]} />
            <meshStandardMaterial color="#3c2618" roughness={0.92} />
          </mesh>
        </RigidBody>

        {/* Central Wooden Table Top (Physics Collider) */}
        <RigidBody type="fixed" friction={0.78} restitution={0.2}>
          <mesh position={[0, TABLE_TOP_Y - 0.05, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[TABLE_RADIUS, TABLE_RADIUS * 0.96, 0.1, 32]} />
            <meshStandardMaterial color="#8b4d27" roughness={0.58} metalness={0.05} />
          </mesh>
          {/* Brass decorative rim */}
          <mesh position={[0, TABLE_TOP_Y - 0.04, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[TABLE_RADIUS, 0.025, 10, 48]} />
            <meshStandardMaterial color="#d49b38" roughness={0.35} metalness={0.75} />
          </mesh>
        </RigidBody>

        {/* Table Pedestal */}
        <mesh position={[0, (TABLE_TOP_Y - 0.08) / 2, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.24, 0.34, TABLE_TOP_Y - 0.08, 16]} />
          <meshStandardMaterial color="#4a2811" roughness={0.72} />
        </mesh>
        <mesh position={[0, 0.04, 0]} receiveShadow>
          <cylinderGeometry args={[0.85, 0.95, 0.08, 24]} />
          <meshStandardMaterial color="#3b1f0d" roughness={0.78} />
        </mesh>

        {/* Physics-driven Folded Paper Chits */}
        {chits.map((chit) => (
          <FoldedChit
            key={chit.key}
            position={chit.position}
            rotation={chit.rotation}
            color={chit.color}
          />
        ))}
      </Physics>

      {/* Evenly spaced chairs around table */}
      {seats.map((seat, idx) => (
        <Chair key={idx} x={seat.x} z={seat.z} yaw={seat.facingYaw} />
      ))}

      <ContactShadows
        position={[0, 0.01, 0]}
        opacity={0.45}
        scale={10}
        blur={2}
        far={4}
      />
      <Environment preset="apartment" environmentIntensity={0.4} />
      <OrbitControls
        enablePan={false}
        minDistance={2.8}
        maxDistance={8}
        maxPolarAngle={Math.PI / 2.2}
        target={[0, TABLE_TOP_Y, 0]}
      />
    </>
  );
}

export function TabletopPreviewScene(props: TabletopPreviewSceneProps) {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [0, 3.2, 4.6], fov: 45 }}
      className="h-full w-full"
    >
      <Suspense fallback={null}>
        <TabletopWorld {...props} />
      </Suspense>
    </Canvas>
  );
}
