import { Suspense, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, OrbitControls } from '@react-three/drei';
import { Vector3 } from 'three';
import {
  HAIR_COLORS,
  SHIRT_COLORS,
  SKIN_TONES,
  type AccessoryId,
  type AvatarConfig,
  type OutfitId,
} from '@raja-rani/shared';
import { ArrowLeft, Check, Shuffle, Sparkles } from 'lucide-react';
import { Avatar3D } from '../avatar/Avatar3D.tsx';
import type { AvatarExpression } from '../avatar/ProceduralAvatar.tsx';
import { audioManager } from '../../services/audioManager.ts';
import { hapticsManager } from '../../services/hapticsManager.ts';

interface AvatarCreatorProps {
  initialAvatar: AvatarConfig;
  onSave: (avatar: AvatarConfig) => void;
  onCancel?: () => void;
  saveLabel?: string;
}

const MALE_OUTFITS: ReadonlyArray<{ id: OutfitId; label: string }> = [
  { id: 'casual', label: 'Hoodie' },
  { id: 'casual2', label: 'Street' },
  { id: 'suit', label: 'Suit' },
  { id: 'king', label: 'Royal' },
  { id: 'beach', label: 'Beach' },
  { id: 'adventurer', label: 'Explorer' },
  { id: 'punk', label: 'Punk' },
];

const FEMALE_OUTFITS: ReadonlyArray<{ id: OutfitId; label: string }> = [
  { id: 'casual', label: 'Casual' },
  { id: 'formal', label: 'Formal' },
  { id: 'suit', label: 'Blazer' },
  { id: 'medieval', label: 'Royal' },
  { id: 'adventurer', label: 'Explorer' },
  { id: 'punk', label: 'Punk' },
  { id: 'worker', label: 'Jacket' },
];

const ACCESSORIES: ReadonlyArray<{ id: AccessoryId; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'glasses', label: 'Glasses' },
  { id: 'sunglasses', label: 'Shades' },
  { id: 'cap', label: 'Cap' },
  { id: 'crown_hat', label: 'Crown' },
  { id: 'mustache', label: 'Mustache' },
  { id: 'bindi_earrings', label: 'Jhumka' },
  { id: 'flowers', label: 'Mallipoo' },
];

const EXPRESSIONS: ReadonlyArray<{ id: AvatarExpression; label: string }> = [
  { id: 'neutral', label: 'Normal' },
  { id: 'happy', label: 'Smile' },
  { id: 'smirk', label: 'Smirk' },
  { id: 'nervous', label: 'Nervous' },
  { id: 'shocked', label: 'Shocked' },
  { id: 'thief', label: 'Thief' },
];

function randomOf<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

type CameraFocusMode = 'full' | 'face';

function StudioCameraRig({
  focusMode,
  focusTrigger,
  isFemale,
}: {
  focusMode: CameraFocusMode;
  focusTrigger: number;
  isFemale: boolean;
}) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const { camera } = useThree();
  const isTransitioningRef = useRef(false);
  const desiredPos = useRef(new Vector3(0, 1.28, 3.85));
  const desiredTarget = useRef(new Vector3(0, 1.06, 0));

  useEffect(() => {
    const faceY = isFemale ? 1.54 : 1.52;
    if (focusMode === 'face') {
      desiredPos.current.set(0, faceY + 0.03, 0.98);
      desiredTarget.current.set(0, faceY, 0);
    } else {
      desiredPos.current.set(0, 1.28, 3.85);
      desiredTarget.current.set(0, 1.06, 0);
    }
    isTransitioningRef.current = true;
  }, [focusMode, focusTrigger, isFemale]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls || !isTransitioningRef.current) return;
    const t = Math.min(1, delta * 7.5);
    camera.position.lerp(desiredPos.current, t);
    controls.target.lerp(desiredTarget.current, t);
    controls.update();
    if (
      camera.position.distanceTo(desiredPos.current) < 0.01 &&
      controls.target.distanceTo(desiredTarget.current) < 0.01
    ) {
      isTransitioningRef.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enablePan={false}
      enableZoom
      minDistance={0.75}
      maxDistance={4.8}
      minPolarAngle={Math.PI / 3.2}
      maxPolarAngle={Math.PI / 1.98}
      target={[0, 1.06, 0]}
      onStart={() => {
        isTransitioningRef.current = false;
      }}
    />
  );
}

