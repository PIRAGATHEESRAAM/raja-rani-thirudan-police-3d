import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AvatarConfig,
  ChatMessage,
  ChitScatterPayload,
  ChitState,
  EmoteType,
  PrivateChitReveal,
  RoomState,
  SessionPace,
  ShakeState,
  ShowdownResult,
} from '@raja-rani/shared';
import { MIN_PLAYERS } from '@raja-rani/shared';
import {
  ClipboardList,
  Crosshair,
  Crown,
  Eye,
  Flag,
  Hand,
  MessageCircle,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AvatarCreator } from './components/creator/AvatarCreator.tsx';
import { ChitUnfoldOverlay } from './components/game/ChitUnfoldOverlay.tsx';
import { NotebookScoreboard } from './components/game/NotebookScoreboard.tsx';
import { ChatDrawer } from './components/hud/ChatDrawer.tsx';
import { HomeScreen } from './components/lobby/HomeScreen.tsx';
import { LobbyScreen } from './components/lobby/LobbyScreen.tsx';
import {
  TabletopScene,
  type TabletopViewMode,
} from './components/scene/TabletopScene.tsx';
import { audioManager } from './services/audioManager.ts';
import { hapticsManager } from './services/hapticsManager.ts';
import { motionManager } from './services/motionManager.ts';
import { getSocket } from './services/socketClient.ts';
import { loadSavedAvatar, saveAvatar } from './utils/avatarStorage.ts';

