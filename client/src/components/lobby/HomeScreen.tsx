import { useState } from 'react';
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  type AvatarConfig,
  type SessionPace,
} from '@raja-rani/shared';
import {
  Bot,
  Minus,
  Pencil,
  Play,
  Plus,
  Server,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { AvatarFacePortrait } from '../avatar/AvatarFacePortrait.tsx';
import { ConnectionStatus } from '../hud/ConnectionStatus.tsx';
import { audioManager } from '../../services/audioManager.ts';
import {
  getActiveServerUrl,
  getDefaultServerUrl,
  saveServerUrl,
} from '../../services/socketClient.ts';

interface HomeScreenProps {
  connected: boolean;
  connectionError?: string | null;
  avatar: AvatarConfig;
  initialJoinCode?: string;
  errorMsg: string | null;
  seatCount: number;
  withBots: boolean;
  sessionPace: SessionPace;
  onChangeSeatCount: (count: number) => void;
  onChangeWithBots: (withBots: boolean) => void;
  onChangeSessionPace: (pace: SessionPace) => void;
  onChangeDisplayName: (name: string) => void;
  onOpenAvatarCreator: () => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
}

export function HomeScreen({
  connected,
  connectionError = null,
  avatar,
  initialJoinCode = '',
  errorMsg,
  seatCount,
  withBots,
  sessionPace,
  onChangeSeatCount,
  onChangeWithBots,
  onChangeSessionPace,
  onChangeDisplayName,
  onOpenAvatarCreator,
  onCreateRoom,
  onJoinRoom,
}: HomeScreenProps) {
  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [showServerModal, setShowServerModal] = useState(false);
  const activeServerUrl = getActiveServerUrl();
  const defaultServerUrl = getDefaultServerUrl();
  const [serverUrlInput, setServerUrlInput] = useState(activeServerUrl);

  const handleSaveServerUrl = () => {
    saveServerUrl(serverUrlInput);
    window.location.reload();
  };

  const handleResetServerUrl = () => {
    saveServerUrl('');
    window.location.reload();
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6">
      {/* Clean Studio-Style Top Bar (NO bulky boxed card!) */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 drop-shadow-[0_3px_12px_rgba(0,0,0,0.85)]">
          <img
            src="./favicon.png"
            alt="Raja Rani"
            className="h-11 w-11 rounded-2xl border border-amber-300/45 shadow-lg sm:h-12 sm:w-12"
          />
          <div className="leading-none">
            <h1 className="bg-gradient-to-b from-amber-100 via-amber-300 to-amber-500 bg-clip-text text-2xl font-black tracking-tight text-transparent sm:text-3xl">
              RAJA RANI
            </h1>
            <p className="mt-1 text-[10px] font-extrabold uppercase tracking-[0.26em] text-amber-200/80">
              Thirudan • Police
            </p>
          </div>
        </div>

        <div className="pointer-events-auto pt-1">
          <ConnectionStatus
            connected={connected}
            serverStatus={connected ? 'Online' : 'Connecting...'}
            title="Tap to configure server URL"
            onClick={() => {
              audioManager.playTap();
              setServerUrlInput(getActiveServerUrl());
              setShowServerModal(true);
            }}
          />
        </div>
      </div>

      {/* Server URL Settings Modal */}
      {showServerModal && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-sm rounded-3xl border border-amber-400/35 bg-[#23140c] p-5 shadow-2xl">
            <button
              type="button"
              onClick={() => setShowServerModal(false)}
              className="absolute right-3 top-3 rounded-full bg-stone-900/80 p-1.5 text-amber-200 hover:bg-stone-800"
              aria-label="Close Server Settings"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-amber-100">
              <Server className="h-5 w-5 text-amber-400" />
              <h3 className="text-base font-black">Server Connection</h3>
            </div>
            <p className="mt-1 text-xs text-amber-200/75">
              Status:{' '}
              <span className={connected ? 'font-bold text-emerald-300' : 'font-bold text-rose-300'}>
                {connected ? 'Connected' : 'Disconnected'}
              </span>
            </p>
            <p className="mt-1 break-all text-[11px] text-amber-200/60">
              Current: {activeServerUrl || 'Default (same origin / Vite proxy)'}
            </p>
            {!connected && connectionError && (
              <div className="mt-2 rounded-xl border border-rose-500/40 bg-rose-950/75 px-2.5 py-1.5 text-[11px] text-rose-200">
                {connectionError}
              </div>
            )}
            <label className="mt-3 block text-[11px] font-bold uppercase tracking-wider text-amber-300/85">
              Server URL
            </label>
            <input
              type="text"
              value={serverUrlInput}
              onChange={(e) => setServerUrlInput(e.target.value)}
              placeholder="http://192.168.31.211:3001"
              className="mt-1 w-full rounded-xl border border-amber-400/30 bg-stone-950/70 px-3 py-2 text-xs text-amber-100 placeholder:text-amber-200/35 focus:border-amber-400 focus:outline-none"
            />
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={handleSaveServerUrl}
                className="flex-1 rounded-xl bg-amber-500 px-3 py-2 text-xs font-black text-stone-950 hover:bg-amber-400"
              >
                Save & Reconnect
              </button>
              <button
                type="button"
                onClick={handleResetServerUrl}
                className="rounded-xl border border-amber-400/30 bg-stone-900/80 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-stone-800"
              >
                Reset
              </button>
            </div>
            {defaultServerUrl && (
              <p className="mt-2 text-[10px] text-amber-200/50">
                Built-in default: {defaultServerUrl}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Sleek Bottom Control Sheet */}
      <div className="pointer-events-auto mx-auto w-full max-w-md rounded-3xl border border-amber-400/20 bg-[#1a0f08]/88 p-3.5 shadow-[0_18px_48px_rgba(0,0,0,0.65)] backdrop-blur-xl sm:p-4">
        {/* Clean Player Identity Row with Live Name Input + Face Portrait */}
        <div className="mb-3 flex items-center gap-2.5 rounded-2xl border border-amber-300/15 bg-white/[0.04] px-3 py-2">
          <button
            type="button"
            onClick={() => {
              audioManager.playTap();
              onOpenAvatarCreator();
            }}
            className="shrink-0 transition active:scale-95"
            aria-label="Open Avatar Studio"
          >
            <AvatarFacePortrait avatar={avatar} size={46} />
          </button>
          <div className="min-w-0 flex-1">
            <input
              type="text"
              maxLength={18}
              value={avatar.displayName}
              onChange={(e) => onChangeDisplayName(e.target.value)}
              placeholder="Enter your name"
              className="w-full rounded-lg bg-transparent px-1 py-0.5 text-base font-extrabold tracking-tight text-amber-50 placeholder:text-amber-200/40 focus:bg-black/30 focus:outline-none focus:ring-1 focus:ring-amber-400/60"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              audioManager.playTap();
              onOpenAvatarCreator();
            }}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-amber-300/25 bg-amber-500/15 text-amber-300 transition hover:bg-amber-500/25 active:scale-95"
            aria-label="Customize Character"
          >
            <Pencil className="h-4 w-4" />
          </button>
        </div>

        {errorMsg && (
          <div className="mb-2.5 rounded-xl border border-rose-500/40 bg-rose-950/80 px-3 py-2 text-xs font-semibold text-rose-200">
            {errorMsg}
          </div>
        )}

        {/* Table Customization: Seats (4–10) + Mode (Bots/Friends) + Pace (Normal/Fast) */}
        <div className="mb-3 space-y-2 rounded-2xl border border-white/[0.07] bg-black/25 p-2.5">
          {/* Seat Count Stepper */}
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-200/75">
              <Users className="h-3.5 w-3.5 text-amber-400" />
              Seats
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={seatCount <= MIN_PLAYERS}
                onClick={() => {
                  audioManager.playTap();
                  onChangeSeatCount(Math.max(MIN_PLAYERS, seatCount - 1));
                }}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-amber-300/25 bg-stone-900/80 text-amber-100 hover:bg-stone-800 disabled:opacity-35"
                aria-label="Decrease seats"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="w-7 text-center text-sm font-black text-amber-300">
                {seatCount}
              </span>
              <button
                type="button"
                disabled={seatCount >= MAX_PLAYERS}
                onClick={() => {
                  audioManager.playTap();
                  onChangeSeatCount(Math.min(MAX_PLAYERS, seatCount + 1));
                }}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-amber-300/25 bg-stone-900/80 text-amber-100 hover:bg-stone-800 disabled:opacity-35"
                aria-label="Increase seats"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Mode & Pace Segmented Pills */}
          <div className="grid grid-cols-2 gap-2">
            <div className="grid grid-cols-2 rounded-xl bg-black/40 p-0.5">
              <button
                type="button"
                onClick={() => {
                  audioManager.playTap();
                  onChangeWithBots(true);
                }}
                className={`inline-flex items-center justify-center gap-1 rounded-[10px] py-1.5 text-[11px] font-extrabold transition ${
                  withBots ? 'bg-amber-500 text-stone-950 shadow' : 'text-amber-100/65 hover:text-amber-100'
                }`}
              >
                <Bot className="h-3 w-3" />
                Bots
              </button>
              <button
                type="button"
                onClick={() => {
                  audioManager.playTap();
                  onChangeWithBots(false);
                }}
                className={`inline-flex items-center justify-center gap-1 rounded-[10px] py-1.5 text-[11px] font-extrabold transition ${
                  !withBots ? 'bg-amber-500 text-stone-950 shadow' : 'text-amber-100/65 hover:text-amber-100'
                }`}
              >
                <Users className="h-3 w-3" />
                Friends
              </button>
            </div>

            <div className="grid grid-cols-2 rounded-xl bg-black/40 p-0.5">
              <button
                type="button"
                onClick={() => {
                  audioManager.playTap();
                  onChangeSessionPace('normal');
                }}
                className={`rounded-[10px] py-1.5 text-[11px] font-extrabold transition ${
                  sessionPace === 'normal'
                    ? 'bg-amber-500/90 text-stone-950 shadow'
                    : 'text-amber-100/65 hover:text-amber-100'
                }`}
              >
                Normal
              </button>
              <button
                type="button"
                onClick={() => {
                  audioManager.playTap();
                  onChangeSessionPace('fast');
                }}
                className={`inline-flex items-center justify-center gap-0.5 rounded-[10px] py-1.5 text-[11px] font-extrabold transition ${
                  sessionPace === 'fast'
                    ? 'bg-amber-500/90 text-stone-950 shadow'
                    : 'text-amber-100/65 hover:text-amber-100'
                }`}
              >
                <Zap className="h-3 w-3" />
                Fast
              </button>
            </div>
          </div>
        </div>

        {/* Create Room CTA */}
        <button
          type="button"
          disabled={!connected}
          onClick={() => {
            audioManager.playTap();
            onCreateRoom();
          }}
          className="mb-2.5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 px-4 py-3 text-sm font-black tracking-wide text-stone-950 shadow-lg shadow-amber-950/60 transition hover:brightness-110 active:scale-[0.98] disabled:opacity-45"
        >
          <Play className="h-4 w-4 fill-stone-950" />
          Create Room
        </button>

        {/* Join Room Row */}
        <div className="flex gap-2">
          <input
            type="text"
            value={joinCode}
            onChange={(e) =>
              setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4))
            }
            placeholder="CODE"
            className="flex-1 rounded-2xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-center text-sm font-black uppercase tracking-[0.3em] text-amber-100 placeholder:tracking-[0.22em] placeholder:text-amber-100/30 focus:border-amber-400 focus:outline-none"
          />
          <button
            type="button"
            disabled={!connected || joinCode.trim().length < 4}
            onClick={() => {
              audioManager.playTap();
              onJoinRoom(joinCode.trim().toUpperCase());
            }}
            className="rounded-2xl border border-amber-300/25 bg-white/[0.08] px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-amber-100 transition hover:bg-white/[0.14] disabled:opacity-40"
          >
            Join
          </button>
        </div>
      </div>
    </div>
  );
}
