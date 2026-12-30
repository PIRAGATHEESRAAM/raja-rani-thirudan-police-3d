import { Suspense, useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Html, OrbitControls } from '@react-three/drei';
import {
  CuboidCollider,
  CylinderCollider,
  Physics,
  RigidBody,
} from '@react-three/rapier';
import {
  AdditiveBlending,
  CatmullRomCurve3,
  DoubleSide,
  Euler,
  Object3D,
  Quaternion,
  TubeGeometry,
  Vector3,
} from 'three';
import {
  CHIT_HALF_HEIGHT,
  getRoleById,
  getSeatPose,
  TABLE_RADIUS,
  TABLE_TOP_Y,
  type AvatarConfig,
  type ChitScatterPayload,
  type ChitState,
  type EmoteType,
  type GamePhase,
  type Player,
  type ShakeState,
  type ShowdownResult,
} from '@raja-rani/shared';
import { Avatar3D } from '../avatar/Avatar3D.tsx';
import type {
  AvatarAnimationState,
  AvatarExpression,
} from '../avatar/ProceduralAvatar.tsx';
import { ChairMesh } from './ChairMesh.tsx';
import { PoliceRevolverRig } from './PoliceRevolverRig.tsx';
import { ShufflerHands, type LiveShakeSnapshot } from './ShufflerHands.tsx';
import { TableChits } from './TableChits.tsx';
import { TableMesh } from './TableMesh.tsx';

export type TabletopViewMode = 'overview' | 'pov';

const EMOTE_META: Record<
  EmoteType,
  { emoji: string; label: string; expr: AvatarExpression; anim: AvatarAnimationState }
> = {
  innocent: { emoji: '😇', label: 'Innocent!', expr: 'happy', anim: 'idle' },
  sweat: { emoji: '😰', label: 'Sweating...', expr: 'nervous', anim: 'idle' },
  smirk: { emoji: '😏', label: 'Heh...', expr: 'smirk', anim: 'idle' },
  laugh: { emoji: '😂', label: 'Haha!', expr: 'laugh', anim: 'celebrate' },
  point: { emoji: '👉', label: "It's them!", expr: 'neutral', anim: 'point' },
};

export interface TabletopSceneProps {
  players: Player[];
  phase?: GamePhase;
  chits?: ChitState[];
  shakeState?: ShakeState | null;
  fallbackSeatCount?: number;
  localPlayerId?: string | null;
  localSkinTone?: string;
  localShirtColor?: string;
  shufflerPlayerId?: string | null;
  rajaPlayerId?: string | null;
  policePlayerId?: string | null;
  policeTargetPlayerId?: string | null;
  lastShowdown?: ShowdownResult | null;
  showdownElapsed?: number;
  lastShotAt?: number;
  povSeatIndex?: number;
  viewMode: TabletopViewMode;
  dropSeed: number;
  showNameplates?: boolean;
  localHolding?: boolean;
  localShaking?: boolean;
  localShakeIntensity?: number;
  localAcceleration?: { x: number; y: number; z: number };
  liveShakeRef?: MutableRefObject<LiveShakeSnapshot>;
  isHandsOpening?: boolean;
  tossTrigger?: number;
  tossEnergy?: number;
  canClaimChit?: boolean;
  isLocalPoliceAiming?: boolean;
  onSyncChits?: (payload: ChitScatterPayload) => void;
  onClaimChit?: (chitId: string) => void;
  onSelectSuspect?: (playerId: string) => void;
  onCrosshairTargetChange?: (playerId: string | null) => void;
}

function PreviewDemoChit({
  position,
  rotationY,
  color,
}: {
  position: [number, number, number];
  rotationY: number;
  color: string;
}) {
  return (
    <RigidBody
      colliders={false}
      position={position}
      rotation={[0, rotationY, 0]}
      restitution={0.22}
      friction={0.82}
      linearDamping={0.85}
      angularDamping={1.2}
    >
      <CuboidCollider args={[0.12, CHIT_HALF_HEIGHT, 0.09]} />
      <mesh castShadow receiveShadow>
        <boxGeometry args={[0.24, 0.038, 0.18]} />
        <meshStandardMaterial color={color} roughness={0.84} metalness={0.02} />
      </mesh>
      <mesh position={[0, 0.021, 0]}>
        <boxGeometry args={[0.22, 0.004, 0.016]} />
        <meshStandardMaterial color="#e0cca6" roughness={0.9} />
      </mesh>
    </RigidBody>
  );
}

/**
 * Interactive camera rig:
 * - Overview mode: full 360° OrbitControls around the table.
 * - POV mode: seated at player's exact chair, AND supports smooth touch/mouse
 *   drag-to-look (±140° left/right, up/down) so players can look directly at
 *   neighbors, watch the shuffler's shaking hands, or look down at table chits!
 * - Showdown cinematic: temporary smooth camera pan to thief/innocent.
 */
