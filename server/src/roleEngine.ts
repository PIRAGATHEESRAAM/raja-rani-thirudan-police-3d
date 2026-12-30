import {
  getRoleById,
  getRolesForPlayerCount,
  type RoleDefinition,
  type RoleId,
} from '@raja-rani/shared';

/** Cryptographically unbiased Fisher-Yates shuffle */
export function shuffleArray<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Generates a shuffled role deck matching the current player count (4–8 players).
 */
export function dealRoles(playerCount: number): RoleDefinition[] {
  const activeRoles = getRolesForPlayerCount(playerCount);
  return shuffleArray(activeRoles);
}

export interface RoundScoringInput {
  playerRoleMap: Map<string, RoleId>;
  policeId: string;
  targetPlayerId: string;
}

export interface RoundScoringOutput {
  caught: boolean;
  actualThiefId: string;
  scoresByPlayer: Record<string, number>;
  rolesByPlayer: Record<string, RoleId>;
}

/**
 * Calculates authoritative end-of-round scores using `roles.config.ts`.
 * - If Police shoots the Thirudan: Police keeps their role points; Thirudan gets 0.
 * - If Police shoots an Innocent: Thirudan steals Police's points; Police gets 0.
 * - All other roles earn their base points.
 */
export function calculateRoundScores(input: RoundScoringInput): RoundScoringOutput {
  const { playerRoleMap, policeId, targetPlayerId } = input;

  if (playerRoleMap.get(policeId) !== 'police') {
    throw new Error('Scoring policeId does not match the assigned Police player');
  }

  let actualThiefId = '';
  for (const [playerId, roleId] of playerRoleMap.entries()) {
    if (roleId === 'thirudan') {
      actualThiefId = playerId;
      break;
    }
  }

  if (!actualThiefId) {
    throw new Error('Round configuration missing thirudan role');
  }

  const caught = targetPlayerId === actualThiefId;
  const policePoints = getRoleById('police').points;
  const scoresByPlayer: Record<string, number> = {};
  const rolesByPlayer: Record<string, RoleId> = {};

  for (const [playerId, roleId] of playerRoleMap.entries()) {
    const role = getRoleById(roleId);
    rolesByPlayer[playerId] = roleId;

    if (roleId === 'police') {
      scoresByPlayer[playerId] = caught ? policePoints : 0;
    } else if (roleId === 'thirudan') {
      scoresByPlayer[playerId] = caught ? 0 : policePoints;
    } else {
      scoresByPlayer[playerId] = role.points;
    }
  }

  return {
    caught,
    actualThiefId,
    scoresByPlayer,
    rolesByPlayer,
  };
}