function getInviteCodeFromUrl(): string {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  return (params.get('room') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
}

const EMOTE_BUTTONS: ReadonlyArray<{ id: EmoteType; emoji: string; label: string }> = [
  { id: 'innocent', emoji: '😇', label: 'Innocent' },
  { id: 'sweat', emoji: '😰', label: 'Sweat' },
  { id: 'smirk', emoji: '😏', label: 'Smirk' },
  { id: 'laugh', emoji: '😂', label: 'Laugh' },
  { id: 'point', emoji: '👉', label: 'Point' },
];

export default function App() {
  const [connected, setConnected] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [avatar, setAvatar] = useState<AvatarConfig>(() => loadSavedAvatar());
  const [showAvatarCreator, setShowAvatarCreator] = useState(false);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [localPlayerId, setLocalPlayerId] = useState<string | null>(null);
  const localPlayerIdRef = useRef<string | null>(null);
  localPlayerIdRef.current = localPlayerId;
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dropSeed, setDropSeed] = useState(1);

  // Room creation setup (mirrored live onto the 3D table chairs!)
  const [seatCount, setSeatCount] = useState(MIN_PLAYERS);
  const [withBots, setWithBots] = useState(true);
  const [sessionPace, setSessionPace] = useState<SessionPace>('normal');

  const [viewMode, setViewMode] = useState<TabletopViewMode>('overview');
  const [previewSeatOverride, setPreviewSeatOverride] = useState<number | null>(null);

  // Phase 3: Hold-to-Shake (pure accelerometer/drag driven — NO auto-shake!)
  const [remoteShake, setRemoteShake] = useState<ShakeState | null>(null);
  const [localHolding, setLocalHolding] = useState(false);
  const [localShaking, setLocalShaking] = useState(false);
  const [localShakeIntensity, setLocalShakeIntensity] = useState(0);
  const [localAcceleration, setLocalAcceleration] = useState({ x: 0, y: 0, z: 0 });
  const [isHandsOpening, setIsHandsOpening] = useState(false);
  const [tossTrigger, setTossTrigger] = useState(0);
  const [tossEnergy, setTossEnergy] = useState(0.55);

  // Scoreboard Peek Overlay (never auto-opens after rounds!)
  const [showScorePeek, setShowScorePeek] = useState(false);

  // In-room Chat Box
  const [chatOpen, setChatOpen] = useState(false);
  const [unreadChat, setUnreadChat] = useState(0);
  const chatOpenRef = useRef(false);
  chatOpenRef.current = chatOpen;

  // Live crosshair lock-on target while Police aims
  const [crosshairTargetId, setCrosshairTargetId] = useState<string | null>(null);
  const [shotFlash, setShotFlash] = useState(false);

  // Phase 3: Private Chit Reveal
  const [privateChit, setPrivateChit] = useState<PrivateChitReveal | null>(null);
  const [showUnfoldOverlay, setShowUnfoldOverlay] = useState(false);

  // Phase 4: Showdown Cinematic Timer & Shot FX
  const [lastShotAt, setLastShotAt] = useState(0);
  const [showdownElapsed, setShowdownElapsed] = useState(0);
  const showdownAudioFlagsRef = useRef({ transform: false, laugh: false, fanfare: false });

  const shakeRef = useRef({
    holding: false,
    isShaking: false,
    intensity: 0,
    peakIntensity: 0,
    accel: { x: 0, y: 0, z: 0 },
    lastMotionAt: 0,
    holdPointerId: -1,
    lastPointerX: 0,
    lastPointerY: 0,
    lastSoundAt: 0,
    lastUiSyncAt: 0,
  });

  const initialJoinCode = useMemo(() => getInviteCodeFromUrl(), []);

  const localPlayer = useMemo(
    () => room?.players.find((p) => p.id === localPlayerId) ?? null,
    [room, localPlayerId],
  );

  const activeSeatIndex = previewSeatOverride ?? localPlayer?.seatIndex ?? 0;
  const isInActiveGame = Boolean(room && room.phase !== 'LOBBY');
  const activeHumans = useMemo(
    () => room?.players.filter((p) => !p.isBot && p.isConnected) ?? [],
    [room],
  );
  const endVoteCount = room?.endVotes?.length ?? 0;
  const hasVotedEnd = Boolean(localPlayerId && room?.endVotes?.includes(localPlayerId));
  const isLocalShuffler = Boolean(
    localPlayerId && room?.shufflerPlayerId === localPlayerId,
  );
  const isLocalRaja = Boolean(localPlayerId && room?.rajaPlayerId === localPlayerId);
  const isLocalPolice = Boolean(localPlayerId && room?.policePlayerId === localPlayerId);
  const canClaimChit = Boolean(
    room?.phase === 'UNFOLDING' && localPlayer && !localPlayer.hasClaimedChit,
  );

  const crosshairTargetPlayer = useMemo(
    () => room?.players.find((p) => p.id === crosshairTargetId) ?? null,
    [room, crosshairTargetId],
  );

  const shufflerName = useMemo(() => {
    if (!room?.shufflerPlayerId) return null;
    return (
      room.players.find((p) => p.id === room.shufflerPlayerId)?.avatar.displayName ?? null
    );
  }, [room]);

  const policeName = useMemo(() => {
    if (!room?.policePlayerId) return null;
    const p = room.players.find((p) => p.id === room.policePlayerId);
    // Only show Police name once Police has actually opened their chit & revealed!
    return p?.revealedRoleId === 'police' ? p.avatar.displayName : null;
  }, [room]);

  // Socket event wiring
  useEffect(() => {
    const socket = getSocket();

    const onConnect = () => {
      setConnected(true);
      setConnectionError(null);
      setErrorMsg(null);
    };
    const onDisconnect = () => setConnected(false);
    const onConnectError = (err: Error) => {
      setConnected(false);
      setConnectionError(err.message || 'Unable to reach game server');
    };
    const onRoomState = (nextRoom: RoomState) => {
      setRoom((prev) => {
        if (prev?.phase === 'LOBBY' && nextRoom.phase !== 'LOBBY') {
          setViewMode('pov');
          setPreviewSeatOverride(null);
          setPrivateChit(null);
          setShowUnfoldOverlay(false);
        } else if (prev && prev.currentRound !== nextRoom.currentRound) {
          setPrivateChit(null);
          setShowUnfoldOverlay(false);
          setIsHandsOpening(false);
          setShowdownElapsed(0);
          setCrosshairTargetId(null);
          setRemoteShake(null);
          if (
            nextRoom.phase === 'SHUFFLING' &&
            localPlayerIdRef.current &&
            nextRoom.shufflerPlayerId === localPlayerIdRef.current
          ) {
            setViewMode('pov');
          }
        } else if (prev && prev.phase !== 'LOBBY' && nextRoom.phase === 'LOBBY') {
          setViewMode('overview');
          setPreviewSeatOverride(null);
          setPrivateChit(null);
          setShowUnfoldOverlay(false);
          setShowScorePeek(false);
          setIsHandsOpening(false);
          setShowdownElapsed(0);
        }

        // Audio & camera cues on phase transitions
        if (prev?.phase === 'RAJA_REVEAL' && nextRoom.phase === 'INVESTIGATION') {
          setShowUnfoldOverlay(false);
          setCrosshairTargetId(null);
          // Switch Police right into POV mode with revolver & crosshair!
          if (localPlayerIdRef.current && nextRoom.policePlayerId === localPlayerIdRef.current) {
            setViewMode('pov');
          }
          audioManager.playRajaChime();
          void hapticsManager.chitToss();
        }
        if (prev?.phase !== 'GAME_OVER' && nextRoom.phase === 'GAME_OVER') {
          setShowScorePeek(false);
          audioManager.playVictoryFanfare();
        }
        return nextRoom;
      });
      if (nextRoom.shakeState) {
        setRemoteShake(nextRoom.shakeState);
      }
    };
    const onShakeState = (shake: ShakeState) => setRemoteShake(shake);
    const onChitsUpdated = (chits: ChitState[]) => {
      setRoom((prev) => (prev ? { ...prev, chits } : prev));
    };
    const onPrivateChit = (reveal: PrivateChitReveal) => {
      setPrivateChit(reveal);
    };
    const onShowdown = (result: ShowdownResult) => {
      setLastShotAt(performance.now());
      setShowdownElapsed(0);
      setCrosshairTargetId(null);
      setShotFlash(true);
      setTimeout(() => setShotFlash(false), 180);
      showdownAudioFlagsRef.current = { transform: false, laugh: false, fanfare: false };
      setShowUnfoldOverlay(false);
      audioManager.playGunShot();
      void hapticsManager.shotImpact();

      if (result.caught) {
        setTimeout(() => {
          audioManager.playVictoryFanfare();
          void hapticsManager.success();
        }, 420);
      } else {
        setTimeout(() => {
          audioManager.playInnocentBuzzer();
          void hapticsManager.error();
        }, 280);
      }
    };
    const onRoomClosed = (reason: string) => {
      setRoom(null);
      setLocalPlayerId(null);
      setPrivateChit(null);
      setShowUnfoldOverlay(false);
      setChatOpen(false);
      setUnreadChat(0);
      setViewMode('overview');
      setErrorMsg(reason);
    };
    const onChatMessage = (msg: ChatMessage) => {
      setRoom((prev) => {
        if (!prev) return prev;
        const nextMessages = [...(prev.messages ?? []), msg].slice(-40);
        return { ...prev, messages: nextMessages };
      });
      if (!chatOpenRef.current) {
        setUnreadChat((n) => n + 1);
        audioManager.playEmotePop();
      }
    };
    const onError = (msg: string) => setErrorMsg(msg);

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.on('room:state', onRoomState);
    socket.on('game:shakeState', onShakeState);
    socket.on('game:chitsUpdated', onChitsUpdated);
    socket.on('game:privateChit', onPrivateChit);
    socket.on('game:showdown', onShowdown);
    socket.on('room:closed', onRoomClosed);
    socket.on('chat:message', onChatMessage);
    socket.on('game:error', onError);

    if (socket.connected) setConnected(true);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.off('room:state', onRoomState);
      socket.off('game:shakeState', onShakeState);
      socket.off('game:chitsUpdated', onChitsUpdated);
      socket.off('game:privateChit', onPrivateChit);
      socket.off('game:showdown', onShowdown);
      socket.off('room:closed', onRoomClosed);
      socket.off('chat:message', onChatMessage);
      socket.off('game:error', onError);
    };
  }, []);

  // Drive Showdown timeline clock (mask slide, loot bag pop, thief laugh & escape!)
  useEffect(() => {
    if (room?.phase !== 'SHOWDOWN_RESULT' || !room.lastShowdown) return;
    const start = performance.now();
    const caught = room.lastShowdown.caught;

    const timer = setInterval(() => {
      const elapsed = (performance.now() - start) / 1000;
      setShowdownElapsed(elapsed);

      if (!caught) {
        if (elapsed >= 1.2 && !showdownAudioFlagsRef.current.transform) {
          showdownAudioFlagsRef.current.transform = true;
          audioManager.playThiefTransform();
        }
        if (elapsed >= 3.45 && !showdownAudioFlagsRef.current.laugh) {
          showdownAudioFlagsRef.current.laugh = true;
          audioManager.playThiefLaugh();
        }
      }
    }, 45);

    return () => clearInterval(timer);
  }, [room?.phase, room?.lastShowdown?.timestamp]);

  // Fast 20 Hz socket broadcast + instant audio/haptic response; 3D hands read live ref at 60 FPS!
  useEffect(() => {
    if (!localHolding) return;
    let tickCount = 0;
    const interval = setInterval(() => {
      if (!shakeRef.current.holding) return;
      const now = performance.now();
      const idleMs = now - shakeRef.current.lastMotionAt;

      if (idleMs > 135) {
        shakeRef.current.intensity = Math.max(0, shakeRef.current.intensity * 0.45);
        shakeRef.current.accel = {
          x: shakeRef.current.accel.x * 0.45,
          y: shakeRef.current.accel.y * 0.45,
          z: shakeRef.current.accel.z * 0.45,
        };
        if (shakeRef.current.intensity < 0.04) {
          shakeRef.current.intensity = 0;
          shakeRef.current.isShaking = false;
          shakeRef.current.accel = { x: 0, y: 0, z: 0 };
        }
      }

      const intensity = shakeRef.current.intensity;
      const isShaking = intensity >= 0.06;
      const accel = shakeRef.current.accel;

      // Throttle React HUD state updates (~10 Hz) so 3D hands stay buttery 60 FPS
      if (now - shakeRef.current.lastUiSyncAt >= 95) {
        shakeRef.current.lastUiSyncAt = now;
        setLocalShaking(isShaking);
        setLocalShakeIntensity(intensity);
        setLocalAcceleration({ ...accel });
      }

      if (isShaking && now - shakeRef.current.lastSoundAt > 90) {
        shakeRef.current.lastSoundAt = now;
        tickCount += 1;
        audioManager.playPaperRustle(intensity);
        if (tickCount % 2 === 0) void hapticsManager.shakeTick();
      }

      getSocket().emit('game:shakeUpdate', {
        isHolding: true,
        isShaking,
        intensity,
        acceleration: accel,
      });
    }, 50);

    return () => clearInterval(interval);
  }, [localHolding]);

  const startHolding = useCallback(
    (pointerId = -1, x = 0, y = 0) => {
      if (!isLocalShuffler || room?.phase !== 'SHUFFLING' || shakeRef.current.holding) {
        return;
      }
      shakeRef.current.holding = true;
      shakeRef.current.isShaking = false;
      shakeRef.current.intensity = 0;
      shakeRef.current.peakIntensity = 0;
      shakeRef.current.accel = { x: 0, y: 0, z: 0 };
      shakeRef.current.lastMotionAt = 0;
      shakeRef.current.holdPointerId = pointerId;
      shakeRef.current.lastPointerX = x;
      shakeRef.current.lastPointerY = y;

      setLocalHolding(true);
      setLocalShaking(false);
      setLocalShakeIntensity(0);
      setLocalAcceleration({ x: 0, y: 0, z: 0 });
      void hapticsManager.chitUnfold();

      void motionManager.start((sample) => {
        if (!shakeRef.current.holding) return;
        if (sample.isShaking && sample.intensity > 0) {
          shakeRef.current.intensity = sample.intensity;
          shakeRef.current.peakIntensity = Math.max(
            shakeRef.current.peakIntensity,
            sample.intensity,
          );
          shakeRef.current.isShaking = true;
          shakeRef.current.accel = { x: sample.x, y: sample.y, z: sample.z };
          const now = performance.now();
          shakeRef.current.lastMotionAt = now;
          if (sample.intensity > 0.22 && now - shakeRef.current.lastSoundAt > 85) {
            shakeRef.current.lastSoundAt = now;
            audioManager.playPaperRustle(sample.intensity);
            void hapticsManager.shakeTick();
          }
        }
      });

      getSocket().emit('game:shakeUpdate', {
        isHolding: true,
        isShaking: false,
        intensity: 0,
        acceleration: { x: 0, y: 0, z: 0 },
      });
    },
    [isLocalShuffler, room?.phase],
  );

  const stopHoldingAndToss = useCallback(() => {
    if (!shakeRef.current.holding) return;
    const capturedEnergy = Math.max(0.42, shakeRef.current.peakIntensity);
    shakeRef.current.holding = false;
    shakeRef.current.isShaking = false;
    shakeRef.current.intensity = 0;
    shakeRef.current.peakIntensity = 0;
    shakeRef.current.accel = { x: 0, y: 0, z: 0 };
    shakeRef.current.holdPointerId = -1;
    motionManager.stop();
    setLocalHolding(false);
    setLocalShaking(false);
    setLocalShakeIntensity(0);
    setLocalAcceleration({ x: 0, y: 0, z: 0 });

    getSocket().emit('game:shakeUpdate', {
      isHolding: false,
      isShaking: false,
      intensity: 0,
      acceleration: { x: 0, y: 0, z: 0 },
    });

    if (!room || room.phase !== 'SHUFFLING' || !isLocalShuffler) return;

    audioManager.playChitToss();
    void hapticsManager.chitToss();
    setIsHandsOpening(true);
    setTossEnergy(capturedEnergy);
    setTossTrigger((n) => n + 1);

    getSocket().emit('game:tossChits', {
      chits: room.chits.map((c) => ({
        id: c.id,
        transform: c.transform,
        isSettled: false,
      })),
    });

    setTimeout(() => setIsHandsOpening(false), 550);
  }, [isLocalShuffler, room]);

  // Desktop Spacebar & pointer-wiggle fallback (ONLY for the holding pointer, never camera drag!)
  useEffect(() => {
    if (!isLocalShuffler || room?.phase !== 'SHUFFLING') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        startHolding(-1, 0, 0);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        stopHoldingAndToss();
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!shakeRef.current.holding) return;
      if (
        shakeRef.current.holdPointerId !== -1 &&
        e.pointerId !== shakeRef.current.holdPointerId
      ) {
        return;
      }
      const dx = e.clientX - shakeRef.current.lastPointerX;
      const dy = e.clientY - shakeRef.current.lastPointerY;
      shakeRef.current.lastPointerX = e.clientX;
      shakeRef.current.lastPointerY = e.clientY;
      const speed = Math.hypot(dx, dy);
      if (speed > 2.5) {
        const nextIntensity = Math.min(1, speed / 26);
        shakeRef.current.intensity = nextIntensity;
        shakeRef.current.peakIntensity = Math.max(
          shakeRef.current.peakIntensity,
          nextIntensity,
        );
        shakeRef.current.isShaking = true;
        shakeRef.current.accel = {
          x: Math.max(-18, Math.min(18, dx * 0.75)),
          y: Math.max(-18, Math.min(18, -dy * 0.75)),
          z: 0,
        };
        shakeRef.current.lastMotionAt = performance.now();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointermove', onPointerMove);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointermove', onPointerMove);
      motionManager.stop();
    };
  }, [isLocalShuffler, room?.phase, startHolding, stopHoldingAndToss]);

  const handleSyncChits = useCallback((payload: ChitScatterPayload) => {
    getSocket().emit('game:syncChits', payload);
  }, []);

  const handleClaimChit = useCallback(
    (chitId: string) => {
      if (!canClaimChit) return;
      audioManager.playChitClaim();
      void hapticsManager.chitUnfold();
      setErrorMsg(null);
      getSocket().emit('game:claimChit', chitId, (res) => {
        if (!res.ok || !res.data) {
          setErrorMsg(res.error ?? 'Could not claim that chit.');
          return;
        }
        setPrivateChit(res.data);
        setShowUnfoldOverlay(true);
      });
    },
    [canClaimChit],
  );

  const handleAdvanceUnfold = useCallback((nextStage: number) => {
    setPrivateChit((prev) => (prev ? { ...prev, unfoldStage: nextStage } : prev));
    getSocket().emit('game:unfoldChit', nextStage, (res) => {
      if (res.ok && res.data) setPrivateChit(res.data);
    });
  }, []);

  const handleRajaCallPolice = () => {
    getSocket().emit('game:rajaCallPolice', (res) => {
      if (res && !res.ok) setErrorMsg(res.error ?? 'Cannot call Police.');
    });
  };

  const handleEmote = (emote: EmoteType) => {
    audioManager.playEmotePop();
    void hapticsManager.chitUnfold();
    getSocket().emit('game:emote', { emote });
  };

  const handleSelectSuspect = useCallback(
    (playerId: string) => {
      if (!isLocalPolice || room?.phase !== 'INVESTIGATION') return;
      audioManager.playGunCock();
      void hapticsManager.shakeTick();
      getSocket().emit('game:policeTarget', playerId);
    },
    [isLocalPolice, room?.phase],
  );

  const handleCrosshairTargetChange = useCallback(
    (playerId: string | null) => {
      setCrosshairTargetId(playerId);
      if (isLocalPolice && room?.phase === 'INVESTIGATION') {
        getSocket().emit('game:policeTarget', playerId);
      }
    },
    [isLocalPolice, room?.phase],
  );

  const handlePoliceShoot = () => {
    const targetId = viewMode === 'pov' ? crosshairTargetId : room?.policeTargetPlayerId;
    if (!targetId) return;
    getSocket().emit('game:policeShoot', targetId, (res) => {
      if (res && !res.ok) setErrorMsg(res.error ?? 'Shot failed.');
    });
  };

  const handleOpenChat = () => {
    audioManager.playTap();
    setChatOpen(true);
    setUnreadChat(0);
  };

  const handleSendChat = (text: string) => {
    getSocket().emit('chat:send', text, (res) => {
      if (res && !res.ok) setErrorMsg(res.error ?? 'Message failed.');
    });
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    audioManager.muted = next;
  };

  const handleSaveAvatar = (nextAvatar: AvatarConfig) => {
    setAvatar(nextAvatar);
    saveAvatar(nextAvatar);
    setShowAvatarCreator(false);
    if (room) getSocket().emit('room:updateAvatar', nextAvatar);
  };

  const handleCreateRoom = () => {
    setErrorMsg(null);
    void hapticsManager.chitToss();
    getSocket().emit(
      'room:create',
      {
        avatar,
        settings: {
          maxPlayers: seatCount,
          quickTestBotFill: withBots,
          sessionPace,
        },
      },
      (res) => {
        if (!res.ok || !res.data) {
          setErrorMsg(res.error ?? 'Could not create room.');
          return;
        }
        setLocalPlayerId(res.data.playerId);
        setRoom(res.data.room);
        setViewMode('overview');
        setDropSeed((s) => s + 1);
      },
    );
  };

  const handleJoinRoom = (code: string) => {
    setErrorMsg(null);
    getSocket().emit('room:join', { roomCode: code, avatar }, (res) => {
      if (!res.ok || !res.data) {
        setErrorMsg(res.error ?? 'Could not join room.');
        return;
      }
      setLocalPlayerId(res.data.playerId);
      setRoom(res.data.room);
      setViewMode('overview');
      setDropSeed((s) => s + 1);
    });
  };

  const handleLeaveRoom = () => {
    motionManager.stop();
    getSocket().emit('room:leave', () => {
      setRoom(null);
      setLocalPlayerId(null);
      setPrivateChit(null);
      setShowUnfoldOverlay(false);
      setShowScorePeek(false);
      setChatOpen(false);
      setUnreadChat(0);
      setCrosshairTargetId(null);
      setRemoteShake(null);
      setIsHandsOpening(false);
      setShowdownElapsed(0);
      setViewMode('overview');
      setPreviewSeatOverride(null);
      setErrorMsg(null);
    });
  };

  const unfoldedCount = room?.players.filter((p) => p.hasUnfolded).length ?? 0;
  const isGameOver = room?.phase === 'GAME_OVER';
  const showScoreboardModal = Boolean(room && (isGameOver || showScorePeek));
  const showShowdownBanner = room?.phase === 'SHOWDOWN_RESULT' && room.lastShowdown;

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#1b110c] font-display text-amber-50">
      {/* Persistent Live 3D Tabletop World */}
      <div className="absolute inset-0" style={{ touchAction: 'none' }}>
        <TabletopScene
          players={room?.players ?? []}
          phase={room?.phase ?? 'LOBBY'}
          chits={room?.chits ?? []}
          shakeState={remoteShake}
          fallbackSeatCount={room ? room.settings.maxPlayers : seatCount}
          localPlayerId={localPlayerId}
          localSkinTone={avatar.skinTone}
          localShirtColor={avatar.shirtColor}
          shufflerPlayerId={room?.shufflerPlayerId}
          rajaPlayerId={room?.rajaPlayerId}
          policePlayerId={room?.policePlayerId}
          policeTargetPlayerId={room?.policeTargetPlayerId}
          lastShowdown={room?.lastShowdown}
          showdownElapsed={showdownElapsed}
          lastShotAt={lastShotAt}
          povSeatIndex={activeSeatIndex}
          viewMode={isInActiveGame ? viewMode : 'overview'}
          dropSeed={dropSeed}
          showNameplates={
            Boolean(room) &&
            !showScoreboardModal &&
            !showAvatarCreator &&
            !chatOpen &&
            !showUnfoldOverlay
          }
          localHolding={localHolding}
          localShaking={localShaking}
          localShakeIntensity={localShakeIntensity}
          localAcceleration={localAcceleration}
          liveShakeRef={shakeRef}
          isHandsOpening={isHandsOpening}
          tossTrigger={tossTrigger}
          tossEnergy={tossEnergy}
          canClaimChit={canClaimChit}
          isLocalPoliceAiming={isLocalPolice}
          onSyncChits={handleSyncChits}
          onClaimChit={handleClaimChit}
          onSelectSuspect={handleSelectSuspect}
          onCrosshairTargetChange={handleCrosshairTargetChange}
        />
      </div>

      {/* Brief Muzzle Flash Screen Vignette on Shot */}
      {shotFlash && (
        <div className="pointer-events-none fixed inset-0 z-30 bg-amber-200/35 transition-opacity duration-150" />
      )}

      {/* Tactical Center FPS Crosshair when Police Aims in POV Mode */}
      {room &&
        room.phase === 'INVESTIGATION' &&
        isLocalPolice &&
        viewMode === 'pov' &&
        !showScoreboardModal &&
        !showUnfoldOverlay &&
        !chatOpen && (
          <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
            <div className="relative flex flex-col items-center">
              <div
                className={`relative h-14 w-14 rounded-full border-2 transition-all duration-100 ${
                  crosshairTargetPlayer
                    ? 'scale-110 border-rose-500 shadow-[0_0_20px_rgba(244,63,94,0.85)]'
                    : 'border-amber-200/80 shadow-[0_0_10px_rgba(0,0,0,0.6)]'
                }`}
              >
                <span
                  className={`absolute left-1/2 top-0 h-3 w-0.5 -translate-x-1/2 -translate-y-1.5 ${
                    crosshairTargetPlayer ? 'bg-rose-500' : 'bg-amber-200'
                  }`}
                />
                <span
                  className={`absolute bottom-0 left-1/2 h-3 w-0.5 -translate-x-1/2 translate-y-1.5 ${
                    crosshairTargetPlayer ? 'bg-rose-500' : 'bg-amber-200'
                  }`}
                />
                <span
                  className={`absolute left-0 top-1/2 h-0.5 w-3 -translate-x-1.5 -translate-y-1/2 ${
                    crosshairTargetPlayer ? 'bg-rose-500' : 'bg-amber-200'
                  }`}
                />
                <span
                  className={`absolute right-0 top-1/2 h-0.5 w-3 -translate-y-1/2 translate-x-1.5 ${
                    crosshairTargetPlayer ? 'bg-rose-500' : 'bg-amber-200'
                  }`}
                />
                <span
                  className={`absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${
                    crosshairTargetPlayer ? 'bg-rose-400' : 'bg-amber-300'
                  }`}
                />
              </div>
              {crosshairTargetPlayer ? (
                <div className="mt-2 rounded-full bg-rose-600/95 px-3 py-0.5 text-[11px] font-black tracking-wide text-white shadow-lg">
                  🎯 {crosshairTargetPlayer.avatar.displayName}
                </div>
              ) : (
                <div className="mt-2 rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] font-bold text-amber-100/80 backdrop-blur-sm">
                  Swipe to aim
                </div>
              )}
            </div>
          </div>
        )}

      {/* Home */}
      {!room && !showAvatarCreator && (
        <HomeScreen
          connected={connected}
          connectionError={connectionError}
          avatar={avatar}
          initialJoinCode={initialJoinCode}
          errorMsg={errorMsg}
          seatCount={seatCount}
          withBots={withBots}
          sessionPace={sessionPace}
          onChangeSeatCount={(c) => {
            setSeatCount(c);
            setDropSeed((s) => s + 1);
          }}
          onChangeWithBots={setWithBots}
          onChangeSessionPace={setSessionPace}
          onChangeDisplayName={(displayName) => {
            const next = { ...avatar, displayName };
            setAvatar(next);
            saveAvatar(next);
          }}
          onOpenAvatarCreator={() => setShowAvatarCreator(true)}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
        />
      )}

      {/* Lobby */}
      {room && room.phase === 'LOBBY' && localPlayerId && !showAvatarCreator && (
        <LobbyScreen
          room={room}
          localPlayerId={localPlayerId}
          errorMsg={errorMsg}
          unreadChat={unreadChat}
          onOpenChat={handleOpenChat}
          onOpenAvatarCreator={() => setShowAvatarCreator(true)}
          onToggleReady={(nextReady) => getSocket().emit('room:setReady', nextReady)}
          onUpdateSeats={(maxPlayers) =>
            getSocket().emit('room:updateSettings', { maxPlayers })
          }
          onUpdateBotFill={(enabled) =>
            getSocket().emit('room:updateSettings', { quickTestBotFill: enabled })
          }
          onUpdateSessionPace={(pace) =>
            getSocket().emit('room:updateSettings', { sessionPace: pace })
          }
          onStartGame={() => {
            setErrorMsg(null);
            getSocket().emit('game:start', (res) => {
              if (res && !res.ok) setErrorMsg(res.error ?? 'Could not start game.');
            });
          }}
          onLeaveRoom={handleLeaveRoom}
        />
      )}

      {/* Active Game HUD */}
      {room && isInActiveGame && !isGameOver && !showAvatarCreator && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
          {/* Top Bar */}
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="pointer-events-auto rounded-2xl border border-amber-400/30 bg-[#23140c]/88 px-3.5 py-2 shadow-xl backdrop-blur-md">
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-300">
                <span>Round {room.currentRound}</span>
                <span className="h-1 w-1 rounded-full bg-amber-400" />
                <span>{room.phase.replace('_', ' ')}</span>
              </div>
              {room.phase === 'SHUFFLING' && shufflerName && (
                <div className="mt-0.5 text-xs font-semibold text-amber-100/90">
                  {isLocalShuffler
                    ? localHolding
                      ? localShaking
                        ? 'Shaking! Release to drop onto table!'
                        : 'Now shake your phone!'
                      : 'Hold button & shake your phone!'
                    : `${shufflerName} is shuffling • Drag to look around`}
                </div>
              )}
              {room.phase === 'UNFOLDING' && (
                <div className="mt-0.5 text-xs font-semibold text-amber-100/90">
                  {canClaimChit
                    ? 'Tap any folded chit on the table!'
                    : `Waiting for others (${unfoldedCount}/${room.players.length} unfolded)`}
                </div>
              )}
              {room.phase === 'RAJA_REVEAL' && (
                <div className="mt-0.5 text-xs font-bold text-amber-200">
                  {isLocalRaja
                    ? 'ராஜா: போலீஸை கூப்பிடு! / Call the Police!'
                    : 'Waiting for Raja to call the Police...'}
                </div>
              )}
              {room.phase === 'INVESTIGATION' && (
                <div className="mt-0.5 text-xs font-bold text-sky-200">
                  {isLocalPolice
                    ? 'Swipe to aim crosshair & press SHOOT!'
                    : policeName
                      ? `Police (${policeName}) is investigating...`
                      : 'Police is investigating...'}
                </div>
              )}
            </div>

            <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
              {/* Real-time Chat Icon with Unread Badge */}
              <button
                type="button"
                onClick={handleOpenChat}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/35 bg-[#23140c]/88 text-amber-100 backdrop-blur-md hover:bg-amber-900/70"
                aria-label="Open Chat"
              >
                <MessageCircle className="h-4 w-4 text-amber-400" />
                {unreadChat > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-black text-white shadow">
                    {unreadChat > 9 ? '9+' : unreadChat}
                  </span>
                )}
              </button>

              {/* Toggleable Live Scoreboard Icon */}
              <button
                type="button"
                onClick={() => {
                  audioManager.playTap();
                  setShowScorePeek(true);
                }}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/35 bg-[#23140c]/88 text-amber-100 backdrop-blur-md hover:bg-amber-900/70 sm:w-auto sm:gap-1 sm:px-2.5 sm:text-xs sm:font-bold"
                aria-label="Open Scoreboard"
              >
                <ClipboardList className="h-4 w-4 text-amber-400" />
                <span className="hidden sm:inline">Scores</span>
              </button>

              {/* Unanimous End Game Vote Button */}
              {!localPlayer?.isBot && (
                <button
                  type="button"
                  onClick={() => {
                    audioManager.playTap();
                    getSocket().emit('game:voteEndGame', !hasVotedEnd, (res) => {
                      if (res && !res.ok) setErrorMsg(res.error ?? 'Could not vote to end.');
                    });
                  }}
                  className={`inline-flex h-9 items-center gap-1 rounded-xl border px-2.5 text-xs font-extrabold backdrop-blur-md transition ${
                    hasVotedEnd
                      ? 'border-rose-300 bg-rose-600/90 text-white shadow'
                      : 'border-rose-400/35 bg-rose-950/75 text-rose-200 hover:bg-rose-900/80'
                  }`}
                  title="Everyone must vote End to finish the game"
                >
                  <Flag className="h-3.5 w-3.5" />
                  <span>
                    {hasVotedEnd ? 'End Voted' : 'End'} ({endVoteCount}/{Math.max(1, activeHumans.length)})
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={handleToggleMute}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/30 bg-[#23140c]/88 text-amber-100 backdrop-blur-md hover:bg-amber-900/70"
                aria-label="Toggle Sound"
              >
                {muted ? (
                  <VolumeX className="h-4 w-4 text-rose-300" />
                ) : (
                  <Volume2 className="h-4 w-4 text-amber-400" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  audioManager.playTap();
                  setViewMode((m) => (m === 'pov' ? 'overview' : 'pov'));
                }}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/35 bg-[#23140c]/88 text-amber-100 backdrop-blur-md hover:bg-amber-900/70 sm:w-auto sm:gap-1 sm:px-2.5 sm:text-xs sm:font-bold"
                aria-label="Toggle Camera View"
              >
                <Eye className="h-4 w-4 text-amber-400" />
                <span className="hidden sm:inline">
                  {viewMode === 'pov' ? 'Overview' : 'My POV'}
                </span>
              </button>
              {localPlayer?.isHost && (
                <button
                  type="button"
                  onClick={() => {
                    audioManager.playTap();
                    getSocket().emit('game:restart');
                  }}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/30 bg-stone-950/75 text-amber-200 backdrop-blur-md hover:bg-stone-800"
                  aria-label="Back to Lobby"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Center Dramatic Showdown Flash Banners */}
          {showShowdownBanner && (
            <div className="pointer-events-none flex flex-col items-center justify-center text-center">
              {room.lastShowdown!.caught ? (
                <div className="animate-bounce rounded-3xl border-4 border-emerald-300 bg-emerald-600/95 px-7 py-4 shadow-2xl shadow-emerald-950/80">
                  <div className="text-3xl font-black tracking-wide text-white sm:text-5xl">
                    THIEF CAUGHT!
                  </div>
                  <div className="mt-1 text-base font-extrabold text-emerald-100 sm:text-xl">
                    திருடன் பிடிபட்டான்! • Police keeps 500 pts!
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2">
                  <div className="rounded-3xl border-4 border-rose-200 bg-rose-600/95 px-8 py-4 shadow-2xl shadow-rose-950/90">
                    <div className="text-4xl font-black tracking-widest text-white sm:text-6xl">
                      INNOCENT!
                    </div>
                  </div>
                  {showdownElapsed >= 1.15 && (
                    <div className="rounded-full border border-amber-300/60 bg-stone-950/90 px-4 py-1.5 text-sm font-black text-amber-300 shadow-lg">
                      {showdownElapsed < 3.45
                        ? '🥷 The real Thirudan reveals themselves...'
                        : '🏃 Thirudan escapes with 500 pts!'}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="pointer-events-auto mx-auto rounded-xl border border-rose-500/40 bg-rose-950/90 px-4 py-2 text-xs font-bold text-rose-100 shadow-lg">
              {errorMsg}
            </div>
          )}

          {/* Bottom Controls */}
          <div className="flex flex-col items-center gap-2.5 pb-1">
            {/* Phase 3: Real-Physics HOLD & SHAKE */}
            {room.phase === 'SHUFFLING' && isLocalShuffler && (
              <div className="pointer-events-auto flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    startHolding(e.pointerId, e.clientX, e.clientY);
                  }}
                  onPointerUp={stopHoldingAndToss}
                  onPointerCancel={stopHoldingAndToss}
                  className={`inline-flex items-center gap-2.5 rounded-full border-2 px-8 py-4 text-base font-black uppercase tracking-wider shadow-2xl transition active:scale-95 ${
                    localShaking
                      ? 'scale-105 border-amber-200 bg-gradient-to-r from-orange-500 to-amber-400 text-stone-950 shadow-amber-500/40'
                      : localHolding
                        ? 'border-sky-300 bg-gradient-to-r from-amber-500 to-amber-400 text-stone-950 shadow-amber-500/30'
                        : 'border-amber-300/70 bg-gradient-to-r from-amber-500 to-orange-500 text-stone-950 hover:brightness-110'
                  }`}
                  style={{ touchAction: 'none' }}
                >
                  <Hand className={`h-5 w-5 ${localShaking ? 'animate-bounce' : ''}`} />
                  {localShaking
                    ? 'Release to Drop!'
                    : localHolding
                      ? 'Shake Phone Now!'
                      : 'Hold & Shake'}
                </button>
                <span className="rounded-full bg-black/55 px-3 py-0.5 text-[11px] font-semibold text-amber-100/85 backdrop-blur-sm">
                  {localHolding
                    ? `Shake intensity: ${Math.round(localShakeIntensity * 100)}% • Release to drop on table`
                    : 'Hold to cup chits • Shake phone • Release to drop'}
                </span>
              </div>
            )}

            {/* Phase 4: Raja Calls Police (Raja stays hidden!) */}
            {room.phase === 'RAJA_REVEAL' && isLocalRaja && (
              <button
                type="button"
                onClick={handleRajaCallPolice}
                className="pointer-events-auto inline-flex items-center gap-2.5 rounded-full border-2 border-amber-200 bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 px-8 py-4 text-base font-black uppercase tracking-wider text-stone-950 shadow-2xl shadow-amber-500/40 transition hover:scale-105 active:scale-95"
              >
                <Crown className="h-5 w-5" />
                Call Police! (போலீஸை கூப்பிடு!)
              </button>
            )}

            {/* Phase 4: Police Crosshair SHOOT Trigger */}
            {room.phase === 'INVESTIGATION' && isLocalPolice && (
              <button
                type="button"
                disabled={
                  viewMode === 'pov' ? !crosshairTargetPlayer : !room.policeTargetPlayerId
                }
                onClick={handlePoliceShoot}
                className={`pointer-events-auto inline-flex items-center justify-center gap-2 rounded-full border-2 px-9 py-4 text-base font-black uppercase tracking-widest shadow-2xl transition active:scale-95 disabled:opacity-45 ${
                  (viewMode === 'pov' ? crosshairTargetPlayer : room.policeTargetPlayerId)
                    ? 'border-rose-200 bg-gradient-to-r from-rose-600 to-red-500 text-white shadow-rose-900/70 hover:brightness-110'
                    : 'border-amber-300/35 bg-[#23140c]/88 text-amber-100/80'
                }`}
              >
                <Crosshair className="h-5 w-5" />
                {viewMode === 'pov'
                  ? crosshairTargetPlayer
                    ? `SHOOT ${crosshairTargetPlayer.avatar.displayName}!`
                    : 'Aim at a Suspect'
                  : room.policeTargetPlayerId
                    ? 'SHOOT!'
                    : 'Tap a Suspect'}
              </button>
            )}

            {/* Phase 4: Quick-Tap Bluff / Emote Bar during Investigation */}
            {room.phase === 'INVESTIGATION' && (
              <div className="pointer-events-auto flex flex-wrap justify-center gap-1.5 rounded-2xl border border-amber-400/25 bg-[#20120a]/88 px-2.5 py-2 shadow-xl backdrop-blur-md">
                {EMOTE_BUTTONS.map((em) => (
                  <button
                    key={em.id}
                    type="button"
                    onClick={() => handleEmote(em.id)}
                    className="inline-flex items-center gap-1 rounded-xl border border-amber-400/20 bg-stone-950/55 px-2.5 py-1.5 text-xs font-bold text-amber-100 transition hover:scale-105 hover:bg-amber-900/60 active:scale-95"
                  >
                    <span>{em.emoji}</span>
                    <span className="hidden sm:inline">{em.label}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Host skip button during dramatic showdown */}
            {room.phase === 'SHOWDOWN_RESULT' && localPlayer?.isHost && (
              <button
                type="button"
                onClick={() => {
                  audioManager.playTap();
                  getSocket().emit('game:nextRound');
                }}
                className="pointer-events-auto rounded-full border border-amber-300/40 bg-[#23140c]/88 px-4 py-1.5 text-xs font-bold text-amber-200 backdrop-blur-md hover:bg-amber-900/70"
              >
                Skip to Next Round →
              </button>
            )}

            {/* Secret Role Peek Chip */}
            {privateChit &&
              privateChit.unfoldStage >= 3 &&
              !showUnfoldOverlay &&
              room.phase !== 'SHOWDOWN_RESULT' && (
                <button
                  type="button"
                  onClick={() => {
                    audioManager.playTap();
                    setShowUnfoldOverlay(true);
                  }}
                  className="pointer-events-auto inline-flex items-center gap-2 rounded-2xl border-2 px-4 py-1.5 text-xs font-black shadow-xl backdrop-blur-md transition hover:scale-105"
                  style={{
                    borderColor: privateChit.role.color,
                    backgroundColor: '#23140ce6',
                    color: '#fef3c7',
                  }}
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                  <span>
                    Your Role: {privateChit.role.name} ({privateChit.role.tamilScript})
                  </span>
                  <span
                    className="rounded-md px-1.5 py-0.5 text-[10px] text-white"
                    style={{ backgroundColor: privateChit.role.color }}
                  >
                    {privateChit.role.points}p
                  </span>
                </button>
              )}
          </div>
        </div>
      )}

      {/* 3-Tap Origami Chit Unfolding Overlay */}
      {showUnfoldOverlay && privateChit && (
        <ChitUnfoldOverlay
          reveal={privateChit}
          onAdvanceStage={handleAdvanceUnfold}
          onTuckAway={() => setShowUnfoldOverlay(false)}
        />
      )}

      {/* Ruled-Notebook Scoreboard (On-Demand Peek OR Final Game Over) */}
      {room && showScoreboardModal && (
        <NotebookScoreboard
          room={room}
          mode={isGameOver ? 'gameover' : 'peek'}
          isHost={localPlayer?.isHost ?? false}
          onClose={() => setShowScorePeek(false)}
          onPlayAgain={() => getSocket().emit('game:restart')}
        />
      )}

      {/* Real-Time Room Chat Drawer */}
      {room && (
        <ChatDrawer
          open={chatOpen}
          messages={room.messages ?? []}
          localPlayerId={localPlayerId}
          onClose={() => setChatOpen(false)}
          onSend={handleSendChat}
        />
      )}

      {/* 3D Avatar Creator Modal */}
      {showAvatarCreator && (
        <AvatarCreator
          initialAvatar={avatar}
          onSave={handleSaveAvatar}
          onCancel={() => setShowAvatarCreator(false)}
          saveLabel={room ? 'Save & Sync Avatar' : 'Save Avatar'}
        />
      )}
    </div>
  );
}
