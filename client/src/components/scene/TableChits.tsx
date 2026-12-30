import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import { Quaternion, Vector3, type Group } from 'three';
import {
  CHIT_HALF_HEIGHT,
  TABLE_RADIUS,
  TABLE_TOP_Y,
  type ChitScatterPayload,
  type ChitState,
  type GamePhase,
} from '@raja-rani/shared';
import { audioManager } from '../../services/audioManager.ts';

interface TableChitsProps {
  phase: GamePhase;
  chits: ChitState[];
  isLocalShuffler: boolean;
  /** Seat pose of the shuffler so physics toss drops naturally onto the table center */
  tossOrigin: { x: number; z: number; yaw: number };
  /** Can the local player tap an unclaimed chit right now? */
  canClaim: boolean;
  /** Bumped each time a physics toss begins */
  tossTrigger: number;
  /** Peak shake energy (0..1) captured while holding — drives how wildly chits scatter */
  tossEnergy?: number;
  /** Called throttled (~12 Hz) while shuffler simulates Rapier3D scattering */
  onSyncChits: (payload: ChitScatterPayload) => void;
  /** Called when player taps an unclaimed chit */
  onClaimChit: (chitId: string) => void;
}

const CHIT_W = 0.25;
const CHIT_H = 0.038;
const CHIT_D = 0.185;
const SAFE_RADIUS = TABLE_RADIUS - 0.36;

/** Compact scatter radius right inside the center lamp pool (scales gently for up to 10 chits) */
function getCenterScatterRadius(count: number): number {
  return Math.min(1.06, Math.max(0.72, 0.56 + count * 0.052));
}

function flatYawQuat(yaw: number): { x: number; y: number; z: number; w: number } {
  const half = yaw / 2;
  return { x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) };
}

function extractYawFromQuat(q: { x: number; y: number; z: number; w: number }): number {
  const siny = 2 * (q.w * q.y + q.z * q.x);
  const cosy = 1 - 2 * (q.x * q.x + q.y * q.y);
  return Math.atan2(siny, cosy);
}

/** Pushes settled chits smoothly apart inside a compact center cluster (no overlap, not a neat line) */
function separateChitsOnTable(
  items: Array<{ id: string; x: number; z: number; yaw: number }>,
): Array<{ id: string; x: number; z: number; yaw: number }> {
  const out = items.map((c) => ({ ...c }));
  const centerR = getCenterScatterRadius(out.length);
  const minDist = out.length >= 8 ? 0.34 : 0.38;

  for (let pass = 0; pass < 22; pass++) {
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        let dx = out[j].x - out[i].x;
        let dz = out[j].z - out[i].z;
        let d = Math.hypot(dx, dz);
        if (d < 0.001) {
          const randAngle = Math.random() * Math.PI * 2;
          dx = Math.cos(randAngle) * 0.02;
          dz = Math.sin(randAngle) * 0.02;
          d = 0.02;
        }
        if (d < minDist) {
          const push = (minDist - d) * 0.55;
          const nx = dx / d;
          const nz = dz / d;
          out[i].x -= nx * push;
          out[i].z -= nz * push;
          out[j].x += nx * push;
          out[j].z += nz * push;
        }
      }
      const r = Math.hypot(out[i].x, out[i].z);
      if (r > centerR) {
        const s = centerR / r;
        out[i].x *= s;
        out[i].z *= s;
      }
    }
  }
  return out;
}

