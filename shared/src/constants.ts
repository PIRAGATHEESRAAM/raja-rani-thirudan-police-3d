import type { AvatarConfig } from './types.js';

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 10;
export const ROOM_CODE_LENGTH = 4;

export const MAX_UNFOLD_STAGE = 3;
export const TABLE_RADIUS = 1.9;
export const TABLE_TOP_Y = 0.78;
export const CHIT_HALF_HEIGHT = 0.021;
export const SEAT_RADIUS = 2.68;

export const SKIN_TONES = [
  '#F5D0B5',
  '#E5B887',
  '#C68642',
  '#A56B38',
  '#8D5524',
  '#5C3818',
] as const;

export const HAIR_COLORS = [
  '#1C1917',
  '#3F2A1D',
  '#713F12',
  '#B45309',
  '#991B1B',
  '#475569',
] as const;

export const SHIRT_COLORS = [
  '#DC2626',
  '#EA580C',
  '#D97706',
  '#16A34A',
  '#0D9488',
  '#2563EB',
  '#7C3AED',
  '#DB2777',
  '#E11D48',
  '#0284C7',
] as const;

export const DEFAULT_AVATAR: AvatarConfig = {
  displayName: 'Player',
  gender: 'male',
  outfit: 'casual',
  skinTone: SKIN_TONES[2],
  hairStyle: 'short',
  hairColor: HAIR_COLORS[0],
  shirtColor: SHIRT_COLORS[5],
  accessory: 'none',
};

export const BOT_PRESETS: readonly AvatarConfig[] = [
  { displayName: 'Karthik', gender: 'male', outfit: 'suit', skinTone: '#C68642', hairStyle: 'spiky', hairColor: '#1C1917', shirtColor: '#DC2626', accessory: 'glasses' },
  { displayName: 'Priya', gender: 'female', outfit: 'formal', skinTone: '#E5B887', hairStyle: 'braid', hairColor: '#1C1917', shirtColor: '#DB2777', accessory: 'flowers' },
  { displayName: 'Surya', gender: 'male', outfit: 'casual2', skinTone: '#A56B38', hairStyle: 'short', hairColor: '#1C1917', shirtColor: '#16A34A', accessory: 'mustache' },
  { displayName: 'Divya', gender: 'female', outfit: 'medieval', skinTone: '#F5D0B5', hairStyle: 'long', hairColor: '#3F2A1D', shirtColor: '#7C3AED', accessory: 'bindi_earrings' },
  { displayName: 'Vijay', gender: 'male', outfit: 'king', skinTone: '#8D5524', hairStyle: 'curly', hairColor: '#1C1917', shirtColor: '#EA580C', accessory: 'none' },
  { displayName: 'Ananya', gender: 'female', outfit: 'adventurer', skinTone: '#C68642', hairStyle: 'bob', hairColor: '#3F2A1D', shirtColor: '#0D9488', accessory: 'glasses' },
  { displayName: 'Arjun', gender: 'male', outfit: 'beach', skinTone: '#A56B38', hairStyle: 'short', hairColor: '#1C1917', shirtColor: '#D97706', accessory: 'mustache' },
  { displayName: 'Meera', gender: 'female', outfit: 'suit', skinTone: '#E5B887', hairStyle: 'bun', hairColor: '#1C1917', shirtColor: '#E11D48', accessory: 'flowers' },
  { displayName: 'Vikram', gender: 'male', outfit: 'punk', skinTone: '#C68642', hairStyle: 'short', hairColor: '#3F2A1D', shirtColor: '#0284C7', accessory: 'sunglasses' },
] as const;

export interface SeatPose {
  x: number;
  z: number;
  /** Y-axis rotation in radians so the seated avatar faces table center (0, 0) */
  facingYaw: number;
}

/**
 * Computes evenly spaced seat positions around the circular table
 * in shared world space so every player perspective stays consistent.
 */
export function getSeatPose(seatIndex: number, totalSeats: number, radius = SEAT_RADIUS): SeatPose {
  const safeTotal = Math.max(1, totalSeats);
  const angle = (seatIndex / safeTotal) * Math.PI * 2;
  const x = Math.sin(angle) * radius;
  const z = Math.cos(angle) * radius;
  const facingYaw = Math.atan2(-x, -z);
  return { x, z, facingYaw };
}
