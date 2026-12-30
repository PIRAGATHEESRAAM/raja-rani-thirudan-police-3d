import { getRoleById, type RoomState } from '@raja-rani/shared';
import { Award, RotateCcw, Trophy, X } from 'lucide-react';
import { audioManager } from '../../services/audioManager.ts';

interface NotebookScoreboardProps {
  room: RoomState;
  mode: 'peek' | 'gameover';
  isHost: boolean;
  onClose?: () => void;
  onPlayAgain: () => void;
}

export function NotebookScoreboard({
  room,
  mode,
  isHost,
  onClose,
  onPlayAgain,
}: NotebookScoreboardProps) {
  const isGameOver = mode === 'gameover' || room.phase === 'GAME_OVER';
  const { rounds, totals, rankings } = room.scoreboard;
  const players = room.players;
  const winner = rankings[0];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/68 p-3 backdrop-blur-sm sm:p-6">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border-4 border-[#6b3e26] bg-[#fffdf5] text-stone-900 shadow-2xl">
        {/* Notebook Spiral Header */}
        <div className="relative border-b-2 border-rose-400/70 bg-gradient-to-r from-[#fef3c7] via-[#fffbeb] to-[#fef3c7] px-5 py-4 text-center">
          {/* Spiral Binding Dots */}
          <div className="absolute inset-x-4 top-1.5 flex justify-between">
            {Array.from({ length: 12 }).map((_, i) => (
              <span
                key={i}
                className="h-2.5 w-2.5 rounded-full border border-stone-500/60 bg-stone-700/80"
              />
            ))}
          </div>

          {!isGameOver && onClose && (
            <button
              type="button"
              onClick={() => {
                audioManager.playTap();
                onClose();
              }}
              className="absolute right-3 top-6 z-10 rounded-full border border-stone-400/60 bg-white/95 p-1.5 text-stone-800 shadow hover:bg-stone-100"
              aria-label="Close Scoreboard"
            >
              <X className="h-4 w-4" />
            </button>
          )}

          <div className="mt-2 flex flex-col items-center gap-1 px-8">
            {isGameOver ? (
              <>
                <div className="inline-flex items-center gap-2 rounded-full bg-amber-500 px-4 py-1 text-xs font-black uppercase tracking-widest text-stone-950 shadow">
                  <Trophy className="h-4 w-4" />
                  Game Over — Final Tally
                </div>
                {winner && (
                  <h2 className="mt-1 text-2xl font-black text-amber-800 sm:text-3xl">
                    🏆 {winner.displayName} Wins! ({winner.totalScore} pts)
                  </h2>
                )}
              </>
            ) : (
              <>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-widest text-rose-700">
                  <Award className="h-3.5 w-3.5" />
                  Live Scoreboard • {rounds.length} Round{rounds.length === 1 ? '' : 's'} Played
                </div>
                <h2 className="text-xl font-black text-stone-900 sm:text-2xl">
                  Raja Rani Tally Notebook
                </h2>
              </>
            )}
          </div>
        </div>

        {/* Game Over Podium Strip */}
        {isGameOver && rankings.length > 0 && (
          <div className="grid grid-cols-3 gap-2 border-b border-blue-200 bg-amber-50/75 px-4 py-3 text-center">
            {rankings.slice(0, 3).map((r, i) => (
              <div
                key={r.playerId}
                className={`rounded-2xl border p-2.5 ${
                  i === 0
                    ? 'border-amber-400 bg-amber-100 shadow'
                    : i === 1
                      ? 'border-slate-300 bg-slate-100'
                      : 'border-orange-300 bg-orange-50'
                }`}
              >
                <div className="text-lg">
                  {i === 0 ? '🥇' : i === 1 ? '🥈' : '🥉'}
                </div>
                <div className="truncate text-xs font-black text-stone-900">
                  {r.displayName}
                </div>
                <div className="text-xs font-extrabold text-amber-800">
                  {r.totalScore} pts
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Ruled Paper Table */}
        <div
          className="relative flex-1 overflow-auto"
          style={{
            backgroundImage:
              'repeating-linear-gradient(to bottom, transparent 0px, transparent 39px, rgba(59,130,246,0.22) 40px)',
          }}
        >
          {/* Red Left Margin Line */}
          <div className="pointer-events-none sticky left-14 top-0 z-0 h-full w-px bg-rose-400/60" />

          <table className="w-full min-w-[420px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b-2 border-blue-400/60 bg-[#fffdf5]/95 text-xs font-black uppercase tracking-wider text-blue-900">
                <th className="sticky left-0 z-10 w-16 bg-[#fffdf5] px-3 py-2.5">Rnd</th>
                {players.map((p) => (
                  <th key={p.id} className="px-2.5 py-2.5 text-center">
                    <div className="truncate text-xs font-black text-stone-900">
                      {p.avatar.displayName}
                    </div>
                    <div
                      className="mx-auto mt-0.5 h-1.5 w-6 rounded-full"
                      style={{ backgroundColor: p.avatar.shirtColor }}
                    />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rounds.length === 0 ? (
                <tr>
                  <td
                    colSpan={players.length + 1}
                    className="px-4 py-8 text-center text-xs font-bold text-stone-500"
                  >
                    No completed rounds yet — finish a round to record scores!
                  </td>
                </tr>
              ) : (
                rounds.map((entry) => (
                  <tr
                    key={entry.roundNumber}
                    className={`h-10 ${
                      entry.roundNumber === room.currentRound ? 'bg-amber-200/35' : ''
                    }`}
                  >
                    <td className="sticky left-0 z-10 bg-inherit px-3 py-1.5 text-xs font-black text-rose-700">
                      R{entry.roundNumber}
                    </td>
                    {players.map((p) => {
                      const roleId = entry.rolesByPlayer[p.id];
                      const role = roleId ? getRoleById(roleId) : null;
                      const pts = entry.scoresByPlayer[p.id] ?? 0;
                      const isSteal =
                        !entry.policeCaughtThief && roleId === 'thirudan' && pts > 0;
                      return (
                        <td key={p.id} className="px-2 py-1 text-center">
                          <div className="font-mono text-sm font-black text-blue-950">
                            {pts}
                            {isSteal && (
                              <span className="ml-0.5 text-[10px] text-rose-600">★</span>
                            )}
                          </div>
                          {role && (
                            <div
                              className="text-[10px] font-bold"
                              style={{ color: role.color }}
                            >
                              {role.name}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-stone-800 bg-amber-100/90 font-black">
                <td className="sticky left-0 z-10 bg-amber-100 px-3 py-3 text-xs uppercase tracking-wider text-stone-900">
                  Total
                </td>
                {players.map((p) => (
                  <td
                    key={p.id}
                    className="px-2 py-3 text-center font-mono text-base font-black text-stone-900 underline decoration-amber-600 decoration-2 underline-offset-4"
                  >
                    {totals[p.id] ?? p.totalScore}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Footer Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-blue-200 bg-[#fef3c7] px-4 py-3">
          <div className="text-xs font-bold text-stone-700">
            {isGameOver
              ? 'All players ended the game — final tally!'
              : 'Tap Close to return to the live table.'}
          </div>

          {isGameOver ? (
            isHost && (
              <button
                type="button"
                onClick={() => {
                  audioManager.playTap();
                  onPlayAgain();
                }}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-2.5 text-sm font-black text-stone-950 shadow-lg transition hover:brightness-110 active:scale-[0.98]"
              >
                <RotateCcw className="h-4 w-4" />
                Back to Lobby
              </button>
            )
          ) : (
            onClose && (
              <button
                type="button"
                onClick={() => {
                  audioManager.playTap();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-stone-900 px-5 py-2 text-xs font-black text-amber-100 shadow hover:bg-stone-800"
              >
                Close
              </button>
            )
          )}
        </div>
      </div>
    </div>
  );
}
