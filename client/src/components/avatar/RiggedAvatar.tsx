import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import {
  CanvasTexture,
  Color,
  DoubleSide,
  Euler,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
  type Group,
  type Object3D,
} from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { AvatarConfig, OutfitId } from '@raja-rani/shared';
import { RevolverMesh } from '../scene/RevolverMesh.tsx';
import type { AvatarExpression, ProceduralAvatarProps } from './ProceduralAvatar.tsx';

function resolveOutfitUrl(gender: AvatarConfig['gender'], outfit?: OutfitId): string {
  if (gender === 'female') {
    if (outfit === 'formal') return './models/female_formal.glb';
    if (outfit === 'suit') return './models/female_suit.glb';
    if (outfit === 'medieval') return './models/female_medieval.glb';
    if (outfit === 'adventurer') return './models/female_adventurer.glb';
    if (outfit === 'punk') return './models/female_punk.glb';
    if (outfit === 'worker') return './models/female_worker.glb';
    return './models/female_rigged.glb';
  }
  if (outfit === 'casual2') return './models/male_casual2.glb';
  if (outfit === 'suit') return './models/male_suit.glb';
  if (outfit === 'king') return './models/male_king.glb';
  if (outfit === 'beach') return './models/male_beach.glb';
  if (outfit === 'adventurer') return './models/male_adventurer.glb';
  if (outfit === 'punk') return './models/male_punk.glb';
  return './models/male_rigged.glb';
}

function getHeadMetrics(isFemale: boolean, outfit: OutfitId) {
  if (isFemale) {
    if (outfit === 'formal') return { eyeY: 0.104, eyeZ: 0.123, crownY: 0.212, hasBuiltInCrown: false };
    if (outfit === 'medieval') return { eyeY: 0.104, eyeZ: 0.123, crownY: 0.238, hasBuiltInCrown: false };
    if (outfit === 'adventurer') return { eyeY: 0.095, eyeZ: 0.116, crownY: 0.205, hasBuiltInCrown: false };
    if (outfit === 'punk') return { eyeY: 0.095, eyeZ: 0.116, crownY: 0.242, hasBuiltInCrown: false };
    if (outfit === 'worker') return { eyeY: 0.095, eyeZ: 0.116, crownY: 0.238, hasBuiltInCrown: false };
    return { eyeY: 0.096, eyeZ: 0.116, crownY: 0.218, hasBuiltInCrown: false };
  }
  if (outfit === 'king') return { eyeY: 0.099, eyeZ: 0.113, crownY: 0.232, hasBuiltInCrown: true };
  if (outfit === 'casual2') return { eyeY: 0.098, eyeZ: 0.113, crownY: 0.222, hasBuiltInCrown: false };
  if (outfit === 'beach') return { eyeY: 0.098, eyeZ: 0.113, crownY: 0.234, hasBuiltInCrown: false };
  if (outfit === 'adventurer') return { eyeY: 0.098, eyeZ: 0.113, crownY: 0.222, hasBuiltInCrown: false };
  if (outfit === 'punk') return { eyeY: 0.098, eyeZ: 0.113, crownY: 0.238, hasBuiltInCrown: false };
  if (outfit === 'suit') return { eyeY: 0.104, eyeZ: 0.113, crownY: 0.226, hasBuiltInCrown: false };
  return { eyeY: 0.104, eyeZ: 0.113, crownY: 0.232, hasBuiltInCrown: false };
}

