import { useState } from 'react';
import {
  Check,
  Edit3,
  ListMusic,
  Loader2,
  Plus,
  RefreshCw,
  Rocket,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import vinylCoverImg from '../assets/images/playlist_vinyl_cover_1795708262892.jpg';
import {
  generateEmojiPuzzles,
  getActivePuzzleEmojis,
  parseYouTubePlaylist,
  rerollSinglePuzzle,
} from '../services/gemini.ts';
import type {
  DifficultyLevel,
  EmojiPuzzle,
  EmojiStyle,
  GameConfig,
  GameMode,
  LanguageOption,
  PlaylistTrack,
} from '../types.ts';

interface HostSetupProps {
  initialConfig?: GameConfig;
  isSignedIn: boolean;
  onRequireSignIn: () => Promise<boolean>;
  onCreateRoom: (config: GameConfig, puzzles: EmojiPuzzle[], hostPlays: boolean) => Promise<void>;
}

type SetupStep = 1 | 2 | 3;

const DEFAULT_TEAMS = ['Team Melody', 'Team Rhythm', 'Team Garba', 'Team Sur'];

export function HostSetup({
  initialConfig,
  isSignedIn,
  onRequireSignIn,
  onCreateRoom,
}: HostSetupProps) {
  const [step, setStep] = useState<SetupStep>(1);

  const [gameName, setGameName] = useState(initialConfig?.gameName || 'Family Music Night');
  const [playlistUrl, setPlaylistUrl] = useState(initialConfig?.playlistUrl || '');
  const [songCount, setSongCount] = useState(initialConfig?.songCount || 10);
  const [maxPlayers, setMaxPlayers] = useState(initialConfig?.maxPlayers || 12);
  const [mode, setMode] = useState<GameMode>(initialConfig?.mode || 'individual');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(initialConfig?.difficulty || 'mixed');
  const [language, setLanguage] = useState<LanguageOption>(initialConfig?.language || 'mixed');
  const [teams, setTeams] = useState<string[]>(initialConfig?.teams?.length ? initialConfig.teams : DEFAULT_TEAMS.slice(0, 2));
  const [hostPlays, setHostPlays] = useState(true);

  // Step 2: Playlist tracks state
  const [tracks, setTracks] = useState<PlaylistTrack[]>([]);
  const [playlistSource, setPlaylistSource] = useState<'youtube' | 'fallback' | null>(null);
  const [playlistNotice, setPlaylistNotice] = useState<string | null>(null);
  const [loadingPlaylist, setLoadingPlaylist] = useState(false);

  // Manual add song fields
  const [customTitle, setCustomTitle] = useState('');
  const [customArtist, setCustomArtist] = useState('');
  const [customVideoId, setCustomVideoId] = useState('');

  // Step 3: Generated puzzles + preview/edit modal state
  const [puzzles, setPuzzles] = useState<EmojiPuzzle[]>([]);
  const [generatingPuzzles, setGeneratingPuzzles] = useState(false);
  const [rerollingId, setRerollingId] = useState<string | null>(null);
  const [editingPuzzleId, setEditingPuzzleId] = useState<string | null>(null);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [coverImgFailed, setCoverImgFailed] = useState(false);

  const approvedTracks = tracks.filter((t) => t.approved);
  const editingPuzzle = puzzles.find((p) => p.id === editingPuzzleId) || null;

  const handleImportPlaylist = async (useCuratedDirectly = false) => {
    setErrorMsg(null);
    setLoadingPlaylist(true);
    try {
      const result = await parseYouTubePlaylist({
        playlistUrl: useCuratedDirectly ? '' : playlistUrl,
        language,
        songCount,
      });
      setTracks(result.tracks);
      setPlaylistSource(result.source);
      setPlaylistNotice(result.warning);
      setStep(2);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load playlist.');
    } finally {
      setLoadingPlaylist(false);
    }
  };

  const handleAddCustomTrack = () => {
    const clean = customTitle.trim();
    if (!clean) return;
    const vidMatch = customVideoId.trim().match(/(?:v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    const extractedId = vidMatch ? vidMatch[1] : customVideoId.trim().slice(0, 11) || 'BddP6PYo2gs';
    const newTrack: PlaylistTrack = {
      id: `custom-${Date.now()}`,
      videoId: extractedId,
      rawTitle: clean,
      cleanTitle: clean,
      artist: customArtist.trim() || 'Family Pick',
      language: language === 'gujarati' ? 'gujarati' : 'hindi',
      hookStartSeconds: 35,
      approved: true,
    };
    setTracks((prev) => [...prev, newTrack]);
    setCustomTitle('');
    setCustomArtist('');
    setCustomVideoId('');
  };

  const handleGeneratePuzzles = async () => {
    if (approvedTracks.length === 0) {
      setErrorMsg('Approve at least 1 song before generating emoji puzzles.');
      return;
    }
    setErrorMsg(null);
    setGeneratingPuzzles(true);
    try {
      const generated = await generateEmojiPuzzles({
        tracks: approvedTracks,
        difficulty,
        language,
      });
      setPuzzles(generated);
      setStep(3);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not generate AI puzzles.');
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
    setPuzzles((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const handleLaunchRoom = async () => {
    setErrorMsg(null);
    if (!isSignedIn) {
      const ok = await onRequireSignIn();
      if (!ok) return;
    }
    setCreatingRoom(true);
    try {
      const config: GameConfig = {
        gameName: gameName.trim() || 'Family Music Night',
        playlistUrl: playlistUrl.trim(),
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
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 pb-28 space-y-6">
      {/* Compact Stepper Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <p className="text-xs font-medium text-amber-400">
            Step {step} of 3 · {step === 1 ? 'Configure Session' : step === 2 ? 'Review Playlist' : 'AI Emoji Studio'}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
            {step === 1 && 'Host Game Setup'}
            {step === 2 && 'Approve & Clean Song List'}
            {step === 3 && 'Inspect & Customize Emoji Puzzles'}
          </h1>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#181D2B] border border-white/[0.08] self-start sm:self-auto">
          {([1, 2, 3] as SetupStep[]).map((s) => {
            const unlocked = s === 1 || (s === 2 && tracks.length > 0) || (s === 3 && puzzles.length > 0);
            const active = step === s;
            return (
              <button
                key={s}
                type="button"
                disabled={!unlocked}
                onClick={() => unlocked && setStep(s)}
                className={`px-3 py-2 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-amber-400 text-[#10131C]'
                    : unlocked
                      ? 'text-slate-300 hover:text-white cursor-pointer'
                      : 'text-slate-500 cursor-not-allowed'
                }`}
              >
                {s}. {s === 1 ? 'Setup' : s === 2 ? 'Tracks' : 'Puzzles'}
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
            {step === 2 && (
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

      {/* STEP 1: Game Config & Playlist Input */}
      {step === 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 bg-[#181D2B] border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-6">
            {/* Game Name & Playlist URL */}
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

              <div>
                <label htmlFor="playlist-url" className="block text-sm font-medium text-slate-200 mb-1.5">
                  YouTube Playlist URL (optional)
                </label>
                <input
                  id="playlist-url"
                  type="url"
                  value={playlistUrl}
                  onChange={(e) => setPlaylistUrl(e.target.value)}
                  placeholder="https://www.youtube.com/playlist?list=PL..."
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#10131C] border border-white/10 text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400 text-sm"
                />
                <p className="text-xs text-slate-400 mt-1.5">
                  Paste any public YouTube playlist link to auto-extract & clean song names, or leave blank to use the built-in Hindi & Gujarati hit catalog.
                </p>
              </div>
            </div>

            <hr className="border-white/[0.06]" />

            {/* Language & Difficulty */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <span className="block text-sm font-medium text-slate-200 mb-2">Song Language</span>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#10131C] border border-white/[0.08]">
                  {(['hindi', 'gujarati', 'mixed'] as LanguageOption[]).map((lang) => (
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

            {/* Song Count & Max Players */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="song-count" className="text-sm font-medium text-slate-200">
                    Song Count
                  </label>
                  <span className="font-mono text-sm font-semibold text-amber-400 tabular-nums">
                    {songCount} songs
                  </span>
                </div>
                <input
                  id="song-count"
                  type="range"
                  min={3}
                  max={20}
                  step={1}
                  value={songCount}
                  onChange={(e) => setSongCount(Number(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />
                <div className="flex justify-between text-[11px] text-slate-400 mt-1 tabular-nums">
                  <span>3 quick</span>
                  <span>10 standard</span>
                  <span>20 full party</span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="max-players" className="text-sm font-medium text-slate-200">
                    Player Capacity
                  </label>
                  <span className="font-mono text-sm font-semibold text-amber-400 tabular-nums">
                    Up to {maxPlayers}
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
                <div className="flex justify-between text-[11px] text-slate-400 mt-1 tabular-nums">
                  <span>2 players</span>
                  <span>10 players</span>
                  <span>20 players</span>
                </div>
              </div>
            </div>

            <hr className="border-white/[0.06]" />

            {/* Individual vs Team Mode */}
            <div className="space-y-4">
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
                        onClick={() => setTeams((prev) => [...prev, DEFAULT_TEAMS[prev.length] || `Team ${prev.length + 1}`])}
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

          {/* Right Summary Card */}
          <aside className="lg:col-span-4 bg-[#181D2B] border border-white/[0.08] rounded-2xl overflow-hidden">
            <div className="relative h-44 bg-[#0D1018]">
              {!coverImgFailed ? (
                <img
                  src={vinylCoverImg}
                  alt="Family Music Night curated vinyl collection"
                  referrerPolicy="no-referrer"
                  onError={() => setCoverImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-amber-400">
                  <ListMusic className="w-10 h-10" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#181D2B] via-[#181D2B]/35 to-transparent" />
              <div className="absolute bottom-3 left-5 right-5">
                <p className="font-display text-lg font-bold text-white truncate">{gameName || 'Family Music Night'}</p>
                <p className="text-xs text-slate-300 mt-0.5">
                  {language === 'mixed' ? 'Hindi & Gujarati' : language === 'hindi' ? 'Hindi Bollywood' : 'Gujarati Hits'} · {songCount} songs · {difficulty}
                </p>
              </div>
            </div>

            <div className="p-5 space-y-3">
              <button
                type="button"
                disabled={loadingPlaylist}
                onClick={() => handleImportPlaylist(false)}
                className="material-ripple w-full min-h-[48px] px-5 py-3 rounded-xl bg-amber-400 text-[#10131C] font-semibold text-sm hover:bg-amber-300 disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
              >
                {loadingPlaylist ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Parsing Playlist...</span>
                  </>
                ) : (
                  <>
                    <ListMusic className="w-4 h-4" />
                    <span>{playlistUrl.trim() ? 'Import YouTube Playlist' : 'Load Curated Playlist'}</span>
                  </>
                )}
              </button>

              {playlistUrl.trim() && (
                <button
                  type="button"
                  disabled={loadingPlaylist}
                  onClick={() => handleImportPlaylist(true)}
                  className="material-ripple w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#21283B] text-slate-200 hover:bg-[#2A334B] text-xs font-semibold cursor-pointer"
                >
                  Use Built-In Offline Library Instead
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* STEP 2: Playlist Review & Approval */}
      {step === 2 && (
        <div className="space-y-5">
          {playlistNotice && (
            <div className="p-4 rounded-xl bg-amber-400/10 border border-amber-400/25 text-xs sm:text-sm text-amber-100">
              {playlistNotice}
            </div>
          )}

          <div className="bg-[#181D2B] border border-white/[0.08] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  Cleaned Song Deck ({approvedTracks.length} approved)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Source: {playlistSource === 'youtube' ? 'Live YouTube Playlist' : 'Curated Offline Catalog'} · Duplicates and video tags automatically stripped
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="text-xs font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
              >
                Change Settings
              </button>
            </div>

            <div className="divide-y divide-white/[0.06] max-h-[460px] overflow-y-auto">
              {tracks.map((track, idx) => (
                <div
                  key={track.id}
                  className={`px-5 py-3.5 flex flex-col sm:flex-row sm:items-center gap-3 transition-opacity ${
                    track.approved ? 'opacity-100' : 'opacity-45'
                  }`}
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <button
                      type="button"
                      onClick={() =>
                        setTracks((prev) =>
                          prev.map((t) => (t.id === track.id ? { ...t, approved: !t.approved } : t))
                        )
                      }
                      aria-label={track.approved ? `Unapprove ${track.cleanTitle}` : `Approve ${track.cleanTitle}`}
                      className={`min-w-[36px] min-h-[36px] rounded-lg border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                        track.approved
                          ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                          : 'bg-[#10131C] border-white/10 text-slate-500'
                      }`}
                    >
                      <Check className="w-4 h-4" />
                    </button>

                    <div className="flex-1 min-w-0 space-y-1">
                      <input
                        type="text"
                        value={track.cleanTitle}
                        onChange={(e) =>
                          setTracks((prev) =>
                            prev.map((t) => (t.id === track.id ? { ...t, cleanTitle: e.target.value } : t))
                          )
                        }
                        className="w-full bg-transparent text-sm font-semibold text-white focus:outline-none focus:bg-[#10131C] focus:px-2 py-0.5 rounded"
                      />
                      <p className="text-xs text-slate-400 truncate">
                        #{idx + 1} · {track.artist} · {track.language === 'gujarati' ? 'Gujarati' : 'Hindi'} · ID {track.videoId}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setTracks((prev) => prev.filter((t) => t.id !== track.id))}
                    aria-label={`Remove ${track.cleanTitle}`}
                    className="self-end sm:self-center min-w-[40px] min-h-[40px] rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            {/* Add custom song row */}
            <div className="p-4 bg-[#141825] border-t border-white/[0.08] grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Add song title..."
                className="sm:col-span-4 min-h-[44px] px-3 rounded-xl bg-[#10131C] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
              <input
                type="text"
                value={customArtist}
                onChange={(e) => setCustomArtist(e.target.value)}
                placeholder="Artist / Movie"
                className="sm:col-span-3 min-h-[44px] px-3 rounded-xl bg-[#10131C] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
              <input
                type="text"
                value={customVideoId}
                onChange={(e) => setCustomVideoId(e.target.value)}
                placeholder="YouTube URL or Video ID"
                className="sm:col-span-3 min-h-[44px] px-3 rounded-xl bg-[#10131C] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
              <button
                type="button"
                onClick={handleAddCustomTrack}
                className="material-ripple sm:col-span-2 min-h-[44px] px-4 rounded-xl bg-[#21283B] text-white text-xs font-semibold hover:bg-[#2A334B] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="material-ripple min-h-[48px] px-5 py-3 rounded-xl bg-[#181D2B] border border-white/10 text-slate-200 text-sm font-semibold hover:bg-[#21283B] cursor-pointer"
            >
              Back to Settings
            </button>
            <button
              type="button"
              disabled={generatingPuzzles || approvedTracks.length === 0}
              onClick={handleGeneratePuzzles}
              className="material-ripple min-h-[48px] px-6 py-3 rounded-xl bg-amber-400 text-[#10131C] text-sm font-semibold hover:bg-amber-300 disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
            >
              {generatingPuzzles ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Generating {approvedTracks.length} AI Emoji Puzzles...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Generate AI Emoji Puzzles ({approvedTracks.length})</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: AI Emoji Puzzle Studio & Launch */}
      {step === 3 && (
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
                        Round {idx + 1} · {puzzle.activeDifficulty} · {puzzle.activeStyle}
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
                        title="Re-roll with Gemini AI"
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
                    </div>
                  </div>

                  {/* Emoji showcase */}
                  <div className="py-4 px-3 rounded-xl bg-[#10131C] text-center text-4xl tracking-widest select-none">
                    {activeEmoji}
                  </div>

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
                          onClick={() => updatePuzzleField(puzzle.id, { activeDifficulty: tier, activeStyle: 'direct' })}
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
                  onClick={() => setStep(2)}
                  className="material-ripple min-h-[48px] px-4 py-3 rounded-xl bg-[#181D2B] border border-white/10 text-slate-200 text-sm font-semibold hover:bg-[#21283B] cursor-pointer whitespace-nowrap"
                >
                  Edit Tracks
                </button>
                <button
                  type="button"
                  disabled={creatingRoom}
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Direct Meaning Emojis</label>
                  <input
                    type="text"
                    value={editingPuzzle.directEmojis}
                    onChange={(e) => updatePuzzleField(editingPuzzle.id, { directEmojis: e.target.value })}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#10131C] border border-white/10 text-xl text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Creative / Contextual Emojis</label>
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
                    <label className="block text-xs font-medium text-slate-300 mb-1 capitalize">{tier}</label>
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
                  Accepted Spellings (comma-separated: English, Hindi, Gujarati)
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">YouTube Video ID</label>
                  <input
                    type="text"
                    value={editingPuzzle.videoId}
                    onChange={(e) => updatePuzzleField(editingPuzzle.id, { videoId: e.target.value.trim() })}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#10131C] border border-white/10 font-mono text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Hook Start (seconds)</label>
                  <input
                    type="number"
                    min={0}
                    max={240}
                    value={editingPuzzle.hookStartSeconds}
                    onChange={(e) =>
                      updatePuzzleField(editingPuzzle.id, { hookStartSeconds: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#10131C] border border-white/10 font-mono text-sm text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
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
