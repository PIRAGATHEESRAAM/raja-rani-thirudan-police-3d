import {
  CHIT_HALF_HEIGHT,
  getRoleById,
  MAX_UNFOLD_STAGE,
  MIN_PLAYERS,
  TABLE_TOP_Y,
  type ChitScatterPayload,
  type ChitState,
  type PrivateChitReveal,
  type RoundScoreEntry,
  type ShowdownResult,
} from '@raja-rani/shared';
import { calculateRoundScores, dealRoles } from './roleEngine.js';
import type { ServerRoom } from './roomManager.js';
import { createEmptyScoreboard, rebuildScoreboard } from './scoreboard.js';

function makeInitialChits(count: number): ChitState[] {
  const chits: ChitState[] = [];
  for (let i = 0; i < count; i++) {
    const spread = (i - (count - 1) / 2) * 0.08;
    chits.push({
      id: `chit-${i}`,
      index: i,
      transform: {
        position: { x: spread, y: TABLE_TOP_Y + CHIT_HALF_HEIGHT, z: 0 },
        rotation: { x: 0, y: 0, z: 0, w: 1 },
      },
      claimedByPlayerId: null,
      isSettled: false,
    });
  }
  return chits;
}

export class GameStateMachine {
  startGame(room: ServerRoom): { ok: boolean; error?: string } {
    if (room.state.phase !== 'LOBBY') {
      return { ok: false, error: 'Game already in progress.' };
    }
    if (room.state.players.length < MIN_PLAYERS) {
      return {
        ok: false,
        error: `Need at least ${MIN_PLAYERS} players (or enable Bot Fill).`,
      };
    }

    room.state.currentRound = 0;
    room.state.endVotes = [];
    room.state.scoreboard = createEmptyScoreboard();
    for (const player of room.state.players) {
      player.totalScore = 0;
    }

    this.beginRound(room);
    return { ok: true };
  }

  beginRound(room: ServerRoom): void {
    const players = room.state.players;
    room.state.currentRound += 1;
    room.state.phase = 'SHUFFLING';
    room.state.lastShowdown = null;
    room.state.policeTargetPlayerId = null;
    room.state.rajaPlayerId = null;
    room.state.policePlayerId = null;

    // Rotate shuffler across connected players so a disconnected phone never freezes the round
    const connectedPlayers = players.filter((p) => p.isConnected);
    const pool = connectedPlayers.length > 0 ? connectedPlayers : players;
    const shufflerIdx = (room.state.currentRound - 1) % pool.length;
    const shuffler = pool[shufflerIdx];
    room.state.shufflerPlayerId = shuffler.id;

    // Reset per-player round flags
    for (const p of players) {
      p.hasClaimedChit = false;
      p.hasUnfolded = false;
      p.unfoldStage = 0;
      p.revealedRoleId = undefined;
      p.activeEmote = undefined;
    }

    // Secretly deal roles into chits
    const deck = dealRoles(players.length);
    const chits = makeInitialChits(players.length);
    room.chitRoles.clear();
    room.playerChitMap.clear();
    room.playerRoleMap.clear();

    chits.forEach((chit, idx) => {
      room.chitRoles.set(chit.id, deck[idx].id);
    });

    room.state.chits = chits;
    room.state.shakeState = {
      shufflerId: shuffler.id,
      isHolding: false,
      isShaking: false,
      intensity: 0,
      acceleration: { x: 0, y: 0, z: 0 },
      updatedAt: Date.now(),
    };
    room.state.updatedAt = Date.now();
  }

  tossChits(room: ServerRoom, payload: ChitScatterPayload): { ok: boolean; error?: string } {
    if (room.state.phase !== 'SHUFFLING' && room.state.phase !== 'SCATTERING') {
      return { ok: false, error: 'Cannot toss chits in the current phase.' };
    }

    room.state.phase = 'SCATTERING';
    this.applyChitTransforms(room, payload);

    if (room.state.shakeState) {
      room.state.shakeState = {
        ...room.state.shakeState,
        isHolding: false,
        isShaking: false,
        intensity: 0,
        acceleration: { x: 0, y: 0, z: 0 },
        updatedAt: Date.now(),
      };
    }

    const allSettled = room.state.chits.every((c) => c.isSettled);
    if (allSettled) {
      room.state.phase = 'UNFOLDING';
    }
    room.state.updatedAt = Date.now();
    return { ok: true };
  }

