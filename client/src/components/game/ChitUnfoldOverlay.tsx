import { Suspense, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment } from '@react-three/drei';
import {
  CanvasTexture,
  DoubleSide,
  SRGBColorSpace,
  type Group,
} from 'three';
import type { PrivateChitReveal, RoleDefinition } from '@raja-rani/shared';
import { EyeOff, Hand } from 'lucide-react';
import { audioManager } from '../../services/audioManager.ts';
import { hapticsManager } from '../../services/hapticsManager.ts';

interface ChitUnfoldOverlayProps {
  reveal: PrivateChitReveal;
  onAdvanceStage: (nextStage: number) => void;
  onTuckAway: () => void;
}

const ROLE_EMOJI_MAP: Record<string, string> = {
  crown: '👑',
  gem: '💎',
  shield: '🛡️',
  mask: '🥷',
  scroll: '📜',
  sword: '⚔️',
  home: '🏠',
  milk: '🥛',
  flower: '🌺',
  chef: '👨‍🍳',
};

function createRolePaperTexture(role: RoleDefinition): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Warm parchment base
  ctx.fillStyle = '#fdf6e3';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Soft tinted wash matching role accent
  ctx.fillStyle = role.tintColor;
  ctx.globalAlpha = 0.42;
  ctx.fillRect(28, 28, canvas.width - 56, canvas.height - 56);
  ctx.globalAlpha = 1;

  // Classic ruled notebook lines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 2;
  for (let y = 84; y < canvas.height - 40; y += 44) {
    ctx.beginPath();
    ctx.moveTo(48, y);
    ctx.lineTo(canvas.width - 48, y);
    ctx.stroke();
  }

  // Ornamental border
  ctx.strokeStyle = role.color;
  ctx.lineWidth = 10;
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);

  ctx.strokeStyle = role.color;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 3;
  ctx.strokeRect(38, 38, canvas.width - 76, canvas.height - 76);
  ctx.globalAlpha = 1;

  // Subtle vertical crease lines from folding
  ctx.strokeStyle = 'rgba(120, 86, 48, 0.16)';
  ctx.setLineDash([8, 8]);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(canvas.width * 0.25, 0);
  ctx.lineTo(canvas.width * 0.25, canvas.height);
  ctx.moveTo(canvas.width * 0.75, 0);
  ctx.lineTo(canvas.width * 0.75, canvas.height);
  ctx.moveTo(0, canvas.height * 0.26);
  ctx.lineTo(canvas.width, canvas.height * 0.26);
  ctx.moveTo(0, canvas.height * 0.74);
  ctx.lineTo(canvas.width, canvas.height * 0.74);
  ctx.stroke();
  ctx.setLineDash([]);

  // Role Icon
  const emoji = ROLE_EMOJI_MAP[role.icon] ?? '🎴';
  ctx.font = '86px "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, canvas.width / 2, 126);

  // Tamil Script Title
  ctx.fillStyle = role.color;
  ctx.font = '900 72px "Noto Sans Tamil", "Latha", system-ui, sans-serif';
  ctx.fillText(role.tamilScript, canvas.width / 2, 232);

  // English Name
  ctx.fillStyle = '#1c1917';
  ctx.font = '900 54px system-ui, -apple-system, sans-serif';
  ctx.fillText(role.name.toUpperCase(), canvas.width / 2, 316);

  // Points Stamp Pill
  const pillW = 240;
  const pillH = 62;
  const pillX = (canvas.width - pillW) / 2;
  const pillY = 368;
  ctx.fillStyle = role.color;
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, 31);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 32px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${role.points} PTS`, canvas.width / 2, pillY + pillH / 2 + 2);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function OrigamiPaperChit({
  role,
  stage,
}: {
  role: RoleDefinition;
  stage: number;
}) {
  const rootRef = useRef<Group>(null);
  const topFlapRef = useRef<Group>(null);
  const bottomFlapRef = useRef<Group>(null);
  const leftFlapRef = useRef<Group>(null);
  const rightFlapRef = useRef<Group>(null);
  const entranceRef = useRef(0);

  const texture = useMemo(() => createRolePaperTexture(role), [role]);

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  useFrame((state, delta) => {
    const damp = Math.min(1, delta * 9);
    entranceRef.current = Math.min(1, entranceRef.current + delta * 3.4);
    const ease = 1 - Math.pow(1 - entranceRef.current, 3);

    if (rootRef.current) {
      const targetScale = (0.35 + ease * 0.65) * (stage >= 3 ? 1.08 : 0.94);
      rootRef.current.scale.setScalar(targetScale);

      const t = state.clock.elapsedTime;
      const tiltX = stage >= 3 ? Math.sin(t * 1.4) * 0.035 : -0.25 + (1 - ease) * 0.9;
      const tiltY = stage >= 3 ? Math.sin(t * 0.9) * 0.07 : Math.sin(t * 1.6) * 0.14;
      rootRef.current.rotation.x += (tiltX - rootRef.current.rotation.x) * damp;
      rootRef.current.rotation.y += (tiltY - rootRef.current.rotation.y) * damp;
      rootRef.current.position.y = (1 - ease) * -0.9 + Math.sin(t * 2.1) * 0.03;
    }

    // Tap 1: Outer Top & Bottom flaps unfold flat (Math.PI -> 0)
    const topBottomTarget = stage >= 1 ? 0 : Math.PI * 0.96;
    if (topFlapRef.current) {
      topFlapRef.current.rotation.x +=
        (topBottomTarget - topFlapRef.current.rotation.x) * damp;
    }
    if (bottomFlapRef.current) {
      bottomFlapRef.current.rotation.x +=
        (-topBottomTarget - bottomFlapRef.current.rotation.x) * damp;
    }

    // Tap 2: Inner Left & Right flaps unfold flat (Math.PI -> 0)
    const sideTarget = stage >= 2 ? 0 : Math.PI * 0.94;
    if (leftFlapRef.current) {
      leftFlapRef.current.rotation.y +=
        (sideTarget - leftFlapRef.current.rotation.y) * damp;
    }
    if (rightFlapRef.current) {
      rightFlapRef.current.rotation.y +=
        (-sideTarget - rightFlapRef.current.rotation.y) * damp;
    }
  });

  // Base flat sheet size: 2.7 x 1.8
  return (
    <group ref={rootRef}>
      {/* Center flat paper sheet carrying the printed secret role */}
      <mesh position={[0, 0, -0.008]} receiveShadow>
        <planeGeometry args={[2.7, 1.8]} />
        <meshStandardMaterial
          map={texture}
          roughness={0.85}
          metalness={0.02}
          side={DoubleSide}
          visible={stage >= 3}
        />
      </mesh>
      {/* Back blank parchment backing visible while still unfolding */}
      {stage < 3 && (
        <mesh position={[0, 0, -0.004]}>
          <planeGeometry args={[2.7, 1.8]} />
          <meshStandardMaterial color="#f5ebd1" roughness={0.9} side={DoubleSide} />
        </mesh>
      )}

      {/* Subtle mystery "?" seal visible at stage 2 before final reveal */}
      {stage === 2 && (
        <mesh position={[0, 0, 0.015]}>
          <circleGeometry args={[0.38, 24]} />
          <meshStandardMaterial color="#d97706" roughness={0.5} metalness={0.25} />
        </mesh>
      )}

      {/* Inner Left Flap (hinged at x = -0.68) */}
      <group
        ref={leftFlapRef}
        position={[-0.68, 0, 0.012]}
        rotation={[0, Math.PI * 0.94, 0]}
        visible={stage < 3}
      >
        <mesh position={[-0.34, 0, 0]} castShadow>
          <boxGeometry args={[0.68, 1.78, 0.024]} />
          <meshStandardMaterial color="#f8eed4" roughness={0.88} />
        </mesh>
      </group>

      {/* Inner Right Flap (hinged at x = +0.68) */}
      <group
        ref={rightFlapRef}
        position={[0.68, 0, 0.012]}
        rotation={[0, -Math.PI * 0.94, 0]}
        visible={stage < 3}
      >
        <mesh position={[0.34, 0, 0]} castShadow>
          <boxGeometry args={[0.68, 1.78, 0.024]} />
          <meshStandardMaterial color="#f3e5c3" roughness={0.88} />
        </mesh>
      </group>

      {/* Outer Top Flap (hinged at y = +0.45) */}
      <group
        ref={topFlapRef}
        position={[0, 0.45, 0.032]}
        rotation={[Math.PI * 0.96, 0, 0]}
        visible={stage < 3}
      >
        <mesh position={[0, 0.24, 0]} castShadow>
          <boxGeometry args={[1.42, 0.48, 0.024]} />
          <meshStandardMaterial color="#fdf6e3" roughness={0.86} />
        </mesh>
        {/* Red wax seal accent on outer fold */}
        {stage === 0 && (
          <mesh position={[0, 0.46, 0.018]}>
            <cylinderGeometry args={[0.11, 0.12, 0.02, 16]} />
            <meshStandardMaterial color="#b91c1c" roughness={0.45} />
          </mesh>
        )}
      </group>

      {/* Outer Bottom Flap (hinged at y = -0.45) */}
      <group
        ref={bottomFlapRef}
        position={[0, -0.45, 0.032]}
        rotation={[-Math.PI * 0.96, 0, 0]}
        visible={stage < 3}
      >
        <mesh position={[0, -0.24, 0]} castShadow>
          <boxGeometry args={[1.42, 0.48, 0.024]} />
          <meshStandardMaterial color="#efe0bc" roughness={0.88} />
        </mesh>
      </group>
    </group>
  );
}

const STAGE_PROMPTS = [
  'Tap to open outer fold (1/3)',
  'Tap to open inner fold (2/3)',
  'Tap once more to reveal your role! (3/3)',
  'Only you can see this secret role.',
];

export function ChitUnfoldOverlay({
  reveal,
  onAdvanceStage,
  onTuckAway,
}: ChitUnfoldOverlayProps) {
  const stage = reveal.unfoldStage;
  const isRevealed = stage >= 3;

  const handlePaperTap = () => {
    if (isRevealed) return;
    const next = Math.min(3, stage + 1);
    audioManager.playPaperUnfold(next);
    if (next >= 3) {
      void hapticsManager.success();
    } else {
      void hapticsManager.chitUnfold();
    }
    onAdvanceStage(next);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col items-center justify-between bg-black/60 p-4 backdrop-blur-md"
      onClick={!isRevealed ? handlePaperTap : undefined}
    >
      {/* Top Banner */}
      <div className="mt-4 text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/35 bg-[#23140c]/90 px-4 py-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-200 shadow-lg">
          <span>Round {reveal.roundNumber}</span>
          <span className="h-1 w-1 rounded-full bg-amber-400" />
          <span>{isRevealed ? 'Your Secret Role' : `Unfold ${stage}/3`}</span>
        </div>
      </div>

      {/* Center 3D Interactive Folded Paper */}
      <div className="relative h-[56vh] w-full max-w-xl cursor-pointer">
        <Canvas camera={{ position: [0, 0, 3.8], fov: 42 }}>
          <ambientLight intensity={0.85} color="#fff7ed" />
          <directionalLight position={[2, 4, 5]} intensity={1.2} color="#fffbeb" />
          <pointLight position={[-2, -1, 3]} intensity={0.45} color="#fbbf24" />
          <Suspense fallback={null}>
            <OrigamiPaperChit role={reveal.role} stage={stage} />
            <Environment preset="apartment" environmentIntensity={0.25} />
          </Suspense>
        </Canvas>
      </div>

      {/* Bottom Action & Prompt */}
      <div className="mb-4 flex w-full max-w-sm flex-col items-center gap-2.5 text-center">
        <p className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-100 drop-shadow">
          {!isRevealed && <Hand className="h-4 w-4 animate-bounce text-amber-400" />}
          {STAGE_PROMPTS[Math.min(stage, 3)]}
        </p>

        {/* Stage Progress Dots */}
        {!isRevealed && (
          <div className="flex items-center gap-2">
            {[1, 2, 3].map((dot) => (
              <span
                key={dot}
                className={`h-2.5 w-8 rounded-full transition ${
                  stage >= dot ? 'bg-amber-400' : 'bg-white/25'
                }`}
              />
            ))}
          </div>
        )}

        {isRevealed ? (
          <div className="flex w-full flex-col gap-2">
            <div className="rounded-2xl border border-amber-400/25 bg-[#23140c]/90 px-3.5 py-2 text-xs text-amber-100/90">
              {reveal.role.description}
            </div>
            <button
              type="button"
              onClick={() => {
                audioManager.playTap();
                onTuckAway();
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-3 text-sm font-black text-stone-950 shadow-xl transition hover:brightness-110 active:scale-[0.98]"
            >
              <EyeOff className="h-4 w-4" />
              Keep Secret & Watch Table
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handlePaperTap();
            }}
            className="w-full rounded-2xl border border-amber-300/45 bg-amber-500/90 px-5 py-3 text-sm font-black text-stone-950 shadow-xl transition hover:bg-amber-400 active:scale-[0.98]"
          >
            Tap to Unfold ({stage + 1}/3)
          </button>
        )}
      </div>
    </div>
  );
}
