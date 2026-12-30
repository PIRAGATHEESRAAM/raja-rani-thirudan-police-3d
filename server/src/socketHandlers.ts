import crypto from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import {
  MIN_PLAYERS,
  type ChatMessage,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '@raja-rani/shared';
import { BotController } from './botController.js';
import { GameStateMachine } from './gameStateMachine.js';
import type { RoomManager, ServerRoom } from './roomManager.js';

type GameIO = Server<ClientToServerEvents, ServerToClientEvents>;
type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

const VALID_EMOTES = new Set(['innocent', 'sweat', 'smirk', 'laugh', 'point']);

export function registerSocketHandlers(
  io: GameIO,
  roomManager: RoomManager,
  gsm: GameStateMachine,
): void {
  const bots = new BotController(io, gsm);

  const emitRoomState = (room: ServerRoom) => {
    io.to(room.state.code).emit('room:state', room.state);
    bots.onRoomUpdated(room);
  };

  io.on('connection', (socket: GameSocket) => {
    console.log(`[socket] connected: ${socket.id}`);

    socket.on('room:create', (payload, ack) => {
      try {
        const { room, player } = roomManager.createRoom(
          socket.id,
          payload.avatar,
          payload.settings,
        );
        if (room.state.settings.quickTestBotFill) {
          roomManager.fillWithBots(room, room.state.settings.maxPlayers);
        }
        socket.join(room.state.code);
        ack({
          ok: true,
          data: { roomCode: room.state.code, playerId: player.id, room: room.state },
        });
        emitRoomState(room);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to create room';
        ack({ ok: false, error: message });
      }
    });

    socket.on('room:join', (payload, ack) => {
      const { room, player, error } = roomManager.joinRoom(
        socket.id,
        payload.roomCode,
        payload.avatar,
      );
      if (error || !room || !player) {
        ack({ ok: false, error: error ?? 'Failed to join room.' });
        return;
      }
      socket.join(room.state.code);
      ack({
        ok: true,
        data: { roomCode: room.state.code, playerId: player.id, room: room.state },
      });
      emitRoomState(room);
    });

    socket.on('room:leave', (ack) => {
      const { room, roomClosed } = roomManager.leaveBySocket(socket.id);
      if (room) {
        socket.leave(room.state.code);
        if (roomClosed) {
          bots.clearRoom(room.state.code);
        } else {
          gsm.evaluateEndVotes(room);
          emitRoomState(room);
        }
      }
      ack?.({ ok: true });
    });

    socket.on('room:setReady', (isReady, ack) => {
      const ctx = roomManager.getRoomBySocket(socket.id);
      if (!ctx) return ack?.({ ok: false, error: 'Not in a room.' });
      if (ctx.room.state.phase !== 'LOBBY') {
        return ack?.({ ok: false, error: 'Can only toggle ready in lobby.' });
      }
      ctx.player.isReady = Boolean(isReady);
      ctx.room.state.updatedAt = Date.now();
      emitRoomState(ctx.room);
      ack?.({ ok: true });
    });

    socket.on('room:updateAvatar', (avatar, ack) => {
      const ctx = roomManager.getRoomBySocket(socket.id);
      if (!ctx) return ack?.({ ok: false, error: 'Not in a room.' });
      roomManager.updateAvatar(ctx.room, ctx.player, avatar);
      emitRoomState(ctx.room);
      ack?.({ ok: true });
    });

    socket.on('room:updateSettings', (payload, ack) => {
      const ctx = roomManager.getRoomBySocket(socket.id);
      if (!ctx) return ack?.({ ok: false, error: 'Not in a room.' });
      if (!ctx.player.isHost) {
        return ack?.({ ok: false, error: 'Only the host can change room settings.' });
      }
      if (ctx.room.state.phase !== 'LOBBY') {
        return ack?.({ ok: false, error: 'Settings can only be changed in the lobby.' });
      }
      if (payload.sessionPace === 'normal' || payload.sessionPace === 'fast') {
        ctx.room.state.settings.sessionPace = payload.sessionPace;
      }
      if (typeof payload.quickTestBotFill === 'boolean') {
        ctx.room.state.settings.quickTestBotFill = payload.quickTestBotFill;
      }
      if (typeof payload.maxPlayers === 'number') {
        roomManager.resizeSeats(ctx.room, payload.maxPlayers);
      }
      if (typeof payload.quickTestBotFill === 'boolean') {
        if (payload.quickTestBotFill) {
          roomManager.fillWithBots(ctx.room, ctx.room.state.settings.maxPlayers);
        } else {
          roomManager.removeBots(ctx.room);
        }
      }
      ctx.room.state.updatedAt = Date.now();
      emitRoomState(ctx.room);
      ack?.({ ok: true });
    });

    socket.on('room:fillBots', (ack) => {
      const ctx = roomManager.getRoomBySocket(socket.id);
      if (!ctx) return ack?.({ ok: false, error: 'Not in a room.' });
      if (!ctx.player.isHost) {
        return ack?.({ ok: false, error: 'Only the host can add bots.' });
      }
      roomManager.fillWithBots(ctx.room, Math.max(MIN_PLAYERS, ctx.room.state.players.length + 1));
      emitRoomState(ctx.room);
      ack?.({ ok: true });
    });

    socket.on('room:removeBots', (ack) => {
      const ctx = roomManager.getRoomBySocket(socket.id);
      if (!ctx) return ack?.({ ok: false, error: 'Not in a room.' });
      if (!ctx.player.isHost) {
        return ack?.({ ok: false, error: 'Only the host can remove bots.' });
      }
      roomManager.removeBots(ctx.room);
      emitRoomState(ctx.room);
      ack?.({ ok: true });
    });

    socket.on('game:start', (ack) => {
      const ctx = roomManager.getRoomBySocket(socket.id);
      if (!ctx) return ack?.({ ok: false, error: 'Not in a room.' });
      if (!ctx.player.isHost) {
        return ack?.({ ok: false, error: 'Only the host can start the game.' });
      }
      const res = gsm.startGame(ctx.room);
      if (!res.ok) return ack?.(res);
      emitRoomState(ctx.room);
      ack?.({ ok: true });
    });

    socket.on('game:shakeUpdate', (payload) => {
      const ctx = roomManager.getRoomBySocket(socket.id);
      if (!ctx) return;
      if (ctx.room.state.phase !== 'SHUFFLING') return;
      if (ctx.room.state.shufflerPlayerId !== ctx.player.id) return;

      const shake = {
        shufflerId: ctx.player.id,
        isHolding: Boolean(payload.isHolding),
        isShaking: Boolean(payload.isShaking),
        intensity: Math.max(0, Math.min(1, payload.intensity)),
        acceleration: payload.acceleration,
        updatedAt: Date.now(),
      };
      ctx.room.state.shakeState = shake;
      socket.to(ctx.room.state.code).emit('game:shakeState', shake);
    });

    socket.on('game:tossChits', (payload, ack) => {
      const ctx = roomManager.getRoomBySocket(socket.id);
      if (!ctx) return ack?.({ ok: false, error: 'Not in a room.' });
      if (ctx.room.state.shufflerPlayerId !== ctx.player.id) {
        return ack?.({ ok: false, error: 'Only the shuffler can toss chits.' });
      }
      const res = gsm.tossChits(ctx.room, payload);
      if (!res.ok) return ack?.(res);
      emitRoomState(ctx.room);
      ack?.({ ok: true });
    });

    socket.on('game:syncChits', (payload) => {
      const ctx = roomManager.getRoomBySocket(socket.id);
      if (!ctx) return;
      if (ctx.room.state.phase !== 'SCATTERING') return;
      if (ctx.room.state.shufflerPlayerId !== ctx.player.id) return;
      const prevPhase = ctx.room.state.phase;
      gsm.applyChitTransforms(ctx.room, payload);
      io.to(ctx.room.state.code).emit('game:chitsUpdated', ctx.room.state.chits);
      if (prevPhase !== ctx.room.state.phase) {
        emitRoomState(ctx.room);
      }
    });

    socket.on('game:claimChit', (chitId, ack) => {
      const ctx = roomManager.getRoomBySocket(socket.id);
      if (!ctx) return ack?.({ ok: false, error: 'Not in a room.' });
      const res = gsm.claimChit(ctx.room, ctx.player.id, chitId);
      if (!res.ok || !res.reveal) {
        return ack?.({ ok: false, error: res.error });
      }
      socket.emit('game:privateChit', res.reveal);
      emitRoomState(ctx.room);
      ack?.({ ok: true, data: res.reveal });
    });

    socket.on('game:unfoldChit', (stage, ack) => {
      const ctx = roomManager.getRoomBySocket(socket.id);
      if (!ctx) return ack?.({ ok: false, error: 'Not in a room.' });
      const res = gsm.unfoldChit(ctx.room, ctx.player.id, stage);
      if (!res.ok || !res.reveal) {
        return ack?.({ ok: false, error: res.error });
      }
      socket.emit('game:privateChit', res.reveal);
      emitRoomState(ctx.room);
      ack?.({ ok: true, data: res.reveal });
    });

    socket.on('game:rajaCallPolice', (ack) => {
      const ctx = roomManager.getRoomBySocket(socket.id);
      if (!ctx) return ack?.({ ok: false, error: 'Not in a room.' });
      const res = gsm.rajaCallPolice(ctx.room, ctx.player.id);
      if (!res.ok) return ack?.(res);
      emitRoomState(ctx.room);
      ack?.({ ok: true });
    });

    socket.on('game:emote', (payload) => {
      const ctx = roomManager.getRoomBySocket(socket.id);
      if (!ctx) return;
      if (ctx.room.state.phase !== 'INVESTIGATION') return;
      if (!VALID_EMOTES.has(payload?.emote)) return;
      ctx.player.activeEmote = {
        playerId: ctx.player.id,
        emote: payload.emote,
        targetPlayerId: payload.targetPlayerId,
        timestamp: Date.now(),
      };
      emitRoomState(ctx.room);
    });

    socket.on('game:policeTarget', (targetPlayerId) => {
      const ctx = roomManager.getRoomBySocket(socket.id);
      if (!ctx) return;
      if (ctx.room.state.phase !== 'INVESTIGATION') return;
      if (ctx.room.state.policePlayerId !== ctx.player.id) return;
      ctx.room.state.policeTargetPlayerId = targetPlayerId;
      emitRoomState(ctx.room);
    });

    socket.on('game:policeShoot', (targetPlayerId, ack) => {
      const ctx = roomManager.getRoomBySocket(socket.id);
      if (!ctx) return ack?.({ ok: false, error: 'Not in a room.' });
      const res = gsm.policeShoot(ctx.room, ctx.player.id, targetPlayerId);
      if (!res.ok || !res.result) {
        return ack?.({ ok: false, error: res.error });
      }
      io.to(ctx.room.state.code).emit('game:showdown', res.result);
      emitRoomState(ctx.room);
      ack?.({ ok: true, data: res.result });
    });

    socket.on('game:voteEndGame', (vote, ack) => {
      const ctx = roomManager.getRoomBySocket(socket.id);
      if (!ctx) return ack?.({ ok: false, error: 'Not in a room.' });
      const res = gsm.voteEndGame(ctx.room, ctx.player.id, Boolean(vote));
      if (!res.ok) return ack?.({ ok: false, error: res.error });
      if (res.ended) {
        bots.clearRoom(ctx.room.state.code);
      }
      emitRoomState(ctx.room);
      ack?.({ ok: true });
    });

    socket.on('game:nextRound', (ack) => {
      const ctx = roomManager.getRoomBySocket(socket.id);
      if (!ctx) return ack?.({ ok: false, error: 'Not in a room.' });
      if (!ctx.player.isHost) {
        return ack?.({ ok: false, error: 'Only the host can advance rounds.' });
      }
      const res = gsm.nextRound(ctx.room);
      if (!res.ok) return ack?.(res);
      bots.clearRoom(ctx.room.state.code);
      emitRoomState(ctx.room);
      ack?.({ ok: true });
    });

    socket.on('chat:send', (rawText, ack) => {
      const ctx = roomManager.getRoomBySocket(socket.id);
      if (!ctx) return ack?.({ ok: false, error: 'Not in a room.' });
      const text = typeof rawText === 'string' ? rawText.trim().slice(0, 160) : '';
      if (!text) return ack?.({ ok: false, error: 'Message cannot be empty.' });

      const message: ChatMessage = {
        id: crypto.randomUUID(),
        playerId: ctx.player.id,
        senderName: ctx.player.avatar.displayName,
        senderColor: ctx.player.avatar.shirtColor,
        text,
        timestamp: Date.now(),
      };
      ctx.room.state.messages.push(message);
      if (ctx.room.state.messages.length > 40) {
        ctx.room.state.messages = ctx.room.state.messages.slice(-40);
      }
      ctx.room.state.updatedAt = Date.now();
      io.to(ctx.room.state.code).emit('chat:message', message);
      ack?.({ ok: true });
    });

    socket.on('game:restart', (ack) => {
      const ctx = roomManager.getRoomBySocket(socket.id);
      if (!ctx) return ack?.({ ok: false, error: 'Not in a room.' });
      if (!ctx.player.isHost) {
        return ack?.({ ok: false, error: 'Only the host can restart.' });
      }
      bots.clearRoom(ctx.room.state.code);
      gsm.restartToLobby(ctx.room);
      emitRoomState(ctx.room);
      ack?.({ ok: true });
    });

    socket.on('disconnect', () => {
      console.log(`[socket] disconnected: ${socket.id}`);
      const { room, roomClosed } = roomManager.leaveBySocket(socket.id);
      if (room) {
        if (roomClosed) {
          bots.clearRoom(room.state.code);
        } else {
          gsm.evaluateEndVotes(room);
          emitRoomState(room);
        }
      }
    });
  });
}