  applyChitTransforms(room: ServerRoom, payload: ChitScatterPayload): void {
    const count = Math.max(4, room.state.chits.length);
    const maxR = Math.min(1.08, Math.max(0.74, 0.56 + count * 0.052));
    const byId = new Map(payload.chits.map((c) => [c.id, c]));
    for (const chit of room.state.chits) {
      const patch = byId.get(chit.id);
      if (patch && !chit.claimedByPlayerId) {
        let { x, y, z } = patch.transform.position;
        const dist = Math.hypot(x, z);
        if (dist > maxR) {
          const s = maxR / dist;
          x *= s;
          z *= s;
        }
        let rotation = patch.transform.rotation;
        if (patch.isSettled) {
          // Enforce flat resting chits directly on the tabletop surface
          y = TABLE_TOP_Y + CHIT_HALF_HEIGHT;
          const siny = 2 * (rotation.w * rotation.y + rotation.z * rotation.x);
          const cosy = 1 - 2 * (rotation.x * rotation.x + rotation.y * rotation.y);
          const half = Math.atan2(siny, cosy) / 2;
          rotation = { x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) };
        } else {
          y = Math.max(TABLE_TOP_Y + CHIT_HALF_HEIGHT, y);
        }
        chit.transform = {
          position: { x, y, z },
          rotation,
        };
        chit.isSettled = patch.isSettled;
      }
    }
    if (
      room.state.phase === 'SCATTERING' &&
      room.state.chits.every((c) => c.isSettled)
    ) {
      room.state.phase = 'UNFOLDING';
    }
    room.state.updatedAt = Date.now();
  }

  claimChit(
    room: ServerRoom,
    playerId: string,
    chitId: string,
  ): { ok: boolean; error?: string; reveal?: PrivateChitReveal } {
    if (room.state.phase !== 'UNFOLDING' && room.state.phase !== 'SCATTERING') {
      return { ok: false, error: 'Chits cannot be claimed right now.' };
    }

    const player = room.state.players.find((p) => p.id === playerId);
    if (!player) return { ok: false, error: 'Player not found.' };
    if (player.hasClaimedChit) {
      return { ok: false, error: 'You already claimed a chit this round.' };
    }

    const chit = room.state.chits.find((c) => c.id === chitId);
    if (!chit) return { ok: false, error: 'Chit not found.' };
    if (chit.claimedByPlayerId) {
      return { ok: false, error: 'Another player already claimed that chit!' };
    }

    const roleId = room.chitRoles.get(chit.id);
    if (!roleId) return { ok: false, error: 'Role assignment missing.' };

    // Atomic server-side lock
    chit.claimedByPlayerId = playerId;
    chit.isSettled = true;
    player.hasClaimedChit = true;
    player.unfoldStage = 0;

    room.playerChitMap.set(playerId, chit.id);
    room.playerRoleMap.set(playerId, roleId);

    const role = getRoleById(roleId);
    if (roleId === 'raja') {
      room.state.rajaPlayerId = playerId;
    } else if (roleId === 'police') {
      room.state.policePlayerId = playerId;
    }

    room.state.updatedAt = Date.now();
    return {
      ok: true,
      reveal: {
        chitId: chit.id,
        roundNumber: room.state.currentRound,
        role,
        unfoldStage: 0,
      },
    };
  }

  unfoldChit(
    room: ServerRoom,
    playerId: string,
    stage: number,
  ): { ok: boolean; error?: string; reveal?: PrivateChitReveal } {
    if (
      room.state.phase !== 'UNFOLDING' &&
      room.state.phase !== 'RAJA_REVEAL' &&
      room.state.phase !== 'INVESTIGATION'
    ) {
      return { ok: false, error: 'Cannot unfold chits in this phase.' };
    }
    const player = room.state.players.find((p) => p.id === playerId);
    const chitId = room.playerChitMap.get(playerId);
    const roleId = room.playerRoleMap.get(playerId);
    if (!player || !chitId || !roleId) {
      return { ok: false, error: 'Claim a chit first.' };
    }

    const nextStage = Math.max(player.unfoldStage, Math.min(MAX_UNFOLD_STAGE, stage));
    player.unfoldStage = nextStage;

    if (nextStage >= MAX_UNFOLD_STAGE) {
      player.hasUnfolded = true;
      // If Raja already called Police while Police was still unfolding, reveal Police NOW
      if (room.state.phase === 'INVESTIGATION' && roleId === 'police') {
        player.revealedRoleId = 'police';
      }
    }

    // Move to RAJA_REVEAL once every player has fully unfolded their chit
    if (
      room.state.phase === 'UNFOLDING' &&
      room.state.players.every((p) => p.hasUnfolded)
    ) {
      room.state.phase = 'RAJA_REVEAL';
    }

    room.state.updatedAt = Date.now();
    return {
      ok: true,
      reveal: {
        chitId,
        roundNumber: room.state.currentRound,
        role: getRoleById(roleId),
        unfoldStage: nextStage,
      },
    };
  }

  rajaCallPolice(room: ServerRoom, playerId: string): { ok: boolean; error?: string } {
    if (room.state.phase !== 'RAJA_REVEAL') {
      return { ok: false, error: 'Not in Raja Reveal phase.' };
    }
    if (room.state.rajaPlayerId !== playerId) {
      return { ok: false, error: 'Only the Raja can call the Police.' };
    }

    // Raja keeps their own identity hidden! Only reveal the Police (strictly after Police has unfolded).
    const police = room.state.players.find((p) => p.id === room.state.policePlayerId);
    if (police && police.hasUnfolded) {
      police.revealedRoleId = 'police';
    }

    room.state.phase = 'INVESTIGATION';
    room.state.updatedAt = Date.now();
    return { ok: true };
  }

  policeShoot(
    room: ServerRoom,
    policeId: string,
    targetPlayerId: string,
  ): { ok: boolean; error?: string; result?: ShowdownResult } {
    if (room.state.phase !== 'INVESTIGATION') {
      return { ok: false, error: 'Not in Investigation phase.' };
    }
    if (room.state.policePlayerId !== policeId) {
      return { ok: false, error: 'Only the Police can shoot.' };
    }
    if (targetPlayerId === policeId) {
      return { ok: false, error: 'Cannot shoot yourself.' };
    }
    if (targetPlayerId === room.state.rajaPlayerId) {
      return { ok: false, error: 'Protected! That is the Raja — aim at another suspect.' };
    }

    const target = room.state.players.find((p) => p.id === targetPlayerId);
    if (!target) {
      return { ok: false, error: 'Selected suspect not found.' };
    }

    const scoring = calculateRoundScores({
      playerRoleMap: room.playerRoleMap,
      policeId,
      targetPlayerId,
    });

    const reveals = room.state.players.map((p) => {
      const roleId = room.playerRoleMap.get(p.id)!;
      p.revealedRoleId = roleId;
      return {
        playerId: p.id,
        displayName: p.avatar.displayName,
        role: getRoleById(roleId),
        pointsAwarded: scoring.scoresByPlayer[p.id] ?? 0,
      };
    });

    const roundEntry: RoundScoreEntry = {
      roundNumber: room.state.currentRound,
      shufflerId: room.state.shufflerPlayerId ?? policeId,
      policeCaughtThief: scoring.caught,
      scoresByPlayer: scoring.scoresByPlayer,
      rolesByPlayer: scoring.rolesByPlayer,
    };

    const updatedRounds = [...room.state.scoreboard.rounds, roundEntry];
    room.state.scoreboard = rebuildScoreboard(room.state.players, updatedRounds);

    const result: ShowdownResult = {
      policeId,
      targetPlayerId,
      actualThiefId: scoring.actualThiefId,
      caught: scoring.caught,
      bannerText: scoring.caught ? 'THIEF CAUGHT!' : 'INNOCENT!',
      reveals,
      timestamp: Date.now(),
    };

    room.state.policeTargetPlayerId = targetPlayerId;
    room.state.lastShowdown = result;
    room.state.phase = 'SHOWDOWN_RESULT';
    room.state.updatedAt = Date.now();
    return { ok: true, result };
  }

  /**
   * Unanimous end-game vote among all connected human players.
   * Bots do not block ending the game.
   */
  voteEndGame(
    room: ServerRoom,
    playerId: string,
    vote: boolean,
  ): { ok: boolean; error?: string; ended?: boolean } {
    if (room.state.phase === 'LOBBY' || room.state.phase === 'GAME_OVER') {
      return { ok: false, error: 'Cannot vote to end in this phase.' };
    }
    const player = room.state.players.find((p) => p.id === playerId);
    if (!player || player.isBot || !player.isConnected) {
      return { ok: false, error: 'Only connected players can vote to end.' };
    }

    const nextVotes = new Set(room.state.endVotes);
    if (vote) {
      nextVotes.add(playerId);
    } else {
      nextVotes.delete(playerId);
    }
    room.state.endVotes = [...nextVotes];
    const ended = this.evaluateEndVotes(room);
    room.state.updatedAt = Date.now();
    return { ok: true, ended };
  }

  evaluateEndVotes(room: ServerRoom): boolean {
    if (room.state.phase === 'LOBBY' || room.state.phase === 'GAME_OVER') {
      return false;
    }
    const activeHumans = room.state.players.filter((p) => !p.isBot && p.isConnected);
    const activeIds = new Set(activeHumans.map((p) => p.id));
    room.state.endVotes = room.state.endVotes.filter((id) => activeIds.has(id));

    if (
      activeHumans.length > 0 &&
      activeHumans.every((p) => room.state.endVotes.includes(p.id))
    ) {
      room.state.phase = 'GAME_OVER';
      room.state.updatedAt = Date.now();
      return true;
    }
    return false;
  }

  advanceAfterShowdown(room: ServerRoom): void {
    if (this.evaluateEndVotes(room)) {
      return;
    }
    // Endless rounds: jump straight into the next round without auto scoreboard popup
    this.beginRound(room);
  }

  nextRound(room: ServerRoom): { ok: boolean; error?: string } {
    if (room.state.phase !== 'ROUND_SUMMARY' && room.state.phase !== 'SHOWDOWN_RESULT') {
      return { ok: false, error: 'Cannot start next round right now.' };
    }
    if (this.evaluateEndVotes(room)) {
      return { ok: true };
    }
    this.beginRound(room);
    return { ok: true };
  }

  restartToLobby(room: ServerRoom): void {
    room.state.phase = 'LOBBY';
    room.state.currentRound = 0;
    room.state.endVotes = [];
    room.state.shufflerPlayerId = null;
    room.state.rajaPlayerId = null;
    room.state.policePlayerId = null;
    room.state.policeTargetPlayerId = null;
    room.state.chits = [];
    room.state.shakeState = null;
    room.state.lastShowdown = null;
    room.state.scoreboard = createEmptyScoreboard();
    room.chitRoles.clear();
    room.playerChitMap.clear();
    room.playerRoleMap.clear();

    for (const p of room.state.players) {
      p.isReady = p.isHost || p.isBot;
      p.hasClaimedChit = false;
      p.hasUnfolded = false;
      p.unfoldStage = 0;
      p.revealedRoleId = undefined;
      p.activeEmote = undefined;
      p.totalScore = 0;
    }

    room.state.updatedAt = Date.now();
  }
}