function SeatCameraRig({
  viewMode,
  seatIndex,
  totalSeats,
  enableTiltDown,
  focusWorldPos,
  cinematicCameraPos,
}: {
  viewMode: TabletopViewMode;
  seatIndex: number;
  totalSeats: number;
  enableTiltDown?: boolean;
  focusWorldPos?: [number, number, number] | null;
  cinematicCameraPos?: [number, number, number] | null;
}) {
  const { camera, gl } = useThree();
  const targetPos = useMemo(() => new Vector3(), []);
  const lookTarget = useMemo(() => new Vector3(), []);
  const smoothLook = useRef(new Vector3(0, TABLE_TOP_Y + 0.22, 0));
  const lookEuler = useMemo(() => new Euler(0, 0, 0, 'YXZ'), []);
  const lookQuat = useMemo(() => new Quaternion(), []);

  // User drag offsets relative to their seat's natural facing direction
  const dragRef = useRef({
    dragging: false,
    pointerId: -1,
    lastX: 0,
    lastY: 0,
    yawOffset: 0,
    pitchOffset: 0,
    lastSeatKey: '',
    autoFocusPos: null as string | null,
  });

  const pose = useMemo(
    () => getSeatPose(seatIndex, Math.max(4, totalSeats)),
    [seatIndex, totalSeats],
  );

  // Reset head look smoothly when switching seats or entering POV
  useEffect(() => {
    const key = `${viewMode}:${seatIndex}:${totalSeats}`;
    if (viewMode === 'pov' && dragRef.current.lastSeatKey !== key) {
      dragRef.current.yawOffset = 0;
      dragRef.current.pitchOffset = enableTiltDown ? -0.42 : -0.22;
      dragRef.current.lastSeatKey = key;
    }
  }, [viewMode, seatIndex, totalSeats, enableTiltDown]);

  // Adjust gentle pitch hint when switching into unfolding/table focus
  useEffect(() => {
    if (viewMode !== 'pov' || dragRef.current.dragging) return;
    if (enableTiltDown && dragRef.current.pitchOffset > -0.35) {
      dragRef.current.pitchOffset = -0.4;
    }
  }, [enableTiltDown, viewMode]);

  // When Police clicks a target button, gently aim yaw toward that suspect once
  useEffect(() => {
    if (viewMode !== 'pov' || !focusWorldPos || cinematicCameraPos) {
      dragRef.current.autoFocusPos = null;
      return;
    }
    const sig = focusWorldPos.map((n) => n.toFixed(2)).join(',');
    if (dragRef.current.autoFocusPos === sig) return;
    dragRef.current.autoFocusPos = sig;

    const seatX = pose.x * 0.92;
    const seatZ = pose.z * 0.92;
    const dx = focusWorldPos[0] - seatX;
    const dy = focusWorldPos[1] - 1.56;
    const dz = focusWorldPos[2] - seatZ;
    const desiredYaw = Math.atan2(-dx, -dz);
    const baseYaw = pose.facingYaw + Math.PI;
    let deltaYaw = desiredYaw - baseYaw;
    while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
    while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;
    dragRef.current.yawOffset = Math.max(-2.45, Math.min(2.45, deltaYaw));
    dragRef.current.pitchOffset = Math.max(
      -0.85,
      Math.min(0.35, Math.atan2(dy, Math.hypot(dx, dz))),
    );
  }, [focusWorldPos, viewMode, pose.x, pose.z, pose.facingYaw, cinematicCameraPos]);

  // Continuous touch/pointer drag listeners on WebGL canvas (never drops when finger pauses!)
  useEffect(() => {
    if (viewMode !== 'pov' || cinematicCameraPos) return;
    const dom = gl.domElement;
    dom.style.touchAction = 'none';

    const startDrag = (id: number, x: number, y: number) => {
      dragRef.current.dragging = true;
      dragRef.current.pointerId = id;
      dragRef.current.lastX = x;
      dragRef.current.lastY = y;
    };

    const moveDrag = (x: number, y: number) => {
      const dx = x - dragRef.current.lastX;
      const dy = y - dragRef.current.lastY;
      dragRef.current.lastX = x;
      dragRef.current.lastY = y;

      const sensitivity = 0.0056;
      // Natural grab-and-drag polarity matching OrbitControls & mobile touch scrolling
      dragRef.current.yawOffset = Math.max(
        -2.45,
        Math.min(2.45, dragRef.current.yawOffset + dx * sensitivity),
      );
      dragRef.current.pitchOffset = Math.max(
        -0.9,
        Math.min(0.38, dragRef.current.pitchOffset + dy * sensitivity),
      );
    };

    const endDrag = (id?: number) => {
      if (id === undefined || id === dragRef.current.pointerId) {
        dragRef.current.dragging = false;
        dragRef.current.pointerId = -1;
      }
    };

    // Dedicated touch events with preventDefault stop Android WebView from cancelling held drags!
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      startDrag(t.identifier, t.clientX, t.clientY);
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      e.preventDefault();
      const t = e.touches[0];
      if (!dragRef.current.dragging || dragRef.current.pointerId !== t.identifier) {
        // Re-sync cleanly if finger stayed down after any pause or browser interruption
        startDrag(t.identifier, t.clientX, t.clientY);
        return;
      }
      moveDrag(t.clientX, t.clientY);
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length === 0) endDrag();
    };

    // Mouse / stylus fallback for desktop
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || !e.isPrimary) return;
      startDrag(e.pointerId, e.clientX, e.clientY);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (e.buttons === 0) {
        endDrag(e.pointerId);
        return;
      }
      if (!dragRef.current.dragging || e.pointerId !== dragRef.current.pointerId) {
        startDrag(e.pointerId, e.clientX, e.clientY);
        return;
      }
      moveDrag(e.clientX, e.clientY);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      endDrag(e.pointerId);
    };

    dom.addEventListener('touchstart', onTouchStart, { passive: true });
    dom.addEventListener('touchmove', onTouchMove, { passive: false });
    dom.addEventListener('touchend', onTouchEnd, { passive: true });
    dom.addEventListener('touchcancel', onTouchEnd, { passive: true });
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      dom.removeEventListener('touchstart', onTouchStart);
      dom.removeEventListener('touchmove', onTouchMove);
      dom.removeEventListener('touchend', onTouchEnd);
      dom.removeEventListener('touchcancel', onTouchEnd);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dragRef.current.dragging = false;
    };
  }, [gl.domElement, viewMode, cinematicCameraPos]);

  useFrame((_, delta) => {
    const t = Math.min(1, delta * 4.5);

    if (cinematicCameraPos && focusWorldPos) {
      targetPos.set(cinematicCameraPos[0], cinematicCameraPos[1], cinematicCameraPos[2]);
      lookTarget.set(focusWorldPos[0], focusWorldPos[1], focusWorldPos[2]);
      camera.position.lerp(targetPos, t);
      smoothLook.current.lerp(lookTarget, Math.min(1, delta * 5.2));
      camera.lookAt(smoothLook.current);
      return;
    }

    if (viewMode !== 'pov') return;

    // Position player's eyes right at their chair seat
    targetPos.set(pose.x * 0.92, 1.56, pose.z * 0.92);
    camera.position.lerp(targetPos, Math.min(1, delta * 6.5));

    // Apply player's drag-to-look head rotation (base facing is toward table center)
    const baseYaw = pose.facingYaw + Math.PI;
    lookEuler.set(dragRef.current.pitchOffset, baseYaw + dragRef.current.yawOffset, 0, 'YXZ');
    lookQuat.setFromEuler(lookEuler);
    camera.quaternion.slerp(lookQuat, Math.min(1, delta * 12));
  });

  if (viewMode === 'pov' || cinematicCameraPos) {
    return null;
  }

  return (
    <OrbitControls
      enablePan={false}
      minDistance={2.8}
      maxDistance={17.5}
      minPolarAngle={Math.PI / 7}
      maxPolarAngle={Math.PI / 2.18}
      autoRotate={totalSeats === 0}
      autoRotateSpeed={0.35}
      target={[0, TABLE_TOP_Y + 0.2, 0]}
    />
  );
}

