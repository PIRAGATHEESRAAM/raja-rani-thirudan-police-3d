import { useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  getRolesForPlayerCount,
  MAX_PLAYERS,
  MIN_PLAYERS,
  type RoomState,
  type SessionPace,
} from '@raja-rani/shared';
import {
  Bot,
  CheckCircle2,
  Circle,
  Copy,
  Crown,
  Link2,
  LogOut,
  MessageCircle,
  Minus,
  Play,
  Plus,
  QrCode,
  UserCog,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { AvatarFacePortrait } from '../avatar/AvatarFacePortrait.tsx';
import { audioManager } from '../../services/audioManager.ts';
import { hapticsManager } from '../../services/hapticsManager.ts';
import { getActiveServerUrl } from '../../services/socketClient.ts';

interface LobbyScreenProps {
  room: RoomState;
  localPlayerId: string;
  errorMsg: string | null;
  unreadChat: number;
  onOpenChat: () => void;
  onOpenAvatarCreator: () => void;
  onToggleReady: (nextReady: boolean) => void;
  onUpdateSeats: (maxPlayers: number) => void;
  onUpdateBotFill: (enabled: boolean) => void;
  onUpdateSessionPace: (pace: SessionPace) => void;
  onStartGame: () => void;
  onLeaveRoom: () => void;
}

export function LobbyScreen({
  room,
  localPlayerId,
  errorMsg,
  unreadChat,
  onOpenChat,
  onOpenAvatarCreator,
  onToggleReady,
  onUpdateSeats,
  onUpdateBotFill,
  onUpdateSessionPace,
  onStartGame,
  onLeaveRoom,
}: LobbyScreenProps) {
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [showPlayersModal, setShowPlayersModal] = useState(false);

  const localPlayer = room.players.find((p) => p.id === localPlayerId);
  const isHost = localPlayer?.isHost ?? false;
  const canStart = room.players.length >= MIN_PLAYERS;
  const humanCount = room.players.filter((p) => !p.isBot).length;
  const minSeats = Math.max(MIN_PLAYERS, humanCount);

  const inviteLink = useMemo(() => {
    const activeServer = getActiveServerUrl();
    const isCapacitorLocal =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    const base =
      isCapacitorLocal && activeServer
        ? activeServer
        : typeof window !== 'undefined'
          ? `${window.location.origin}${window.location.pathname}`
          : '';
    return `${base.replace(/\/+$/, '')}/?room=${room.code}`;
  }, [room.code]);

  const activeRoles = useMemo(
    () => getRolesForPlayerCount(room.settings.maxPlayers),
    [room.settings.maxPlayers],
  );

  const copyText = async (text: string, type: 'code' | 'link') => {
    audioManager.playTap();
    void hapticsManager.chitUnfold();
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 1800);
    } catch {
      // Fallback for insecure HTTP contexts
    }
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
      {/* Top Room Code & Share Bar (single sleek row on mobile!) */}
      <div className="flex items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-amber-400/25 bg-[#1a0f08]/88 px-2.5 py-1.5 shadow-xl backdrop-blur-md">
          <div className="pr-1">
            <div className="text-[8px] font-bold uppercase tracking-widest text-amber-300/70">
              Room
            </div>
            <div className="text-base font-black leading-none tracking-[0.18em] text-amber-100 sm:text-xl">
              {room.code}
            </div>
          </div>
          <div className="h-7 w-px bg-amber-400/20" />
          <button
            type="button"
            onClick={() => void copyText(room.code, 'code')}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.06] text-amber-100 hover:bg-white/[0.12] sm:w-auto sm:gap-1 sm:px-2.5 sm:text-[11px] sm:font-bold"
            aria-label="Copy room code"
          >
            <Copy className="h-3.5 w-3.5 text-amber-400" />
            <span className="hidden sm:inline">
              {copiedType === 'code' ? 'Copied' : 'Code'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              audioManager.playTap();
              setShowQr(true);
            }}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-amber-400/30 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30 sm:w-auto sm:gap-1 sm:px-2.5 sm:text-[11px] sm:font-bold"
            aria-label="Show QR code"
          >
            <QrCode className="h-3.5 w-3.5 text-amber-300" />
            <span className="hidden sm:inline">QR</span>
          </button>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenChat}
            className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/30 bg-[#1a0f08]/88 text-amber-100 backdrop-blur-md hover:bg-amber-900/70"
            aria-label="Open Chat"
          >
            <MessageCircle className="h-4 w-4 text-amber-400" />
            {unreadChat > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-black text-white shadow">
                {unreadChat > 9 ? '9+' : unreadChat}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              audioManager.playTap();
              onOpenAvatarCreator();
            }}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-[#1a0f08]/88 text-amber-100 backdrop-blur-md hover:bg-white/[0.12]"
            aria-label="Edit Avatar"
          >
            <UserCog className="h-4 w-4 text-amber-400" />
          </button>
          <button
            type="button"
            onClick={() => {
              audioManager.playTap();
              onLeaveRoom();
            }}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-rose-400/30 bg-rose-950/75 text-rose-200 backdrop-blur-md hover:bg-rose-900/80"
            aria-label="Leave Room"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Bottom Dock: Collapsible Players Button + Settings/Start */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-end lg:justify-between">
        {/* Compact Players Pill (tap to view all seated players & empty slots!) */}
        <div className="pointer-events-auto flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              audioManager.playTap();
              setShowPlayersModal(true);
            }}
            className="inline-flex items-center gap-2 rounded-2xl border border-amber-400/30 bg-[#1a0f08]/90 px-3.5 py-2 text-xs font-extrabold text-amber-100 shadow-xl backdrop-blur-md transition hover:bg-amber-900/60 active:scale-95"
          >
            <Users className="h-4 w-4 text-amber-400" />
            <span>
              {room.players.length}/{room.settings.maxPlayers} Players
            </span>
            <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
              View
            </span>
          </button>
        </div>

        {/* Host Controls / Ready & Start */}
        <div className="pointer-events-auto w-full rounded-2xl border border-amber-400/25 bg-[#1a0f08]/92 p-3 shadow-2xl backdrop-blur-md lg:max-w-sm">
          {errorMsg && (
            <div className="mb-2 rounded-xl border border-rose-500/40 bg-rose-950/80 px-2.5 py-1.5 text-xs font-semibold text-rose-200">
              {errorMsg}
            </div>
          )}

          {/* Active Roles Preview */}
          <div className="mb-2.5 flex flex-wrap gap-1">
            {activeRoles.map((role) => (
              <span
                key={role.id}
                className="rounded-md px-1.5 py-0.5 text-[9px] font-black text-white shadow-sm"
                style={{ backgroundColor: role.color }}
              >
                {role.tamilScript}
              </span>
            ))}
          </div>

          {/* Host Seat Count, Mode & Pace Controls */}
          {isHost && (
            <div className="mb-2.5 space-y-2 rounded-xl border border-white/[0.08] bg-black/30 p-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-200/80">
                  Table Seats
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={room.settings.maxPlayers <= minSeats}
                    onClick={() => {
                      audioManager.playTap();
                      onUpdateSeats(Math.max(minSeats, room.settings.maxPlayers - 1));
                    }}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-amber-300/25 bg-stone-900 text-amber-100 disabled:opacity-35"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="w-6 text-center text-xs font-black text-amber-300">
                    {room.settings.maxPlayers}
                  </span>
                  <button
                    type="button"
                    disabled={room.settings.maxPlayers >= MAX_PLAYERS}
                    onClick={() => {
                      audioManager.playTap();
                      onUpdateSeats(Math.min(MAX_PLAYERS, room.settings.maxPlayers + 1));
                    }}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-amber-300/25 bg-stone-900 text-amber-100 disabled:opacity-35"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="grid grid-cols-2 rounded-lg bg-black/40 p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      audioManager.playTap();
                      onUpdateBotFill(true);
                    }}
                    className={`rounded-md py-1 text-[10px] font-extrabold ${
                      room.settings.quickTestBotFill
                        ? 'bg-amber-500 text-stone-950'
                        : 'text-amber-100/65'
                    }`}
                  >
                    Bots
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      audioManager.playTap();
                      onUpdateBotFill(false);
                    }}
                    className={`rounded-md py-1 text-[10px] font-extrabold ${
                      !room.settings.quickTestBotFill
                        ? 'bg-amber-500 text-stone-950'
                        : 'text-amber-100/65'
                    }`}
                  >
                    Friends
                  </button>
                </div>

                <div className="grid grid-cols-2 rounded-lg bg-black/40 p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      audioManager.playTap();
                      onUpdateSessionPace('normal');
                    }}
                    className={`rounded-md py-1 text-[10px] font-extrabold ${
                      room.settings.sessionPace !== 'fast'
                        ? 'bg-amber-500 text-stone-950'
                        : 'text-amber-100/65'
                    }`}
                  >
                    Normal
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      audioManager.playTap();
                      onUpdateSessionPace('fast');
                    }}
                    className={`inline-flex items-center justify-center gap-0.5 rounded-md py-1 text-[10px] font-extrabold ${
                      room.settings.sessionPace === 'fast'
                        ? 'bg-amber-500 text-stone-950'
                        : 'text-amber-100/65'
                    }`}
                  >
                    <Zap className="h-2.5 w-2.5" />
                    Fast
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Primary Action Button */}
          {isHost ? (
            <button
              type="button"
              disabled={!canStart}
              onClick={() => {
                audioManager.playTap();
                void hapticsManager.chitToss();
                onStartGame();
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-3 text-sm font-black text-stone-950 shadow-lg transition hover:brightness-110 active:scale-[0.98] disabled:opacity-45"
            >
              <Play className="h-4 w-4 fill-stone-950" />
              {canStart
                ? `Start Game (${room.players.length})`
                : `Need ${MIN_PLAYERS - room.players.length} More`}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                audioManager.playTap();
                void hapticsManager.chitUnfold();
                onToggleReady(!(localPlayer?.isReady ?? false));
              }}
              className={`inline-flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-black shadow-lg transition active:scale-[0.98] ${
                localPlayer?.isReady
                  ? 'bg-emerald-500 text-stone-950 hover:bg-emerald-400'
                  : 'bg-amber-500 text-stone-950 hover:bg-amber-400'
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
              {localPlayer?.isReady ? 'Ready!' : 'I Am Ready'}
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Players List Modal */}
      {showPlayersModal && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-sm rounded-3xl border border-amber-400/35 bg-[#1a0f08] p-4 shadow-2xl">
            <button
              type="button"
              onClick={() => setShowPlayersModal(false)}
              className="absolute right-3 top-3 rounded-full bg-white/10 p-1.5 text-amber-200 hover:bg-white/20"
              aria-label="Close Players"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="mb-3 flex items-center gap-2">
              <Users className="h-4 w-4 text-amber-400" />
              <h3 className="text-sm font-black uppercase tracking-wider text-amber-100">
                Table Players ({room.players.length}/{room.settings.maxPlayers})
              </h3>
            </div>
            <div className="grid max-h-[55vh] grid-cols-1 gap-1.5 overflow-y-auto pr-0.5">
              {Array.from({ length: room.settings.maxPlayers }).map((_, idx) => {
                const p = room.players.find((pl) => pl.seatIndex === idx);
                if (!p) {
                  return (
                    <div
                      key={`empty-${idx}`}
                      className="flex items-center justify-between rounded-xl border border-dashed border-white/15 bg-black/25 px-3 py-2 text-xs opacity-55"
                    >
                      <span className="font-semibold text-slate-300">
                        Seat #{idx + 1} • Waiting for player...
                      </span>
                    </div>
                  );
                }
                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-xs ${
                      p.id === localPlayerId
                        ? 'border-amber-400/55 bg-amber-500/15'
                        : 'border-white/[0.08] bg-black/30'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <AvatarFacePortrait avatar={p.avatar} size={30} />
                      <div className="min-w-0">
                        <div className="truncate font-bold text-amber-100">
                          #{idx + 1} {p.avatar.displayName}
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {p.isHost && <Crown className="h-3.5 w-3.5 text-amber-400" />}
                      {p.isBot && <Bot className="h-3.5 w-3.5 text-sky-400" />}
                      {p.isReady ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <Circle className="h-4 w-4 text-stone-500" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* QR Code Invite Modal */}
      {showQr && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-xs rounded-3xl border border-amber-400/35 bg-[#23140c] p-5 text-center shadow-2xl">
            <button
              type="button"
              onClick={() => setShowQr(false)}
              className="absolute right-3 top-3 rounded-full bg-stone-900/80 p-1.5 text-amber-200 hover:bg-stone-800"
              aria-label="Close QR"
            >
              <X className="h-4 w-4" />
            </button>
            <h3 className="text-base font-black text-amber-100">Scan to Join</h3>
            <p className="mt-1 text-xs text-amber-200/70">
              Code: <span className="font-black tracking-widest text-amber-300">{room.code}</span>
            </p>
            <div className="mx-auto my-4 inline-block rounded-2xl bg-white p-3.5 shadow-lg">
              <QRCodeSVG value={inviteLink} size={180} level="M" />
            </div>
            <button
              type="button"
              onClick={() => void copyText(inviteLink, 'link')}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-3 py-2 text-xs font-extrabold text-stone-950 hover:bg-amber-400"
            >
              <Link2 className="h-4 w-4" />
              {copiedType === 'link' ? 'Copied!' : 'Copy Invite Link'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
