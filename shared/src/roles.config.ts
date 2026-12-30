/**
 * Extensible Role Registry for Raja Rani Thirudan Police 3D.
 * Supports 4–10 players with classic South Indian palace & kingdom worker roles.
 */

export type RoleId =
  | 'raja'
  | 'rani'
  | 'police'
  | 'thirudan'
  | 'mandhiri'
  | 'senapathi'
  | 'veettukaran'
  | 'paalkaran'
  | 'thottakaran'
  | 'samaiyalkaran'
  | (string & {});

export type SpecialActionType =
  | 'call_police'
  | 'investigate_and_shoot'
  | 'steal_if_unseen'
  | 'protect_role'
  | 'peek_chit'
  | 'swap_chits';

export interface RoleDefinition {
  id: RoleId;
  name: string;
  tamilName: string;
  /** Short Tamil script label for authentic unfolded paper chit display */
  tamilScript: string;
  /** Base points awarded at end of round */
  points: number;
  /** Minimum number of players required before this role enters the deck */
  minPlayers: number;
  /** Selection priority when building decks larger than 4 (lower = added earlier) */
  order: number;
  /** Icon key used on chit & scoreboard */
  icon: string;
  /** Accent color (hex) for chit border, badge, and reveal effects */
  color: string;
  /** Secondary tint color (hex) for paper shading / highlights */
  tintColor: string;
  /** Short flavor description shown when player unfolds the chit */
  description: string;
  /** Optional role mechanic hook for future expansion */
  specialAction?: SpecialActionType;
}

export const ROLE_DEFINITIONS: readonly RoleDefinition[] = [
  {
    id: 'raja',
    name: 'Raja',
    tamilName: 'Raja (King)',
    tamilScript: 'ராஜா',
    points: 1000,
    minPlayers: 4,
    order: 1,
    icon: 'crown',
    color: '#D97706',
    tintColor: '#FEF3C7',
    description: 'Reveal yourself and command the Police to catch the Thirudan!',
    specialAction: 'call_police',
  },
  {
    id: 'rani',
    name: 'Rani',
    tamilName: 'Rani (Queen)',
    tamilScript: 'ராணி',
    points: 800,
    minPlayers: 4,
    order: 2,
    icon: 'gem',
    color: '#BE185D',
    tintColor: '#FCE7F3',
    description: 'Royal grace! Keep safe and enjoy 800 points.',
  },
  {
    id: 'police',
    name: 'Police',
    tamilName: 'Police',
    tamilScript: 'போலீஸ்',
    points: 500,
    minPlayers: 4,
    order: 3,
    icon: 'shield',
    color: '#1D4ED8',
    tintColor: '#DBEAFE',
    description: 'Aim carefully and shoot the Thirudan to keep your 500 points!',
    specialAction: 'investigate_and_shoot',
  },
  {
    id: 'thirudan',
    name: 'Thirudan',
    tamilName: 'Thirudan (Thief)',
    tamilScript: 'திருடன்',
    points: 0,
    minPlayers: 4,
    order: 4,
    icon: 'mask',
    color: '#374151',
    tintColor: '#E5E7EB',
    description: 'Stay hidden! If the Police shoots someone else, you steal their 500 pts!',
    specialAction: 'steal_if_unseen',
  },
  {
    id: 'mandhiri',
    name: 'Mandhiri',
    tamilName: 'Mandhiri (Minister)',
    tamilScript: 'மந்திரி',
    points: 700,
    minPlayers: 5,
    order: 5,
    icon: 'scroll',
    color: '#7C3AED',
    tintColor: '#EDE9FE',
    description: 'Wise counsel to the Raja — worth 700 royal points.',
  },
  {
    id: 'senapathi',
    name: 'Senapathi',
    tamilName: 'Senapathi (Commander)',
    tamilScript: 'சேனாதிபதி',
    points: 600,
    minPlayers: 6,
    order: 6,
    icon: 'sword',
    color: '#B91C1C',
    tintColor: '#FEE2E2',
    description: 'Commander of the palace guard — 600 points.',
  },
  {
    id: 'veettukaran',
    name: 'Veettukaran',
    tamilName: 'Veettukaran (Householder)',
    tamilScript: 'வீட்டுக்காரன்',
    points: 400,
    minPlayers: 7,
    order: 7,
    icon: 'home',
    color: '#0F766E',
    tintColor: '#CCFBF1',
    description: 'Trusted keeper of the palace household — 400 points.',
  },
  {
    id: 'paalkaran',
    name: 'Paalkaran',
    tamilName: 'Paalkaran (Milkman)',
    tamilScript: 'பால்காரன்',
    points: 300,
    minPlayers: 8,
    order: 8,
    icon: 'milk',
    color: '#0284C7',
    tintColor: '#E0F2FE',
    description: 'Early riser delivering fresh milk to the palace — 300 points.',
  },
  {
    id: 'thottakaran',
    name: 'Thottakaran',
    tamilName: 'Thottakaran (Gardener)',
    tamilScript: 'தோட்டக்காரன்',
    points: 200,
    minPlayers: 9,
    order: 9,
    icon: 'flower',
    color: '#15803D',
    tintColor: '#DCFCE7',
    description: 'Tending the lush palace gardens — 200 points.',
  },
  {
    id: 'samaiyalkaran',
    name: 'Samaiyalkaran',
    tamilName: 'Samaiyalkaran (Royal Chef)',
    tamilScript: 'சமையல்காரன்',
    points: 100,
    minPlayers: 10,
    order: 10,
    icon: 'chef',
    color: '#C2410C',
    tintColor: '#FFEDD5',
    description: 'Master of the royal feast — 100 points.',
  },
] as const;

export const ROLE_MAP: Record<string, RoleDefinition> = Object.fromEntries(
  ROLE_DEFINITIONS.map((role) => [role.id, role]),
);

export function getRoleById(id: RoleId): RoleDefinition {
  const role = ROLE_MAP[id];
  if (!role) {
    throw new Error(`Unknown role id: ${id}`);
  }
  return role;
}

/**
 * Returns the active role deck for a given player count (4–10 players).
 */
export function getRolesForPlayerCount(playerCount: number): RoleDefinition[] {
  const clamped = Math.max(4, Math.min(10, Math.floor(playerCount)));
  return [...ROLE_DEFINITIONS]
    .filter((role) => role.minPlayers <= clamped)
    .sort((a, b) => a.order - b.order)
    .slice(0, clamped);
}
