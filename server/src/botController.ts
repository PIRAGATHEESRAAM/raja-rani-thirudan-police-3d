import type { Server } from 'socket.io';
import {
  CHIT_HALF_HEIGHT,
  TABLE_TOP_Y,
  type ChitScatterPayload,
  type ClientToServerEvents,
  type EmoteType,
  type ServerToClientEvents,
} from '@raja-rani/shared';
import type { GameStateMachine } from './gameStateMachine.js';
import type { ServerRoom } from './roomManager.js';

type GameIO = Server<ClientToServerEvents, ServerToClientEvents>;

const EMOTE_POOL: readonly EmoteType[] = [
  'innocent',
  'sweat',
  'smirk',
  'laugh',
  'point',
];

export function generateScatteredTransforms(chitIds: string[]): ChitScatterPayload {
  const placed: Array<{ x: number; z: number }> = [];
  // Keep chits compact right in the illuminated center of the table
  const maxR = Math.min(1.06, Math.max(0.72, 0.56 + chitIds.length * 0.052));
  const minDist = chitIds.length >= 8 ? 0.34 : 0.38;

  return {
    chits: chitIds.map((id) => {
      let x = 0;
      let z = 0;
      for (let attempt = 0; attempt < 55; attempt++) {
        const angle = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * maxR;
        const cx = Math.cos(angle) * r;
        const cz = Math.sin(angle) * r;
        const ok = placed.every((p) => Math.hypot(p.x - cx, p.z - cz) > minDist);
        x = cx;
        z = cz;
        if (ok) break;
      }
      placed.push({ x, z });

      const yaw = Math.random() * Math.PI * 2;
      const half = yaw / 2;
      return {
        id,
        isSettled: true,
        transform: {
          position: { x, y: TABLE_TOP_Y + CHIT_HALF_HEIGHT, z },
          rotation: { x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) },
        },
      };
    }),
  };
}

/**
 * Coordinates automated Bot players across the complete game loop
 * (`SHUFFLING` -> `SCATTERING` -> `UNFOLDING` -> `RAJA_REVEAL` -> `INVESTIGATION` -> `SHOWDOWN_RESULT` -> `ROUND_SUMMARY`/`GAME_OVER`).
 */
export class BotController {
  private readonly timersByRoom = new Map<string, Set<NodeJS.Timeout>>();
  private readonly scheduledFlags = new Set<string>();

  constructor(
    private readonly io: GameIO,
    private readonly gsm: GameStateMachine,
  ) {}

  private key(roomCode: string, phase: string, round: number): string {
    return `${roomCode}:${round}:${phase}`;
  }

  private schedule(roomCode: string, delayMs: number, fn: () => void): void {
    let set = this.timersByRoom.get(roomCode);
    if (!set) {
      set = new Set();
      this.timersByRoom.set(roomCode, set);
    }
    const timer = setTimeout(() => {
      set?.delete(timer);
      fn();
    }, delayMs);
    set.add(timer);
  }

  clearRoom(roomCode: string): void {
    const set = this.timersByRoom.get(roomCode);
    if (set) {
      for (const t of set) clearTimeout(t);
      set.clear();
      this.timersByRoom.delete(roomCode);
    }
    for (const k of [...this.scheduledFlags]) {
      if (k.startsWith(`${roomCode}:`)) {
        this.scheduledFlags.delete(k);
      }
    }
  }

  private pace(room: ServerRoom, ms: number): number {
    return room.state.settings.sessionPace === 'fast'
      ? Math.max(250, Math.round(ms * 0.55))
      : ms;
  }

  private emitState(room: ServerRoom): void {
    this.io.to(room.state.code).emit('room:state', room.state);
  }

