import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  Flame,
  HelpCircle,
  Keyboard,
  LayoutGrid,
  Music2,
  Send,
  Trophy,
  XCircle,
} from 'lucide-react';
import vinylCoverImg from '../assets/images/playlist_vinyl_cover_1795708262892.jpg';
import {
  buildPlayerStageSnapshot,
  formatLanguageLabel,
  getActivePuzzleEmojis,
  type PlayerStageSnapshot,
} from '../services/gemini.ts';
import type { AnswerMode, GameRoom, RoomPlayer, RoundSubmission } from '../types.ts';
import { calculateRoundPoints, isFuzzyMatch } from '../utils/fuzzyMatch.ts';
import { soundEngine } from '../utils/sound.ts';

export { buildPlayerStageSnapshot, type PlayerStageSnapshot };

interface EmojiStageProps {
  room: GameRoom;
  players: RoomPlayer[];
  submissions: RoundSubmission[];
  currentUserUid: string;
  isHost: boolean;
  onSubmitAnswer: (params: {
    roundIndex: number;
    guess: string;
    answerMode: AnswerMode;
    isCorrect: boolean;
    usedHint: boolean;
    timeTakenMs: number;
    pointsAwarded: number;
  }) => Promise<void>;
  onRevealNow: () => Promise<void>;
  onNextRound: () => Promise<void>;
  onFinishGame: () => Promise<void>;
}

function deterministicShuffle(items: string[], seedStr: string): string[] {
  const arr = [...items];
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) | 0;
  }
  for (let i = arr.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) | 0;
    const j = Math.abs(seed) % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildFirstLetterHint(title: string): string {
  return title
    .split(/\s+/)
    .map((word) => {
      if (word.length <= 1) return word;
      return `${word[0]}${'_'.repeat(Math.min(word.length - 1, 6))}`;
    })
    .join('  ');
}

