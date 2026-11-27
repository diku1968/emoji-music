import { useEffect, useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import { Award, CheckCircle2, ChevronDown, ChevronUp, Home, RotateCcw, Trophy, Users } from 'lucide-react';
import trophyEmblemImg from '../assets/images/podium_trophy_emblem_1795708263212.jpg';
import { getActivePuzzleEmojis } from '../services/gemini.ts';
import type { GameRoom, RoomPlayer, RoundSubmission } from '../types.ts';
import { soundEngine } from '../utils/sound.ts';

interface LeaderboardProps {
  room: GameRoom;
  players: RoomPlayer[];
  submissions: RoundSubmission[];
  isHost: boolean;
  onRestartGame: () => Promise<void>;
  onGoHome: () => void;
}

export function Leaderboard({
  room,
  players,
  submissions,
  isHost,
  onRestartGame,
  onGoHome,
}: LeaderboardProps) {
  const [viewMode, setViewMode] = useState<'players' | 'teams'>(room.mode === 'team' ? 'teams' : 'players');
  const [expandedRound, setExpandedRound] = useState<number | null>(0);
  const [restarting, setRestarting] = useState(false);
  const [emblemFailed, setEmblemFailed] = useState(false);

  const sortedPlayers = useMemo(
    () => [...players].sort((a, b) => b.score - a.score || b.correctCount - a.correctCount),
    [players]
  );

  const teamStandings = useMemo(() => {
    const map = new Map<string, { team: string; score: number; correctCount: number; members: RoomPlayer[] }>();
    for (const p of players) {
      const name = p.team || 'Solo Players';
      const entry = map.get(name) || { team: name, score: 0, correctCount: 0, members: [] };
      entry.score += p.score;
      entry.correctCount += p.correctCount;
      entry.members.push(p);
      map.set(name, entry);
    }
    return [...map.values()].sort((a, b) => b.score - a.score);
  }, [players]);

  // Confetti celebration + victory fanfare on mount
  useEffect(() => {
    soundEngine.playVictory();
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    const fireBurst = (originX: number) => {
      confetti({
        particleCount: 55,
        spread: 68,
        origin: { x: originX, y: 0.62 },
        colors: ['#F59E0B', '#FBBF24', '#10B981', '#F4F5F7', '#38BDF8'],
      });
    };

    fireBurst(0.25);
    const t1 = window.setTimeout(() => fireBurst(0.75), 260);
    const t2 = window.setTimeout(() => fireBurst(0.5), 550);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  const topThree = sortedPlayers.slice(0, 3);
  const podiumOrder = [
    topThree[1] ? { rank: 2, player: topThree[1], heightClass: 'h-28 sm:h-32', accent: 'text-slate-200 border-slate-400/40' } : null,
    topThree[0] ? { rank: 1, player: topThree[0], heightClass: 'h-36 sm:h-44', accent: 'text-amber-300 border-amber-400/60' } : null,
    topThree[2] ? { rank: 3, player: topThree[2], heightClass: 'h-24 sm:h-28', accent: 'text-orange-300 border-orange-400/40' } : null,
  ].filter(Boolean) as Array<{ rank: number; player: RoomPlayer; heightClass: string; accent: string }>;

  const handleRestart = async () => {
    setRestarting(true);
    try {
      await onRestartGame();
    } finally {
      setRestarting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 pb-24 space-y-8">
      {/* Winner Hero Header */}
      <section className="bg-[#181D2B] border border-white/[0.08] rounded-3xl p-6 sm:p-8 text-center space-y-6">
        <div className="flex flex-col items-center gap-3">
          <div className="w-20 h-20 rounded-2xl overflow-hidden border border-amber-400/30 bg-[#10131C] flex items-center justify-center">
            {!emblemFailed ? (
              <img
                src={trophyEmblemImg}
                alt="Golden musical trophy medallion"
                referrerPolicy="no-referrer"
                onError={() => setEmblemFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <Trophy className="w-9 h-9 text-amber-400" />
            )}
          </div>
          <div>
            <p className="text-xs font-medium text-amber-400">
              Final Results · {room.gameName} · {room.puzzles.length} Songs Played
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mt-1">
              {room.mode === 'team' && teamStandings[0]
                ? `${teamStandings[0].team} Wins the Night`
                : topThree[0]
                  ? `${topThree[0].displayName} Takes the Crown`
                  : 'Music Night Complete'}
            </h1>
          </div>
        </div>

        {/* 1st, 2nd, 3rd Place Podium */}
        {podiumOrder.length > 0 && (
          <div className="grid grid-cols-3 gap-3 sm:gap-5 max-w-2xl mx-auto items-end pt-4">
            {podiumOrder.map((slot) => (
              <div key={slot.player.uid} className="flex flex-col items-center gap-2.5">
                <div className="text-3xl sm:text-4xl">{slot.player.avatarEmoji}</div>
                <div className="text-center min-w-0 w-full">
                  <p className="text-xs sm:text-sm font-bold text-white truncate">{slot.player.displayName}</p>
                  <p className="font-mono text-xs sm:text-sm font-bold text-amber-300 tabular-nums">
                    {slot.player.score.toLocaleString()} pts
                  </p>
                </div>
                <div
                  className={`w-full ${slot.heightClass} rounded-t-2xl bg-[#10131C] border-t-2 border-x ${slot.accent} flex flex-col items-center justify-center gap-1`}
                >
                  <span className="font-display text-2xl sm:text-3xl font-bold tabular-nums">
                    {slot.rank === 1 ? '1st' : slot.rank === 2 ? '2nd' : '3rd'}
                  </span>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {slot.player.correctCount}/{room.puzzles.length} right
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          {isHost && (
            <button
              type="button"
              disabled={restarting}
              onClick={handleRestart}
              className="material-ripple w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-xl bg-amber-400 text-[#10131C] font-semibold text-sm hover:bg-amber-300 disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className={`w-4 h-4 ${restarting ? 'animate-spin' : ''}`} />
              <span>{restarting ? 'Creating Fresh Room...' : 'Restart Game (New Room)'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onGoHome}
            className="material-ripple w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-xl bg-[#21283B] text-white font-semibold text-sm hover:bg-[#2A334B] flex items-center justify-center gap-2 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Back to Home</span>
          </button>
        </div>
      </section>

      {/* Full Leaderboard & Team Standings */}
      <section className="bg-[#181D2B] border border-white/[0.08] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-400" />
            <h2 className="font-display text-lg font-bold text-white">Full Score Sheet</h2>
          </div>

          {room.mode === 'team' && (
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#10131C] border border-white/[0.08]">
              <button
                type="button"
                onClick={() => setViewMode('teams')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'teams' ? 'bg-amber-400 text-[#10131C]' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Teams</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('players')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  viewMode === 'players' ? 'bg-amber-400 text-[#10131C]' : 'text-slate-300 hover:text-white'
                }`}
              >
                Players
              </button>
            </div>
          )}
        </div>

        {viewMode === 'teams' && room.mode === 'team' ? (
          <div className="divide-y divide-white/[0.06]">
            {teamStandings.map((t, idx) => (
              <div key={t.team} className="px-5 py-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-white">
                    #{idx + 1} · {t.team}
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {t.members.map((m) => m.displayName).join(', ')} · {t.correctCount} total correct guesses
                  </p>
                </div>
                <span className="font-mono text-lg font-bold text-amber-300 tabular-nums">
                  {t.score.toLocaleString()} pts
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {sortedPlayers.map((p, idx) => (
              <div key={p.uid} className="px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-sm font-bold text-slate-400 w-7 tabular-nums">#{idx + 1}</span>
                  <span className="text-2xl">{p.avatarEmoji}</span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{p.displayName}</p>
                    <p className="text-xs text-slate-400 tabular-nums">
                      {p.correctCount} / {room.puzzles.length} songs correct
                      {p.team ? ` · ${p.team}` : ''}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-base font-bold text-amber-300 tabular-nums">
                  {p.score.toLocaleString()} pts
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Round-by-Round Breakdown */}
      <section className="bg-[#181D2B] border border-white/[0.08] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.08]">
          <h2 className="font-display text-lg font-bold text-white">Round-by-Round Breakdown</h2>
          <p className="text-xs text-slate-400 mt-0.5">Tap any song to inspect who guessed fastest and points earned</p>
        </div>

        <div className="divide-y divide-white/[0.06]">
          {room.puzzles.map((puzzle, roundIdx) => {
            const roundSubs = submissions
              .filter((s) => s.roundIndex === roundIdx)
              .sort((a, b) => b.pointsAwarded - a.pointsAwarded || a.timeTakenMs - b.timeTakenMs);
            const isOpen = expandedRound === roundIdx;
            const correctCount = roundSubs.filter((s) => s.isCorrect).length;

            return (
              <div key={puzzle.id}>
                <button
                  type="button"
                  onClick={() => setExpandedRound(isOpen ? null : roundIdx)}
                  className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-white/[0.03] cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-xs text-slate-400 w-7 tabular-nums">R{roundIdx + 1}</span>
                    <span className="text-xl shrink-0">{getActivePuzzleEmojis(puzzle)}</span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{puzzle.songTitle}</p>
                      <p className="text-xs text-slate-400 truncate tabular-nums">
                        {puzzle.artist} · {correctCount} solved
                      </p>
                    </div>
                  </div>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </button>

                {isOpen && (
                  <div className="px-5 pb-4 pt-1 bg-[#141825] space-y-2">
                    {roundSubs.length === 0 ? (
                      <p className="text-xs text-slate-500 py-2">No submissions recorded for this song.</p>
                    ) : (
                      roundSubs.map((sub) => (
                        <div
                          key={`${roundIdx}-${sub.uid}`}
                          className="flex items-center justify-between gap-3 text-xs py-1.5 border-b border-white/[0.04] last:border-0"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {sub.isCorrect ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                            ) : (
                              <span className="w-4 text-center text-red-400 font-bold shrink-0">×</span>
                            )}
                            <span className="font-medium text-slate-200 truncate">{sub.playerName}</span>
                            <span className="text-slate-500 truncate">“{sub.guess}”</span>
                          </div>
                          <div className="flex items-center gap-3 font-mono tabular-nums shrink-0">
                            <span className="text-slate-400">{(sub.timeTakenMs / 1000).toFixed(1)}s</span>
                            <span className={sub.isCorrect ? 'text-emerald-300 font-bold' : 'text-slate-500'}>
                              +{sub.pointsAwarded}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