  onRoomUpdated(room: ServerRoom): void {
    const code = room.state.code;
    const phase = room.state.phase;
    const round = room.state.currentRound;

    if (phase === 'LOBBY' || phase === 'GAME_OVER' || phase === 'ROUND_SUMMARY') {
      this.clearRoom(code);
      return;
    }

    // Prune stale scheduledFlags from earlier rounds to avoid unbounded growth in endless sessions
    for (const k of [...this.scheduledFlags]) {
      if (k.startsWith(`${code}:`)) {
        const parts = k.split(':');
        const flagRound = Number(parts[1]);
        if (!Number.isNaN(flagRound) && flagRound < round) {
          this.scheduledFlags.delete(k);
        }
      }
    }

    const flag = this.key(code, phase, round);

    if (phase === 'SHUFFLING') {
      const shuffler = room.state.players.find(
        (p) => p.id === room.state.shufflerPlayerId,
      );
      if (shuffler && (shuffler.isBot || !shuffler.isConnected) && !this.scheduledFlags.has(flag)) {
        this.scheduledFlags.add(flag);
        this.runBotShuffle(room, shuffler.id);
      }
      return;
    }

    if (phase === 'SCATTERING') {
      if (!this.scheduledFlags.has(flag)) {
        this.scheduledFlags.add(flag);
        this.schedule(code, 3600, () => {
          if (room.state.phase !== 'SCATTERING') return;
          const unsettled = room.state.chits.filter((c) => !c.isSettled);
          if (unsettled.length > 0) {
            const fallback = generateScatteredTransforms(unsettled.map((c) => c.id));
            this.gsm.applyChitTransforms(room, fallback);
            this.io.to(code).emit('game:chitsUpdated', room.state.chits);
            this.emitState(room);
            this.onRoomUpdated(room);
          }
        });
      }
      return;
    }

    if (phase === 'UNFOLDING') {
      // Auto-complete claims/unfolds for bots AND disconnected human players so rounds never deadlock!
      const pendingAuto = room.state.players.filter(
        (p) => (p.isBot || !p.isConnected) && !p.hasUnfolded,
      );
      for (const autoP of pendingAuto) {
        const autoFlag = this.key(code, `AUTO_UNFOLD_${autoP.id}`, round);
        if (!this.scheduledFlags.has(autoFlag)) {
          this.scheduledFlags.add(autoFlag);
          this.runSingleAutoClaimAndUnfold(room, autoP.id, 650 + autoP.seatIndex * 280);
        }
      }
      return;
    }

    if (phase === 'RAJA_REVEAL') {
      const raja = room.state.players.find((p) => p.id === room.state.rajaPlayerId);
      if (raja && (raja.isBot || !raja.isConnected) && !this.scheduledFlags.has(flag)) {
        this.scheduledFlags.add(flag);
        this.schedule(code, this.pace(room, 2000), () => {
          if (room.state.phase !== 'RAJA_REVEAL') return;
          const res = this.gsm.rajaCallPolice(room, raja.id);
          if (res.ok) {
            this.emitState(room);
            this.onRoomUpdated(room);
          }
        });
      }
      return;
    }

    if (phase === 'INVESTIGATION') {
      if (!this.scheduledFlags.has(flag)) {
        this.scheduledFlags.add(flag);
        this.runBotInvestigationEmotes(room);
      }
      const police = room.state.players.find((p) => p.id === room.state.policePlayerId);
      const shootFlag = this.key(code, 'AUTO_POLICE_SHOOT', round);
      if (
        police &&
        (police.isBot || !police.isConnected) &&
        !this.scheduledFlags.has(shootFlag)
      ) {
        this.scheduledFlags.add(shootFlag);
        this.runBotPoliceDecision(room, police.id);
      }
      return;
    }

    if (phase === 'SHOWDOWN_RESULT' && !this.scheduledFlags.has(flag)) {
      this.scheduledFlags.add(flag);
      // Allow extra time when Innocent -> Thief transformation & escape cinematic plays
      const delayMs = this.pace(
        room,
        room.state.lastShowdown?.caught ? 4600 : 6500,
      );
      this.schedule(code, delayMs, () => {
        if (room.state.phase !== 'SHOWDOWN_RESULT') return;
        this.gsm.advanceAfterShowdown(room);
        this.emitState(room);
        this.onRoomUpdated(room);
      });
    }
  }