export function EmojiStage({
  room,
  players,
  submissions,
  currentUserUid,
  isHost,
  onSubmitAnswer,
  onRevealNow,
  onNextRound,
  onFinishGame,
}: EmojiStageProps) {
  const roundIndex = room.currentRound;
  const puzzle = room.puzzles[roundIndex] || room.puzzles[0];
  const isFinalRound = roundIndex >= room.puzzles.length - 1;
  const durationMs = (room.roundDurationSec || 30) * 1000;

  const myPlayer = players.find((p) => p.uid === currentUserUid) || null;
  const roundSubmissions = useMemo(
    () => submissions.filter((s) => s.roundIndex === roundIndex),
    [submissions, roundIndex]
  );
  const mySubmission = roundSubmissions.find((s) => s.uid === currentUserUid) || null;

  const [answerMode, setAnswerMode] = useState<AnswerMode>('choice');
  const [textGuess, setTextGuess] = useState('');
  const [usedHint, setUsedHint] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [remainingMs, setRemainingMs] = useState(durationMs);

  const lastSecondTickRef = useRef<number>(-1);
  const autoRevealTriggeredRef = useRef<number>(-1);

  // Reset local inputs on each new round
  useEffect(() => {
    setTextGuess('');
    setUsedHint(false);
    setSubmitError(null);
    lastSecondTickRef.current = -1;
    autoRevealTriggeredRef.current = -1;
  }, [roundIndex, room.roundStartedAtMs]);

  // Play reveal chime when entering reveal phase
  useEffect(() => {
    if (room.status === 'reveal') {
      soundEngine.playReveal();
    }
  }, [room.status, roundIndex]);

  // Synchronized 30-second countdown timer
  useEffect(() => {
    if (room.status !== 'playing') {
      setRemainingMs(0);
      return;
    }

    const updateClock = () => {
      const elapsed = Math.max(0, Date.now() - (room.roundStartedAtMs || Date.now()));
      const left = Math.max(0, durationMs - elapsed);
      setRemainingMs(left);

      const secLeft = Math.ceil(left / 1000);
      if (secLeft <= 5 && secLeft > 0 && secLeft !== lastSecondTickRef.current) {
        lastSecondTickRef.current = secLeft;
        soundEngine.playTick(true);
      }

      // Host automatically triggers reveal when timer expires
      if (left <= 0 && isHost && autoRevealTriggeredRef.current !== roundIndex) {
        autoRevealTriggeredRef.current = roundIndex;
        onRevealNow().catch(() => {});
      }
    };

    updateClock();
    const timer = window.setInterval(updateClock, 100);
    return () => window.clearInterval(timer);
  }, [room.status, room.roundStartedAtMs, durationMs, isHost, roundIndex, onRevealNow]);

  // Host also auto-triggers reveal if all joined players have answered
  useEffect(() => {
    if (
      room.status === 'playing' &&
      isHost &&
      players.length > 0 &&
      roundSubmissions.length >= players.length &&
      autoRevealTriggeredRef.current !== roundIndex
    ) {
      autoRevealTriggeredRef.current = roundIndex;
      const delay = window.setTimeout(() => {
        onRevealNow().catch(() => {});
      }, 900);
      return () => window.clearTimeout(delay);
    }
  }, [room.status, isHost, players.length, roundSubmissions.length, roundIndex, onRevealNow]);

  const choiceOptions = useMemo(() => {
    if (!puzzle) return [];
    const decoys = (puzzle.distractors || []).filter(
      (d) => d.trim().toLowerCase() !== puzzle.songTitle.trim().toLowerCase()
    );
    const pool = [puzzle.songTitle, ...decoys.slice(0, 3)];
    return deterministicShuffle(pool, `${room.roomId}-${roundIndex}-${puzzle.id}`);
  }, [puzzle, room.roomId, roundIndex]);

  if (!puzzle) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center text-slate-300">
        Loading round puzzle...
      </div>
    );
  }

  const activeEmoji = getActivePuzzleEmojis(puzzle);
  const secondsLeft = Math.ceil(remainingMs / 1000);
  const progressPct = Math.max(0, Math.min(100, (remainingMs / durationMs) * 100));
  const isUrgent = secondsLeft <= 5 && room.status === 'playing';

  const handleLockAnswer = async (guessValue: string, modeUsed: AnswerMode) => {
    if (!myPlayer || mySubmission || submitting || room.status !== 'playing') return;
    const trimmed = guessValue.trim();
    if (!trimmed) return;

    setSubmitting(true);
    setSubmitError(null);
    const elapsedMs = Math.max(200, Math.min(durationMs, Date.now() - (room.roundStartedAtMs || Date.now())));

    const correct =
      modeUsed === 'choice'
        ? trimmed.toLowerCase() === puzzle.songTitle.trim().toLowerCase()
        : isFuzzyMatch(trimmed, puzzle.songTitle, puzzle.acceptedVariations || []);

    const points = calculateRoundPoints(correct, elapsedMs, room.roundDurationSec || 30, usedHint);

    try {
      await onSubmitAnswer({
        roundIndex,
        guess: trimmed,
        answerMode: modeUsed,
        isCorrect: correct,
        usedHint,
        timeTakenMs: elapsedMs,
        pointsAwarded: points,
      });
      if (correct) {
        soundEngine.playCorrect();
      } else {
        soundEngine.playWrong();
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to submit answer.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 pb-24 space-y-6">
      {/* Compact Unobtrusive Round HUD */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm text-slate-300 flex items-center gap-2 tabular-nums">
            <span className="font-semibold text-white">
              Song {roundIndex + 1} of {room.puzzles.length}
            </span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">{puzzle.activeDifficulty}</span>
            <span aria-hidden="true">·</span>
            <span>
              {roundSubmissions.length}/{Math.max(1, players.length)} answered
            </span>
          </div>

          <div className="flex items-center gap-4">
            {myPlayer && (
              <div className="text-xs sm:text-sm font-mono font-semibold text-amber-300 tabular-nums flex items-center gap-1.5">
                <Trophy className="w-4 h-4" />
                <span>{myPlayer.score.toLocaleString()} pts</span>
                {myPlayer.streak >= 2 && (
                  <span className="text-orange-400 flex items-center gap-0.5 ml-1">
                    <Flame className="w-3.5 h-3.5" />
                    {myPlayer.streak}
                  </span>
                )}
              </div>
            )}

            {room.status === 'playing' && (
              <div
                className={`font-mono text-lg font-bold tabular-nums flex items-center gap-1.5 ${
                  isUrgent ? 'text-red-400' : 'text-white'
                }`}
              >
                <Clock className="w-4 h-4" />
                <span>{secondsLeft}s</span>
              </div>
            )}
          </div>
        </div>

        {/* 30-Second Synchronized Countdown Bar */}
        {room.status === 'playing' && (
          <div className="w-full h-2.5 rounded-full bg-[#181D2B] overflow-hidden border border-white/[0.06]">
            <div
              className={`h-full transition-[width] duration-100 ease-linear ${
                isUrgent ? 'bg-red-500' : progressPct < 45 ? 'bg-amber-400' : 'bg-emerald-400'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}
      </div>

      {/* STEP 5: ACTIVE EMOJI GUESSING STAGE */}
      {room.status === 'playing' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Dominant Focal Anchor: Emoji Puzzle Stage */}
          <div className="lg:col-span-8 space-y-5">
            <section className="bg-[#181D2B] border border-white/[0.08] rounded-3xl p-6 sm:p-10 text-center space-y-5">
              <p className="text-xs font-medium text-amber-400">
                Decode the {formatLanguageLabel(puzzle.language)} Song
              </p>

              <div
                aria-label="Emoji puzzle clue"
                className="py-6 sm:py-8 px-4 rounded-2xl bg-[#10131C] border border-white/[0.06] text-5xl sm:text-6xl md:text-7xl tracking-[0.14em] leading-relaxed select-none break-words"
              >
                {activeEmoji}
              </div>

              {/* Hint Display or Trigger */}
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                {usedHint ? (
                  <div className="w-full p-3.5 rounded-xl bg-amber-400/10 border border-amber-400/25 text-left sm:text-center space-y-1">
                    <p className="text-xs font-semibold text-amber-300">
                      Hint Used (-200 pts) · {puzzle.hintArtistOrMovie}
                    </p>
                    <p className="font-mono text-sm text-white tracking-wider">
                      {buildFirstLetterHint(puzzle.songTitle)}
                    </p>
                  </div>
                ) : (
                  myPlayer &&
                  !mySubmission && (
                    <button
                      type="button"
                      onClick={() => setUsedHint(true)}
                      className="material-ripple min-h-[44px] px-4 py-2 rounded-xl bg-[#21283B] text-slate-200 hover:text-amber-300 text-xs font-semibold flex items-center gap-2 cursor-pointer"
                    >
                      <HelpCircle className="w-4 h-4" />
                      <span>Reveal Hint (1st Letters + Artist · -200 pts)</span>
                    </button>
                  )
                )}
              </div>
            </section>

            {/* Answering Controls */}
            {!myPlayer ? (
              <div className="bg-[#181D2B] border border-white/[0.08] rounded-2xl p-6 text-center space-y-2">
                <p className="font-display text-lg font-bold text-white">Host Spectator Mode</p>
                <p className="text-sm text-slate-400">
                  Players are guessing on their phones right now. Reveal the song whenever you are ready.
                </p>
              </div>
            ) : mySubmission ? (
              <div
                className={`rounded-2xl p-6 border ${
                  mySubmission.isCorrect
                    ? 'bg-emerald-500/10 border-emerald-400/35'
                    : 'bg-red-500/10 border-red-400/35'
                } space-y-2`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    {mySubmission.isCorrect ? (
                      <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
                    ) : (
                      <XCircle className="w-6 h-6 text-red-400 shrink-0" />
                    )}
                    <div>
                      <p className="font-display text-lg font-bold text-white">
                        {mySubmission.isCorrect ? 'Spot On!' : 'Not Quite This Time'}
                      </p>
                      <p className="text-xs text-slate-300">
                        Your guess: “{mySubmission.guess}” · {(mySubmission.timeTakenMs / 1000).toFixed(1)}s
                      </p>
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <p className={`text-xl font-bold ${mySubmission.isCorrect ? 'text-emerald-300' : 'text-slate-400'}`}>
                      +{mySubmission.pointsAwarded}
                    </p>
                    <p className="text-[11px] text-slate-400">points</p>
                  </div>
                </div>
                <p className="text-xs text-slate-300 pt-1">
                  Answer locked! Waiting for remaining players or timer to reveal the song answer...
                </p>
              </div>
            ) : (
              <section className="bg-[#181D2B] border border-white/[0.08] rounded-2xl p-5 space-y-4">
                {/* Dual Mode Segmented Switch */}
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-slate-400">Choose Answer Mode</span>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#10131C] border border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => setAnswerMode('choice')}
                      className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                        answerMode === 'choice' ? 'bg-amber-400 text-[#10131C]' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      <span>4 Choices</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAnswerMode('text')}
                      className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                        answerMode === 'text' ? 'bg-amber-400 text-[#10131C]' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <Keyboard className="w-3.5 h-3.5" />
                      <span>Type Song</span>
                    </button>
                  </div>
                </div>

                {submitError && (
                  <p role="alert" className="text-xs text-red-300">
                    {submitError}
                  </p>
                )}

                {answerMode === 'choice' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {choiceOptions.map((option, idx) => (
                      <button
                        key={option}
                        type="button"
                        disabled={submitting}
                        onClick={() => handleLockAnswer(option, 'choice')}
                        className="material-ripple min-h-[58px] px-4 py-3 rounded-xl bg-[#10131C] border border-white/10 hover:border-amber-400/70 hover:bg-[#161B29] text-left flex items-center gap-3 cursor-pointer disabled:opacity-50"
                      >
                        <span className="w-7 h-7 rounded-lg bg-[#21283B] font-mono text-xs font-bold text-amber-300 flex items-center justify-center shrink-0">
                          {String.fromCharCode(65 + idx)}
                        </span>
                        <span className="text-sm sm:text-base font-semibold text-white leading-snug">
                          {option}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleLockAnswer(textGuess, 'text');
                    }}
                    className="space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        type="text"
                        value={textGuess}
                        onChange={(e) => setTextGuess(e.target.value)}
                        placeholder="Type song name (English, हिंदी, or ગુજરાતી)..."
                        autoFocus
                        className="flex-1 min-h-[52px] px-4 rounded-xl bg-[#10131C] border border-white/15 text-base text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                      />
                      <button
                        type="submit"
                        disabled={submitting || !textGuess.trim()}
                        className="material-ripple min-h-[52px] px-6 rounded-xl bg-amber-400 text-[#10131C] font-semibold text-sm hover:bg-amber-300 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                      >
                        <Send className="w-4 h-4" />
                        <span>Submit Guess</span>
                      </button>
                    </div>
                    <p className="text-xs text-slate-400">
                      Fuzzy phonetic matching is enabled — minor spelling variations are accepted automatically.
                    </p>
                  </form>
                )}
              </section>
            )}
          </div>

          {/* Right Column: Live Submission Feed & Host Controls */}
          <aside className="lg:col-span-4 space-y-4">
            {isHost && (
              <div className="bg-[#181D2B] border border-white/[0.08] rounded-2xl p-5 space-y-3">
                <p className="text-xs font-medium text-amber-400">Host Control</p>
                <p className="text-xs text-slate-400">
                  Auto-reveals when the 30s timer ends or everyone locks in. You can also reveal early.
                </p>
                <button
                  type="button"
                  onClick={onRevealNow}
                  className="material-ripple w-full min-h-[48px] px-4 py-3 rounded-xl bg-amber-400 text-[#10131C] font-semibold text-sm hover:bg-amber-300 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Eye className="w-4 h-4" />
                  <span>Reveal Answer Now</span>
                </button>
              </div>
            )}

            <div className="bg-[#181D2B] border border-white/[0.08] rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-white">Live Room Status</h3>
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  {roundSubmissions.length}/{players.length}
                </span>
              </div>
              <div className="divide-y divide-white/[0.06]">
                {players.map((p) => {
                  const sub = roundSubmissions.find((s) => s.uid === p.uid);
                  return (
                    <div key={p.uid} className="px-5 py-3 flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-base">{p.avatarEmoji}</span>
                        <span className="font-medium text-slate-200 truncate">{p.displayName}</span>
                      </div>
                      <span className={sub ? 'text-emerald-300 font-semibold' : 'text-slate-500'}>
                        {sub ? `Locked (${(sub.timeTakenMs / 1000).toFixed(1)}s)` : 'Thinking...'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* STEP 6: ANSWER REVEAL & EMOJI DECODE */}
      {room.status === 'reveal' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-5">
            <section className="bg-[#181D2B] border border-white/[0.08] rounded-3xl overflow-hidden">
              <div className="relative h-44 sm:h-52 bg-[#0D1018]">
                <img
                  src={vinylCoverImg}
                  alt={`${puzzle.songTitle} reveal cover`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover opacity-55"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#181D2B] via-[#181D2B]/60 to-transparent" />
                <div className="absolute inset-x-6 bottom-5 flex items-end justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-amber-400">
                      Answer Revealed · {formatLanguageLabel(puzzle.language)} · Song {roundIndex + 1} of{' '}
                      {room.puzzles.length}
                    </p>
                    <h2 className="font-display text-2xl sm:text-4xl font-bold text-white mt-1 leading-tight">
                      {puzzle.songTitle}
                    </h2>
                    <p className="text-sm text-slate-200 mt-1">
                      {puzzle.artist}
                      {puzzle.movie ? ` · ${puzzle.movie}` : ''}
                    </p>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-amber-400/15 border border-amber-400/30 flex items-center justify-center text-amber-300 shrink-0">
                    <Music2 className="w-6 h-6" />
                  </div>
                </div>
              </div>

              <div className="p-6 space-y-5">
                <div className="py-5 px-4 rounded-2xl bg-[#10131C] border border-white/[0.06] text-center space-y-3">
                  <p className="text-4xl sm:text-5xl tracking-[0.16em] select-none">{activeEmoji}</p>
                  {puzzle.wordMappings && puzzle.wordMappings.length > 0 && (
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                      {puzzle.wordMappings.map((m, idx) => (
                        <span
                          key={`${puzzle.id}-reveal-m-${idx}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#181D2B] border border-white/10 text-xs sm:text-sm text-white"
                        >
                          <span className="text-base">{m.emoji}</span>
                          <span className="text-slate-500">=</span>
                          <span className="font-medium text-amber-200">{m.word}</span>
                        </span>
                      ))}
                    </div>
                  )}
                  {puzzle.emojiExplanation && (
                    <p className="text-sm text-slate-300 pt-1 leading-relaxed">
                      {puzzle.emojiExplanation}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-[#141825] border border-white/[0.06]">
                    <span className="text-slate-400 block">Direct Meaning Emojis</span>
                    <span className="text-2xl mt-1 block tracking-wider">{puzzle.directEmojis}</span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#141825] border border-white/[0.06]">
                    <span className="text-slate-400 block">Creative / Vibe Emojis</span>
                    <span className="text-2xl mt-1 block tracking-wider">{puzzle.creativeEmojis}</span>
                  </div>
                </div>

                {puzzle.acceptedVariations && puzzle.acceptedVariations.length > 0 && (
                  <p className="text-xs text-slate-400 leading-relaxed">
                    <span className="text-slate-300 font-medium">Also accepted:</span>{' '}
                    {puzzle.acceptedVariations.slice(0, 6).join(' · ')}
                  </p>
                )}
              </div>
            </section>
          </div>

          <div className="lg:col-span-5 space-y-4">
            {/* Round Results Breakdown */}
            <section className="bg-[#181D2B] border border-white/[0.08] rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-white">Round Results</h3>
                <span className="text-xs text-slate-400 tabular-nums">
                  {roundSubmissions.filter((s) => s.isCorrect).length} correct
                </span>
              </div>

              {roundSubmissions.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-400">
                  No answers were submitted before time ran out.
                </div>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {roundSubmissions.map((sub) => (
                    <div key={sub.uid} className="px-5 py-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {sub.isCorrect ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                        ) : (
                          <XCircle className="w-5 h-5 text-red-400 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white truncate">
                            {sub.playerName}
                            {sub.team ? ` · ${sub.team}` : ''}
                          </p>
                          <p className="text-xs text-slate-400 truncate tabular-nums">
                            {sub.isCorrect ? 'Correct' : 'Missed'} · {(sub.timeTakenMs / 1000).toFixed(1)}s
                            {sub.usedHint ? ' · Hint' : ''}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`font-mono text-sm font-bold tabular-nums shrink-0 ${
                          sub.isCorrect ? 'text-emerald-300' : 'text-slate-500'
                        }`}
                      >
                        +{sub.pointsAwarded}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Standings Snapshot */}
            <section className="bg-[#181D2B] border border-white/[0.08] rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-white/[0.08]">
                <h3 className="font-display text-sm font-bold text-white">Current Standings</h3>
              </div>
              <div className="divide-y divide-white/[0.06]">
                {players.slice(0, 6).map((p, idx) => (
                  <div key={p.uid} className="px-5 py-3 flex items-center justify-between gap-3 text-sm">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono text-xs text-slate-400 w-5 tabular-nums">#{idx + 1}</span>
                      <span className="text-base">{p.avatarEmoji}</span>
                      <span className="font-medium text-white truncate">{p.displayName}</span>
                    </div>
                    <span className="font-mono font-bold text-amber-300 tabular-nums">
                      {p.score.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* Host Advance Button */}
            {isHost ? (
              <button
                type="button"
                onClick={isFinalRound ? onFinishGame : onNextRound}
                className="material-ripple w-full min-h-[52px] px-6 py-3 rounded-xl bg-amber-400 text-[#10131C] font-semibold text-sm hover:bg-amber-300 flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{isFinalRound ? 'Show Winner Podium' : `Start Song ${roundIndex + 2} of ${room.puzzles.length}`}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <div className="p-4 rounded-xl bg-[#181D2B] border border-white/[0.08] text-xs text-slate-300 text-center">
                Enjoy the song! Waiting for {room.hostName} to launch the next round...
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
