import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Edit3,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  Rocket,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import vinylCoverImg from '../assets/images/playlist_vinyl_cover_1795708262892.jpg';
import { getSampleSongLines, parseHostSongText } from '../data/fallbackPlaylists.ts';
import { extractEmojis, validateEmojiSequence, validateWordMappings } from '../services/emojiPuzzleValidator.ts';
import {
  formatLanguageLabel,
  generateEmojiPuzzles,
  getActivePuzzleEmojis,
  rerollSinglePuzzle,
} from '../services/gemini.ts';
import type {
  DifficultyLevel,
  EmojiPuzzle,
  EmojiStyle,
  EmojiWordMapping,
  GameConfig,
  GameMode,
  LanguageOption,
} from '../types.ts';

interface HostSetupProps {
  initialConfig?: GameConfig;
  isSignedIn: boolean;
  onRequireSignIn: () => Promise<boolean>;
  onCreateRoom: (config: GameConfig, puzzles: EmojiPuzzle[], hostPlays: boolean) => Promise<void>;
}

type SetupStep = 1 | 2;

const DEFAULT_TEAMS = ['Team Melody', 'Team Rhythm', 'Team Garba', 'Team Sur'];

export function HostSetup({
  initialConfig,
  isSignedIn,
  onRequireSignIn,
  onCreateRoom,
}: HostSetupProps) {
  const [step, setStep] = useState<SetupStep>(1);

  const [gameName, setGameName] = useState(initialConfig?.gameName || 'Family Music Night');
  const [rawSongText, setRawSongText] = useState(
    'फूल तुम्हें भेजा है ख़त में - Lata Mangeshkar & Mukesh\nचंदा है तू, मेरा सूरज है तू - Lata Mangeshkar\nलग जा गले - Lata Mangeshkar\nપંખીડા ઓ પંખીડા - Praful Dave\nચાંદ ને કહો - Jigardan Gadhavi\nYellow Submarine - The Beatles'
  );
  const [quickSongInput, setQuickSongInput] = useState('');
  const [maxPlayers, setMaxPlayers] = useState(initialConfig?.maxPlayers || 12);
  const [mode, setMode] = useState<GameMode>(initialConfig?.mode || 'individual');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(initialConfig?.difficulty || 'mixed');
  const [language, setLanguage] = useState<LanguageOption>(initialConfig?.language || 'mixed');
  const [teams, setTeams] = useState<string[]>(
    initialConfig?.teams?.length ? initialConfig.teams : DEFAULT_TEAMS.slice(0, 2)
  );
  const [hostPlays, setHostPlays] = useState(true);

  // Step 2: Generated puzzles + preview/edit modal state
  const [puzzles, setPuzzles] = useState<EmojiPuzzle[]>([]);
  const [generatingPuzzles, setGeneratingPuzzles] = useState(false);
  const [rerollingId, setRerollingId] = useState<string | null>(null);
  const [editingPuzzleId, setEditingPuzzleId] = useState<string | null>(null);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [coverImgFailed, setCoverImgFailed] = useState(false);

  const parsedEntries = useMemo(
    () => parseHostSongText(rawSongText, language),
    [rawSongText, language]
  );

  const editingPuzzle = puzzles.find((p) => p.id === editingPuzzleId) || null;

  const handleAddSingleSong = () => {
    const clean = quickSongInput.trim();
    if (!clean) return;
    setRawSongText((prev) => (prev.trim() ? `${prev.trim()}\n${clean}` : clean));
    setQuickSongInput('');
  };

  const handleLoadSamplePack = (packLang: LanguageOption) => {
    setLanguage(packLang);
    setRawSongText(getSampleSongLines(packLang, 10));
    setErrorMsg(null);
  };

  const handleGeneratePuzzles = async () => {
    if (parsedEntries.length === 0) {
      setErrorMsg('Write at least 1 song name or lyric line before generating emojis.');
      return;
    }
    setErrorMsg(null);
    setGeneratingPuzzles(true);
    try {
      const generated = await generateEmojiPuzzles({
        entries: parsedEntries,
        difficulty,
        language,
      });
      setPuzzles(generated);
      setStep(2);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not generate AI emoji puzzles.');
    } finally {
      setGeneratingPuzzles(false);
    }
  };

  const handleRerollPuzzle = async (puzzle: EmojiPuzzle) => {
    setErrorMsg(null);
    setRerollingId(puzzle.id);
    try {
      const fresh = await rerollSinglePuzzle(puzzle, difficulty, language);
      setPuzzles((prev) => prev.map((p) => (p.id === puzzle.id ? fresh : p)));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to reroll puzzle.');
    } finally {
      setRerollingId(null);
    }
  };

  const updatePuzzleField = (id: string, patch: Partial<EmojiPuzzle>) => {
    setPuzzles((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        const next = { ...p, ...patch };
        const editedEmojis =
          patch.directEmojis !== undefined ||
          patch.creativeEmojis !== undefined ||
          patch.variants !== undefined ||
          patch.wordMappings !== undefined;
        if (editedEmojis && (next.qualityWarning || next.qualityStatus === 'needs_review')) {
          const activeCheck = validateEmojiSequence(getActivePuzzleEmojis(next), {
            songTitle: next.songTitle,
            sourceText: next.sourceText,
            wordMappings: next.wordMappings,
          });
          const seq =
            next.emojiSequence && next.emojiSequence.length > 0
              ? next.emojiSequence
              : extractEmojis(next.directEmojis);
          const mappingCheck = validateWordMappings(seq, next.wordMappings, next.language);
          if (activeCheck.isValid && mappingCheck.isValid) {
            next.qualityWarning = undefined;
            next.qualityStatus = 'approved';
          }
        }
        return next;
      })
    );
  };

  const updateWordMappings = (puzzle: EmojiPuzzle, nextMappings: EmojiWordMapping[]) => {
    const cleanSeq = nextMappings
      .map((m) => extractEmojis(m.emoji)[0] || '')
      .filter(Boolean)
      .slice(0, 6);
    const joined = cleanSeq.join('');
    updatePuzzleField(puzzle.id, {
      wordMappings: nextMappings,
      emojiSequence: cleanSeq,
      ...(joined ? { directEmojis: joined } : {}),
      ...(joined && puzzle.activeStyle === 'direct'
        ? {
            variants: {
              ...puzzle.variants,
              [puzzle.activeDifficulty]: joined,
            },
          }
        : {}),
    });
  };

  const handleRemovePuzzle = (id: string) => {
    setPuzzles((prev) => prev.filter((p) => p.id !== id));
  };

  const handleLaunchRoom = async () => {
    setErrorMsg(null);
    if (puzzles.length === 0) {
      setErrorMsg('Keep at least 1 emoji puzzle to open a live room.');
      return;
    }
    if (!isSignedIn) {
      const ok = await onRequireSignIn();
      if (!ok) return;
    }
    setCreatingRoom(true);
    try {
      const config: GameConfig = {
        gameName: gameName.trim() || 'Family Music Night',
        songCount: puzzles.length,
        maxPlayers,
        mode,
        difficulty,
        language,
        teams: mode === 'team' ? teams.filter((t) => t.trim().length > 0) : [],
      };
      await onCreateRoom(config, puzzles, hostPlays);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not create game room.');
    } finally {
      setCreatingRoom(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 pb-32 space-y-6">
      {/* Compact 2-Step Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <p className="text-xs font-medium text-amber-400">
            Step {step} of 2 · {step === 1 ? 'Write Songs & Configure' : 'AI Emoji Studio'}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
            {step === 1 ? 'Write Your Song List' : 'Inspect & Launch Emoji Quiz'}
          </h1>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#181D2B] border border-white/[0.08] self-start sm:self-auto">
          {([1, 2] as SetupStep[]).map((s) => {
            const unlocked = s === 1 || puzzles.length > 0;
            const active = step === s;
            return (
              <button
                key={s}
                type="button"
                disabled={!unlocked}
                onClick={() => unlocked && setStep(s)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-amber-400 text-[#10131C]'
                    : unlocked
                      ? 'text-slate-300 hover:text-white cursor-pointer'
                      : 'text-slate-500 cursor-not-allowed'
                }`}
              >
                {s}. {s === 1 ? 'Song Text' : 'Emoji Puzzles'}
              </button>
            );
          })}
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-500/10 border border-red-400/30 text-sm text-red-200 flex flex-wrap items-center justify-between gap-3"
        >
          <span className="flex-1 min-w-[200px]">{errorMsg}</span>
          <div className="flex items-center gap-2 shrink-0">
            {step === 1 && parsedEntries.length > 0 && (
              <button
                type="button"
                disabled={generatingPuzzles}
                onClick={handleGeneratePuzzles}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-amber-400 text-[#10131C] text-xs font-semibold hover:bg-amber-300 cursor-pointer disabled:opacity-50"
              >
                Retry AI Generation
              </button>
            )}
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              aria-label="Dismiss error"
              className="text-red-300 hover:text-white p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 1: Host Writes Song Titles / Lyric Lines & Game Config */}
      {step === 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 bg-[#181D2B] border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-6">
            {/* Song Text Composer */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="song-lines" className="text-sm font-semibold text-white">
                  Enter Song Names or Lyric Lines (1 per line)
                </label>
                <span className="font-mono text-xs text-amber-400 tabular-nums">
                  {parsedEntries.length} / 30 songs
                </span>
              </div>

              {/* Sample Quick-Fill Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleLoadSamplePack('hindi')}
                  className="min-h-[34px] px-3 rounded-lg bg-[#21283B] text-slate-200 hover:text-amber-300 text-xs font-medium cursor-pointer"
                >
                  Hindi (10)
                </button>
                <button
                  type="button"
                  onClick={() => handleLoadSamplePack('gujarati')}
                  className="min-h-[34px] px-3 rounded-lg bg-[#21283B] text-slate-200 hover:text-amber-300 text-xs font-medium cursor-pointer"
                >
                  Gujarati (10)
                </button>
                <button
                  type="button"
                  onClick={() => handleLoadSamplePack('english')}
                  className="min-h-[34px] px-3 rounded-lg bg-[#21283B] text-slate-200 hover:text-amber-300 text-xs font-medium cursor-pointer"
                >
                  English (10)
                </button>
                <button
                  type="button"
                  onClick={() => handleLoadSamplePack('mixed')}
                  className="min-h-[34px] px-3 rounded-lg bg-[#21283B] text-slate-200 hover:text-amber-300 text-xs font-medium cursor-pointer"
                >
                  Mixed (10)
                </button>
                {rawSongText.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={() => setRawSongText('')}
                    className="min-h-[34px] px-3 rounded-lg text-slate-400 hover:text-red-300 text-xs font-medium cursor-pointer"
                  >
                    Clear All
                  </button>
                )}
              </div>

              <textarea
                id="song-lines"
                rows={8}
                value={rawSongText}
                onChange={(e) => setRawSongText(e.target.value)}
                placeholder={
                  'Write one song per line in English, हिंदी, or ગુજરાતી...\nExample:\nKesariya - Arijit Singh\nકાળા ચશ્મા\nVhalam Aavo Ne - Love Ni Bhavai\nChaiyya Chaiyya'
                }
                className="w-full p-4 rounded-xl bg-[#10131C] border border-white/10 text-sm text-white placeholder:text-slate-500 leading-relaxed focus:outline-none focus:border-amber-400 resize-y"
              />

              {/* Quick single-line add input */}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={quickSongInput}
                  onChange={(e) => setQuickSongInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddSingleSong();
                    }
                  }}
                  placeholder="Quick add a song or lyric line and press Enter..."
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#10131C] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  onClick={handleAddSingleSong}
                  disabled={!quickSongInput.trim()}
                  className="material-ripple min-h-[44px] px-4 rounded-xl bg-[#21283B] text-white text-xs font-semibold hover:bg-[#2A334B] disabled:opacity-40 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Song</span>
                </button>
              </div>
              <p className="text-xs text-slate-400">
                Tip: You can type song names or famous lyric lines in English, Gujarati (ગુજરાતી), or Hindi (हिंदी). Add an optional &ldquo;- Artist / Movie&rdquo; after the song for custom hints.
              </p>
            </div>

            <hr className="border-white/[0.06]" />

            {/* Game Name & Language / Difficulty */}
            <div className="space-y-4">
              <div>
                <label htmlFor="game-name" className="block text-sm font-medium text-slate-200 mb-1.5">
                  Game Name
                </label>
                <input
                  id="game-name"
                  type="text"
                  maxLength={80}
                  value={gameName}
                  onChange={(e) => setGameName(e.target.value)}
                  placeholder="Family Music Night"
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#10131C] border border-white/10 text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <span className="block text-sm font-medium text-slate-200 mb-2">Language Category</span>
                  <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#10131C] border border-white/[0.08]">
                    {(['hindi', 'gujarati', 'english', 'mixed'] as LanguageOption[]).map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => setLanguage(lang)}
                        className={`min-h-[42px] rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                          language === lang
                            ? 'bg-amber-400 text-[#10131C]'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {lang}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-sm font-medium text-slate-200 mb-2">Puzzle Difficulty</span>
                  <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#10131C] border border-white/[0.08]">
                    {(['easy', 'medium', 'hard', 'mixed'] as DifficultyLevel[]).map((diff) => (
                      <button
                        key={diff}
                        type="button"
                        onClick={() => setDifficulty(diff)}
                        className={`min-h-[42px] rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                          difficulty === diff
                            ? 'bg-amber-400 text-[#10131C]'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {diff}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Max Players & Mode */}
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="max-players" className="text-sm font-medium text-slate-200">
                    Player Capacity
                  </label>
                  <span className="font-mono text-sm font-semibold text-amber-400 tabular-nums">
                    Up to {maxPlayers} players
                  </span>
                </div>
                <input
                  id="max-players"
                  type="range"
                  min={2}
                  max={20}
                  step={1}
                  value={maxPlayers}
                  onChange={(e) => setMaxPlayers(Number(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="block text-sm font-medium text-slate-200">Play Mode</span>
                  <span className="text-xs text-slate-400">Score solo players or combine points into family teams</span>
                </div>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#10131C] border border-white/[0.08] sm:w-56">
                  {(['individual', 'team'] as GameMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMode(m)}
                      className={`min-h-[42px] rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                        mode === m ? 'bg-amber-400 text-[#10131C]' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              {mode === 'team' && (
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-300">Team Names (up to 4)</span>
                    {teams.length < 4 && (
                      <button
                        type="button"
                        onClick={() =>
                          setTeams((prev) => [...prev, DEFAULT_TEAMS[prev.length] || `Team ${prev.length + 1}`])
                        }
                        className="text-xs font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
                      >
                        + Add Team
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {teams.map((teamName, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          maxLength={32}
                          value={teamName}
                          onChange={(e) =>
                            setTeams((prev) => prev.map((t, i) => (i === idx ? e.target.value : t)))
                          }
                          className="flex-1 min-h-[42px] px-3 rounded-lg bg-[#10131C] border border-white/10 text-sm text-white focus:outline-none focus:border-amber-400"
                        />
                        {teams.length > 2 && (
                          <button
                            type="button"
                            onClick={() => setTeams((prev) => prev.filter((_, i) => i !== idx))}
                            aria-label="Remove team"
                            className="min-w-[40px] min-h-[40px] rounded-lg bg-[#10131C] border border-white/10 text-slate-400 hover:text-red-400 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <label className="flex items-center justify-between gap-3 pt-2 cursor-pointer">
                <div>
                  <span className="block text-sm font-medium text-slate-200">Host joins as a contestant</span>
                  <span className="text-xs text-slate-400">
                    Allows you to guess emojis on this device alongside your family
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={hostPlays}
                  onChange={(e) => setHostPlays(e.target.checked)}
                  className="w-5 h-5 accent-amber-400 rounded cursor-pointer"
                />
              </label>
            </div>
          </div>

          {/* Right Summary & Generate Card */}
          <aside className="lg:col-span-4 bg-[#181D2B] border border-white/[0.08] rounded-2xl overflow-hidden">
            <div className="relative h-44 bg-[#0D1018]">
              {!coverImgFailed ? (
                <img
                  src={vinylCoverImg}
                  alt="Family Music Night song studio artwork"
                  referrerPolicy="no-referrer"
                  onError={() => setCoverImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-amber-400">
                  <FileText className="w-10 h-10" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#181D2B] via-[#181D2B]/35 to-transparent" />
              <div className="absolute bottom-3 left-5 right-5">
                <p className="font-display text-lg font-bold text-white truncate">
                  {gameName || 'Family Music Night'}
                </p>
                <p className="text-xs text-slate-300 mt-0.5 tabular-nums">
                  {parsedEntries.length} {parsedEntries.length === 1 ? 'song' : 'songs'} · {difficulty} · {mode}
                </p>
              </div>
            </div>

            <div className="p-5 space-y-4">
              {parsedEntries.length > 0 && (
                <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                  <p className="text-[11px] font-medium text-slate-400">Detected Song Queue</p>
                  {parsedEntries.map((entry, idx) => (
                    <div key={entry.id} className="text-xs text-slate-200 flex items-center gap-2 truncate">
                      <span className="font-mono text-[11px] text-slate-500 w-5 shrink-0 tabular-nums">
                        {idx + 1}.
                      </span>
                      <span className="truncate">{entry.songText}</span>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                disabled={generatingPuzzles || parsedEntries.length === 0}
                onClick={handleGeneratePuzzles}
                className="material-ripple w-full min-h-[50px] px-5 py-3 rounded-xl bg-amber-400 text-[#10131C] font-semibold text-sm hover:bg-amber-300 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
              >
                {generatingPuzzles ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Crafting {parsedEntries.length} Emoji Puzzles...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Generate AI Emoji Quiz ({parsedEntries.length})</span>
                  </>
                )}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* STEP 2: AI Emoji Puzzle Studio & Launch */}
      {step === 2 && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {puzzles.map((puzzle, idx) => {
              const activeEmoji = getActivePuzzleEmojis(puzzle);
              const isRerolling = rerollingId === puzzle.id;
              return (
                <div
                  key={puzzle.id}
                  className="bg-[#181D2B] border border-white/[0.08] rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-slate-400 tabular-nums">
                        Round {idx + 1} · {formatLanguageLabel(puzzle.language)} · {puzzle.activeDifficulty} ·{' '}
                        {puzzle.activeStyle}
                      </p>
                      <h3 className="font-display text-lg font-bold text-white truncate mt-0.5">
                        {puzzle.songTitle}
                      </h3>
                      <p className="text-xs text-slate-400 truncate">{puzzle.artist}</p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isRerolling}
                        onClick={() => handleRerollPuzzle(puzzle)}
                        title="Re-roll emojis with Gemini AI"
                        className="material-ripple min-w-[40px] min-h-[40px] rounded-xl bg-[#21283B] text-slate-200 hover:text-amber-300 flex items-center justify-center cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-4 h-4 ${isRerolling ? 'animate-spin' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingPuzzleId(puzzle.id)}
                        title="Inspect & Edit Puzzle"
                        className="material-ripple min-w-[40px] min-h-[40px] rounded-xl bg-[#21283B] text-slate-200 hover:text-amber-300 flex items-center justify-center cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      {puzzles.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemovePuzzle(puzzle.id)}
                          title="Remove from quiz"
                          className="material-ripple min-w-[40px] min-h-[40px] rounded-xl bg-[#21283B] text-slate-400 hover:text-red-400 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Emoji showcase */}
                  <div className="py-4 px-3 rounded-xl bg-[#10131C] text-center text-4xl tracking-widest select-none">
                    {activeEmoji}
                  </div>

                  {/* Emoji-to-word mapping breakdown (Host only) */}
                  {puzzle.wordMappings && puzzle.wordMappings.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {puzzle.wordMappings.map((m, mIdx) => (
                        <span
                          key={`${puzzle.id}-m-${mIdx}`}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#10131C] border border-white/[0.06] text-xs text-slate-200"
                        >
                          <span>{m.emoji}</span>
                          <span className="text-slate-500">=</span>
                          <span>{m.word}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  {puzzle.emojiExplanation && (
                    <p className="text-xs text-slate-400 leading-relaxed">{puzzle.emojiExplanation}</p>
                  )}

                  {puzzle.qualityWarning && (
                    <div
                      role="status"
                      className="p-3 rounded-xl bg-amber-400/10 border border-amber-400/30 flex items-start justify-between gap-2.5 text-xs text-amber-200"
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        <span className="leading-relaxed">{puzzle.qualityWarning}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingPuzzleId(puzzle.id)}
                        className="px-2.5 py-1 rounded-lg bg-amber-400/20 text-amber-200 hover:bg-amber-400/30 font-semibold shrink-0 cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                  )}

                  {/* Quick style & variant toggles */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#10131C]">
                      {(['direct', 'creative'] as EmojiStyle[]).map((style) => (
                        <button
                          key={style}
                          type="button"
                          onClick={() => updatePuzzleField(puzzle.id, { activeStyle: style })}
                          className={`px-2.5 py-1.5 rounded-md font-medium capitalize cursor-pointer ${
                            puzzle.activeStyle === style
                              ? 'bg-[#21283B] text-amber-300'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {style}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#10131C]">
                      {(['easy', 'medium', 'hard'] as const).map((tier) => (
                        <button
                          key={tier}
                          type="button"
                          onClick={() =>
                            updatePuzzleField(puzzle.id, { activeDifficulty: tier, activeStyle: 'direct' })
                          }
                          className={`px-2 py-1.5 rounded-md font-medium capitalize cursor-pointer ${
                            puzzle.activeStyle === 'direct' && puzzle.activeDifficulty === tier
                              ? 'bg-amber-400 text-[#10131C]'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {tier}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Sticky Bottom Launch Bar */}
          <div className="fixed bottom-14 md:bottom-0 left-0 right-0 z-30 md:pb-safe bg-[#10131C]/95 backdrop-blur-md border-t border-white/[0.08]">
            <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
              <div className="hidden sm:block text-xs text-slate-300">
                <span className="font-semibold text-white">{puzzles.length} emoji puzzles ready</span> ·{' '}
                <span>{mode === 'team' ? `${teams.length} Teams` : 'Individual Mode'}</span> ·{' '}
                <span>30s timer</span>
              </div>
              <div className="flex items-center gap-2.5 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="material-ripple min-h-[48px] px-4 py-3 rounded-xl bg-[#181D2B] border border-white/10 text-slate-200 text-sm font-semibold hover:bg-[#21283B] cursor-pointer whitespace-nowrap"
                >
                  Edit Song Text
                </button>
                <button
                  type="button"
                  disabled={creatingRoom || puzzles.length === 0}
                  onClick={handleLaunchRoom}
                  className="material-ripple flex-1 sm:flex-initial min-h-[48px] px-6 py-3 rounded-xl bg-amber-400 text-[#10131C] text-sm font-semibold hover:bg-amber-300 disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  {creatingRoom ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Opening Lobby...</span>
                    </>
                  ) : (
                    <>
                      <Rocket className="w-4 h-4" />
                      <span>{isSignedIn ? 'Open Live Lobby & QR' : 'Sign In & Open Lobby'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Host Preview & Manual Edit Modal */}
      {editingPuzzle && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-puzzle-title"
        >
          <div className="bg-[#181D2B] border border-white/10 w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="w-10 h-1.5 bg-slate-600 rounded-full mx-auto mt-3 sm:hidden" />
            <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 id="edit-puzzle-title" className="font-display text-lg font-bold text-white truncate">
                  {editingPuzzle.songTitle}
                </h2>
                <p className="text-xs text-slate-400 truncate">{editingPuzzle.artist}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingPuzzleId(null)}
                aria-label="Close modal"
                className="min-w-[44px] min-h-[44px] rounded-full hover:bg-white/[0.08] flex items-center justify-center text-slate-300 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              {editingPuzzle.qualityWarning && (
                <div
                  role="status"
                  className="p-3 rounded-xl bg-amber-400/10 border border-amber-400/30 flex items-start gap-2 text-xs text-amber-200"
                >
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{editingPuzzle.qualityWarning}</span>
                </div>
              )}

              {/* Individual Emoji-to-Word Mapping Editor */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-300">
                    Word-to-Emoji Mapping (3–6 emojis in song order)
                  </span>
                  {(editingPuzzle.wordMappings?.length || 0) < 6 && (
                    <button
                      type="button"
                      onClick={() =>
                        updateWordMappings(editingPuzzle, [
                          ...(editingPuzzle.wordMappings || []),
                          { emoji: '🎯', word: '' },
                        ])
                      }
                      className="text-xs font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
                    >
                      + Add Emoji
                    </button>
                  )}
                </div>
                <div className="space-y-2">
                  {(editingPuzzle.wordMappings || []).map((mapping, mIdx) => (
                    <div key={mIdx} className="flex items-center gap-2">
                      <input
                        type="text"
                        aria-label={`Emoji ${mIdx + 1}`}
                        value={mapping.emoji}
                        onChange={(e) => {
                          const next = [...(editingPuzzle.wordMappings || [])];
                          next[mIdx] = { ...next[mIdx], emoji: e.target.value };
                          updateWordMappings(editingPuzzle, next);
                        }}
                        className="w-16 min-h-[40px] px-2 rounded-lg bg-[#10131C] border border-white/10 text-xl text-center text-white focus:outline-none focus:border-amber-400"
                      />
                      <span className="text-xs text-slate-500">=</span>
                      <input
                        type="text"
                        aria-label={`Word ${mIdx + 1}`}
                        value={mapping.word}
                        placeholder="Song word or phrase..."
                        onChange={(e) => {
                          const next = [...(editingPuzzle.wordMappings || [])];
                          next[mIdx] = { ...next[mIdx], word: e.target.value };
                          updateWordMappings(editingPuzzle, next);
                        }}
                        className="flex-1 min-h-[40px] px-3 rounded-lg bg-[#10131C] border border-white/10 text-sm text-white focus:outline-none focus:border-amber-400"
                      />
                      {(editingPuzzle.wordMappings?.length || 0) > 3 && (
                        <button
                          type="button"
                          onClick={() => {
                            const next = (editingPuzzle.wordMappings || []).filter((_, i) => i !== mIdx);
                            updateWordMappings(editingPuzzle, next);
                          }}
                          aria-label={`Remove mapping ${mIdx + 1}`}
                          className="min-w-[36px] min-h-[36px] rounded-lg bg-[#10131C] border border-white/10 text-slate-400 hover:text-red-400 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-slate-300">Direct Meaning Emojis</label>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {extractEmojis(editingPuzzle.directEmojis).length}/6
                    </span>
                  </div>
                  <input
                    type="text"
                    value={editingPuzzle.directEmojis}
                    onChange={(e) => updatePuzzleField(editingPuzzle.id, { directEmojis: e.target.value })}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#10131C] border border-white/10 text-xl text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-slate-300">Creative / Contextual Emojis</label>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {extractEmojis(editingPuzzle.creativeEmojis).length}/6
                    </span>
                  </div>
                  <input
                    type="text"
                    value={editingPuzzle.creativeEmojis}
                    onChange={(e) => updatePuzzleField(editingPuzzle.id, { creativeEmojis: e.target.value })}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#10131C] border border-white/10 text-xl text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {(['easy', 'medium', 'hard'] as const).map((tier) => (
                  <div key={tier}>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-medium text-slate-300 capitalize">{tier}</label>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {extractEmojis(editingPuzzle.variants[tier]).length}/6
                      </span>
                    </div>
                    <input
                      type="text"
                      value={editingPuzzle.variants[tier]}
                      onChange={(e) =>
                        updatePuzzleField(editingPuzzle.id, {
                          variants: { ...editingPuzzle.variants, [tier]: e.target.value },
                        })
                      }
                      className="w-full min-h-[44px] px-2.5 rounded-xl bg-[#10131C] border border-white/10 text-lg text-white focus:outline-none focus:border-amber-400"
                    />
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Hint Clue (Artist / Movie)
                </label>
                <input
                  type="text"
                  value={editingPuzzle.hintArtistOrMovie}
                  onChange={(e) => updatePuzzleField(editingPuzzle.id, { hintArtistOrMovie: e.target.value })}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#10131C] border border-white/10 text-sm text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Emoji Decode Note (Shown on Reveal)
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={editingPuzzle.emojiExplanation}
                  onChange={(e) => updatePuzzleField(editingPuzzle.id, { emojiExplanation: e.target.value })}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#10131C] border border-white/10 text-sm text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Accepted Spellings (comma-separated: English, हिंदी, ગુજરાતી)
                </label>
                <textarea
                  rows={2}
                  value={editingPuzzle.acceptedVariations.join(', ')}
                  onChange={(e) =>
                    updatePuzzleField(editingPuzzle.id, {
                      acceptedVariations: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  className="w-full p-3 rounded-xl bg-[#10131C] border border-white/10 text-sm text-white focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-white/[0.08] flex items-center justify-between gap-3 bg-[#141825]">
              <button
                type="button"
                disabled={rerollingId === editingPuzzle.id}
                onClick={() => handleRerollPuzzle(editingPuzzle)}
                className="material-ripple min-h-[44px] px-4 py-2 rounded-xl bg-[#21283B] text-slate-200 hover:text-amber-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${rerollingId === editingPuzzle.id ? 'animate-spin' : ''}`} />
                <span>AI Re-roll</span>
              </button>
              <button
                type="button"
                onClick={() => setEditingPuzzleId(null)}
                className="material-ripple min-h-[44px] px-5 py-2 rounded-xl bg-amber-400 text-[#10131C] text-xs font-semibold hover:bg-amber-300 cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
