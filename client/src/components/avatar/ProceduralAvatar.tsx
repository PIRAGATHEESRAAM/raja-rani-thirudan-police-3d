import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Vector3, type Group } from 'three';
import type { AvatarConfig } from '@raja-rani/shared';
import { RevolverMesh } from '../scene/RevolverMesh.tsx';

export type AvatarExpression =
  | 'neutral'
  | 'happy'
  | 'nervous'
  | 'smirk'
  | 'laugh'
  | 'shocked'
  | 'thief';

export type AvatarAnimationState =
  | 'idle'
  | 'ready'
  | 'holding_chits'
  | 'shaking'
  | 'shocked'
  | 'point'
  | 'aim'
  | 'knockout'
  | 'transform_thief'
  | 'celebrate'
  | 'escape';

export interface ProceduralAvatarProps {
  config: AvatarConfig;
  seated?: boolean;
  expression?: AvatarExpression;
  animationState?: AvatarAnimationState;
  idlePhase?: number;
  holdingChit?: boolean;
  /** 0..1 normalized live shake energy from shuffler accelerometer */
  shakeIntensity?: number;
  /** Live shake acceleration vector for synced remote hand shake */
  shakeAccel?: { x: number; y: number; z: number };
  showThiefMask?: boolean;
  showLootBag?: boolean;
  /** 0..1 progress for slow bandit mask sliding down over the eyes */
  maskSlideProgress?: number;
  /** 0..1 progress for loot bag popping onto shoulder */
  lootBagScale?: number;
  /** 0..1 progress for thief leaping up and sprinting out of the room */
  escapeProgress?: number;
  /** Renders a desaturated locked/empty-seat silhouette with no face or props */
  ghost?: boolean;
}

/** Spinning comic dizzy stars orbiting above a knocked-out avatar's head */
function DizzyStars() {
  const ringRef = useRef<Group>(null);
  useFrame((state) => {
    if (ringRef.current) {
      ringRef.current.rotation.y = state.clock.elapsedTime * 4.5;
    }
  });
  return (
    <group ref={ringRef} position={[0, 0.52, 0]}>
      {[0, 1, 2, 3].map((i) => {
        const angle = (i / 4) * Math.PI * 2;
        return (
          <mesh
            key={i}
            position={[
              Math.cos(angle) * 0.34,
              Math.sin(angle * 2) * 0.04,
              Math.sin(angle) * 0.34,
            ]}
          >
            <octahedronGeometry args={[0.07, 0]} />
            <meshStandardMaterial
              color="#fde047"
              emissive="#f59e0b"
              emissiveIntensity={1.25}
              roughness={0.2}
            />
          </mesh>
        );
      })}
    </group>
  );
}