export function AvatarCreator({
  initialAvatar,
  onSave,
  onCancel,
  saveLabel = 'Save Avatar',
}: AvatarCreatorProps) {
  const [draft, setDraft] = useState<AvatarConfig>({ ...initialAvatar });
  const [expression, setExpression] = useState<AvatarExpression>('happy');
  const [focusMode, setFocusMode] = useState<CameraFocusMode>('full');
  const [focusTrigger, setFocusTrigger] = useState(0);

  const requestFocus = (mode: CameraFocusMode) => {
    setFocusMode(mode);
    setFocusTrigger((n) => n + 1);
  };

  const update = <K extends keyof AvatarConfig>(
    key: K,
    value: AvatarConfig[K],
    focus?: CameraFocusMode,
  ) => {
    audioManager.playTap();
    setDraft((prev) => ({ ...prev, [key]: value }));
    if (focus) requestFocus(focus);
  };

  const handleRandomize = () => {
    audioManager.playTap();
    void hapticsManager.shakeTick();
    setDraft((prev) => {
      const gender = Math.random() < 0.5 ? 'female' : 'male';
      const outfitPool: OutfitId[] =
        gender === 'female'
          ? ['casual', 'formal', 'suit', 'medieval', 'adventurer', 'punk', 'worker']
          : ['casual', 'casual2', 'suit', 'king', 'beach', 'adventurer', 'punk'];
      const accPool =
        gender === 'female'
          ? (['none', 'bindi_earrings', 'flowers', 'glasses', 'sunglasses'] as AccessoryId[])
          : (['none', 'glasses', 'sunglasses', 'cap', 'mustache'] as AccessoryId[]);
      return {
        ...prev,
        gender,
        outfit: randomOf(outfitPool),
        skinTone: randomOf(SKIN_TONES),
        hairStyle: 'short',
        hairColor: randomOf(HAIR_COLORS),
        shirtColor: randomOf(SHIRT_COLORS),
        accessory: randomOf(accPool),
      };
    });
  };

  const handleSave = () => {
    audioManager.playTap();
    void hapticsManager.success();
    const cleaned: AvatarConfig = {
      ...draft,
      displayName: draft.displayName.trim().slice(0, 18) || 'Player',
    };
    onSave(cleaned);
  };

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-gradient-to-b from-[#2b1a10] via-[#1f120b] to-[#140c07] text-amber-50 lg:flex-row">
      {/* Top / Left: Interactive 3D Rotating Preview */}
      <div className="relative h-[46vh] w-full shrink-0 lg:h-full lg:flex-1">
        <Canvas
          shadows
          dpr={[1, 2]}
          camera={{ position: [0, 1.28, 3.85], fov: 38 }}
          className="h-full w-full"
        >
          <color attach="background" args={['#24160e']} />
          <fog attach="fog" args={['#24160e', 5, 12]} />
          <ambientLight intensity={0.5} color="#ffecd2" />
          <hemisphereLight args={['#ffe4b5', '#3b2416', 0.6]} />
          <directionalLight
            position={[3, 5, 4]}
            intensity={1.5}
            color="#fff4dc"
            castShadow
            shadow-mapSize-width={1024}
            shadow-mapSize-height={1024}
          />
          <pointLight position={[-2.5, 2.2, -1.5]} intensity={0.8} color="#f59e0b" />

          <Suspense fallback={null}>
            {/* Wooden Turntable Pedestal */}
            <mesh position={[0, -0.06, 0]} receiveShadow>
              <cylinderGeometry args={[0.85, 0.96, 0.12, 32]} />
              <meshStandardMaterial color="#5c3317" roughness={0.62} />
            </mesh>
            <mesh position={[0, -0.01, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.85, 0.025, 10, 48]} />
              <meshStandardMaterial color="#d49b38" roughness={0.35} metalness={0.75} />
            </mesh>

            <Avatar3D
              config={draft}
              seated={false}
              expression={expression}
              animationState={
                expression === 'shocked'
                  ? 'shocked'
                  : expression === 'thief'
                    ? 'transform_thief'
                    : 'idle'
              }
              showThiefMask={expression === 'thief'}
              showLootBag={expression === 'thief'}
            />

            <ContactShadows position={[0, 0.005, 0]} opacity={0.5} scale={4} blur={2} />
            <Environment preset="apartment" environmentIntensity={0.35} />
          </Suspense>

          <StudioCameraRig
            focusMode={focusMode}
            focusTrigger={focusTrigger}
            isFemale={draft.gender === 'female'}
          />
        </Canvas>

        {/* Compact Top Bar Overlay (keeps head & crown unobstructed!) */}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between gap-2 p-2.5">
          <div className="pointer-events-auto flex items-center gap-1.5">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-amber-400/30 bg-[#26160d]/85 text-amber-100 backdrop-blur-md hover:bg-amber-900/70"
                aria-label="Back"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <div className="rounded-full border border-amber-400/25 bg-[#26160d]/80 px-2.5 py-1 backdrop-blur-md">
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-amber-100">
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                Studio
              </span>
            </div>
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            <div className="flex rounded-full border border-amber-400/25 bg-[#26160d]/85 p-0.5 backdrop-blur-md">
              {(['full', 'face'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    audioManager.playTap();
                    requestFocus(m);
                  }}
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold capitalize transition ${
                    focusMode === m
                      ? 'bg-amber-500 text-stone-950'
                      : 'text-amber-100/75 hover:text-amber-100'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleRandomize}
              className="inline-flex h-8 items-center gap-1 rounded-full border border-amber-400/35 bg-amber-950/85 px-2.5 text-[11px] font-bold text-amber-100 backdrop-blur-md transition hover:bg-amber-900"
            >
              <Shuffle className="h-3 w-3 text-amber-400" />
              Random
            </button>
          </div>
        </div>

        {/* Expression Tester Pills */}
        <div className="absolute inset-x-0 bottom-2 flex justify-center gap-1 overflow-x-auto px-2">
          {EXPRESSIONS.map((exp) => (
            <button
              key={exp.id}
              type="button"
              onClick={() => {
                audioManager.playTap();
                setExpression(exp.id);
                requestFocus('face');
              }}
              className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold backdrop-blur-md transition ${
                expression === exp.id
                  ? 'bg-amber-500 text-stone-950 shadow'
                  : 'border border-amber-300/20 bg-stone-950/65 text-amber-100/85 hover:bg-stone-800/80'
              }`}
            >
              {exp.label}
            </button>
          ))}
        </div>
      </div>

      {/* Bottom / Right: Customization Controls Panel */}
      <div className="flex flex-1 flex-col overflow-hidden border-t border-amber-400/20 bg-[#1e120b] lg:h-full lg:max-w-md lg:border-l lg:border-t-0">
        <div className="flex-1 space-y-3 overflow-y-auto p-3.5 pb-5">
          {/* Display Name */}
          <div>
            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-amber-300/85">
              Display Name
            </label>
            <input
              type="text"
              maxLength={18}
              value={draft.displayName}
              onChange={(e) => setDraft((prev) => ({ ...prev, displayName: e.target.value }))}
              placeholder="Enter your name"
              className="w-full rounded-xl border border-amber-400/30 bg-stone-950/65 px-3.5 py-2.5 text-sm font-semibold text-amber-50 placeholder:text-amber-200/35 focus:border-amber-400 focus:outline-none"
            />
          </div>

          {/* Character Gender Toggle */}
          <div>
            <span className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-amber-300/85">
              Character
            </span>
            <div className="grid grid-cols-2 gap-2">
              {(['male', 'female'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    audioManager.playTap();
                    setDraft((prev) => ({
                      ...prev,
                      gender: g,
                      outfit: 'casual',
                      hairStyle:
                        g === 'female' && (prev.hairStyle === 'spiky' || prev.hairStyle === 'bald')
                          ? 'long'
                          : g === 'male' &&
                              (prev.hairStyle === 'long' ||
                                prev.hairStyle === 'braid' ||
                                prev.hairStyle === 'bob')
                            ? 'short'
                            : prev.hairStyle,
                      accessory:
                        g === 'female' && prev.accessory === 'mustache'
                          ? 'bindi_earrings'
                          : g === 'male' &&
                              (prev.accessory === 'bindi_earrings' || prev.accessory === 'flowers')
                            ? 'none'
                            : prev.accessory,
                    }));
                    requestFocus('full');
                  }}
                  className={`rounded-xl border px-3 py-2 text-xs font-extrabold capitalize transition ${
                    draft.gender === g
                      ? 'border-amber-400 bg-amber-500 text-stone-950'
                      : 'border-amber-400/20 bg-stone-950/50 text-amber-100 hover:bg-amber-950/60'
                  }`}
                >
                  {g === 'female' ? '👩 Female' : '👨 Male'}
                </button>
              ))}
            </div>
          </div>

          {/* Outfit / Dress Style Selector (Real Rigged 3D GLB Outfits!) */}
          <div>
            <span className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-amber-300/85">
              Dress / Outfit
            </span>
            <div className="grid grid-cols-4 gap-1.5">
              {(draft.gender === 'female' ? FEMALE_OUTFITS : MALE_OUTFITS).map((of) => (
                <button
                  key={of.id}
                  type="button"
                  onClick={() => update('outfit', of.id, 'full')}
                  className={`rounded-xl border px-2 py-2 text-[11px] font-bold transition ${
                    (draft.gender === 'male' && draft.outfit === 'farmer'
                      ? 'casual'
                      : (draft.outfit ?? 'casual')) === of.id
                      ? 'border-amber-400 bg-amber-500 text-stone-950'
                      : 'border-amber-400/20 bg-stone-950/50 text-amber-100 hover:bg-amber-950/60'
                  }`}
                >
                  {of.label}
                </button>
              ))}
            </div>
          </div>

          {/* Skin Tone */}
          <div>
            <span className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-amber-300/85">
              Skin Tone
            </span>
            <div className="flex flex-wrap gap-2.5">
              {SKIN_TONES.map((tone) => (
                <button
                  key={tone}
                  type="button"
                  onClick={() => update('skinTone', tone, 'face')}
                  className={`h-9 w-9 rounded-full border-2 transition ${
                    draft.skinTone === tone
                      ? 'scale-110 border-amber-300 ring-2 ring-amber-400/50'
                      : 'border-white/15 hover:scale-105'
                  }`}
                  style={{ backgroundColor: tone }}
                  aria-label={`Skin tone ${tone}`}
                />
              ))}
            </div>
          </div>

          {/* Hair Color */}
          <div>
            <span className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-amber-300/85">
              Hair Color
            </span>
            <div className="flex flex-wrap gap-2.5">
              {HAIR_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => update('hairColor', color, 'face')}
                  className={`h-8 w-8 rounded-full border-2 transition ${
                    draft.hairColor === color
                      ? 'scale-110 border-amber-300 ring-2 ring-amber-400/50'
                      : 'border-white/15 hover:scale-105'
                  }`}
                  style={{ backgroundColor: color }}
                  aria-label={`Hair color ${color}`}
                />
              ))}
            </div>
          </div>

          {/* Outfit / Shirt Color */}
          <div>
            <span className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-amber-300/85">
              Outfit / Shirt Color
            </span>
            <div className="flex flex-wrap gap-2.5">
              {SHIRT_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => update('shirtColor', color, 'full')}
                  className={`h-9 w-9 rounded-xl border-2 transition ${
                    draft.shirtColor === color
                      ? 'scale-110 border-amber-300 ring-2 ring-amber-400/50'
                      : 'border-white/15 hover:scale-105'
                  }`}
                  style={{ backgroundColor: color }}
                  aria-label={`Shirt color ${color}`}
                />
              ))}
            </div>
          </div>

          {/* Accessories */}
          <div>
            <span className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-amber-300/85">
              Accessory
            </span>
            <div className="grid grid-cols-3 gap-2">
              {ACCESSORIES.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => update('accessory', acc.id, 'face')}
                  className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    draft.accessory === acc.id
                      ? 'border-amber-400 bg-amber-500 text-stone-950'
                      : 'border-amber-400/20 bg-stone-950/50 text-amber-100 hover:bg-amber-950/60'
                  }`}
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Sticky Footer Action */}
        <div className="border-t border-amber-400/20 bg-[#26160d]/95 p-4">
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-3 text-sm font-extrabold text-stone-950 shadow-lg shadow-amber-900/30 transition hover:brightness-110 active:scale-[0.98]"
          >
            <Check className="h-4 w-4 stroke-[3]" />
            {saveLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
