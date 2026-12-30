import type { RoleDefinition, RoleId } from './roles.config.js';

export type GamePhase =
  | 'LOBBY'
  | 'SHUFFLING'
  | 'SCATTERING'
  | 'UNFOLDING'
  | 'RAJA_REVEAL'
  | 'INVESTIGATION'
  | 'SHOWDOWN_RESULT'
  | 'ROUND_SUMMARY'
  | 'GAME_OVER';

export type GenderId = 'male' | 'female';
export type OutfitId =
  | 'casual'
  | 'casual2'
  | 'suit'
  | 'king'
  | 'beach'
  | 'adventurer'
  | 'punk'
  | 'formal'
  | 'medieval'
  | 'farmer'
  | 'worker';
export type HairStyleId =
  | 'short'
  | 'spiky'
  | 'curly'
  | 'bun'
  | 'ponytail'
  | 'long'
  | 'braid'
  | 'bob'
  | 'bald';
export type AccessoryId =
  | 'none'
  | 'glasses'
  | 'sunglasses'
  | 'cap'
  | 'crown_hat'
  | 'mustache'
  | 'bindi_earrings'
  | 'flowers';

export interface AvatarConfig {
  displayName: string;
  gender: GenderId;
  outfit?: OutfitId;
  skinTone: string;
  hairStyle: HairStyleId;
  hairColor: string;
  shirtColor: string;
  accessory: AccessoryId;
}

export type EmoteType =
  | 'innocent'
  | 'sweat'
  | 'smirk'
  | 'laugh'
  | 'point';

export interface PlayerEmoteState {
  playerId: string;
  emote: EmoteType;
  targetPlayerId?: string;
  timestamp: number;
}

export interface Vector3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface QuaternionTuple {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface Transform3D {
  position: Vector3Tuple;
  rotation: QuaternionTuple;
}

export interface Player {
  id: string;
  seatIndex: number;
  avatar: AvatarConfig;
  isHost: boolean;
  isReady: boolean;
  isBot: boolean;
  isConnected: boolean;
  /** Publicly revealed role ID (only populated when Raja reveals, Police reveals, or showdown finishes) */
  revealedRoleId?: RoleId;
  /** Whether the player has claimed a chit this round */
  hasClaimedChit: boolean;
  /** Current unfold progress (0 = folded, 1..2 = partial, 3 = fully unfolded) */
  unfoldStage: number;
  /** Whether this player has finished unfolding their chit */
  hasUnfolded: boolean;
  /** Cumulative score across completed rounds */
  totalScore: number;
  /** Active emote for animations & floating reaction bubbles */
  activeEmote?: PlayerEmoteState;
}

export interface ChitState {
  id: string;
  /** Index of the chit in the round (0..playerCount-1) */
  index: number;
  /** World-space transform relative to table center */
  transform: Transform3D;
  /** Player who claimed this chit (null if unclaimed on table) */
  claimedByPlayerId: string | null;
  /** True once scattered onto the table and ready to claim */
  isSettled: boolean;
}

export interface ShakeState {
  shufflerId: string;
  /** True while the shuffler is holding the chits inside their cupped hands */
  isHolding: boolean;
  /** True when the shuffler is actively shaking their phone/hands */
  isShaking: boolean;
  /** Shake intensity normalized 0..1 (0 when holding still) */
  intensity: number;
  /** Live acceleration vector from phone accelerometer (or pointer drag) */
  acceleration: Vector3Tuple;
  updatedAt: number;
}

export interface RoundRoleReveal {
  playerId: string;
  displayName: string;
  role: RoleDefinition;
  pointsAwarded: number;
}

export interface ShowdownResult {
  policeId: string;
  targetPlayerId: string;
  actualThiefId: string;
  caught: boolean;
  bannerText: string;
  reveals: RoundRoleReveal[];
  timestamp: number;
}

export interface RoundScoreEntry {
  roundNumber: number;
  shufflerId: string;
  policeCaughtThief: boolean;
  /** Map of playerId -> points earned in this round */
  scoresByPlayer: Record<string, number>;
  /** Map of playerId -> roleId assigned in this round */
  rolesByPlayer: Record<string, RoleId>;
}

export interface ScoreboardSnapshot {
  rounds: RoundScoreEntry[];
  totals: Record<string, number>;
  rankings: Array<{
    playerId: string;
    displayName: string;
    totalScore: number;
    rank: number;
  }>;
}

export type SessionPace = 'normal' | 'fast';

export interface RoomSettings {
  maxPlayers: number;
  quickTestBotFill: boolean;
  sessionPace: SessionPace;
}

export interface ChatMessage {
  id: string;
  playerId: string;
  senderName: string;
  senderColor: string;
  text: string;
  timestamp: number;
}

export interface RoomState {
  code: string;
  phase: GamePhase;
  settings: RoomSettings;
  players: Player[];
  currentRound: number;
  /** Connected human player IDs who voted to end the game (unanimous required) */
  endVotes: string[];
  /** Recent in-room chat messages */
  messages: ChatMessage[];
  shufflerPlayerId: string | null;
  rajaPlayerId: string | null;
  policePlayerId: string | null;
  policeTargetPlayerId: string | null;
  chits: ChitState[];
  shakeState: ShakeState | null;
  lastShowdown: ShowdownResult | null;
  scoreboard: ScoreboardSnapshot;
  createdAt: number;
  updatedAt: number;
}

/** Private payload sent strictly to the player who owns a chit */
export interface PrivateChitReveal {
  chitId: string;
  roundNumber: number;
  role: RoleDefinition;
  unfoldStage: number;
}

export interface ApiAck<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}
