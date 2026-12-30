import crypto from 'node:crypto';
import {
  BOT_PRESETS,
  DEFAULT_AVATAR,
  MAX_PLAYERS,
  MIN_PLAYERS,
  ROOM_CODE_LENGTH,
  type AvatarConfig,
  type ChitState,
  type Player,
  type RoleId,
  type RoomSettings,
  type RoomState,
} from '@raja-rani/shared';
import { createEmptyScoreboard } from './scoreboard.js';

export interface ServerRoom {
  state: RoomState;
  /** Secret mapping: chitId -> RoleId (never broadcast wholesale!) */
  chitRoles: Map<string, RoleId>;
  /** Secret mapping: playerId -> chitId */
  playerChitMap: Map<string, string>;
  /** Secret mapping: playerId -> RoleId */
  playerRoleMap: Map<string, RoleId>;
  /** Maps socket.id -> playerId for authorization checks */
  socketToPlayer: Map<string, string>;
  /** Maps playerId -> socket.id */
  playerToSocket: Map<string, string>;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function sanitizeAvatar(input?: Partial<AvatarConfig>): AvatarConfig {
  const rawName = (input?.displayName ?? DEFAULT_AVATAR.displayName).trim().slice(0, 18);
  const validOutfits = [
    'casual',
    'casual2',
    'suit',
    'king',
    'beach',
    'adventurer',
    'punk',
    'formal',
    'medieval',
    'worker',
  ] as const;
  const outfit = validOutfits.includes(input?.outfit as (typeof validOutfits)[number])
    ? input?.outfit
    : 'casual';
  return {
    displayName: rawName || DEFAULT_AVATAR.displayName,
    gender: input?.gender === 'female' ? 'female' : 'male',
    outfit,
    skinTone: input?.skinTone || DEFAULT_AVATAR.skinTone,
    hairStyle: input?.hairStyle || DEFAULT_AVATAR.hairStyle,
    hairColor: input?.hairColor || DEFAULT_AVATAR.hairColor,
    shirtColor: input?.shirtColor || DEFAULT_AVATAR.shirtColor,
    accessory: input?.accessory || DEFAULT_AVATAR.accessory,
  };
}

export class RoomManager {
  private readonly rooms = new Map<string, ServerRoom>();
  private readonly socketToRoom = new Map<string, string>();

  generateRoomCode(): string {
    for (let attempt = 0; attempt < 50; attempt++) {
      let code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
        code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    throw new Error('Failed to generate unique room code');
  }

  private createPlayer(
    seatIndex: number,
    avatar: AvatarConfig,
    isHost: boolean,
    isBot: boolean,
  ): Player {
    return {
      id: crypto.randomUUID(),
      seatIndex,
      avatar,
      isHost,
      isReady: isHost || isBot,
      isBot,
      isConnected: true,
      hasClaimedChit: false,
      unfoldStage: 0,
      hasUnfolded: false,
      totalScore: 0,
    };
  }

  private reassignSeats(room: ServerRoom): void {
    room.state.players.forEach((player, index) => {
      player.seatIndex = index;
    });
  }

  createRoom(
    socketId: string,
    avatar: AvatarConfig,
    settings?: Partial<RoomSettings>,
  ): { room: ServerRoom; player: Player } {
    const code = this.generateRoomCode();
    const now = Date.now();
    const host = this.createPlayer(0, sanitizeAvatar(avatar), true, false);

    const state: RoomState = {
      code,
      phase: 'LOBBY',
      settings: {
        maxPlayers: Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, settings?.maxPlayers ?? MAX_PLAYERS)),
        quickTestBotFill: settings?.quickTestBotFill ?? false,
        sessionPace: settings?.sessionPace === 'fast' ? 'fast' : 'normal',
      },
      players: [host],
      currentRound: 0,
      endVotes: [],
      messages: [],
      shufflerPlayerId: null,
      rajaPlayerId: null,
      policePlayerId: null,
      policeTargetPlayerId: null,
      chits: [],
      shakeState: null,
      lastShowdown: null,
      scoreboard: createEmptyScoreboard(),
      createdAt: now,
      updatedAt: now,
    };

    const serverRoom: ServerRoom = {
      state,
      chitRoles: new Map(),
      playerChitMap: new Map(),
      playerRoleMap: new Map(),
      socketToPlayer: new Map([[socketId, host.id]]),
      playerToSocket: new Map([[host.id, socketId]]),
    };

    this.rooms.set(code, serverRoom);
    this.socketToRoom.set(socketId, code);

    return { room: serverRoom, player: host };
  }

  joinRoom(
    socketId: string,
    rawCode: string,
    avatar: AvatarConfig,
  ): { room?: ServerRoom; player?: Player; error?: string } {
    const code = rawCode.trim().toUpperCase();
    const room = this.rooms.get(code);

    if (!room) {
      return { error: `Room "${code}" not found.` };
    }
    if (room.state.phase !== 'LOBBY') {
      return { error: 'Game has already started in this room.' };
    }
    if (room.state.players.length >= room.state.settings.maxPlayers) {
      return { error: 'This room is full.' };
    }

    const player = this.createPlayer(
      room.state.players.length,
      sanitizeAvatar(avatar),
      false,
      false,
    );

    room.state.players.push(player);
    room.socketToPlayer.set(socketId, player.id);
    room.playerToSocket.set(player.id, socketId);
    room.state.updatedAt = Date.now();
    this.socketToRoom.set(socketId, code);

    return { room, player };
  }