/** Visible cupped chits bundle held in front of a shuffling avatar for remote spectators */
function RemoteShuffledChitsBundle({
  skinTone,
  energy,
  accel,
}: {
  skinTone: string;
  energy: number;
  accel?: { x: number; y: number; z: number };
}) {
  const bundleRef = useRef<Group>(null);
  const chitRefs = useRef<Array<Group | null>>([]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (bundleRef.current) {
      const ax = accel?.x ?? 0;
      const ay = accel?.y ?? 0;
      const jx =
        energy * Math.sin(t * 26) * 0.07 + Math.max(-0.08, Math.min(0.08, ax * 0.008));
      const jy =
        energy * Math.abs(Math.sin(t * 20)) * 0.08 +
        Math.max(-0.06, Math.min(0.06, ay * 0.006));
      const jz = energy * Math.cos(t * 22) * 0.045;
      bundleRef.current.position.set(jx, 0.28 + jy, 0.44 + jz);
      bundleRef.current.rotation.set(
        energy * Math.sin(t * 24) * 0.16,
        energy * Math.sin(t * 19) * 0.12,
        energy * Math.cos(t * 27) * 0.2,
      );
    }

    chitRefs.current.forEach((el, i) => {
      if (!el) return;
      const phase = i * 1.9;
      el.position.set(
        ((i % 3) - 1) * 0.032 + energy * Math.sin(t * 22 + phase) * 0.035,
        0.02 + Math.floor(i / 3) * 0.025 + energy * Math.abs(Math.sin(t * 24 + phase)) * 0.065,
        ((i % 2) - 0.5) * 0.03 + energy * Math.cos(t * 20 + phase) * 0.028,
      );
      el.rotation.set(
        energy * Math.sin(t * 18 + phase) * 0.7,
        phase,
        energy * Math.cos(t * 16 + phase) * 0.5,
      );
    });
  });

  return (
    <group ref={bundleRef} position={[0, 0.28, 0.44]}>
      {/* Smooth cupped hands bowl silhouette */}
      <mesh position={[-0.085, 0, 0]} rotation={[0.1, -0.15, -0.62]} scale={[1, 0.4, 1.2]} castShadow>
        <sphereGeometry args={[0.105, 14, 12]} />
        <meshStandardMaterial color={skinTone} roughness={0.62} />
      </mesh>
      <mesh position={[0.085, 0, 0]} rotation={[0.1, 0.15, 0.62]} scale={[1, 0.4, 1.2]} castShadow>
        <sphereGeometry args={[0.105, 14, 12]} />
        <meshStandardMaterial color={skinTone} roughness={0.62} />
      </mesh>
      {/* Folded chits nestled inside */}
      {[0, 1, 2, 3, 4].map((i) => (
        <group
          key={i}
          ref={(el) => {
            chitRefs.current[i] = el;
          }}
        >
          <mesh castShadow>
            <boxGeometry args={[0.09, 0.02, 0.07]} />
            <meshStandardMaterial color={i % 2 === 0 ? '#fdf6e3' : '#f5ebd1'} roughness={0.85} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function ProceduralAvatar({
  config,
  seated = false,
  expression = 'neutral',
  animationState = 'idle',
  idlePhase = 0,
  holdingChit = false,
  shakeIntensity = 0,
  shakeAccel,
  showThiefMask = false,
  showLootBag = false,
  maskSlideProgress = 1,
  lootBagScale = 1,
  escapeProgress = 0,
}: ProceduralAvatarProps) {
  const rootRef = useRef<Group>(null);
  const torsoRef = useRef<Group>(null);
  const headRef = useRef<Group>(null);
  const leftArmRef = useRef<Group>(null);
  const rightArmRef = useRef<Group>(null);
  const heldChitRef = useRef<Group>(null);
  const leftEyeRef = useRef<Group>(null);
  const rightEyeRef = useRef<Group>(null);
  const tmpLeftHand = useMemo(() => new Vector3(), []);
  const tmpRightHand = useMemo(() => new Vector3(), []);

  const isFemale = config.gender === 'female';
  const pantColor = useMemo(() => (isFemale ? '#3b2e3d' : '#263140'), [isFemale]);
  const shoeColor = useMemo(() => (isFemale ? '#5c2c1d' : '#1f1b18'), [isFemale]);
  const skinColor = config.skinTone || '#C68642';
  const hairColor = config.hairColor || '#1C1917';
  const shirtColor = config.shirtColor || '#2563EB';
  const trimColor = useMemo(() => (isFemale ? '#fcd34d' : '#fef3c7'), [isFemale]);

  const isStandingForAction =
    !seated || animationState === 'aim' || animationState === 'escape';

  const shoulderX = isFemale ? 0.265 : 0.295;
  const torsoTopRadius = isFemale ? 0.195 : 0.23;
  const torsoBottomRadius = isFemale ? 0.165 : 0.2;

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime + idlePhase * 2.13;
    const damp = Math.min(1, delta * 9);

    // Natural periodic blinking
    const blinkCycle = t % 3.5;
    const isBlinking =
      expression !== 'shocked' &&
      animationState !== 'knockout' &&
      blinkCycle > 3.3 &&
      blinkCycle < 3.44;
    const targetEyeScaleY =
      animationState === 'knockout'
        ? 0.14
        : isBlinking
          ? 0.12
          : expression === 'laugh'
            ? 0.36
            : 1;

    if (leftEyeRef.current && rightEyeRef.current) {
      leftEyeRef.current.scale.y +=
        (targetEyeScaleY - leftEyeRef.current.scale.y) * Math.min(1, delta * 24);
      rightEyeRef.current.scale.y +=
        (targetEyeScaleY - rightEyeRef.current.scale.y) * Math.min(1, delta * 24);
    }

    if (rootRef.current) {
      if (animationState === 'escape' && escapeProgress > 0) {
        const hop = Math.abs(Math.sin(escapeProgress * Math.PI * 6)) * 0.24;
        const jumpArc =
          escapeProgress < 0.2 ? Math.sin((escapeProgress / 0.2) * Math.PI) * 0.45 : 0;
        rootRef.current.position.set(
          Math.sin(escapeProgress * 12) * 0.12,
          hop + jumpArc,
          -escapeProgress * 5.2,
        );
        rootRef.current.rotation.y = Math.PI;
      } else {
        rootRef.current.position.x += (0 - rootRef.current.position.x) * damp;
        rootRef.current.position.y += (0 - rootRef.current.position.y) * damp;
        rootRef.current.position.z += (0 - rootRef.current.position.z) * damp;
        rootRef.current.rotation.y += (0 - rootRef.current.rotation.y) * damp;
      }
    }

    if (!torsoRef.current || !headRef.current || !leftArmRef.current || !rightArmRef.current) {
      return;
    }

    const breathY = Math.sin(t * 2.2) * 0.012;
    let torsoRotX = 0;
    let torsoRotZ = Math.sin(t * 0.9) * 0.015;
    let headRotY = Math.sin(t * 0.65) * 0.12;
    let headRotX = Math.sin(t * 1.1) * 0.03;
    let leftArmRotX = Math.sin(t * 1.5) * 0.05;
    let leftArmRotZ = isFemale ? 0.14 : 0.18;
    let rightArmRotX = -Math.sin(t * 1.5) * 0.05;
    let rightArmRotZ = isFemale ? -0.14 : -0.18;

    if (holdingChit && animationState === 'idle') {
      // Bring both hands together naturally in front of chest so the chit sits snugly inside them
      leftArmRotX = -1.04;
      leftArmRotZ = -0.44;
      rightArmRotX = -1.04;
      rightArmRotZ = 0.44;
      headRotX = 0.14;
    }

    switch (animationState) {
      case 'ready':
        torsoRotX = -0.05;
        rightArmRotX = -2.2 + Math.sin(t * 5) * 0.12;
        rightArmRotZ = -0.35;
        break;
      case 'holding_chits':
        // Palms pressed steadily in front of chest — NO fake shaking when still!
        torsoRotX = 0.1;
        leftArmRotX = -1.22;
        rightArmRotX = -1.22;
        leftArmRotZ = -0.34;
        rightArmRotZ = 0.34;
        headRotX = 0.14;
        headRotY = 0;
        break;
      case 'shaking': {
        const energy = Math.max(0.05, Math.min(1, shakeIntensity));
        torsoRotX = 0.13;
        leftArmRotX = -1.24 + Math.sin(t * 26) * 0.24 * energy;
        rightArmRotX = -1.24 + Math.cos(t * 26) * 0.24 * energy;
        leftArmRotZ = -0.34;
        rightArmRotZ = 0.34;
        headRotX = 0.16 + Math.sin(t * 16) * 0.05 * energy;
        headRotY = Math.sin(t * 12) * 0.06 * energy;
        break;
      }
      case 'shocked':
        torsoRotX = -0.22 + Math.sin(t * 18) * 0.035;
        headRotX = -0.16;
        leftArmRotX = -1.82;
        rightArmRotX = -1.82;
        leftArmRotZ = 0.64;
        rightArmRotZ = -0.64;
        break;
      case 'point':
        torsoRotX = 0.12;
        rightArmRotX = -1.52;
        rightArmRotZ = -0.04;
        headRotY = 0;
        break;
      case 'aim':
        torsoRotX = 0.04;
        rightArmRotX = -1.57;
        rightArmRotZ = 0;
        leftArmRotX = -0.35;
        leftArmRotZ = 0.25;
        headRotY = 0;
        headRotX = -0.02;
        break;
      case 'knockout':
        torsoRotX = -0.68;
        torsoRotZ = 0.12;
        headRotX = -0.35;
        headRotY = Math.sin(t * 4) * 0.24;
        leftArmRotX = -0.4;
        rightArmRotX = -0.4;
        leftArmRotZ = 0.85;
        rightArmRotZ = -0.85;
        break;
      case 'transform_thief':
        torsoRotX = 0.14 + Math.sin(t * 5) * 0.03;
        headRotY = Math.sin(t * 3.5) * 0.22;
        headRotX = 0.08;
        leftArmRotX = -1.05;
        rightArmRotX = -1.05;
        leftArmRotZ = 0.28;
        rightArmRotZ = -0.28;
        break;
      case 'celebrate':
        torsoRotX = Math.sin(t * 9) * 0.06;
        leftArmRotX = -2.55 + Math.sin(t * 9) * 0.2;
        rightArmRotX = -2.55 - Math.sin(t * 9) * 0.2;
        leftArmRotZ = 0.45;
        rightArmRotZ = -0.45;
        break;
      case 'escape':
        torsoRotX = 0.34;
        leftArmRotX = -0.7 + Math.sin(t * 18) * 1.1;
        rightArmRotX = -0.7 - Math.sin(t * 18) * 1.1;
        headRotY = Math.sin(t * 9) * 0.25;
        break;
      default:
        break;
    }

    const baseTorsoY = isStandingForAction ? 0.65 : 0.56;
    torsoRef.current.position.y = baseTorsoY + breathY;
    torsoRef.current.rotation.x += (torsoRotX - torsoRef.current.rotation.x) * damp;
    torsoRef.current.rotation.z += (torsoRotZ - torsoRef.current.rotation.z) * damp;

    headRef.current.rotation.x += (headRotX - headRef.current.rotation.x) * damp;
    headRef.current.rotation.y += (headRotY - headRef.current.rotation.y) * damp;

    leftArmRef.current.rotation.x += (leftArmRotX - leftArmRef.current.rotation.x) * damp;
    leftArmRef.current.rotation.z += (leftArmRotZ - leftArmRef.current.rotation.z) * damp;
    rightArmRef.current.rotation.x += (rightArmRotX - rightArmRef.current.rotation.x) * damp;
    rightArmRef.current.rotation.z += (rightArmRotZ - rightArmRef.current.rotation.z) * damp;

    // Anchor the held chit EXACTLY at the midpoint between both hands every frame!
    if (heldChitRef.current) {
      tmpLeftHand
        .set(0, -0.4, 0)
        .applyEuler(leftArmRef.current.rotation)
        .add(leftArmRef.current.position);
      tmpRightHand
        .set(0, -0.4, 0)
        .applyEuler(rightArmRef.current.rotation)
        .add(rightArmRef.current.position);
      heldChitRef.current.position
        .copy(tmpLeftHand)
        .add(tmpRightHand)
        .multiplyScalar(0.5);
      heldChitRef.current.position.y += 0.012;
      heldChitRef.current.position.z += 0.018;
    }
  });

  const browTilt =
    expression === 'nervous'
      ? 0.26
      : expression === 'smirk'
        ? -0.2
        : expression === 'thief'
          ? -0.34
          : expression === 'shocked'
            ? 0.08
            : 0;
  const browHeight =
    expression === 'shocked' ? 0.138 : expression === 'nervous' ? 0.122 : 0.114;

  const maskY = 0.036 + (1 - Math.max(0, Math.min(1, maskSlideProgress))) * 0.28;
  const safeBagScale = Math.max(0, Math.min(1.15, lootBagScale));
  const showHandsBundle =
    animationState === 'holding_chits' || animationState === 'shaking';

  return (
    <group ref={rootRef} name="avatar_root">
      {/* ===== LEGS (Smooth Rounded Capsules) ===== */}
      {!isStandingForAction ? (
        <group name="avatar_legs_seated" position={[0, 0.51, 0.02]}>
          {[-0.115, 0.115].map((lx, i) => (
            <group key={i}>
              {/* Thigh */}
              <mesh position={[lx, 0, 0.17]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                <capsuleGeometry args={[0.072, 0.24, 8, 14]} />
                <meshStandardMaterial color={pantColor} roughness={0.78} />
              </mesh>
              {/* Shin */}
              <mesh position={[lx, -0.21, 0.34]} castShadow>
                <capsuleGeometry args={[0.062, 0.28, 8, 14]} />
                <meshStandardMaterial color={pantColor} roughness={0.78} />
              </mesh>
              {/* Rounded Shoe */}
              <mesh position={[lx, -0.4, 0.4]} scale={[0.92, 0.62, 1.48]} castShadow>
                <sphereGeometry args={[0.082, 14, 10]} />
                <meshStandardMaterial color={shoeColor} roughness={0.5} />
              </mesh>
            </group>
          ))}
        </group>
      ) : (
        <group name="avatar_legs_standing">
          {[-0.11, 0.11].map((lx, i) => (
            <group key={i}>
              <mesh position={[lx, 0.34, 0]} castShadow>
                <capsuleGeometry args={[0.07, 0.42, 8, 14]} />
                <meshStandardMaterial color={pantColor} roughness={0.78} />
              </mesh>
              <mesh position={[lx, 0.055, 0.055]} scale={[0.95, 0.65, 1.55]} castShadow>
                <sphereGeometry args={[0.082, 14, 10]} />
                <meshStandardMaterial color={shoeColor} roughness={0.5} />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {/* ===== TORSO RIG (Smooth Stylized Sculpt) ===== */}
      <group
        ref={torsoRef}
        name="avatar_torso"
        position={[0, isStandingForAction ? 0.65 : 0.56, 0]}
      >
        {/* Tapered smooth torso */}
        <mesh position={[0, 0.26, 0]} scale={[1.08, 1, 0.72]} castShadow receiveShadow>
          <cylinderGeometry args={[torsoTopRadius, torsoBottomRadius, 0.46, 22]} />
          <meshStandardMaterial color={shirtColor} roughness={0.68} />
        </mesh>
        {/* Rounded upper chest / shoulders cap */}
        <mesh position={[0, 0.46, 0]} scale={[1.1, 0.46, 0.72]} castShadow>
          <sphereGeometry args={[torsoTopRadius, 22, 14]} />
          <meshStandardMaterial color={shirtColor} roughness={0.68} />
        </mesh>
        {/* Rounded hip cap */}
        <mesh position={[0, 0.04, 0]} scale={[1.08, 0.45, 0.74]} castShadow>
          <sphereGeometry args={[torsoBottomRadius, 20, 12]} />
          <meshStandardMaterial color={isFemale ? shirtColor : pantColor} roughness={0.72} />
        </mesh>

        {/* Female flared kurti / saree skirt hem with gold border trim (clean — no stiff chest tube!) */}
        {isFemale && (
          <group position={[0, 0.02, 0]}>
            <mesh position={[0, -0.05, 0]} scale={[1.08, 1, 0.85]} castShadow>
              <cylinderGeometry args={[0.175, 0.295, 0.24, 24]} />
              <meshStandardMaterial color={shirtColor} roughness={0.68} />
            </mesh>
            <mesh position={[0, -0.165, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.08, 0.85, 1]}>
              <torusGeometry args={[0.295, 0.014, 10, 28]} />
              <meshStandardMaterial color="#f59e0b" metalness={0.55} roughness={0.35} />
            </mesh>
            {/* Delicate gold beaded necklace around collar */}
            {[-0.075, -0.04, 0, 0.04, 0.075].map((x, i) => (
              <mesh
                key={i}
                position={[x, 0.445 - Math.cos(x * 12) * 0.018, 0.14 - Math.abs(x) * 0.22]}
              >
                <sphereGeometry args={[0.014, 8, 8]} />
                <meshStandardMaterial color="#fbbf24" metalness={0.78} roughness={0.22} />
              </mesh>
            ))}
          </group>
        )}

        {/* Rounded Collar / Neckline Trim */}
        <mesh position={[0, 0.495, 0.02]} rotation={[Math.PI / 2, 0, 0]} scale={[1.05, 0.82, 1]}>
          <torusGeometry args={[0.115, 0.022, 10, 22]} />
          <meshStandardMaterial color={trimColor} roughness={0.58} metalness={isFemale ? 0.3 : 0.05} />
        </mesh>
        {!isFemale && (
          <mesh position={[0, 0.36, 0.155]}>
            <capsuleGeometry args={[0.018, 0.18, 6, 8]} />
            <meshStandardMaterial color="#fef3c7" roughness={0.78} />
          </mesh>
        )}

        {/* Thief Loot Bag on Shoulder */}
        {showLootBag && safeBagScale > 0.01 && (
          <group position={[-0.31, 0.5, -0.16]} scale={safeBagScale}>
            <mesh castShadow>
              <sphereGeometry args={[0.22, 16, 14]} />
              <meshStandardMaterial color="#785233" roughness={0.92} />
            </mesh>
            <mesh position={[0.13, 0.1, 0.09]} rotation={[0, 0, 0.8]}>
              <cylinderGeometry args={[0.045, 0.075, 0.15, 10]} />
              <meshStandardMaterial color="#5c3d24" roughness={0.92} />
            </mesh>
            <mesh position={[0, 0.05, 0.21]}>
              <sphereGeometry args={[0.06, 10, 10]} />
              <meshStandardMaterial color="#fbbf24" metalness={0.6} roughness={0.3} />
            </mesh>
          </group>
        )}

        {/* Folded Chit Glued Precisely Between Both Hands */}
        {holdingChit && animationState === 'idle' && (
          <group ref={heldChitRef} rotation={[-0.62, 0, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.17, 0.026, 0.125]} />
              <meshStandardMaterial color="#fdf6e3" roughness={0.85} />
            </mesh>
            <mesh position={[0, 0.014, 0]}>
              <boxGeometry args={[0.16, 0.004, 0.012]} />
              <meshStandardMaterial color="#dfd0ae" roughness={0.9} />
            </mesh>
          </group>
        )}

        {/* Live Remote Shuffler Hands & Rattling Chits */}
        {showHandsBundle && (
          <RemoteShuffledChitsBundle
            skinTone={skinColor}
            energy={animationState === 'shaking' ? Math.max(0.08, shakeIntensity) : 0}
            accel={shakeAccel}
          />
        )}

        {/* ===== LEFT ARM RIG (Smooth Rounded Capsules) ===== */}
        <group ref={leftArmRef} name="avatar_arm_left" position={[-shoulderX, 0.43, 0]}>
          {/* Shoulder sphere */}
          <mesh castShadow>
            <sphereGeometry args={[isFemale ? 0.072 : 0.082, 14, 12]} />
            <meshStandardMaterial color={shirtColor} roughness={0.68} />
          </mesh>
          {/* Upper sleeve */}
          <mesh position={[0, -0.1, 0]} castShadow>
            <capsuleGeometry args={[isFemale ? 0.058 : 0.066, 0.14, 8, 12]} />
            <meshStandardMaterial color={shirtColor} roughness={0.68} />
          </mesh>
          {/* Forearm */}
          <mesh position={[0, -0.27, 0]} castShadow>
            <capsuleGeometry args={[isFemale ? 0.048 : 0.054, 0.14, 8, 12]} />
            <meshStandardMaterial color={skinColor} roughness={0.62} />
          </mesh>
          {/* Rounded Hand */}
          <mesh position={[0, -0.4, 0]} castShadow>
            <sphereGeometry args={[isFemale ? 0.062 : 0.068, 14, 12]} />
            <meshStandardMaterial color={skinColor} roughness={0.62} />
          </mesh>
        </group>

        {/* ===== RIGHT ARM RIG ===== */}
        <group ref={rightArmRef} name="avatar_arm_right" position={[shoulderX, 0.43, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[isFemale ? 0.072 : 0.082, 14, 12]} />
            <meshStandardMaterial color={shirtColor} roughness={0.68} />
          </mesh>
          <mesh position={[0, -0.1, 0]} castShadow>
            <capsuleGeometry args={[isFemale ? 0.058 : 0.066, 0.14, 8, 12]} />
            <meshStandardMaterial color={shirtColor} roughness={0.68} />
          </mesh>
          <mesh position={[0, -0.27, 0]} castShadow>
            <capsuleGeometry args={[isFemale ? 0.048 : 0.054, 0.14, 8, 12]} />
            <meshStandardMaterial color={skinColor} roughness={0.62} />
          </mesh>
          <mesh position={[0, -0.4, 0]} castShadow>
            <sphereGeometry args={[isFemale ? 0.062 : 0.068, 14, 12]} />
            <meshStandardMaterial color={skinColor} roughness={0.62} />
          </mesh>
          {animationState === 'aim' && (
            /* Exact R_x(+pi/2)*R_y(pi) cancels rightArm rotX(-pi/2) so barrel points STRAIGHT FORWARD (+Z), upright (+Y), grip seated inside hand! */
            <group position={[0, -0.5, 0.11]} rotation={[Math.PI / 2, Math.PI, 0]}>
              <RevolverMesh scale={0.82} />
            </group>
          )}
        </group>

        {/* ===== HEAD RIG (Smooth Stylized Rounded Head) ===== */}
        <group ref={headRef} name="avatar_head" position={[0, 0.55, 0]}>
          {/* Smooth Neck */}
          <mesh position={[0, 0.03, 0]}>
            <cylinderGeometry args={[0.068, 0.082, 0.11, 14]} />
            <meshStandardMaterial color={skinColor} roughness={0.64} />
          </mesh>

          <group position={[0, 0.255, 0]}>
            {/* Smooth oval head */}
            <mesh scale={[0.98, 1.04, 0.94]} castShadow receiveShadow>
              <sphereGeometry args={[0.218, 28, 24]} />
              <meshStandardMaterial color={skinColor} roughness={0.6} />
            </mesh>
            {/* Cute rounded ears */}
            <mesh position={[-0.21, -0.015, -0.01]} scale={[0.6, 1, 0.72]} castShadow>
              <sphereGeometry args={[0.052, 12, 10]} />
              <meshStandardMaterial color={skinColor} roughness={0.62} />
            </mesh>
            <mesh position={[0.21, -0.015, -0.01]} scale={[0.6, 1, 0.72]} castShadow>
              <sphereGeometry args={[0.052, 12, 10]} />
              <meshStandardMaterial color={skinColor} roughness={0.62} />
            </mesh>
            {/* Tiny rounded button nose */}
            <mesh position={[0, -0.022, 0.205]} scale={[0.95, 0.85, 0.82]}>
              <sphereGeometry args={[0.032, 12, 10]} />
              <meshStandardMaterial color={skinColor} roughness={0.58} />
            </mesh>
            {/* Soft rosy cheeks */}
            <mesh position={[-0.125, -0.045, 0.165]} scale={[1.2, 0.75, 0.4]}>
              <sphereGeometry args={[0.036, 10, 8]} />
              <meshStandardMaterial
                color="#fb7185"
                transparent
                opacity={isFemale ? 0.42 : 0.2}
                roughness={0.85}
              />
            </mesh>
            <mesh position={[0.125, -0.045, 0.165]} scale={[1.2, 0.75, 0.4]}>
              <sphereGeometry args={[0.036, 10, 8]} />
              <meshStandardMaterial
                color="#fb7185"
                transparent
                opacity={isFemale ? 0.42 : 0.2}
                roughness={0.85}
              />
            </mesh>

            {/* Facial Expression Layer */}
            <group name="avatar_face_expressions">
              {/* Left & Right Glossy Stylized Eyes */}
              {[
                { ref: leftEyeRef, x: -0.078, side: -1 },
                { ref: rightEyeRef, x: 0.078, side: 1 },
              ].map((eye) => (
                <group key={eye.side} ref={eye.ref} position={[eye.x, 0.038, 0.184]}>
                  <mesh scale={[1, 1.05, 0.55]}>
                    <sphereGeometry args={[0.038, 16, 12]} />
                    <meshStandardMaterial color="#f8fafc" roughness={0.25} />
                  </mesh>
                  <mesh position={[0, -0.004, 0.017]} scale={[1, 1.08, 0.55]}>
                    <sphereGeometry args={[0.023, 14, 12]} />
                    <meshStandardMaterial color="#18181b" roughness={0.12} />
                  </mesh>
                  {/* Sparkle catchlight */}
                  <mesh position={[0.009, 0.009, 0.027]}>
                    <sphereGeometry args={[0.007, 8, 8]} />
                    <meshBasicMaterial color="#ffffff" />
                  </mesh>
                  {/* Eyelashes for female characters */}
                  {isFemale && (
                    <mesh position={[eye.side * 0.028, 0.024, 0.014]} rotation={[0, 0, -eye.side * 0.45]}>
                      <capsuleGeometry args={[0.006, 0.026, 4, 6]} />
                      <meshStandardMaterial color="#18181b" roughness={0.5} />
                    </mesh>
                  )}
                </group>
              ))}

              {/* Smooth Rounded Eyebrows */}
              <mesh
                position={[-0.078, browHeight, 0.188]}
                rotation={[0, 0, Math.PI / 2 + browTilt]}
              >
                <capsuleGeometry args={[0.011, 0.056, 6, 8]} />
                <meshStandardMaterial color={hairColor} roughness={0.85} />
              </mesh>
              <mesh
                position={[0.078, browHeight, 0.188]}
                rotation={[0, 0, Math.PI / 2 + (expression === 'smirk' ? 0.12 : -browTilt)]}
              >
                <capsuleGeometry args={[0.011, 0.056, 6, 8]} />
                <meshStandardMaterial color={hairColor} roughness={0.85} />
              </mesh>

              {/* Expressive Mouth */}
              {expression === 'shocked' ? (
                <mesh position={[0, -0.095, 0.185]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.04, 0.04, 0.022, 16]} />
                  <meshStandardMaterial color="#7f1d1d" roughness={0.55} />
                </mesh>
              ) : expression === 'laugh' ? (
                <mesh position={[0, -0.094, 0.186]} rotation={[0, 0, Math.PI]}>
                  <torusGeometry args={[0.046, 0.015, 8, 16, Math.PI]} />
                  <meshStandardMaterial color="#991b1b" roughness={0.55} />
                </mesh>
              ) : expression === 'smirk' || expression === 'thief' ? (
                <mesh position={[0.016, -0.092, 0.188]} rotation={[0, 0, Math.PI / 2 + 0.25]}>
                  <capsuleGeometry args={[0.011, 0.07, 6, 8]} />
                  <meshStandardMaterial color="#451a03" roughness={0.65} />
                </mesh>
              ) : expression === 'nervous' ? (
                <mesh position={[0, -0.106, 0.186]} rotation={[0, 0, 0]}>
                  <torusGeometry args={[0.036, 0.01, 8, 14, Math.PI]} />
                  <meshStandardMaterial color="#451a03" roughness={0.65} />
                </mesh>
              ) : expression === 'happy' ? (
                <mesh position={[0, -0.086, 0.186]} rotation={[0, 0, Math.PI]}>
                  <torusGeometry args={[0.042, 0.012, 8, 16, Math.PI]} />
                  <meshStandardMaterial color="#7f1d1d" roughness={0.5} />
                </mesh>
              ) : (
                <mesh position={[0, -0.096, 0.188]} rotation={[0, 0, Math.PI / 2]}>
                  <capsuleGeometry args={[0.01, 0.056, 6, 8]} />
                  <meshStandardMaterial color="#5c2b1e" roughness={0.65} />
                </mesh>
              )}

              {expression === 'nervous' && (
                <mesh position={[0.198, 0.09, 0.115]} scale={[0.85, 1.3, 0.85]}>
                  <sphereGeometry args={[0.03, 10, 10]} />
                  <meshStandardMaterial color="#38bdf8" roughness={0.12} metalness={0.1} />
                </mesh>
              )}
            </group>

            {/* Sliding Bandit Mask for Thief Transformation */}
            {(showThiefMask || expression === 'thief') && (
              <mesh position={[0, maskY, 0.06]} scale={[1.03, 0.3, 0.99]}>
                <sphereGeometry args={[0.218, 24, 14]} />
                <meshStandardMaterial color="#111827" roughness={0.8} />
              </mesh>
            )}

            {/* Spinning Dizzy Stars on Knockout */}
            {animationState === 'knockout' && <DizzyStars />}

            <SmoothHairMesh style={config.hairStyle} color={hairColor} />
            <SmoothAccessoryMesh
              accessory={config.accessory}
              hairColor={hairColor}
              isFemale={isFemale}
            />
          </group>
        </group>
      </group>
    </group>
  );
}

function SmoothHairMesh({
  style,
  color,
}: {
  style: AvatarConfig['hairStyle'];
  color: string;
}) {
  if (style === 'bald') return null;

  return (
    <group name="avatar_hair">
      {/* Smooth curved hair dome covering upper-back scalp */}
      <mesh position={[0, 0.08, -0.03]} scale={[1.02, 0.95, 1.0]} castShadow>
        <sphereGeometry args={[0.222, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
        <meshStandardMaterial color={color} roughness={0.82} />
      </mesh>
      {/* Back hairline smooth round fill */}
      <mesh position={[0, -0.02, -0.105]} scale={[0.98, 0.88, 0.65]} castShadow>
        <sphereGeometry args={[0.21, 20, 16]} />
        <meshStandardMaterial color={color} roughness={0.82} />
      </mesh>

      {style === 'short' && (
        <mesh position={[0, 0.16, 0.11]} rotation={[0.45, 0, 0]} scale={[1.5, 0.55, 0.7]} castShadow>
          <sphereGeometry args={[0.11, 14, 10]} />
          <meshStandardMaterial color={color} roughness={0.82} />
        </mesh>
      )}

      {style === 'spiky' && (
        <>
          {[-0.09, 0, 0.09].map((x, i) => (
            <mesh
              key={i}
              position={[x, 0.27 + (i === 1 ? 0.02 : 0), 0.05]}
              rotation={[0.28, 0, -x * 2.1]}
              castShadow
            >
              <coneGeometry args={[0.062, 0.16, 10]} />
              <meshStandardMaterial color={color} roughness={0.82} />
            </mesh>
          ))}
        </>
      )}

      {style === 'curly' && (
        <>
          {[-0.14, -0.05, 0.05, 0.14].map((x, i) => (
            <mesh key={i} position={[x, 0.21, 0.06]} castShadow>
              <sphereGeometry args={[0.092, 12, 10]} />
              <meshStandardMaterial color={color} roughness={0.88} />
            </mesh>
          ))}
          {[-0.18, 0.18].map((x, i) => (
            <mesh key={`s-${i}`} position={[x, 0.11, 0]} castShadow>
              <sphereGeometry args={[0.088, 12, 10]} />
              <meshStandardMaterial color={color} roughness={0.88} />
            </mesh>
          ))}
        </>
      )}

      {style === 'bun' && (
        <group>
          <mesh position={[0, 0.08, -0.25]} castShadow>
            <sphereGeometry args={[0.115, 16, 14]} />
            <meshStandardMaterial color={color} roughness={0.82} />
          </mesh>
          <mesh position={[-0.075, 0.14, 0.13]} rotation={[0, 0, 0.35]} scale={[1.2, 0.52, 0.65]}>
            <sphereGeometry args={[0.09, 12, 10]} />
            <meshStandardMaterial color={color} roughness={0.82} />
          </mesh>
          <mesh position={[0.075, 0.14, 0.13]} rotation={[0, 0, -0.35]} scale={[1.2, 0.52, 0.65]}>
            <sphereGeometry args={[0.09, 12, 10]} />
            <meshStandardMaterial color={color} roughness={0.82} />
          </mesh>
        </group>
      )}

      {style === 'ponytail' && (
        <group>
          <mesh position={[0, 0.08, -0.23]} rotation={[0.45, 0, 0]}>
            <torusGeometry args={[0.06, 0.018, 8, 16]} />
            <meshStandardMaterial color="#f59e0b" roughness={0.4} />
          </mesh>
          <mesh position={[0, -0.07, -0.28]} rotation={[0.32, 0, 0]} castShadow>
            <capsuleGeometry args={[0.068, 0.24, 10, 14]} />
            <meshStandardMaterial color={color} roughness={0.82} />
          </mesh>
        </group>
      )}

      {style === 'long' && (
        <group>
          {/* Flowing back curtain */}
          <mesh position={[0, -0.15, -0.15]} scale={[1.38, 1, 0.45]} castShadow>
            <capsuleGeometry args={[0.16, 0.24, 10, 18]} />
            <meshStandardMaterial color={color} roughness={0.82} />
          </mesh>
          {/* Face-framing side locks */}
          {[-0.19, 0.19].map((x, i) => (
            <mesh key={i} position={[x, -0.08, 0.06]} castShadow>
              <capsuleGeometry args={[0.055, 0.26, 8, 12]} />
              <meshStandardMaterial color={color} roughness={0.82} />
            </mesh>
          ))}
          {/* Side-parted smooth bangs */}
          <mesh position={[-0.08, 0.15, 0.13]} rotation={[0.2, 0, 0.35]} scale={[1.25, 0.52, 0.68]}>
            <sphereGeometry args={[0.095, 14, 10]} />
            <meshStandardMaterial color={color} roughness={0.82} />
          </mesh>
          <mesh position={[0.08, 0.15, 0.13]} rotation={[0.2, 0, -0.35]} scale={[1.25, 0.52, 0.68]}>
            <sphereGeometry args={[0.095, 14, 10]} />
            <meshStandardMaterial color={color} roughness={0.82} />
          </mesh>
        </group>
      )}

      {style === 'braid' && (
        <group>
          {/* Sculpted South Indian jada/braid beads */}
          {[0, 1, 2, 3, 4].map((i) => (
            <mesh
              key={i}
              position={[0, 0.02 - i * 0.095, -0.22 - i * 0.015]}
              scale={[1 - i * 0.06, 0.92, 0.9]}
              castShadow
            >
              <sphereGeometry args={[0.072, 12, 10]} />
              <meshStandardMaterial color={color} roughness={0.82} />
            </mesh>
          ))}
          {/* Gold tassel / kunjalam */}
          <mesh position={[0, -0.44, -0.29]}>
            <coneGeometry args={[0.052, 0.11, 10]} />
            <meshStandardMaterial color="#f59e0b" metalness={0.55} roughness={0.35} />
          </mesh>
        </group>
      )}

      {style === 'bob' && (
        <group>
          {[-0.195, 0.195].map((x, i) => (
            <mesh key={i} position={[x, -0.02, 0.02]} scale={[0.72, 1.05, 1.1]} castShadow>
              <capsuleGeometry args={[0.072, 0.18, 8, 12]} />
              <meshStandardMaterial color={color} roughness={0.82} />
            </mesh>
          ))}
          <mesh position={[0, 0.16, 0.12]} rotation={[0.25, 0, 0]} scale={[1.65, 0.5, 0.65]}>
            <sphereGeometry args={[0.1, 14, 10]} />
            <meshStandardMaterial color={color} roughness={0.82} />
          </mesh>
        </group>
      )}
    </group>
  );
}

function SmoothAccessoryMesh({
  accessory,
  hairColor,
  isFemale,
}: {
  accessory: AvatarConfig['accessory'];
  hairColor: string;
  isFemale: boolean;
}) {
  if (accessory === 'none') return null;

  if (accessory === 'glasses' || accessory === 'sunglasses') {
    const isShades = accessory === 'sunglasses';
    return (
      <group position={[0, 0.038, 0.212]}>
        {[-0.082, 0.082].map((x, i) => (
          <group key={i} position={[x, 0, 0]}>
            <mesh>
              <torusGeometry args={[0.054, 0.009, 8, 22]} />
              <meshStandardMaterial
                color={isShades ? '#0f172a' : '#d97706'}
                metalness={0.65}
                roughness={0.28}
              />
            </mesh>
            <mesh>
              <circleGeometry args={[0.052, 20]} />
              <meshStandardMaterial
                color={isShades ? '#0f172a' : '#e0f2fe'}
                transparent={!isShades}
                opacity={isShades ? 0.94 : 0.3}
                roughness={0.1}
                metalness={isShades ? 0.55 : 0.1}
              />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 0.006, 0]} rotation={[0, 0, Math.PI / 2]}>
          <capsuleGeometry args={[0.008, 0.045, 4, 8]} />
          <meshStandardMaterial
            color={isShades ? '#111827' : '#d97706'}
            metalness={0.65}
            roughness={0.28}
          />
        </mesh>
      </group>
    );
  }

  if (accessory === 'cap') {
    return (
      <group position={[0, 0.19, 0]}>
        <mesh scale={[1.04, 0.55, 1.04]} castShadow>
          <sphereGeometry args={[0.215, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
          <meshStandardMaterial color="#1d4ed8" roughness={0.68} />
        </mesh>
        <mesh position={[0, 0.005, 0.21]} rotation={[0.08, 0, 0]} scale={[1.15, 0.2, 0.9]} castShadow>
          <sphereGeometry args={[0.13, 18, 10]} />
          <meshStandardMaterial color="#1e3a8a" roughness={0.68} />
        </mesh>
      </group>
    );
  }

  if (accessory === 'crown_hat') {
    return (
      <group position={[0, 0.23, 0]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.165, 0.195, 0.11, 18]} />
          <meshStandardMaterial color="#f59e0b" metalness={0.7} roughness={0.25} />
        </mesh>
        {[0, 1, 2, 3, 4].map((i) => {
          const a = (i / 5) * Math.PI * 2;
          return (
            <mesh key={i} position={[Math.sin(a) * 0.155, 0.09, Math.cos(a) * 0.155]}>
              <coneGeometry args={[0.04, 0.09, 8]} />
              <meshStandardMaterial color="#fbbf24" metalness={0.72} roughness={0.22} />
            </mesh>
          );
        })}
      </group>
    );
  }

  if (accessory === 'mustache') {
    return (
      <group position={[0, -0.06, 0.205]}>
        <mesh position={[-0.045, 0, 0]} rotation={[0, 0, Math.PI / 2 - 0.22]}>
          <capsuleGeometry args={[0.016, 0.068, 6, 10]} />
          <meshStandardMaterial color={hairColor} roughness={0.88} />
        </mesh>
        <mesh position={[0.045, 0, 0]} rotation={[0, 0, Math.PI / 2 + 0.22]}>
          <capsuleGeometry args={[0.016, 0.068, 6, 10]} />
          <meshStandardMaterial color={hairColor} roughness={0.88} />
        </mesh>
      </group>
    );
  }

  if (accessory === 'bindi_earrings') {
    return (
      <group>
        {/* Traditional red bindi */}
        <mesh position={[0, 0.105, 0.202]}>
          <sphereGeometry args={[0.016, 12, 10]} />
          <meshStandardMaterial color="#dc2626" roughness={0.4} />
        </mesh>
        {/* Gold jhumka earrings */}
        {[-0.22, 0.22].map((x, i) => (
          <group key={i} position={[x, -0.075, 0]}>
            <mesh>
              <sphereGeometry args={[0.018, 10, 10]} />
              <meshStandardMaterial color="#f59e0b" metalness={0.75} roughness={0.25} />
            </mesh>
            <mesh position={[0, -0.032, 0]}>
              <coneGeometry args={[0.028, 0.042, 12]} />
              <meshStandardMaterial color="#fbbf24" metalness={0.78} roughness={0.22} />
            </mesh>
          </group>
        ))}
      </group>
    );
  }

  if (accessory === 'flowers') {
    return (
      <group>
        {/* Mallipoo (jasmine) garland across the back hair */}
        {[-0.11, -0.055, 0, 0.055, 0.11].map((x, i) => (
          <mesh
            key={i}
            position={[x, 0.12 - Math.abs(x) * 0.25, -0.205 + Math.abs(x) * 0.15]}
          >
            <sphereGeometry args={[0.034, 12, 10]} />
            <meshStandardMaterial color="#fffbeb" roughness={0.7} />
          </mesh>
        ))}
        {/* Tiny matching bindi if female */}
        {isFemale && (
          <mesh position={[0, 0.105, 0.202]}>
            <sphereGeometry args={[0.015, 10, 10]} />
            <meshStandardMaterial color="#e11d48" roughness={0.4} />
          </mesh>
        )}
      </group>
    );
  }

  return null;
}