/** Sculpted royal velvet & jeweled gold crown seated uniformly across all outfits */
function RoyalCrownMesh({ y }: { y: number }) {
  const peakAngles = [0, 1, 2, 3, 4, 5].map((i) => (i / 6) * Math.PI * 2);
  return (
    <group name="royal_crown" position={[0, y, -0.005]}>
      {/* Crimson velvet dome inside crown */}
      <mesh position={[0, 0.042, 0]} scale={[1.0, 0.62, 1.0]}>
        <sphereGeometry args={[0.094, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
        <meshStandardMaterial color="#991b1b" roughness={0.78} metalness={0.08} />
      </mesh>
      {/* Gold base band */}
      <mesh position={[0, 0.028, 0]} castShadow>
        <cylinderGeometry args={[0.108, 0.102, 0.056, 24, 1, true]} />
        <meshStandardMaterial color="#d97706" metalness={0.82} roughness={0.22} side={2} />
      </mesh>
      {/* Beveled bottom rim */}
      <mesh position={[0, 0.002, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.102, 0.011, 10, 28]} />
        <meshStandardMaterial color="#fbbf24" metalness={0.86} roughness={0.18} />
      </mesh>
      {/* 6 symmetrical gold peaks + pearl tips + band jewels */}
      {peakAngles.map((a, i) => {
        const px = Math.sin(a) * 0.106;
        const pz = Math.cos(a) * 0.106;
        const isRuby = i % 2 === 0;
        return (
          <group key={i}>
            <mesh position={[px, 0.072, pz]} rotation={[Math.cos(a) * 0.08, 0, -Math.sin(a) * 0.08]}>
              <coneGeometry args={[0.024, 0.052, 8]} />
              <meshStandardMaterial color="#fbbf24" metalness={0.85} roughness={0.18} />
            </mesh>
            <mesh position={[px * 1.02, 0.101, pz * 1.02]}>
              <sphereGeometry args={[0.011, 10, 10]} />
              <meshStandardMaterial color="#fef08a" metalness={0.75} roughness={0.15} />
            </mesh>
            <mesh position={[Math.sin(a) * 0.109, 0.028, Math.cos(a) * 0.109]}>
              <sphereGeometry args={[0.012, 10, 8]} />
              <meshStandardMaterial
                color={isRuby ? '#e11d48' : '#10b981'}
                emissive={isRuby ? '#881337' : '#065f46'}
                emissiveIntensity={0.45}
                metalness={0.35}
                roughness={0.14}
              />
            </mesh>
          </group>
        );
      })}
      {/* Center top gold finial cross/orb */}
      <mesh position={[0, 0.106, 0]}>
        <sphereGeometry args={[0.016, 12, 10]} />
        <meshStandardMaterial color="#fbbf24" metalness={0.88} roughness={0.16} />
      </mesh>
    </group>
  );
}

// Preload base male & female rigged outfits immediately; secondary outfits stream instantly from local APK assets
useGLTF.preload('./models/male_rigged.glb');
useGLTF.preload('./models/female_rigged.glb');

type BoneMap = Record<string, Object3D>;
type QuatMap = Record<string, Quaternion>;

function normBoneKey(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
}

function DizzyStars() {
  const ringRef = useRef<Group>(null);
  useFrame((state) => {
    if (ringRef.current) {
      ringRef.current.rotation.y = state.clock.elapsedTime * 4.5;
    }
  });
  return (
    <group ref={ringRef} position={[0, 0.36, 0]}>
      {[0, 1, 2, 3].map((i) => {
        const angle = (i / 4) * Math.PI * 2;
        return (
          <mesh
            key={i}
            position={[
              Math.cos(angle) * 0.28,
              Math.sin(angle * 2) * 0.035,
              Math.sin(angle) * 0.28,
            ]}
          >
            <octahedronGeometry args={[0.06, 0]} />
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

/** Builds a crisp diagonally-folded triangle kerchief bandana texture (zero stretching!) */
function createBandanaTexture(): CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);

    // Clip cleanly to a diagonally-folded hanging triangle kerchief (slightly rounded tip)
    const drawTriangle = (inset: number) => {
      const topY = inset;
      const leftX = inset;
      const rightX = size - inset;
      const botY = size - inset * 1.35;
      const tipR = Math.max(4, 14 - inset * 0.25);
      ctx.beginPath();
      ctx.moveTo(leftX, topY);
      ctx.lineTo(rightX, topY);
      ctx.lineTo(size / 2 + tipR, botY - tipR);
      ctx.quadraticCurveTo(size / 2, botY + 2, size / 2 - tipR, botY - tipR);
      ctx.closePath();
    };

    ctx.save();
    drawTriangle(0);
    ctx.clip();

    // Rich matte charcoal-black cloth base with subtle fabric hatch weave
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(255,255,255,0.038)';
    ctx.lineWidth = 2;
    for (let i = -size; i < size * 2; i += 10) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
    }

    // Crisp outer white bandana border tracing the triangle fold
    drawTriangle(10);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 5;
    ctx.stroke();

    // Inner thin white border
    drawTriangle(22);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Crimson dashed stitch hem following all 3 edges
    drawTriangle(32);
    ctx.strokeStyle = '#e11d48';
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.setLineDash([]);

    // Small classic white corner dots
    ctx.fillStyle = '#f8fafc';
    for (const [cx, cy] of [
      [48, 48],
      [size - 48, 48],
      [size / 2, size - 78],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Classic stylized center diamond emblem (positioned cleanly in upper-middle of triangle)
    ctx.save();
    ctx.translate(size / 2, 102);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, -32);
    ctx.lineTo(40, 0);
    ctx.lineTo(0, 32);
    ctx.lineTo(-40, 0);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(20, 0);
    ctx.lineTo(0, 16);
    ctx.lineTo(-20, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 7, Math.sin(a) * 7, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.restore();
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = 'srgb';
  tex.needsUpdate = true;
  return tex;
}

/** Iconic diagonally-folded triangle kerchief bandana tied across the nose bridge (Free Fire / Thirudan style!) */
function ThiefDisguiseMesh({
  isFemale,
  eyeY,
  eyeZ,
  progress,
}: {
  isFemale: boolean;
  eyeY: number;
  eyeZ: number;
  progress: number;
}) {
  const p = Math.max(0, Math.min(1, progress));
  const slideOffset = (1 - p) * -0.06;
  const topY = eyeY - 0.017 + slideOffset;
  const height = 0.168;
  const radiusX = isFemale ? 0.098 : 0.107;
  const frontZ = eyeZ + 0.012;
  const tailRef = useRef<Group>(null);
  const clothRef = useRef<Mesh>(null);

  const bandanaTex = useMemo(() => createBandanaTexture(), []);

  const clothGeo = useMemo(() => {
    const geo = new PlaneGeometry(1, 1, 20, 12);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      // u in [-1, 1] left-to-right, v in [0, 1] bottom-to-top
      const u = pos.getX(i) * 2;
      const v = pos.getY(i) + 0.5;
      const angle = u * 0.96;
      const wave = (1 - v) * Math.sin(u * Math.PI * 2.5) * 0.0022;
      const x = Math.sin(angle) * radiusX;
      // Flat hanging drape straight down (zero chin bulge, zero beak!)
      const z = Math.cos(angle) * (frontZ * 0.98) + (1 - v) * 0.01 + wave;
      const yDrop = (1 - v) * height;
      const sideLift = (1 - Math.cos(angle)) * 0.01;
      pos.setXYZ(i, x, -yDrop + sideLift * v, z);
    }
    geo.computeVertexNormals();
    return geo;
  }, [radiusX, frontZ, height]);

  useEffect(() => {
    return () => {
      bandanaTex.dispose();
      clothGeo.dispose();
    };
  }, [bandanaTex, clothGeo]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (clothRef.current) {
      clothRef.current.rotation.x = Math.sin(t * 2.8) * 0.032;
    }
    if (tailRef.current) {
      tailRef.current.rotation.x = Math.sin(t * 4.2) * 0.08;
    }
  });

  const strapZCenter = -0.02;
  const strapLen = Math.cos(0.96) * frontZ + 0.105;
  const strapX = Math.sin(0.96) * radiusX;
  const knotY = topY - 0.016;

  return (
    <group name="thirudan_kerchief_mask">
      {/* Main diagonally-folded triangle kerchief hanging straight down from nose */}
      <mesh
        ref={clothRef}
        geometry={clothGeo}
        position={[0, topY, 0]}
        castShadow
      >
        <meshStandardMaterial
          map={bandanaTex}
          alphaTest={0.5}
          roughness={0.92}
          metalness={0.02}
          side={DoubleSide}
        />
      </mesh>

      {/* Thin top tie straps hugging left & right cheeks back to the knot */}
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          position={[side * (strapX + 0.002), topY - 0.005, strapZCenter]}
          rotation={[0.08, side * -0.1, 0]}
        >
          <boxGeometry args={[0.008, 0.018, strapLen]} />
          <meshStandardMaterial color="#18181b" roughness={0.94} />
        </mesh>
      ))}

      {/* Back knot + two fluttering flat tails */}
      <group ref={tailRef} position={[0, knotY, -0.098]}>
        <mesh>
          <sphereGeometry args={[0.017, 10, 8]} />
          <meshStandardMaterial color="#18181b" roughness={0.94} />
        </mesh>
        <mesh position={[-0.015, -0.036, -0.022]} rotation={[0.42, 0, -0.26]}>
          <boxGeometry args={[0.018, 0.072, 0.005]} />
          <meshStandardMaterial color="#18181b" roughness={0.94} />
        </mesh>
        <mesh position={[0.015, -0.034, -0.026]} rotation={[0.56, 0, 0.28]}>
          <boxGeometry args={[0.017, 0.068, 0.005]} />
          <meshStandardMaterial color="#e11d48" roughness={0.86} />
        </mesh>
      </group>
    </group>
  );
}

/** Expressive animated 3D mouth + subtle cheeks + sweat drop aligned to measured GLB Head bounds */
function RiggedFaceExpressions({
  expression,
  isFemale,
}: {
  expression: AvatarExpression;
  isFemale: boolean;
}) {
  const mouthY = isFemale ? 0.028 : 0.036;
  const mouthZ = isFemale ? 0.106 : 0.105;
  const cheekY = isFemale ? 0.064 : 0.068;
  const cheekZ = isFemale ? 0.104 : 0.101;

  return (
    <group name="rigged_face_expressions" position={[0, 0, 0]}>
      {/* Subtle cheeks on cheekbones (below eyes, beside nose) */}
      {[-0.056, 0.056].map((x, i) => (
        <mesh key={i} position={[x, cheekY, cheekZ]} scale={[1.2, 0.62, 0.2]}>
          <sphereGeometry args={[0.012, 10, 8]} />
          <meshStandardMaterial
            color="#fb7185"
            transparent
            opacity={
              expression === 'happy' || expression === 'laugh'
                ? isFemale
                  ? 0.34
                  : 0.14
                : isFemale
                  ? 0.24
                  : 0.08
            }
            roughness={0.88}
          />
        </mesh>
      ))}

      {/* Expressive Animated Mouth (aligned right under the nose) */}
      {expression === 'shocked' ? (
        <mesh position={[0, mouthY, mouthZ]} scale={[0.78, 1.0, 0.35]}>
          <sphereGeometry args={[0.013, 12, 10]} />
          <meshStandardMaterial color="#5c1d1d" roughness={0.58} />
        </mesh>
      ) : expression === 'laugh' ? (
        <group position={[0, mouthY + 0.004, mouthZ + 0.001]}>
          <mesh rotation={[0, 0, Math.PI]}>
            <torusGeometry args={[0.019, 0.0045, 8, 16, Math.PI]} />
            <meshStandardMaterial color="#6b1d1d" roughness={0.52} />
          </mesh>
          <mesh position={[0, -0.002, -0.0015]} scale={[1.0, 0.38, 0.28]}>
            <sphereGeometry args={[0.014, 10, 8]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.35} />
          </mesh>
        </group>
      ) : expression === 'happy' ? (
        <mesh position={[0, mouthY + 0.006, mouthZ]} rotation={[0, 0, Math.PI]}>
          <torusGeometry args={[0.016, 0.0036, 8, 16, Math.PI]} />
          <meshStandardMaterial color="#5a2620" roughness={0.58} />
        </mesh>
      ) : expression === 'smirk' || expression === 'thief' ? (
        <mesh position={[0.006, mouthY + 0.002, mouthZ]} rotation={[0, 0, Math.PI / 2 + 0.24]}>
          <capsuleGeometry args={[0.0032, 0.025, 6, 8]} />
          <meshStandardMaterial color="#4a2018" roughness={0.62} />
        </mesh>
      ) : expression === 'nervous' ? (
        <mesh position={[0, mouthY - 0.004, mouthZ]} rotation={[0, 0, 0]}>
          <torusGeometry args={[0.014, 0.0034, 8, 14, Math.PI]} />
          <meshStandardMaterial color="#4a2018" roughness={0.62} />
        </mesh>
      ) : (
        <mesh position={[0, mouthY + 0.002, mouthZ]} rotation={[0, 0, Math.PI / 2]}>
          <capsuleGeometry args={[0.003, 0.024, 6, 8]} />
          <meshStandardMaterial color="#5c2b22" roughness={0.65} />
        </mesh>
      )}

      {/* Nervous animated blue sweat drop */}
      {expression === 'nervous' && (
        <mesh position={[0.1, 0.135, 0.04]} scale={[0.72, 1.3, 0.72]}>
          <sphereGeometry args={[0.014, 10, 10]} />
          <meshStandardMaterial color="#38bdf8" roughness={0.12} metalness={0.1} />
        </mesh>
      )}
    </group>
  );
}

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
      bundleRef.current.position.set(
        energy * Math.sin(t * 26) * 0.06 + Math.max(-0.07, Math.min(0.07, ax * 0.008)),
        energy * Math.abs(Math.sin(t * 20)) * 0.07 + Math.max(-0.05, Math.min(0.05, ay * 0.006)),
        energy * Math.cos(t * 22) * 0.04,
      );
      bundleRef.current.rotation.set(
        energy * Math.sin(t * 24) * 0.14,
        energy * Math.sin(t * 19) * 0.1,
        energy * Math.cos(t * 27) * 0.18,
      );
    }
    chitRefs.current.forEach((el, i) => {
      if (!el) return;
      const phase = i * 1.9;
      el.position.set(
        ((i % 3) - 1) * 0.03 + energy * Math.sin(t * 22 + phase) * 0.035,
        0.02 + Math.floor(i / 3) * 0.022 + energy * Math.abs(Math.sin(t * 24 + phase)) * 0.06,
        ((i % 2) - 0.5) * 0.028 + energy * Math.cos(t * 20 + phase) * 0.025,
      );
      el.rotation.set(
        energy * Math.sin(t * 18 + phase) * 0.65,
        phase,
        energy * Math.cos(t * 16 + phase) * 0.45,
      );
    });
  });

  return (
    <group ref={bundleRef}>
      <mesh position={[-0.075, 0, 0]} rotation={[0.1, -0.15, -0.62]} scale={[1, 0.4, 1.2]} castShadow>
        <sphereGeometry args={[0.09, 12, 10]} />
        <meshStandardMaterial color={skinTone} roughness={0.62} />
      </mesh>
      <mesh position={[0.075, 0, 0]} rotation={[0.1, 0.15, 0.62]} scale={[1, 0.4, 1.2]} castShadow>
        <sphereGeometry args={[0.09, 12, 10]} />
        <meshStandardMaterial color={skinTone} roughness={0.62} />
      </mesh>
      {[0, 1, 2, 3, 4].map((i) => (
        <group
          key={i}
          ref={(el) => {
            chitRefs.current[i] = el;
          }}
        >
          <mesh castShadow>
            <boxGeometry args={[0.085, 0.018, 0.065]} />
            <meshStandardMaterial color={i % 2 === 0 ? '#fdf6e3' : '#f5ebd1'} roughness={0.85} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * Industry-grade rigged humanoid 3D character powered by CC0 Quaternius
 * stylized GLBs across multiple Male & Female outfits, with live material
 * tinting, animated 3D facial expressions, customizable hair overlays,
 * accessories, and bone-attached gameplay props!
 */
export function RiggedAvatar({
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
  ghost = false,
}: ProceduralAvatarProps) {
  const isFemale = config.gender === 'female';
  const outfit = config.outfit ?? 'casual';
  const modelUrl = resolveOutfitUrl(config.gender, outfit);
  const gltf = useGLTF(modelUrl);

  const rootRef = useRef<Group>(null);
  const modelHolderRef = useRef<Group>(null);
  const headAttachRef = useRef<Group>(null);
  const handRAttachRef = useRef<Group>(null);
  const chitAttachRef = useRef<Group>(null);
  const chestAttachRef = useRef<Group>(null);

  const { clonedScene, bones, bindLocal, bindParentWorldInv, bindParentWorld, matRefs } =
    useMemo(() => {
      const clone = cloneSkinned(gltf.scene);
      const foundBones: BoneMap = {};
      const mats: MeshStandardMaterial[] = [];

      clone.traverse((child) => {
        if ((child as Mesh).isMesh) {
          const mesh = child as Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          if (Array.isArray(mesh.material)) {
            mesh.material = mesh.material.map((m) => {
              const c = m.clone() as MeshStandardMaterial;
              mats.push(c);
              return c;
            });
          } else if (mesh.material) {
            const c = mesh.material.clone() as MeshStandardMaterial;
            mesh.material = c;
            mats.push(c);
          }
        }
        if (child.name) {
          foundBones[child.name] = child;
          foundBones[normBoneKey(child.name)] = child;
        }
      });

      clone.updateMatrixWorld(true);
      const bLocal: QuatMap = {};
      const bPWorld: QuatMap = {};
      const bPWorldInv: QuatMap = {};

      for (const [name, obj] of Object.entries(foundBones)) {
        bLocal[name] = obj.quaternion.clone();
        const pw = new Quaternion();
        if (obj.parent) {
          obj.parent.getWorldQuaternion(pw);
        }
        bPWorld[name] = pw;
        bPWorldInv[name] = pw.clone().invert();
      }

      return {
        clonedScene: clone,
        bones: foundBones,
        bindLocal: bLocal,
        bindParentWorld: bPWorld,
        bindParentWorldInv: bPWorldInv,
        matRefs: mats,
      };
    }, [gltf.scene]);

  // Live-tint material slots cleanly for every Male & Female outfit GLB (or cool shadow silhouette when ghost)
  useEffect(() => {
    if (ghost) {
      clonedScene.traverse((child) => {
        if ((child as Mesh).isMesh) {
          child.castShadow = false;
          child.receiveShadow = false;
        }
      });
      for (const mat of matRefs) {
        mat.map = null;
        mat.color.set('#556070');
        mat.emissive.set('#334155');
        mat.emissiveIntensity = 0.24;
        mat.roughness = 0.94;
        mat.metalness = 0.04;
        mat.transparent = false;
        mat.opacity = 1;
        mat.needsUpdate = true;
      }
      return;
    }

    const skinCol = new Color(config.skinTone || '#C68642');
    const hairCol = new Color(config.hairColor || '#1C1917');
    const shirtCol = new Color(config.shirtColor || '#2563EB');

    for (const mat of matRefs) {
      const nm = (mat.name || '').toLowerCase();
      if (nm.includes('skin')) {
        mat.color.copy(skinCol);
        mat.roughness = 0.62;
      } else if (nm.includes('hair') || nm.includes('eyebrow')) {
        mat.color.copy(hairCol);
        mat.roughness = 0.78;
      } else if (!isFemale) {
        if (
          (outfit === 'casual' && nm === 'purple') ||
          (outfit === 'casual2' && nm === 'lightbrown') ||
          (outfit === 'suit' && nm === 'suit') ||
          (outfit === 'king' && nm === 'blue') ||
          (outfit === 'beach' && nm === 'lightbrown') ||
          (outfit === 'adventurer' && nm === 'green') ||
          (outfit === 'punk' && nm === 'black')
        ) {
          mat.color.copy(shirtCol);
          mat.roughness = 0.66;
        }
      } else {
        if (
          (outfit === 'casual' && nm === 'orange') ||
          (outfit === 'formal' && nm === 'limegreen') ||
          (outfit === 'suit' && nm === 'black') ||
          (outfit === 'medieval' && nm === 'lightbrown') ||
          (outfit === 'adventurer' && nm === 'green') ||
          (outfit === 'punk' && nm === 'pink') ||
          (outfit === 'worker' && (nm === 'worker_vest' || nm === 'worker_yellow'))
        ) {
          mat.color.copy(shirtCol);
          mat.roughness = 0.66;
        }
      }
      mat.needsUpdate = true;
    }
  }, [clonedScene, matRefs, config.skinTone, config.hairColor, config.shirtColor, isFemale, outfit, ghost]);

  const tmpEuler = useMemo(() => new Euler(0, 0, 0, 'YXZ'), []);
  const tmpDelta = useMemo(() => new Quaternion(), []);
  const tmpTargetLocal = useMemo(() => new Quaternion(), []);
  const tmpPosA = useMemo(() => new Vector3(), []);
  const tmpPosB = useMemo(() => new Vector3(), []);
  const tmpWorldQ = useMemo(() => new Quaternion(), []);
  const rootInvQ = useMemo(() => new Quaternion(), []);

  const smoothState = useRef<Record<string, [number, number, number]>>({});

  const applyBonePose = (
    name: string,
    rx: number,
    ry: number,
    rz: number,
    damp: number,
  ) => {
    const key = normBoneKey(name);
    const bone = bones[key] ?? bones[name];
    const bl = bindLocal[key] ?? bindLocal[name];
    const pw = bindParentWorld[key] ?? bindParentWorld[name];
    const pwi = bindParentWorldInv[key] ?? bindParentWorldInv[name];
    if (!bone || !bl || !pw || !pwi) return;

    let cur = smoothState.current[key];
    if (!cur) {
      cur = [rx, ry, rz];
      smoothState.current[key] = cur;
    } else {
      cur[0] += (rx - cur[0]) * damp;
      cur[1] += (ry - cur[1]) * damp;
      cur[2] += (rz - cur[2]) * damp;
    }

    tmpEuler.set(cur[0], cur[1], cur[2], 'YXZ');
    tmpDelta.setFromEuler(tmpEuler);
    tmpTargetLocal.copy(pwi).multiply(tmpDelta).multiply(pw).multiply(bl);
    bone.quaternion.copy(tmpTargetLocal);
  };

  const modelScale = isFemale ? 0.92 : 0.9;
  const isStandingForAction =
    !seated || animationState === 'aim' || animationState === 'escape';
  const seatedYOffset = isFemale ? -0.34 : -0.26;

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime + idlePhase * 2.13;
    const damp = Math.min(1, delta * 10);

    if (rootRef.current) {
      if (animationState === 'escape' && escapeProgress > 0) {
        const hop = Math.abs(Math.sin(escapeProgress * Math.PI * 6)) * 0.22;
        const jumpArc =
          escapeProgress < 0.2 ? Math.sin((escapeProgress / 0.2) * Math.PI) * 0.42 : 0;
        rootRef.current.position.set(
          Math.sin(escapeProgress * 12) * 0.14,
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

    if (modelHolderRef.current) {
      const targetY = isStandingForAction ? 0 : seatedYOffset;
      modelHolderRef.current.position.y +=
        (targetY + Math.sin(t * 2.1) * 0.008 - modelHolderRef.current.position.y) * damp;
    }

    let chestRx = Math.sin(t * 2.1) * 0.025;
    let chestRz = Math.sin(t * 0.9) * 0.015;
    let headRx = Math.sin(t * 1.1) * 0.04;
    let headRy = Math.sin(t * 0.65) * 0.14;

    let uArmL: [number, number, number] = [0.06, -0.08, -1.36 + Math.sin(t * 1.5) * 0.04];
    let lArmL: [number, number, number] = [0, -0.25, 0.12];
    let uArmR: [number, number, number] = [0.06, 0.08, 1.36 - Math.sin(t * 1.5) * 0.04];
    let lArmR: [number, number, number] = [0, 0.25, -0.12];

    let uLegL: [number, number, number] = isStandingForAction ? [0, 0, 0] : [-1.42, 0.08, 0];
    let lLegL: [number, number, number] = isStandingForAction ? [0.04, 0, 0] : [1.4, 0, 0];
    let uLegR: [number, number, number] = isStandingForAction ? [0, 0, 0] : [-1.42, -0.08, 0];
    let lLegR: [number, number, number] = isStandingForAction ? [0.04, 0, 0] : [1.4, 0, 0];

    if (holdingChit && animationState === 'idle') {
      uArmL = [0.15, -1.18, -0.58];
      lArmL = [0, -0.45, 0.1];
      uArmR = [0.15, 1.18, 0.58];
      lArmR = [0, 0.45, -0.1];
      headRx = 0.22;
    }

    switch (animationState) {
      case 'ready':
        uArmR = [-0.2, 0.15, -0.55 + Math.sin(t * 5) * 0.14];
        lArmR = [0, 0.35, -0.6];
        break;
      case 'holding_chits':
        chestRx = 0.12;
        headRx = 0.2;
        headRy = 0;
        uArmL = [0.1, -1.25, -0.45];
        lArmL = [0, -0.35, 0.05];
        uArmR = [0.1, 1.25, 0.45];
        lArmR = [0, 0.35, -0.05];
        break;
      case 'shaking': {
        const energy = Math.max(0.08, Math.min(1, shakeIntensity));
        chestRx = 0.15;
        headRx = 0.22 + Math.sin(t * 16) * 0.05 * energy;
        headRy = Math.sin(t * 12) * 0.07 * energy;
        uArmL = [0.12 + Math.sin(t * 28) * 0.24 * energy, -1.28, -0.45];
        uArmR = [0.12 + Math.cos(t * 28) * 0.24 * energy, 1.28, 0.45];
        lArmL = [0, -0.38, 0];
        lArmR = [0, 0.38, 0];
        break;
      }
      case 'shocked':
        chestRx = -0.22 + Math.sin(t * 18) * 0.04;
        headRx = -0.18;
        uArmL = [0, -0.45, 0.55];
        uArmR = [0, 0.45, -0.55];
        lArmL = [0, -0.5, 0.45];
        lArmR = [0, 0.5, -0.45];
        break;
      case 'point':
        chestRx = 0.1;
        uArmR = [0, 1.52, 0.02];
        lArmR = [0, 0, 0];
        headRy = 0;
        break;
      case 'aim':
        chestRx = 0.04;
        headRx = -0.02;
        headRy = 0;
        uArmR = [0, 1.57, 0.0];
        lArmR = [0, 0, 0];
        uArmL = [0.22, 0.45, -1.15];
        break;
      case 'knockout':
        chestRx = -0.58;
        chestRz = 0.16;
        headRx = -0.3;
        headRy = Math.sin(t * 4) * 0.28;
        uArmL = [0, 0, -0.82];
        uArmR = [0, 0, 0.82];
        break;
      case 'transform_thief':
        chestRx = 0.18 + Math.sin(t * 5) * 0.04;
        headRy = Math.sin(t * 3.5) * 0.26;
        uArmL = [0.2, -1.05, -0.45];
        uArmR = [0.2, 1.05, 0.45];
        break;
      case 'celebrate':
        chestRx = Math.sin(t * 9) * 0.08;
        uArmL = [0, -0.15, 0.72 + Math.sin(t * 10) * 0.24];
        uArmR = [0, 0.15, -0.72 - Math.sin(t * 10) * 0.24];
        lArmL = [0, 0, 0.3];
        lArmR = [0, 0, -0.3];
        break;
      case 'escape': {
        const stride = Math.sin(t * 17);
        const opp = -stride;
        chestRx = 0.34;
        headRy = Math.sin(t * 8.5) * 0.18;
        uLegL = [stride * 0.88, 0, 0];
        lLegL = [Math.max(0.08, -stride * 0.95 + 0.35), 0, 0];
        uLegR = [opp * 0.88, 0, 0];
        lLegR = [Math.max(0.08, -opp * 0.95 + 0.35), 0, 0];
        uArmL = [opp * 0.85, -0.35, -1.2];
        uArmR = [stride * 0.85, 0.35, 1.2];
        lArmL = [0, -0.7, 0];
        lArmR = [0, 0.7, 0];
        break;
      }
      default:
        break;
    }

    if (expression === 'nervous' && animationState === 'idle') {
      headRy = Math.sin(t * 3.8) * 0.25;
      chestRz = Math.sin(t * 7) * 0.015;
    }

    applyBonePose('Torso', chestRx * 0.45, 0, chestRz * 0.5, damp);
    applyBonePose('Chest', chestRx * 0.55, 0, chestRz * 0.5, damp);
    applyBonePose('Head', headRx, headRy, 0, damp);
    applyBonePose('UpperArm.L', uArmL[0], uArmL[1], uArmL[2], damp);
    applyBonePose('LowerArm.L', lArmL[0], lArmL[1], lArmL[2], damp);
    applyBonePose('UpperArm.R', uArmR[0], uArmR[1], uArmR[2], damp);
    applyBonePose('LowerArm.R', lArmR[0], lArmR[1], lArmR[2], damp);
    applyBonePose('UpperLeg.L', uLegL[0], uLegL[1], uLegL[2], damp);
    applyBonePose('LowerLeg.L', lLegL[0], lLegL[1], lLegL[2], damp);
    applyBonePose('UpperLeg.R', uLegR[0], uLegR[1], uLegR[2], damp);
    applyBonePose('LowerLeg.R', lLegR[0], lLegR[1], lLegR[2], damp);

    if (rootRef.current) {
      rootRef.current.updateMatrixWorld(true);
      rootRef.current.getWorldQuaternion(rootInvQ).invert();

      if (headAttachRef.current && bones.head) {
        bones.head.getWorldPosition(tmpPosA);
        rootRef.current.worldToLocal(tmpPosA);
        bones.head.getWorldQuaternion(tmpWorldQ);
        headAttachRef.current.position.copy(tmpPosA);
        headAttachRef.current.quaternion.copy(rootInvQ).multiply(tmpWorldQ);
      }

      const handR = bones.handr ?? bones['Hand.R'];
      if (handRAttachRef.current && handR) {
        handR.getWorldPosition(tmpPosA);
        rootRef.current.worldToLocal(tmpPosA);
        handRAttachRef.current.position.copy(tmpPosA);
      }

      const chest = bones.chest ?? bones.Chest;
      if (chestAttachRef.current && chest) {
        chest.getWorldPosition(tmpPosA);
        rootRef.current.worldToLocal(tmpPosA);
        chestAttachRef.current.position.copy(tmpPosA);
      }

      const handL = bones.handl ?? bones['Hand.L'];
      if (chitAttachRef.current && handL && handR) {
        handL.getWorldPosition(tmpPosA);
        handR.getWorldPosition(tmpPosB);
        tmpPosA.add(tmpPosB).multiplyScalar(0.5);
        rootRef.current.worldToLocal(tmpPosA);
        chitAttachRef.current.position.copy(tmpPosA);
      }
    }
  });

  const headMetrics = getHeadMetrics(isFemale, outfit);
  const eyeY = headMetrics.eyeY;
  const eyeZ = headMetrics.eyeZ;
  const thiefActive = showThiefMask || expression === 'thief';
  const safeBagScale = Math.max(0, Math.min(1.15, lootBagScale));
  const showHandsBundle =
    animationState === 'holding_chits' || animationState === 'shaking';
  const hairCol = config.hairColor || '#1C1917';

  return (
    <group ref={rootRef} name="rigged_avatar_root">
      <group
        ref={modelHolderRef}
        scale={modelScale}
        position={[0, isStandingForAction ? 0 : seatedYOffset, 0]}
      >
        <primitive object={clonedScene} />
      </group>

      {/* Head-mounted Facial Expressions, Hair Styles, Accessories & Thief Mask */}
      {!ghost && (
      <group ref={headAttachRef}>
        <RiggedFaceExpressions expression={expression} isFemale={isFemale} />

        {thiefActive && (
          <ThiefDisguiseMesh
            isFemale={isFemale}
            eyeY={eyeY}
            eyeZ={eyeZ}
            progress={maskSlideProgress}
          />
        )}

        {config.accessory === 'crown_hat' && !headMetrics.hasBuiltInCrown && (
          <RoyalCrownMesh y={headMetrics.crownY} />
        )}

        {config.accessory === 'cap' && (
          <group position={[0, isFemale ? 0.19 : 0.205, 0]}>
            <mesh scale={[1.02, 0.54, 1.02]} castShadow>
              <sphereGeometry args={[0.125, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
              <meshStandardMaterial color="#1d4ed8" roughness={0.68} />
            </mesh>
            <mesh position={[0, -0.004, 0.115]} rotation={[0.08, 0, 0]} scale={[1.0, 0.18, 0.85]}>
              <sphereGeometry args={[0.078, 14, 10]} />
              <meshStandardMaterial color="#1e3a8a" roughness={0.68} />
            </mesh>
          </group>
        )}

        {(config.accessory === 'glasses' || config.accessory === 'sunglasses') && (
          <group position={[0, eyeY, eyeZ]}>
            {[-0.039, 0.039].map((x, i) => (
              <group key={i} position={[x, 0, 0]}>
                {/* Top & bottom frame bars for crisp wayfarer look */}
                <mesh position={[0, 0.013, 0]}>
                  <boxGeometry args={[0.048, 0.0055, 0.007]} />
                  <meshStandardMaterial
                    color={config.accessory === 'sunglasses' ? '#111827' : '#b45309'}
                    metalness={0.5}
                    roughness={0.32}
                  />
                </mesh>
                <mesh position={[0, -0.013, 0]}>
                  <boxGeometry args={[0.044, 0.0045, 0.0065]} />
                  <meshStandardMaterial
                    color={config.accessory === 'sunglasses' ? '#111827' : '#b45309'}
                    metalness={0.5}
                    roughness={0.32}
                  />
                </mesh>
                <mesh position={[-0.022, 0, 0]}>
                  <boxGeometry args={[0.005, 0.028, 0.0065]} />
                  <meshStandardMaterial
                    color={config.accessory === 'sunglasses' ? '#111827' : '#b45309'}
                    metalness={0.5}
                    roughness={0.32}
                  />
                </mesh>
                <mesh position={[0.022, 0, 0]}>
                  <boxGeometry args={[0.005, 0.028, 0.0065]} />
                  <meshStandardMaterial
                    color={config.accessory === 'sunglasses' ? '#111827' : '#b45309'}
                    metalness={0.5}
                    roughness={0.32}
                  />
                </mesh>
                {/* Lens */}
                <mesh position={[0, 0, -0.001]}>
                  <boxGeometry args={[0.042, 0.024, 0.003]} />
                  <meshStandardMaterial
                    color={config.accessory === 'sunglasses' ? '#0f172a' : '#e0f2fe'}
                    transparent={config.accessory !== 'sunglasses'}
                    opacity={config.accessory === 'sunglasses' ? 0.96 : 0.22}
                    roughness={0.14}
                    metalness={config.accessory === 'sunglasses' ? 0.55 : 0.1}
                  />
                </mesh>
              </group>
            ))}
            {/* Nose bridge */}
            <mesh position={[0, 0.006, 0.001]}>
              <boxGeometry args={[0.032, 0.005, 0.0065]} />
              <meshStandardMaterial
                color={config.accessory === 'sunglasses' ? '#111827' : '#b45309'}
                metalness={0.5}
                roughness={0.32}
              />
            </mesh>
            {/* Side temple arms hugging head sides */}
            {[-1, 1].map((side) => (
              <mesh
                key={side}
                position={[side * 0.072, 0.008, -0.055]}
                rotation={[0, side * -0.18, 0]}
              >
                <boxGeometry args={[0.0045, 0.0055, 0.115]} />
                <meshStandardMaterial
                  color={config.accessory === 'sunglasses' ? '#111827' : '#b45309'}
                  metalness={0.5}
                  roughness={0.32}
                />
              </mesh>
            ))}
          </group>
        )}

        {config.accessory === 'mustache' && (
          <group position={[0, isFemale ? 0.042 : 0.048, isFemale ? 0.116 : 0.115]}>
            <mesh position={[-0.02, 0, 0]} rotation={[0, 0, Math.PI / 2 - 0.22]}>
              <capsuleGeometry args={[0.007, 0.028, 4, 8]} />
              <meshStandardMaterial color={hairCol} roughness={0.85} />
            </mesh>
            <mesh position={[0.02, 0, 0]} rotation={[0, 0, Math.PI / 2 + 0.22]}>
              <capsuleGeometry args={[0.007, 0.028, 4, 8]} />
              <meshStandardMaterial color={hairCol} roughness={0.85} />
            </mesh>
          </group>
        )}

        {config.accessory === 'bindi_earrings' && (
          <group>
            <mesh position={[0, isFemale ? 0.122 : 0.13, isFemale ? 0.119 : 0.116]}>
              <sphereGeometry args={[0.0085, 10, 10]} />
              <meshStandardMaterial color="#dc2626" roughness={0.4} />
            </mesh>
            {[-0.094, 0.094].map((x, i) => (
              <group key={i} position={[x, 0.072, 0]}>
                <mesh>
                  <sphereGeometry args={[0.01, 8, 8]} />
                  <meshStandardMaterial color="#f59e0b" metalness={0.78} roughness={0.22} />
                </mesh>
                <mesh position={[0, -0.02, 0]}>
                  <coneGeometry args={[0.016, 0.026, 10]} />
                  <meshStandardMaterial color="#fbbf24" metalness={0.8} roughness={0.22} />
                </mesh>
              </group>
            ))}
          </group>
        )}

        {config.accessory === 'flowers' && (
          <group>
            {[-0.064, -0.032, 0, 0.032, 0.064].map((x, i) => (
              <mesh
                key={i}
                position={[x, 0.19 - Math.abs(x) * 0.28, -0.105 + Math.abs(x) * 0.16]}
              >
                <sphereGeometry args={[0.02, 10, 8]} />
                <meshStandardMaterial color="#fffbeb" roughness={0.68} />
              </mesh>
            ))}
            {isFemale && (
              <mesh position={[0, 0.122, 0.119]}>
                <sphereGeometry args={[0.008, 10, 8]} />
                <meshStandardMaterial color="#e11d48" roughness={0.4} />
              </mesh>
            )}
          </group>
        )}

        {animationState === 'knockout' && <DizzyStars />}
      </group>
      )}

      {/* Right-hand-mounted Sculpted Revolver with Gripping Hand */}
      {!ghost && (
      <group ref={handRAttachRef}>
        {animationState === 'aim' && (
          <group position={[0, 0.088, 0.12]} rotation={[0, Math.PI, 0]}>
            <group scale={0.76}>
              <RevolverMesh />
              {/* Sculpted gripping hand wrapping the walnut handle (no floating gun!) */}
              <mesh position={[0.014, -0.11, 0.13]} rotation={[0.38, 0, 0]} scale={[1.05, 1.08, 1.15]}>
                <sphereGeometry args={[0.06, 12, 10]} />
                <meshStandardMaterial color={config.skinTone || '#C68642'} roughness={0.62} />
              </mesh>
              {[-0.086, -0.122, -0.156].map((y, i) => (
                <mesh key={i} position={[0, y, 0.082 + i * 0.013]} rotation={[0.3, 0, Math.PI / 2]}>
                  <capsuleGeometry args={[0.017, 0.066, 4, 8]} />
                  <meshStandardMaterial color={config.skinTone || '#C68642'} roughness={0.6} />
                </mesh>
              ))}
              <mesh position={[0.036, -0.052, 0.04]} rotation={[Math.PI / 2 + 0.1, 0, -0.1]}>
                <capsuleGeometry args={[0.014, 0.062, 4, 8]} />
                <meshStandardMaterial color={config.skinTone || '#C68642'} roughness={0.6} />
              </mesh>
            </group>
          </group>
        )}
      </group>
      )}

      {/* Chest-mounted Thief Loot Bag */}
      {!ghost && (
      <group ref={chestAttachRef}>
        {showLootBag && safeBagScale > 0.01 && (
          <group position={[-0.2, 0.09, -0.14]} scale={safeBagScale}>
            <mesh castShadow>
              <sphereGeometry args={[0.155, 14, 12]} />
              <meshStandardMaterial color="#785233" roughness={0.92} />
            </mesh>
            <mesh position={[0, 0.03, 0.145]}>
              <sphereGeometry args={[0.042, 10, 10]} />
              <meshStandardMaterial color="#fbbf24" metalness={0.6} roughness={0.3} />
            </mesh>
          </group>
        )}
      </group>
      )}

      {/* Midpoint-of-Both-Hands Folded Chit / Shuffler Hands Bundle */}
      {!ghost && (
      <group ref={chitAttachRef}>
        {holdingChit && animationState === 'idle' && (
          <group rotation={[-0.58, 0, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.16, 0.024, 0.12]} />
              <meshStandardMaterial color="#fdf6e3" roughness={0.85} />
            </mesh>
            <mesh position={[0, 0.013, 0]}>
              <boxGeometry args={[0.15, 0.004, 0.011]} />
              <meshStandardMaterial color="#dfd0ae" roughness={0.9} />
            </mesh>
          </group>
        )}
        {showHandsBundle && (
          <RemoteShuffledChitsBundle
            skinTone={config.skinTone || '#C68642'}
            energy={animationState === 'shaking' ? Math.max(0.08, shakeIntensity) : 0}
            accel={shakeAccel}
          />
        )}
      </group>
      )}
    </group>
  );
}