function FoldedChitGeometry({
  hovered,
  highlight,
}: {
  hovered?: boolean;
  highlight?: boolean;
}) {
  return (
    <group>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[CHIT_W, CHIT_H, CHIT_D]} />
        <meshStandardMaterial
          color={hovered ? '#fffbeb' : '#fdf6e3'}
          emissive={hovered ? '#f59e0b' : highlight ? '#d97706' : '#000000'}
          emissiveIntensity={hovered ? 0.38 : highlight ? 0.14 : 0}
          roughness={0.82}
          metalness={0.02}
        />
      </mesh>
      {/* Crisp crossed folded-paper creases */}
      <mesh position={[0, CHIT_H / 2 + 0.0015, 0]}>
        <boxGeometry args={[CHIT_W - 0.014, 0.004, 0.015]} />
        <meshStandardMaterial color="#dfd0ae" roughness={0.9} />
      </mesh>
      <mesh position={[0, CHIT_H / 2 + 0.0015, 0]}>
        <boxGeometry args={[0.015, 0.004, CHIT_D - 0.014]} />
        <meshStandardMaterial color="#dfd0ae" roughness={0.9} />
      </mesh>
      {/* Small wax/fold seal tint in center */}
      <mesh position={[0, CHIT_H / 2 + 0.004, 0]}>
        <cylinderGeometry args={[0.022, 0.024, 0.004, 14]} />
        <meshStandardMaterial color={highlight ? '#d97706' : '#c8b08a'} roughness={0.5} />
      </mesh>
      {/* Glowing target ring flat on tabletop surface beneath claimable/hovered chit */}
      {highlight && (
        <mesh position={[0, -CHIT_HALF_HEIGHT + 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.145, hovered ? 0.195 : 0.17, 28]} />
          <meshBasicMaterial
            color={hovered ? '#fbbf24' : '#f59e0b'}
            transparent
            opacity={hovered ? 0.92 : 0.45}
          />
        </mesh>
      )}
    </group>
  );
}

/**
 * Shuffler-authoritative Rapier3D drop & bounce physics.
 * Releases chits from the cupped hands smoothly onto the wooden bench,
 * guarantees ZERO floor/table clipping via explicit colliders, radial clamp,
 * and clean flat-yaw de-overlapping when settled.
 */