/** Invisible containment ring of wall colliders around the table rim so chits never fall off */
function TableRimWalls() {
  const segments = 12;
  const r = TABLE_RADIUS - 0.06;
  const wallWidth = (2 * Math.PI * r) / segments + 0.08;
  return (
    <RigidBody type="fixed" friction={0.3} restitution={0.35} colliders={false}>
      {Array.from({ length: segments }).map((_, i) => {
        const angle = (i / segments) * Math.PI * 2;
        return (
          <CuboidCollider
            key={i}
            position={[Math.sin(angle) * r, TABLE_TOP_Y + 0.35, Math.cos(angle) * r]}
            rotation={[0, angle, 0]}
            args={[wallWidth / 2, 0.45, 0.05]}
          />
        );
      })}
    </RigidBody>
  );
}

/**
 * Grounded curved brass floor-arc pendant lamp directly over the table.
 * - Zero floating cord at ANY zoom-out distance or angle!
 * - Real overhead SpotLight + warm PointLight + subtle volumetric light beam
 *   cast ALL crisp table, chit, and chair shadows straight from the lamp itself!
 */
function OverheadArchLamp() {
  const spotTarget = useMemo(() => {
    const obj = new Object3D();
    obj.position.set(0, TABLE_TOP_Y, 0);
    return obj;
  }, []);

  const archGeometry = useMemo(() => {
    const curve = new CatmullRomCurve3([
      new Vector3(0, 0.14, -4.55),
      new Vector3(0, 2.2, -4.55),
      new Vector3(0, 3.85, -4.25),
      new Vector3(0, 4.42, -2.55),
      new Vector3(0, 4.25, -0.75),
      new Vector3(0, 3.65, 0),
    ]);
    return new TubeGeometry(curve, 44, 0.048, 12, false);
  }, []);

  useEffect(() => {
    return () => {
      archGeometry.dispose();
    };
  }, [archGeometry]);

  return (
    <group name="grounded_arch_lamp">
      {/* World-space target at exact center of the tabletop */}
      <primitive object={spotTarget} />
      {/* Weighted floor base planted squarely behind the circle of chairs */}
      <mesh position={[0, 0.07, -4.55]} castShadow receiveShadow>
        <cylinderGeometry args={[0.48, 0.56, 0.14, 28]} />
        <meshStandardMaterial color="#2f1c10" metalness={0.55} roughness={0.42} />
      </mesh>
      <mesh position={[0, 0.16, -4.55]}>
        <cylinderGeometry args={[0.14, 0.22, 0.08, 20]} />
        <meshStandardMaterial color="#d49b38" metalness={0.78} roughness={0.28} />
      </mesh>

      {/* Curved brass arch arm supporting the pendant cleanly over table center */}
      <mesh geometry={archGeometry} castShadow>
        <meshStandardMaterial color="#c9933b" metalness={0.78} roughness={0.3} />
      </mesh>

      {/* Short pendant drop rod connecting arch end straight to lamp canopy */}
      <mesh position={[0, 3.4, 0]}>
        <cylinderGeometry args={[0.024, 0.024, 0.54, 10]} />
        <meshStandardMaterial color="#2d1d12" metalness={0.6} roughness={0.35} />
      </mesh>

      {/* Pendant Shade & Glowing Bulb directly above table center */}
      <group position={[0, 2.98, 0]}>
        <mesh position={[0, 0.16, 0]}>
          <cylinderGeometry args={[0.09, 0.11, 0.08, 16]} />
          <meshStandardMaterial color="#d49b38" metalness={0.8} roughness={0.26} />
        </mesh>
        {/* Outer metallic golden shade */}
        <mesh castShadow>
          <coneGeometry args={[0.58, 0.36, 28, 1, true]} />
          <meshStandardMaterial color="#c48a28" metalness={0.72} roughness={0.32} side={DoubleSide} />
        </mesh>
        {/* Warm bright inner reflector dome */}
        <mesh position={[0, -0.01, 0]}>
          <coneGeometry args={[0.55, 0.34, 24, 1, true]} />
          <meshBasicMaterial color="#ffe4a3" side={DoubleSide} />
        </mesh>
        {/* Glowing filament bulb */}
        <mesh position={[0, -0.08, 0]}>
          <sphereGeometry args={[0.145, 18, 16]} />
          <meshStandardMaterial
            color="#fff7d6"
            emissive="#ffcf6e"
            emissiveIntensity={3.6}
            toneMapped={false}
          />
        </mesh>

        {/* Subtle warm volumetric light cone pouring straight down onto the table */}
        <mesh position={[0, -1.16, 0]}>
          <coneGeometry args={[2.05, 2.18, 32, 1, true]} />
          <meshBasicMaterial
            color="#ffd88a"
            transparent
            opacity={0.048}
            depthWrite={false}
            side={DoubleSide}
            blending={AdditiveBlending}
          />
        </mesh>

        {/* REAL overhead SpotLight casting crisp shadows directly from the lamp! */}
        <spotLight
          position={[0, -0.06, 0]}
          target={spotTarget}
          intensity={26}
          distance={18}
          angle={1.12}
          penumbra={0.72}
          decay={1.4}
          color="#ffd993"
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-bias={-0.0005}
        />
        {/* Warm local bulb fill illuminating shade interior, faces & tabletop */}
        <pointLight
          position={[0, -0.18, 0]}
          intensity={7.5}
          distance={14}
          decay={1.45}
          color="#ffcc70"
        />
      </group>
    </group>
  );
}

