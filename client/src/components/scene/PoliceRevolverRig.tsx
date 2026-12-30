import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Quaternion, Vector3, type Group } from 'three';
import { RevolverMesh } from './RevolverMesh.tsx';

export interface PoliceRevolverRigProps {
  visible: boolean;
  /** Timestamp (ms) of the last gunshot to trigger recoil + muzzle flash */
  lastShotAt: number;
}

/**
 * First-person stylized revolver rig held in the Police player's foreground
 * during `INVESTIGATION` Aim Mode.
 */
export function PoliceRevolverRig({ visible, lastShotAt }: PoliceRevolverRigProps) {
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