function PhysicsScatteringChits({
  chits,
  tossOrigin,
  tossTrigger,
  tossEnergy = 0.55,
  onSyncChits,
}: {
  chits: ChitState[];
  tossOrigin: { x: number; z: number; yaw: number };
  tossTrigger: number;
  tossEnergy?: number;
  onSyncChits: (payload: ChitScatterPayload) => void;
}) {
  const bodiesRef = useRef<Array<RapierRigidBody | null>>([]);
  const lastSyncRef = useRef(0);
  const startTimeRef = useRef(0);
  const settledSentRef = useRef(false);
  const lastBounceRef = useRef(0);

  const launchConfig = useMemo(() => {
    // Shuffle & scatter organically right into the compact center circle under the lamp!
    const power = 0.45 + Math.max(0, Math.min(1, tossEnergy)) * 0.5;
    const shuffledIndices = chits.map((_, i) => i);
    for (let i = shuffledIndices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffledIndices[i], shuffledIndices[j]] = [shuffledIndices[j], shuffledIndices[i]];
    }

    const baseSector = Math.random() * Math.PI * 2;
    const count = Math.max(1, chits.length);

    return chits.map((c, idx) => {
      const slot = shuffledIndices[idx];
      // Start clustered tightly directly above table center
      const handAngle = Math.random() * Math.PI * 2;
      const handR = 0.03 + Math.random() * 0.14;
      const startX = tossOrigin.x * 0.06 + Math.cos(handAngle) * handR;
      const startZ = tossOrigin.z * 0.06 + Math.sin(handAngle) * handR;

      // Random 360° scatter kept compact inside the illuminated center pool
      const scatterAngle =
        baseSector +
        (slot / count) * Math.PI * 2 +
        (Math.random() - 0.5) * ((Math.PI * 1.15) / count + 0.55);
      const radialSpeed = (0.28 + Math.random() * 0.62) * power;
      const upSpeed = 0.58 + Math.random() * 0.72 * power;

      return {
        id: c.id,
        position: [startX, TABLE_TOP_Y + 0.55 + Math.random() * 0.22, startZ] as [
          number,
          number,
          number,
        ],
        velocity: {
          x: Math.cos(scatterAngle) * radialSpeed,
          y: upSpeed,
          z: Math.sin(scatterAngle) * radialSpeed,
        },
        angVel: {
          x: (Math.random() - 0.5) * 14,
          y: (Math.random() - 0.5) * 16,
          z: (Math.random() - 0.5) * 14,
        },
      };
    });
  }, [tossTrigger]);

  useEffect(() => {
    startTimeRef.current = performance.now();
    settledSentRef.current = false;
    lastSyncRef.current = 0;

    const timer = setTimeout(() => {
      launchConfig.forEach((cfg, idx) => {
        const body = bodiesRef.current[idx];
        if (!body) return;
        body.setLinvel(cfg.velocity, true);
        body.setAngvel(cfg.angVel, true);
      });
    }, 28);

    return () => clearTimeout(timer);
  }, [launchConfig]);

  useFrame((state) => {
    if (settledSentRef.current) return;
    const elapsedMs = performance.now() - startTimeRef.current;
    const now = state.clock.elapsedTime;
    if (now - lastSyncRef.current < 0.095 && elapsedMs < 1650) return;
    lastSyncRef.current = now;

    let allSlow = true;

    const updates = chits.map((chit, idx) => {
      const body = bodiesRef.current[idx];
      if (!body) {
        return { id: chit.id, transform: chit.transform, isSettled: false };
      }

      const t = body.translation();
      const r = body.rotation();
      const lv = body.linvel();
      const av = body.angvel();

      // Keep chits tightly inside the compact table center circle during physics
      const centerR = getCenterScatterRadius(chits.length);
      const dist = Math.hypot(t.x, t.z);
      let px = t.x;
      let pz = t.z;
      if (dist > centerR) {
        const s = centerR / dist;
        px *= s;
        pz *= s;
        body.setTranslation({ x: px, y: t.y, z: pz }, true);
        body.setLinvel({ x: lv.x * -0.25, y: lv.y, z: lv.z * -0.25 }, true);
      }

      const speed = Math.hypot(lv.x, lv.y, lv.z);
      const spin = Math.hypot(av.x, av.y, av.z);
      if (speed > 0.1 || spin > 0.4) {
        allSlow = false;
      }

      return {
        id: chit.id,
        isSettled: false,
        transform: {
          position: { x: px, y: Math.max(TABLE_TOP_Y + CHIT_HALF_HEIGHT, t.y), z: pz },
          rotation: { x: r.x, y: r.y, z: r.z, w: r.w },
        },
      };
    });

    const forceSettle = elapsedMs >= 1650;
    const isSettled = elapsedMs >= 750 && (allSlow || forceSettle);

    if (isSettled) {
      settledSentRef.current = true;
      const separated = separateChitsOnTable(
        updates.map((u) => ({
          id: u.id,
          x: u.transform.position.x,
          z: u.transform.position.z,
          yaw: extractYawFromQuat(u.transform.rotation),
        })),
      );
      onSyncChits({
        chits: separated.map((c) => ({
          id: c.id,
          isSettled: true,
          transform: {
            position: { x: c.x, y: TABLE_TOP_Y + CHIT_HALF_HEIGHT, z: c.z },
            rotation: flatYawQuat(c.yaw),
          },
        })),
      });
    } else {
      onSyncChits({ chits: updates });
    }
  });

  const handleCollision = () => {
    const now = performance.now();
    if (now - lastBounceRef.current > 95) {
      lastBounceRef.current = now;
      audioManager.playWoodBounce(0.4 + Math.random() * 0.35);
    }
  };

  return (
    <group name="physics_scattering_chits">
      {launchConfig.map((cfg, idx) => (
        <RigidBody
          key={`${tossTrigger}-${cfg.id}`}
          ref={(el) => {
            bodiesRef.current[idx] = el;
          }}
          colliders={false}
          position={cfg.position}
          restitution={0.18}
          friction={0.86}
          linearDamping={1.05}
          angularDamping={1.65}
          onCollisionEnter={handleCollision}
        >
          <CuboidCollider args={[CHIT_W / 2, CHIT_HALF_HEIGHT, CHIT_D / 2]} />
          <FoldedChitGeometry />
        </RigidBody>
      ))}
    </group>
  );
}