function RoomEnvironment() {
  return (
    <group name="stylized_room">
      <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[3.8, 44]} />
        <meshStandardMaterial color="#7f1d1d" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.011, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[3.25, 3.45, 44]} />
        <meshStandardMaterial color="#d97706" roughness={0.92} />
      </mesh>
      <mesh position={[0, 8, 0]}>
        <cylinderGeometry args={[34, 34, 16, 36, 1, true]} />
        <meshStandardMaterial color="#3b2316" roughness={0.95} side={2} />
      </mesh>
      <OverheadArchLamp />
    </group>
  );
}

/**
 * Live FPS crosshair aim sensor for the Police player.
 * Casts the camera's forward look ray and locks onto whichever seated player
 * lies closest to dead-center under the crosshair inside a forgiving cone (~15°).
 */
function CrosshairAimSensor({
  enabled,
  players,
  localPlayerId,
  totalSeats,
  onTargetChange,
}: {
  enabled: boolean;
  players: Player[];
  localPlayerId?: string | null;
  totalSeats: number;
  onTargetChange?: (playerId: string | null) => void;
}) {
  const { camera } = useThree();
  const forward = useMemo(() => new Vector3(), []);
  const toPlayer = useMemo(() => new Vector3(), []);
  const lastIdRef = useRef<string | null>(null);
  const lastEmitRef = useRef(0);

  useFrame(() => {
    if (!enabled) {
      if (lastIdRef.current !== null) {
        lastIdRef.current = null;
        onTargetChange?.(null);
      }
      return;
    }

    camera.getWorldDirection(forward).normalize();
    let bestId: string | null = null;
    let bestDot = 0.962; // ~15.8° cone so phone swipe-aiming feels smooth and crisp

    for (const p of players) {
      if (p.id === localPlayerId) continue;
      const pose = getSeatPose(p.seatIndex, totalSeats);
      // Aim center around upper torso / head (y = 1.2)
      toPlayer.set(pose.x - camera.position.x, 1.2 - camera.position.y, pose.z - camera.position.z);
      const dist = toPlayer.length();
      if (dist < 0.4) continue;
      toPlayer.divideScalar(dist);
      const dot = forward.dot(toPlayer);
      if (dot > bestDot) {
        bestDot = dot;
        bestId = p.id;
      }
    }

    const now = performance.now();
    if (bestId !== lastIdRef.current && now - lastEmitRef.current > 65) {
      lastIdRef.current = bestId;
      lastEmitRef.current = now;
      onTargetChange?.(bestId);
    }
  });

  return null;
}