  private runBotShuffle(room: ServerRoom, botId: string): void {
    const code = room.state.code;
    const step = this.pace(room, 350);
    [1, 2, 3, 4, 5, 6].forEach((n, idx) => {
      this.schedule(code, n * step, () => {
        if (room.state.phase !== 'SHUFFLING' || room.state.shufflerPlayerId !== botId) {
          return;
        }
        const intensity = 0.55 + Math.sin(idx * 1.4) * 0.35;
        const shake = {
          shufflerId: botId,
          isHolding: true,
          isShaking: true,
          intensity: Math.max(0.35, Math.min(1, intensity)),
          acceleration: {
            x: (Math.random() - 0.5) * 10,
            y: (Math.random() - 0.5) * 8,
            z: (Math.random() - 0.5) * 10,
          },
          updatedAt: Date.now(),
        };
        room.state.shakeState = shake;
        this.io.to(code).emit('game:shakeState', shake);
      });
    });

    this.schedule(code, this.pace(room, 2100), () => {
      if (room.state.phase !== 'SHUFFLING' || room.state.shufflerPlayerId !== botId) {
        return;
      }
      const scattered = generateScatteredTransforms(room.state.chits.map((c) => c.id));
      this.gsm.tossChits(room, {
        chits: scattered.chits.map((c) => ({ ...c, isSettled: false })),
      });
      this.emitState(room);

      this.schedule(code, this.pace(room, 950), () => {
        if (room.state.phase !== 'SCATTERING') return;
        this.gsm.applyChitTransforms(room, scattered);
        this.io.to(code).emit('game:chitsUpdated', room.state.chits);
        this.emitState(room);
        this.onRoomUpdated(room);
      });
    });
  }

  private runSingleAutoClaimAndUnfold(
    room: ServerRoom,
    playerId: string,
    delayMs: number,
  ): void {
    const code = room.state.code;
    this.schedule(code, delayMs, () => {
      const target = room.state.players.find((p) => p.id === playerId);
      if (!target || target.hasUnfolded) return;
      if (room.state.phase !== 'UNFOLDING' && room.state.phase !== 'RAJA_REVEAL') return;

      if (!target.hasClaimedChit) {
        if (room.state.phase !== 'UNFOLDING') return;
        const available = room.state.chits.filter((c) => !c.claimedByPlayerId);
        if (available.length === 0) return;
        const pick = available[Math.floor(Math.random() * available.length)];
        const claimRes = this.gsm.claimChit(room, target.id, pick.id);
        if (!claimRes.ok) return;
        this.emitState(room);
      }

      const startStage = Math.max(1, target.unfoldStage + 1);
      [startStage, startStage + 1, startStage + 2]
        .filter((s) => s <= 3)
        .forEach((stage, sIdx) => {
          this.schedule(code, (sIdx + 1) * 380, () => {
            if (room.state.phase !== 'UNFOLDING' && room.state.phase !== 'RAJA_REVEAL') {
              return;
            }
            const res = this.gsm.unfoldChit(room, target.id, stage);
            if (res.ok) {
              this.emitState(room);
              if (room.state.phase === 'RAJA_REVEAL') {
                this.onRoomUpdated(room);
              }
            }
          });
        });
    });
  }

  private runBotInvestigationEmotes(room: ServerRoom): void {
    const code = room.state.code;
    const bots = room.state.players.filter(
      (p) => p.isBot && p.id !== room.state.rajaPlayerId,
    );

    const pulseTimes = [900, 1900, 3100, 4400, 5800];
    pulseTimes.forEach((delay) => {
      this.schedule(code, delay, () => {
        if (room.state.phase !== 'INVESTIGATION' || bots.length === 0) return;
        const bot = bots[Math.floor(Math.random() * bots.length)];
        const emote = EMOTE_POOL[Math.floor(Math.random() * EMOTE_POOL.length)];
        bot.activeEmote = {
          playerId: bot.id,
          emote,
          timestamp: Date.now(),
        };
        this.emitState(room);
      });
    });
  }

  private runBotPoliceDecision(room: ServerRoom, policeId: string): void {
    const code = room.state.code;
    const allValid = room.state.players.filter(
      (p) => p.id !== policeId && p.id !== room.state.rajaPlayerId,
    );
    const connectedValid = allValid.filter((p) => p.isConnected);
    const suspects = connectedValid.length > 0 ? connectedValid : allValid;
    if (suspects.length === 0) return;

    // Dramatic aim sweep across suspects
    [1100, 2100, 3100].forEach((delay, idx) => {
      this.schedule(code, this.pace(room, delay), () => {
        if (room.state.phase !== 'INVESTIGATION') return;
        const pick = suspects[idx % suspects.length];
        room.state.policeTargetPlayerId = pick.id;
        this.emitState(room);
      });
    });

    // Fire shot at 4.1s
    this.schedule(code, this.pace(room, 4100), () => {
      if (room.state.phase !== 'INVESTIGATION') return;
      const target = suspects[Math.floor(Math.random() * suspects.length)];
      const res = this.gsm.policeShoot(room, policeId, target.id);
      if (res.ok && res.result) {
        this.io.to(code).emit('game:showdown', res.result);
        this.emitState(room);
        this.onRoomUpdated(room);
      }
    });
  }
}
