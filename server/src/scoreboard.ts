import type { Player, RoundScoreEntry, ScoreboardSnapshot } from '@raja-rani/shared';

export function createEmptyScoreboard(): ScoreboardSnapshot {
  return {
    rounds: [],
    totals: {},
    rankings: [],
  };
}

export function rebuildScoreboard(
  players: readonly Player[],
  rounds: RoundScoreEntry[],
): ScoreboardSnapshot {
  const totals: Record<string, number> = {};

  for (const player of players) {
    totals[player.id] = 0;
  }

  for (const round of rounds) {
    for (const [playerId, pts] of Object.entries(round.scoresByPlayer)) {
      totals[playerId] = (totals[playerId] ?? 0) + pts;
    }
  }

  for (const player of players) {
    player.totalScore = totals[player.id] ?? 0;
  }

  const sorted = [...players].sort((a, b) => (totals[b.id] ?? 0) - (totals[a.id] ?? 0));
  let currentRank = 1;
  const rankings = sorted.map((player, idx) => {
    const score = totals[player.id] ?? 0;
    if (idx > 0 && score < (totals[sorted[idx - 1].id] ?? 0)) {
      currentRank = idx + 1;
    }
    return {
      playerId: player.id,
      displayName: player.avatar.displayName,
      totalScore: score,
      rank: currentRank,
    };
  });

  return {
    rounds,
    totals,
    rankings,
  };
}