/** Brief glowing bullet tracer line from the shooter toward the target on shot fire */
function ShotTracerEffect({
  lastShotAt,
  players,
  policeId,
  targetId,
  totalSeats,
}: {
  lastShotAt: number;
  players: Player[];
  policeId?: string | null;
  targetId?: string | null;
  totalSeats: number;
}) {
  const meshRef = useRef<Object3D>(null);
  const upVec = useMemo(() => new Vector3(0, 1, 0), []);
  const startVec = useMemo(() => new Vector3(), []);
  const endVec = useMemo(() => new Vector3(), []);
  const dirVec = useMemo(() => new Vector3(), []);
  const midVec = useMemo(() => new Vector3(), []);

  useFrame(() => {
    if (!meshRef.current) return;
    const elapsed = (performance.now() - lastShotAt) / 1000;
    const active = lastShotAt > 0 && elapsed >= 0 && elapsed < 0.24;
    meshRef.current.visible = active;
    if (!active) return;

    const shooter = players.find((p) => p.id === policeId);
    const target = players.find((p) => p.id === targetId);
    if (!shooter || !target) {
      meshRef.current.visible = false;
      return;
    }

    const sp = getSeatPose(shooter.seatIndex, totalSeats);
    const tp = getSeatPose(target.seatIndex, totalSeats);
    startVec.set(sp.x * 0.85, 1.36, sp.z * 0.85);
    endVec.set(tp.x, 1.2, tp.z);
    dirVec.subVectors(endVec, startVec);
    const len = dirVec.length();
    midVec.addVectors(startVec, endVec).multiplyScalar(0.5);

    meshRef.current.position.copy(midVec);
    meshRef.current.quaternion.setFromUnitVectors(upVec, dirVec.normalize());
    const fade = 1 - elapsed / 0.24;
    meshRef.current.scale.set(fade * 1.4, len, fade * 1.4);
  });

  return (
    <mesh ref={meshRef as any} visible={false}>
      <cylinderGeometry args={[0.022, 0.012, 1, 8]} />
      <meshBasicMaterial color="#fde047" transparent opacity={0.92} />
    </mesh>
  );
}

const GHOST_SEAT_AVATAR: AvatarConfig = {
  displayName: 'Waiting',
  gender: 'male',
  outfit: 'casual',
  skinTone: '#556070',
  hairStyle: 'short',
  hairColor: '#475569',
  shirtColor: '#475569',
  accessory: 'none',
};

/** Clean desaturated seated humanoid silhouette for empty waiting Lobby seats */
function GhostEmptySeat({ idx }: { idx: number }) {
  return (
    <group name="empty_seat_ghost" position={[0, 0.02, 0.02]}>
      <Avatar3D
        config={GHOST_SEAT_AVATAR}
        seated
        ghost
        idlePhase={idx * 0.9}
      />
    </group>
  );
}

/** Pulsing target reticle around a suspect seat when Police aims */
function TargetReticleRing() {
  return (
    <group position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh>
        <ringGeometry args={[0.52, 0.62, 28]} />
        <meshBasicMaterial color="#ef4444" transparent opacity={0.9} />
      </mesh>
      <mesh>
        <ringGeometry args={[0.68, 0.72, 28]} />
        <meshBasicMaterial color="#fbbf24" transparent opacity={0.75} />
      </mesh>
    </group>
  );
}