/** Smoothly interpolated world-space chit mesh (spectators & UNFOLDING phase) */
function SyncedChitItem({
  chit,
  canClaim,
  isSettled,
  onClaim,
}: {
  chit: ChitState;
  canClaim: boolean;
  isSettled: boolean;
  onClaim: (chitId: string) => void;
}) {
  const ref = useRef<Group>(null);
  const [hovered, setHovered] = useState(false);

  const targetPos = useMemo(() => new Vector3(), []);
  const targetQuat = useMemo(() => new Quaternion(), []);

  useFrame((_, delta) => {
    if (!ref.current) return;
    const { position, rotation } = chit.transform;

    // Clamp radial distance & force settled chits DEAD-FLAT on the tabletop (zero mid-air floating!)
    let px = position.x;
    let pz = position.z;
    const dist = Math.hypot(px, pz);
    if (dist > SAFE_RADIUS) {
      const s = SAFE_RADIUS / dist;
      px *= s;
      pz *= s;
    }
    const baseY = isSettled
      ? TABLE_TOP_Y + CHIT_HALF_HEIGHT
      : Math.max(TABLE_TOP_Y + CHIT_HALF_HEIGHT, position.y);

    targetPos.set(px, baseY, pz);
    if (isSettled) {
      const yaw = extractYawFromQuat(rotation);
      const q = flatYawQuat(yaw);
      targetQuat.set(q.x, q.y, q.z, q.w);
    } else {
      targetQuat.set(rotation.x, rotation.y, rotation.z, rotation.w);
    }

    const t = Math.min(1, delta * 14);
    ref.current.position.lerp(targetPos, t);
    ref.current.quaternion.slerp(targetQuat, t);
    const targetScale = hovered && canClaim ? 1.12 : 1;
    const nextScale = ref.current.scale.x + (targetScale - ref.current.scale.x) * t;
    ref.current.scale.setScalar(nextScale);
  });

  if (chit.claimedByPlayerId) return null;

  const initDist = Math.hypot(chit.transform.position.x, chit.transform.position.z);
  const initScale = initDist > SAFE_RADIUS ? SAFE_RADIUS / initDist : 1;
  const initY = isSettled
    ? TABLE_TOP_Y + CHIT_HALF_HEIGHT
    : Math.max(TABLE_TOP_Y + CHIT_HALF_HEIGHT, chit.transform.position.y);

  return (
    <group
      ref={ref}
      position={[
        chit.transform.position.x * initScale,
        initY,
        chit.transform.position.z * initScale,
      ]}
    >
      <FoldedChitGeometry hovered={hovered && canClaim} highlight={canClaim} />
      {/* Generous invisible hitbox for effortless mobile tapping */}
      {canClaim && (
        <mesh
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered(true);
            document.body.style.cursor = 'pointer';
          }}
          onPointerOut={() => {
            setHovered(false);
            document.body.style.cursor = 'default';
          }}
          onClick={(e) => {
            e.stopPropagation();
            setHovered(false);
            document.body.style.cursor = 'default';
            onClaim(chit.id);
          }}
        >
          <boxGeometry args={[0.34, 0.14, 0.27]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

/**
 * Renders the tabletop chits across `SCATTERING` and `UNFOLDING`.
 */
export function TableChits({
  phase,
  chits,
  isLocalShuffler,
  tossOrigin,
  canClaim,
  tossTrigger,
  tossEnergy,
  onSyncChits,
  onClaimChit,
}: TableChitsProps) {
  useEffect(() => {
    return () => {
      document.body.style.cursor = 'default';
    };
  }, []);

  if (phase === 'LOBBY' || phase === 'SHUFFLING') {
    return null;
  }

  if (phase === 'SCATTERING' && isLocalShuffler) {
    return (
      <PhysicsScatteringChits
        chits={chits}
        tossOrigin={tossOrigin}
        tossTrigger={tossTrigger}
        tossEnergy={tossEnergy}
        onSyncChits={onSyncChits}
      />
    );
  }

  return (
    <group name="synced_table_chits">
      {chits.map((chit) => (
        <SyncedChitItem
          key={chit.id}
          chit={chit}
          canClaim={canClaim && phase === 'UNFOLDING'}
          isSettled={chit.isSettled || phase === 'UNFOLDING'}
          onClaim={onClaimChit}
        />
      ))}
    </group>
  );
}
