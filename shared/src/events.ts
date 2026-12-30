import type {
  ApiAck,
  AvatarConfig,
  ChatMessage,
  ChitState,
  EmoteType,
  PrivateChitReveal,
  RoomSettings,
  RoomState,
  SessionPace,
  ShakeState,
  ShowdownResult,
  Transform3D,
} from './types.js';

export interface CreateRoomPayload {
  avatar: AvatarConfig;
  settings?: Partial<RoomSettings>;
}

export interface JoinRoomPayload {
  roomCode: string;
  avatar: AvatarConfig;
}

export interface RoomSessionPayload {
  roomCode: string;
  playerId: string;
  room: RoomState;
}

export interface UpdateSettingsPayload {
  maxPlayers?: number;
  quickTestBotFill?: boolean;
  sessionPace?: SessionPace;
}

export interface ShakeUpdatePayload {
  isHolding: boolean;
  isShaking: boolean;
  intensity: number;
  acceleration: { x: number; y: number; z: number };
}

export interface ChitScatterPayload {
  chits: Array<{
    id: string;
    transform: Transform3D;
    isSettled: boolean;
  }>;
}

export interface EmotePayload {
  emote: EmoteType;
  targetPlayerId?: string;
}

export interface ClientToServerEvents {
  'room:create': (
    payload: CreateRoomPayload,
    ack: (res: ApiAck<RoomSessionPayload>) => void,
  ) => void;
  'room:join': (
    payload: JoinRoomPayload,
    ack: (res: ApiAck<RoomSessionPayload>) => void,
  ) => void;
  'room:leave': (ack?: (res: ApiAck) => void) => void;
  'room:setReady': (isReady: boolean, ack?: (res: ApiAck) => void) => void;
  'room:updateAvatar': (avatar: AvatarConfig, ack?: (res: ApiAck) => void) => void;
  'room:updateSettings': (
    payload: UpdateSettingsPayload,
    ack?: (res: ApiAck) => void,
  ) => void;
  'room:fillBots': (ack?: (res: ApiAck) => void) => void;
  'room:removeBots': (ack?: (res: ApiAck) => void) => void;
  'game:start': (ack?: (res: ApiAck) => void) => void;
  'game:shakeUpdate': (payload: ShakeUpdatePayload) => void;
  'game:tossChits': (payload: ChitScatterPayload, ack?: (res: ApiAck) => void) => void;
  'game:syncChits': (payload: ChitScatterPayload) => void;
  'game:claimChit': (
    chitId: string,
    ack?: (res: ApiAck<PrivateChitReveal>) => void,
  ) => void;
  'game:unfoldChit': (
    stage: number,
    ack?: (res: ApiAck<PrivateChitReveal>) => void,
  ) => void;
  'game:rajaCallPolice': (ack?: (res: ApiAck) => void) => void;
  'game:emote': (payload: EmotePayload) => void;
  'game:policeTarget': (targetPlayerId: string | null) => void;
  'game:policeShoot': (
    targetPlayerId: string,
    ack?: (res: ApiAck<ShowdownResult>) => void,
  ) => void;
  'game:voteEndGame': (vote: boolean, ack?: (res: ApiAck) => void) => void;
  'game:nextRound': (ack?: (res: ApiAck) => void) => void;
  'game:restart': (ack?: (res: ApiAck) => void) => void;
  'chat:send': (text: string, ack?: (res: ApiAck) => void) => void;
}

export interface ServerToClientEvents {
  'room:state': (room: RoomState) => void;
  'room:closed': (reason: string) => void;
  'game:shakeState': (shake: ShakeState) => void;
  'game:chitsUpdated': (chits: ChitState[]) => void;
  'game:privateChit': (reveal: PrivateChitReveal) => void;
  'game:showdown': (result: ShowdownResult) => void;
  'game:error': (message: string) => void;
  'chat:message': (message: ChatMessage) => void;
}