function TabletopWorld({
  players,
  phase = 'LOBBY',
  chits = [],
  shakeState,
  fallbackSeatCount = 4,
  localPlayerId,
  localSkinTone = '#C68642',
  localShirtColor = '#1D4ED8',
  shufflerPlayerId,
  policePlayerId,
  policeTargetPlayerId,
  lastShowdown,
  showdownElapsed = 0,
  lastShotAt = 0,
  povSeatIndex = 0,
  viewMode,
  dropSeed,
  showNameplates = true,
  localHolding = false,
  localShaking = false,
  localShakeIntensity = 0,
  localAcceleration,
  liveShakeRef,
  isHandsOpening = false,
  tossTrigger = 0,
  tossEnergy = 0.55,
  canClaimChit = false,
  isLocalPoliceAiming = false,
  onSyncChits,
  onClaimChit,
  onSelectSuspect,
  onCrosshairTargetChange,
}: TabletopSceneProps) {
  const inRoomGame = players.length > 0 && phase !== 'LOBBY';
  // In Home & Lobby, render the exact chosen seat count evenly around the circular table!
  const totalSeats = inRoomGame
    ? Math.max(4, players.length)
    : Math.max(4, players.length, fallbackSeatCount);
  const isLocalShuffler = Boolean(localPlayerId && shufflerPlayerId === localPlayerId);

  const seats = useMemo(
    () => Array.from({ length: totalSeats }, (_, idx) => getSeatPose(idx, totalSeats)),
    [totalSeats],
  );

  const shufflerPose = useMemo(() => {
    const s = players.find((p) => p.id === shufflerPlayerId);
    return getSeatPose(s?.seatIndex ?? 0, totalSeats);
  }, [players, shufflerPlayerId, totalSeats]);

  const demoChits = useMemo(() => {
    const count = Math.min(totalSeats, 6);
    const colors = ['#fdf6e3', '#faf0d7', '#fef8e8', '#f5ebd1'];
    return Array.from({ length: count }, (_, idx) => {
      const angle = (idx / count) * Math.PI * 2 + dropSeed * 0.65;
      const dist = 0.45 + ((idx * 17) % 3) * 0.14;
      return {
        key: `${dropSeed}-${idx}`,
        position: [
          Math.cos(angle) * dist,
          TABLE_TOP_Y + 0.35 + idx * 0.09,
          Math.sin(angle) * dist,
        ] as [number, number, number],
        rotationY: angle + 0.5,
        color: colors[idx % colors.length],
      };
    });
  }, [totalSeats, dropSeed]);

  // Compute dynamic camera focus during Police Aim Mode & dramatic Showdown Pan
  const cameraTargets = useMemo((): {
    focus: [number, number, number] | null;
    cinematicPos: [number, number, number] | null;
  } => {
    if (phase === 'SHOWDOWN_RESULT' && lastShowdown) {
      if (lastShowdown.caught) {
        const thief = players.find((p) => p.id === lastShowdown.actualThiefId);
        if (thief) {
          const tp = getSeatPose(thief.seatIndex, totalSeats);
          return {
            focus: [tp.x, 1.15, tp.z],
            cinematicPos: [tp.x * 0.18, 1.75, tp.z * 0.18],
          };
        }
      } else {
        const focusId =
          showdownElapsed < 1.15 ? lastShowdown.targetPlayerId : lastShowdown.actualThiefId;
        const focusPlayer = players.find((p) => p.id === focusId);
        if (focusPlayer) {
          const fp = getSeatPose(focusPlayer.seatIndex, totalSeats);
          const pullBack = showdownElapsed > 3.6 ? 0.05 : 0.22;
          return {
            focus: [fp.x, 1.32, fp.z],
            cinematicPos: [fp.x * pullBack, 1.65, fp.z * pullBack],
          };
        }
      }
    }

    if (phase === 'INVESTIGATION' && isLocalPoliceAiming && viewMode !== 'pov' && policeTargetPlayerId) {
      const target = players.find((p) => p.id === policeTargetPlayerId);
      if (target) {
        const tp = getSeatPose(target.seatIndex, totalSeats);
        return { focus: [tp.x, 1.25, tp.z], cinematicPos: null };
      }
    }

    return { focus: null, cinematicPos: null };
  }, [
    phase,
    lastShowdown,
    showdownElapsed,
    players,
    totalSeats,
    isLocalPoliceAiming,
    policeTargetPlayerId,
    viewMode,
  ]);

  const showForegroundHands =
    viewMode === 'pov' &&
    isLocalShuffler &&
    (phase === 'SHUFFLING' || isHandsOpening);
  const showForegroundRevolver =
    viewMode === 'pov' && isLocalPoliceAiming && phase === 'INVESTIGATION';

  const nowMs = Date.now();

  return (
    <>
      <color attach="background" args={['#24160e']} />
      <fog attach="fog" args={['#24160e', 26, 62]} />

      <ambientLight intensity={0.28} color="#ffecd2" />
      <hemisphereLight args={['#ffe4b5', '#2a180d', 0.36]} />
      {/* Gentle shadowless rim fill so backs of chairs aren't pitch black — ALL shadows come from the overhead lamp! */}
      <directionalLight position={[4, 6, 5]} intensity={0.32} color="#fff4dc" />

      <RoomEnvironment />

      <Physics gravity={[0, -9.81, 0]}>
        {/* Solid thick floor collider */}
        <RigidBody type="fixed" friction={0.85} colliders={false}>
          <CuboidCollider position={[0, -0.05, 0]} args={[36, 0.05, 36]} />
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <circleGeometry args={[36, 48]} />
            <meshStandardMaterial color="#3c2618" roughness={0.92} />
          </mesh>
        </RigidBody>

        {/* Thick cylindrical tabletop collider (top face EXACTLY at TABLE_TOP_Y) */}
        <RigidBody type="fixed" friction={0.85} restitution={0.18} colliders={false}>
          <CylinderCollider position={[0, TABLE_TOP_Y - 0.25, 0]} args={[0.25, TABLE_RADIUS]} />
        </RigidBody>
        <TableMesh />

        {/* Containment rim walls during active chit scattering */}
        {phase === 'SCATTERING' && <TableRimWalls />}

        {inRoomGame ? (
          <TableChits
            phase={phase}
            chits={chits}
            isLocalShuffler={isLocalShuffler}
            tossOrigin={{
              x: shufflerPose.x,
              z: shufflerPose.z,
              yaw: shufflerPose.facingYaw,
            }}
            canClaim={canClaimChit}
            tossTrigger={tossTrigger}
            tossEnergy={tossEnergy}
            onSyncChits={(payload) => onSyncChits?.(payload)}
            onClaimChit={(id) => onClaimChit?.(id)}
          />
        ) : (
          demoChits.map((chit) => (
            <PreviewDemoChit
              key={chit.key}
              position={chit.position}
              rotationY={chit.rotationY}
              color={chit.color}
            />
          ))
        )}
      </Physics>

      {/* First-Person Foreground Props */}
      <ShufflerHands
        visible={showForegroundHands}
        chitCount={chits.length || totalSeats}
        skinTone={localSkinTone}
        isHolding={localHolding}
        shakeIntensity={localShakeIntensity}
        isOpening={isHandsOpening}
        acceleration={localAcceleration}
        liveShakeRef={liveShakeRef}
      />
      <PoliceRevolverRig
        visible={showForegroundRevolver}
        lastShotAt={lastShotAt}
        skinTone={localSkinTone}
        shirtColor={localShirtColor}
      />
      <ShotTracerEffect
        lastShotAt={lastShotAt}
        players={players}
        policeId={lastShowdown?.policeId ?? policePlayerId}
        targetId={lastShowdown?.targetPlayerId ?? policeTargetPlayerId}
        totalSeats={totalSeats}
      />
      <CrosshairAimSensor
        enabled={showForegroundRevolver}
        players={players}
        localPlayerId={localPlayerId}
        totalSeats={totalSeats}
        onTargetChange={onCrosshairTargetChange}
      />

      {/* Seated Players */}
      {seats.map((seat, idx) => {
        const player = players.find((p) => p.seatIndex === idx);
        const isPovSeat =
          viewMode === 'pov' && idx === povSeatIndex && !cameraTargets.cinematicPos;
        const isLocal = player?.id === localPlayerId;
        const isShuffler = Boolean(player && player.id === shufflerPlayerId);

        const activeShakeState =
          isShuffler && phase === 'SHUFFLING'
            ? isLocal
              ? {
                  isHolding: localHolding,
                  isShaking: localShaking,
                  intensity: localShakeIntensity,
                  acceleration: localAcceleration,
                }
              : shakeState?.shufflerId === player?.id
                ? shakeState
                : null
            : null;

        const isPolice = Boolean(player && player.id === policePlayerId);
        const isTargeted = Boolean(
          player && phase === 'INVESTIGATION' && policeTargetPlayerId === player.id,
        );
        const canBeTargeted = Boolean(
          player &&
            isLocalPoliceAiming &&
            phase === 'INVESTIGATION' &&
            player.id !== localPlayerId,
        );

        let avatarYawOffset = 0;
        if (isPolice && phase === 'INVESTIGATION' && policeTargetPlayerId) {
          const target = players.find((p) => p.id === policeTargetPlayerId);
          if (target) {
            const tp = getSeatPose(target.seatIndex, totalSeats);
            const worldAimYaw = Math.atan2(tp.x - seat.x, tp.z - seat.z);
            avatarYawOffset = worldAimYaw - seat.facingYaw;
          }
        }

        const activeEmote =
          player?.activeEmote && nowMs - player.activeEmote.timestamp < 3200
            ? EMOTE_META[player.activeEmote.emote]
            : null;

        let expression: AvatarExpression = 'neutral';
        let animState: AvatarAnimationState = 'idle';
        let showThiefMask = false;
        let showLootBag = false;
        let maskSlideProgress = 1;
        let lootBagScale = 1;
        let escapeProgress = 0;

        if (phase === 'SHOWDOWN_RESULT' && lastShowdown && player) {
          if (lastShowdown.caught) {
            if (player.id === lastShowdown.actualThiefId) {
              animState = 'knockout';
              expression = 'shocked';
              showThiefMask = true;
            } else if (player.id === lastShowdown.policeId) {
              animState = 'celebrate';
              expression = 'happy';
            } else {
              expression = 'happy';
            }
          } else {
            if (player.id === lastShowdown.targetPlayerId) {
              animState = 'shocked';
              expression = 'shocked';
            } else if (player.id === lastShowdown.actualThiefId) {
              if (showdownElapsed >= 1.15 && showdownElapsed < 3.45) {
                animState = 'transform_thief';
                expression = 'thief';
                showThiefMask = true;
                maskSlideProgress = Math.min(1, (showdownElapsed - 1.15) / 1.35);
                showLootBag = showdownElapsed > 2.2;
                lootBagScale = Math.min(1, (showdownElapsed - 2.2) / 0.45);
              } else if (showdownElapsed >= 3.45) {
                animState = 'escape';
                expression = 'thief';
                showThiefMask = true;
                showLootBag = true;
                escapeProgress = Math.min(1, (showdownElapsed - 3.45) / 2.2);
              } else {
                expression = 'smirk';
              }
            } else if (player.id === lastShowdown.policeId) {
              animState = 'shocked';
              expression = 'nervous';
            }
          }
        } else if (activeShakeState?.isShaking) {
          animState = 'shaking';
          expression = 'smirk';
        } else if (activeShakeState?.isHolding) {
          animState = 'holding_chits';
          expression = 'neutral';
        } else if (isPolice && phase === 'INVESTIGATION') {
          animState = 'aim';
          expression = 'neutral';
        } else if (activeEmote) {
          animState = activeEmote.anim;
          expression = activeEmote.expr;
        } else if (player?.hasUnfolded && phase === 'UNFOLDING') {
          expression = 'happy';
        } else if (phase === 'INVESTIGATION' && player && !isPolice) {
          expression = idx % 3 === 0 ? 'nervous' : idx % 3 === 1 ? 'smirk' : 'neutral';
        }

        const revealedRole = player?.revealedRoleId
          ? getRoleById(player.revealedRoleId)
          : null;

        const badgeStatus =
          revealedRole
            ? `${revealedRole.name} (${revealedRole.tamilScript})`
            : phase === 'UNFOLDING' && player
              ? player.hasUnfolded
                ? 'Unfolded ✓'
                : player.hasClaimedChit
                  ? 'Unfolding...'
                  : 'Picking...'
              : isShuffler && phase === 'SHUFFLING'
                ? activeShakeState?.isShaking
                  ? 'Shaking!'
                  : activeShakeState?.isHolding
                    ? 'Holding Chits'
                    : 'Shuffler'
                : null;

        return (
          <group
            key={player?.id ?? `empty-seat-${idx}`}
            position={[seat.x, 0, seat.z]}
            rotation={[0, seat.facingYaw, 0]}
          >
            <ChairMesh
              highlightColor={
                isTargeted
                  ? '#dc2626'
                  : isLocal
                    ? '#b45309'
                    : isShuffler && phase === 'SHUFFLING'
                      ? '#1d4ed8'
                      : undefined
              }
            />

            {isTargeted && <TargetReticleRing />}

            {!player && phase === 'LOBBY' && players.length > 0 && (
              <>
                <GhostEmptySeat idx={idx} />
                {showNameplates && (
                  <Html
                    position={[0, 1.56, 0]}
                    center
                    zIndexRange={[10, 0]}
                    distanceFactor={6.4}
                    style={{ pointerEvents: 'none' }}
                  >
                    <span className="rounded-full border border-white/15 bg-black/55 px-2 py-0.5 text-[10px] font-bold text-slate-300/80 backdrop-blur-sm">
                      Waiting...
                    </span>
                  </Html>
                )}
              </>
            )}

            {player && !isPovSeat && (
              <group
                position={[0, 0.02, 0.02]}
                rotation={[0, avatarYawOffset, 0]}
                onClick={(e) => {
                  if (!canBeTargeted) return;
                  e.stopPropagation();
                  onSelectSuspect?.(player.id);
                }}
              >
                <Avatar3D
                  config={player.avatar}
                  seated
                  idlePhase={idx * 1.4}
                  holdingChit={
                    player.hasClaimedChit &&
                    !player.revealedRoleId &&
                    phase !== 'SHOWDOWN_RESULT'
                  }
                  shakeIntensity={activeShakeState?.intensity ?? 0}
                  shakeAccel={activeShakeState?.acceleration}
                  expression={expression}
                  animationState={animState}
                  showThiefMask={showThiefMask}
                  showLootBag={showLootBag}
                  maskSlideProgress={maskSlideProgress}
                  lootBagScale={lootBagScale}
                  escapeProgress={escapeProgress}
                />

                {showNameplates && escapeProgress < 0.8 && (
                  <Html
                    position={[0, animState === 'aim' ? 1.88 : 1.56, 0]}
                    center
                    zIndexRange={[10, 0]}
                    distanceFactor={6.4}
                    style={{ pointerEvents: 'none' }}
                  >
                    <div className="flex flex-col items-center gap-0.5 whitespace-nowrap">
                      {activeEmote && phase === 'INVESTIGATION' && (
                        <div className="mb-0.5 animate-bounce rounded-xl border border-amber-300/70 bg-white px-2.5 py-0.5 text-xs font-black text-stone-900 shadow-lg">
                          {activeEmote.emoji} {activeEmote.label}
                        </div>
                      )}
                      {isTargeted && (
                        <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-white shadow">
                          🎯 Target
                        </span>
                      )}
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-extrabold shadow-lg backdrop-blur-md ${
                          isLocal
                            ? 'border-amber-300 bg-amber-500/90 text-stone-950'
                            : isShuffler && phase === 'SHUFFLING'
                              ? 'border-sky-300 bg-sky-600/90 text-white'
                              : 'border-amber-400/35 bg-[#1e120b]/85 text-amber-100'
                        }`}
                      >
                        #{idx + 1} {player.avatar.displayName}
                      </span>
                      {badgeStatus && (
                        <span
                          className="rounded-full px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-white shadow"
                          style={{
                            backgroundColor: revealedRole
                              ? revealedRole.color
                              : player.hasUnfolded && phase === 'UNFOLDING'
                                ? '#059669'
                                : '#d97706',
                          }}
                        >
                          {badgeStatus}
                        </span>
                      )}
                    </div>
                  </Html>
                )}
              </group>
            )}
          </group>
        );
      })}

      <ContactShadows position={[0, 0.015, 0]} opacity={0.42} scale={11} blur={2} far={4} />
      <Environment preset="apartment" environmentIntensity={0.35} />
      <SeatCameraRig
        viewMode={viewMode}
        seatIndex={povSeatIndex}
        totalSeats={players.length > 0 ? players.length : 0}
        enableTiltDown={phase === 'UNFOLDING' || phase === 'SCATTERING'}
        focusWorldPos={cameraTargets.focus}
        cinematicCameraPos={cameraTargets.cinematicPos}
      />
    </>
  );
}

export function TabletopScene(props: TabletopSceneProps) {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [0, 3.65, 5.65], fov: 46 }}
      style={{ touchAction: 'none' }}
      className="h-full w-full"
    >
      <Suspense fallback={null}>
        <TabletopWorld {...props} />
      </Suspense>
    </Canvas>
  );
}