  leaveBySocket(socketId: string): {
    room?: ServerRoom;
    removedPlayerId?: string;
    roomClosed?: boolean;
  } {
    const code = this.socketToRoom.get(socketId);
    if (!code) return {};

    this.socketToRoom.delete(socketId);
    const room = this.rooms.get(code);
    if (!room) return {};

    const playerId = room.socketToPlayer.get(socketId);
    room.socketToPlayer.delete(socketId);
    if (!playerId) return { room };

    room.playerToSocket.delete(playerId);

    const idx = room.state.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return { room };

    const leaving = room.state.players[idx];
    const hasHumanRemaining = room.state.players.some(
      (p) => !p.isBot && p.id !== playerId,
    );

    if (!hasHumanRemaining) {
      this.rooms.delete(code);
      return { room, removedPlayerId: playerId, roomClosed: true };
    }

    room.state.endVotes = room.state.endVotes.filter((id) => id !== playerId);

    if (room.state.phase === 'LOBBY') {
      room.state.players.splice(idx, 1);
      this.reassignSeats(room);
    } else {
      leaving.isConnected = false;
    }

    if (leaving.isHost) {
      const nextHost = room.state.players.find((p) => !p.isBot && p.isConnected);
      if (nextHost) {
        leaving.isHost = false;
        nextHost.isHost = true;
        nextHost.isReady = true;
      }
    }

    room.state.updatedAt = Date.now();
    return { room, removedPlayerId: playerId, roomClosed: false };
  }

  getRoomBySocket(socketId: string): { room: ServerRoom; player: Player } | null {
    const code = this.socketToRoom.get(socketId);
    if (!code) return null;
    const room = this.rooms.get(code);
    if (!room) return null;
    const playerId = room.socketToPlayer.get(socketId);
    if (!playerId) return null;
    const player = room.state.players.find((p) => p.id === playerId);
    if (!player) return null;
    return { room, player };
  }

  getRoom(code: string): ServerRoom | undefined {
    return this.rooms.get(code.trim().toUpperCase());
  }

  getRoomCount(): number {
    return this.rooms.size;
  }

  fillWithBots(room: ServerRoom, targetCount = MIN_PLAYERS): number {
    if (room.state.phase !== 'LOBBY') return 0;
    const desired = Math.max(
      MIN_PLAYERS,
      Math.min(room.state.settings.maxPlayers, targetCount),
    );
    let added = 0;

    while (room.state.players.length < desired) {
      const unusedPreset = BOT_PRESETS.find(
        (preset) =>
          !room.state.players.some(
            (p) => p.avatar.displayName === `${preset.displayName} (Bot)`,
          ),
      );
      const preset = unusedPreset ?? BOT_PRESETS[room.state.players.length % BOT_PRESETS.length];
      const botNumber = room.state.players.length + 1;
      const botAvatar: AvatarConfig = {
        ...preset,
        displayName: `${preset.displayName} (Bot)`,
      };
      if (room.state.players.some((p) => p.avatar.displayName === botAvatar.displayName)) {
        botAvatar.displayName = `Bot ${botNumber}`;
      }
      const bot = this.createPlayer(room.state.players.length, botAvatar, false, true);
      room.state.players.push(bot);
      added++;
    }

    if (added > 0) {
      room.state.updatedAt = Date.now();
    }
    return added;
  }

  removeBots(room: ServerRoom): number {
    if (room.state.phase !== 'LOBBY') return 0;
    const before = room.state.players.length;
    room.state.players = room.state.players.filter((p) => !p.isBot);
    this.reassignSeats(room);
    room.state.updatedAt = Date.now();
    return before - room.state.players.length;
  }

  resizeSeats(room: ServerRoom, rawMaxPlayers: number): void {
    if (room.state.phase !== 'LOBBY') return;
    const humanCount = room.state.players.filter((p) => !p.isBot).length;
    const desired = Math.max(
      MIN_PLAYERS,
      humanCount,
      Math.min(MAX_PLAYERS, Math.floor(rawMaxPlayers)),
    );
    room.state.settings.maxPlayers = desired;

    // Trim trailing bots if table shrank below current total player count
    while (room.state.players.length > desired) {
      let lastBotIdx = -1;
      for (let i = room.state.players.length - 1; i >= 0; i--) {
        if (room.state.players[i].isBot) {
          lastBotIdx = i;
          break;
        }
      }
      if (lastBotIdx === -1) break;
      room.state.players.splice(lastBotIdx, 1);
    }
    this.reassignSeats(room);

    if (room.state.settings.quickTestBotFill) {
      this.fillWithBots(room, desired);
    }
    room.state.updatedAt = Date.now();
  }

  updateAvatar(room: ServerRoom, player: Player, avatar: AvatarConfig): void {
    player.avatar = sanitizeAvatar(avatar);
    room.state.updatedAt = Date.now();
  }

  setChits(room: ServerRoom, chits: ChitState[]): void {
    room.state.chits = chits;
    room.state.updatedAt = Date.now();
  }
}
