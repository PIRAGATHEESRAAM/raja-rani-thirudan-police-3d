import { useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Quaternion, Vector3, type Group } from 'three';
import { CuppedHandsMesh } from './CuppedHandsMesh.tsx';

export interface LiveShakeSnapshot {
  holding: boolean;
  isShaking: boolean;
  intensity: number;
  accel: { x: number; y: number; z: number };
}

export interface ShufflerHandsProps {
  visible: boolean;
  chitCount: number;
  skinTone: string;
  isHolding: boolean;
  shakeIntensity: number;
  isOpening: boolean;
  acceleration?: { x: number; y: number; z: number };
  /** Zero-latency 60fps mutable ref populated straight from accelerometer / pointer drag */
  liveShakeRef?: MutableRefObject<LiveShakeSnapshot>;
}

/**
 * Foreground 3D cupped hands driven directly at 60 FPS from the live accelerometer ref.
 * - Holding pulls all chits safely inside the two cupped palms.
 * - Holding still keeps hands & chits COMPLETELY still.
 * - Shaking reacts immediately & energetically proportional to actual wrist acceleration.
 * - Releasing swings palms wide open to drop chits cleanly onto the table.
 */
export function ShufflerHands({
  visible,
  chitCount,
  skinTone,
  isHolding,
  shakeIntensity,
  isOpening,
  acceleration,
  liveShakeRef,
}: ShufflerHandsProps) {
  const rootRef = useRef<Group>(null);
  const handRigRef = useRef<Group>(null);
  const chitsRef = useRef<Array<Group | null>>([]);
  const smoothOffsetRef = useRef(new Vector3());
  const smoothRotRef = useRef(new Vector3(0.32, 0, 0));
  const chitStateRef = useRef<
    Array<{
      x: number;
      y: number;
      z: number;
      vx: number;
      vy: number;
      vz: number;
      rx: number;
      rz: number;
    }>
  >([]);
  const { camera } = useThree();

  const forward = useMemo(() => new Vector3(), []);
  const up = useMemo(() => new Vector3(0, 1, 0), []);
  const worldPos = useMemo(() => new Vector3(), []);
  const targetQuat = useMemo(() => new Quaternion(), []);

  const chitSeeds = useMemo(() => {
    const count = Math.max(1, chitCount);
    const list = Array.from({ length: count }, (_, idx) => {
      const col = (idx % 3) - 1;
      const row = Math.floor(idx / 3);
      return {
        baseX: col * 0.052,
        baseY: 0.048 + row * 0.028,
        baseZ: ((idx % 2) - 0.5) * 0.05,
        yaw: idx * 0.9,
      };
    });
    chitStateRef.current = list.map((s) => ({
      x: s.baseX,
      y: s.baseY,
      z: s.baseZ,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      rz: 0,
    }));
    return list;
  }, [chitCount]);

  useFrame((_, delta) => {
    if (!rootRef.current || !handRigRef.current || !visible) return;

    const dt = Math.min(0.05, delta);
    // Ultra-snappy response so hands follow phone wrist shakes with zero perceived lag
    const damp = Math.min(1, dt * 26);

    const live = liveShakeRef?.current;
    const holding = live ? live.holding : isHolding;
    const energy = holding ? Math.max(0, Math.min(1, live ? live.intensity : shakeIntensity)) : 0;
    const ax = holding ? (live ? live.accel.x : acceleration?.x ?? 0) : 0;
    const ay = holding ? (live ? live.accel.y : acceleration?.y ?? 0) : 0;
    const az = holding ? (live ? live.accel.z : acceleration?.z ?? 0) : 0;

    camera.getWorldDirection(forward).normalize();
    const dropOffset = isOpening ? 0.14 : holding ? 0 : 0.08;
    worldPos
      .copy(camera.position)
      .addScaledVector(forward, 0.88)
      .addScaledVector(up, -0.25 - dropOffset);

    rootRef.current.position.copy(worldPos);
    targetQuat.copy(camera.quaternion);
    rootRef.current.quaternion.copy(targetQuat);

    // Punchy directional displacement & wrist tilt driven directly by accelerometer
    const targetOffX = Math.max(-0.24, Math.min(0.24, ax * 0.026));
    const targetOffY = Math.max(-0.2, Math.min(0.2, ay * 0.024));
    const targetOffZ = Math.max(-0.14, Math.min(0.14, az * 0.015));

    smoothOffsetRef.current.x += (targetOffX - smoothOffsetRef.current.x) * damp;
    smoothOffsetRef.current.y += (targetOffY - smoothOffsetRef.current.y) * damp;
    smoothOffsetRef.current.z += (targetOffZ - smoothOffsetRef.current.z) * damp;
    handRigRef.current.position.copy(smoothOffsetRef.current);

    const targetRotX = 0.34 + Math.max(-0.42, Math.min(0.42, -ay * 0.048));
    const targetRotY = Math.max(-0.34, Math.min(0.34, ax * 0.036));
    const targetRotZ = Math.max(-0.48, Math.min(0.48, -ax * 0.052));
    smoothRotRef.current.x += (targetRotX - smoothRotRef.current.x) * damp;
    smoothRotRef.current.y += (targetRotY - smoothRotRef.current.y) * damp;
    smoothRotRef.current.z += (targetRotZ - smoothRotRef.current.z) * damp;
    handRigRef.current.rotation.set(
      smoothRotRef.current.x,
      smoothRotRef.current.y,
      smoothRotRef.current.z,
    );

    // Energetic inertial physics for each folded chit inside the cupped palms
    chitsRef.current.forEach((mesh, idx) => {
      if (!mesh) return;
      const seed = chitSeeds[idx];
      const st = chitStateRef.current[idx];
      if (!seed || !st) return;

      st.vx += (-ax * 0.3 + (seed.baseX - st.x) * 30) * dt;
      st.vy += (-ay * 0.34 + (seed.baseY - st.y) * 34 - 0.6) * dt;
      st.vz += (-az * 0.24 + (seed.baseZ - st.z) * 30) * dt;

      if (energy > 0.02) {
        const kick = energy * 5.2;
        st.vx += (Math.random() - 0.5) * kick * dt;
        st.vy += (0.35 + Math.random() * 1.15) * kick * dt;
        st.vz += (Math.random() - 0.5) * kick * dt;
        st.rx += (Math.random() - 0.5) * energy * 28 * dt;
        st.rz += (Math.random() - 0.5) * energy * 28 * dt;
      } else {
        st.rx *= 0.8;
        st.rz *= 0.8;
      }

      const damping = Math.exp(-7.2 * dt);
      st.vx *= damping;
      st.vy *= damping;
      st.vz *= damping;

      st.x += st.vx * dt;
      st.y += st.vy * dt;
      st.z += st.vz * dt;

      st.x = Math.max(-0.088, Math.min(0.088, st.x));
      st.y = Math.max(0.032, Math.min(0.22, st.y));
      st.z = Math.max(-0.082, Math.min(0.082, st.z));

      mesh.position.set(st.x, st.y, st.z);
      mesh.rotation.set(st.rx, seed.yaw + st.rx * 0.6, st.rz);
      mesh.visible = holding && !isOpening;
    });
  });

  if (!visible) return null;

  const openness = isOpening ? 0.96 : isHolding ? 0.02 : 0.6;

  return (
    <group ref={rootRef} name="shuffler_foreground_hands">
      <group ref={handRigRef} scale={1.12}>
        <CuppedHandsMesh skinTone={skinTone} openness={openness} />

        {chitSeeds.map((seed, idx) => (
          <group
            key={idx}
            ref={(el) => {
              chitsRef.current[idx] = el;
            }}
            position={[seed.baseX, seed.baseY, seed.baseZ]}
          >
            <mesh castShadow receiveShadow>
              <boxGeometry args={[0.125, 0.024, 0.095]} />
              <meshStandardMaterial
                color={idx % 2 === 0 ? '#fdf6e3' : '#f5ebd1'}
                roughness={0.86}
              />
            </mesh>
            <mesh position={[0, 0.014, 0]}>
              <boxGeometry args={[0.115, 0.005, 0.012]} />
              <meshStandardMaterial color="#e2cfa9" roughness={0.9} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}
