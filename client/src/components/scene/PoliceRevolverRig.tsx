import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Quaternion, Vector3, type Group } from 'three';
import { RevolverMesh } from './RevolverMesh.tsx';

export interface PoliceRevolverRigProps {
  visible: boolean;
  /** Timestamp (ms) of the last gunshot to trigger recoil + muzzle flash */
  lastShotAt: number;
  skinTone?: string;
  shirtColor?: string;
}

/**
 * First-person stylized revolver rig held in the Police player's foreground
 * during `INVESTIGATION` Aim Mode — complete with matching gripping hand & sleeve.
 */
export function PoliceRevolverRig({
  visible,
  lastShotAt,
  skinTone = '#C68642',
  shirtColor = '#1D4ED8',
}: PoliceRevolverRigProps) {
  const rootRef = useRef<Group>(null);
  const gunRef = useRef<Group>(null);
  const flashRef = useRef<Group>(null);
  const { camera } = useThree();

  const forward = useMemo(() => new Vector3(), []);
  const right = useMemo(() => new Vector3(), []);
  const up = useMemo(() => new Vector3(0, 1, 0), []);
  const pos = useMemo(() => new Vector3(), []);
  const quat = useMemo(() => new Quaternion(), []);

  useFrame((state) => {
    if (!rootRef.current || !gunRef.current || !visible) return;

    camera.getWorldDirection(forward).normalize();
    right.crossVectors(forward, up).normalize();

    const sinceShot = (performance.now() - lastShotAt) / 1000;
    const isRecoiling = lastShotAt > 0 && sinceShot >= 0 && sinceShot < 0.35;
    const recoilKick = isRecoiling ? Math.exp(-sinceShot * 14) : 0;

    pos
      .copy(camera.position)
      .addScaledVector(forward, 0.72 - recoilKick * 0.16)
      .addScaledVector(right, 0.17)
      .addScaledVector(up, -0.21 + recoilKick * 0.06);

    rootRef.current.position.copy(pos);
    quat.copy(camera.quaternion);
    rootRef.current.quaternion.copy(quat);

    const sway = Math.sin(state.clock.elapsedTime * 2.1) * 0.015;
    gunRef.current.rotation.set(recoilKick * 0.45 + sway, 0.08, sway * 0.6);

    if (flashRef.current) {
      const showFlash = lastShotAt > 0 && sinceShot >= 0 && sinceShot < 0.14;
      flashRef.current.visible = showFlash;
      if (showFlash) {
        const s = 0.9 + Math.sin(sinceShot * 60) * 0.35;
        flashRef.current.scale.setScalar(s);
        flashRef.current.rotation.z = sinceShot * 22;
      }
    }
  });

  if (!visible) return null;

  return (
    <group ref={rootRef} name="police_fp_revolver">
      <group ref={gunRef} scale={1.18}>
        <RevolverMesh />

        {/* First-Person Right Hand Gripping the Revolver Handle */}
        <group name="fp_gun_hand">
          {/* Palm wrapped around back & right side of walnut grip */}
          <mesh position={[0.022, -0.105, 0.14]} rotation={[0.38, -0.12, 0.1]} scale={[0.92, 1.05, 1.08]} castShadow>
            <sphereGeometry args={[0.058, 14, 12]} />
            <meshStandardMaterial color={skinTone} roughness={0.62} />
          </mesh>
          {/* 3 curled fingers wrapped tightly around front of grip */}
          {[-0.088, -0.122, -0.155].map((y, i) => (
            <mesh key={i} position={[0.002, y, 0.082 + i * 0.013]} rotation={[0.3, 0, Math.PI / 2]}>
              <capsuleGeometry args={[0.017, 0.068, 6, 8]} />
              <meshStandardMaterial color={skinTone} roughness={0.6} />
            </mesh>
          ))}
          {/* Index trigger finger along frame & guard */}
          <mesh position={[0.036, -0.052, 0.038]} rotation={[Math.PI / 2 + 0.12, 0, -0.12]}>
            <capsuleGeometry args={[0.014, 0.072, 6, 8]} />
            <meshStandardMaterial color={skinTone} roughness={0.6} />
          </mesh>
          {/* Thumb tucked snugly on left side behind cylinder */}
          <mesh position={[-0.044, -0.042, 0.088]} rotation={[0.95, 0.25, -0.2]}>
            <capsuleGeometry args={[0.016, 0.052, 6, 8]} />
            <meshStandardMaterial color={skinTone} roughness={0.6} />
          </mesh>
          {/* Wrist & bare forearm */}
          <mesh position={[0.028, -0.175, 0.245]} rotation={[0.92, 0.08, -0.08]} castShadow>
            <capsuleGeometry args={[0.046, 0.18, 8, 12]} />
            <meshStandardMaterial color={skinTone} roughness={0.64} />
          </mesh>
          {/* Rolled shirt sleeve cuff matching player's avatar */}
          <mesh position={[0.042, -0.265, 0.37]} rotation={[0.92, 0.08, -0.08]} castShadow>
            <cylinderGeometry args={[0.058, 0.07, 0.22, 14]} />
            <meshStandardMaterial color={shirtColor} roughness={0.74} />
          </mesh>
        </group>

        {/* Stylized Comic Muzzle Flash */}
        <group ref={flashRef} position={[0, 0.045, -0.46]} visible={false}>
          <mesh>
            <octahedronGeometry args={[0.16, 0]} />
            <meshBasicMaterial color="#fef08a" />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 4]}>
            <octahedronGeometry args={[0.11, 0]} />
            <meshBasicMaterial color="#f97316" />
          </mesh>
          <pointLight color="#fbbf24" intensity={6} distance={4} />
        </group>
      </group>
    </group>
  );
}
