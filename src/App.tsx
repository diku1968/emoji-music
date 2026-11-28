import { useCallback, useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import type { User } from 'firebase/auth';
import { ArrowRight, Headphones, Home, Music, QrCode, Smartphone, Sparkles, Trophy } from 'lucide-react';
import stageHeroImg from './assets/images/stage_hero_banner_1795708262305.jpg';
import { EmojiStage } from './components/EmojiStage.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { HostSetup } from './components/HostSetup.tsx';
import { Leaderboard } from './components/Leaderboard.tsx';
import { JoinRoomView, RoomLobbyView } from './components/PlayerLobby.tsx';
import { TopAppBar } from './components/TopAppBar.tsx';
import {
  createGameRoom,
  finishGameRoom,
  joinGameRoom,
  pickAvatarPreset,
  removePlayerFromRoom,
  signInWithGoogle,
  signOutUser,
  startRound,
  submitRoundAnswer,
  subscribeAuth,
  subscribeToPlayers,
  subscribeToRoom,
  subscribeToSubmissions,
  triggerRoundReveal,
} from './services/firebase.ts';
import type {
  AnswerMode,
  AppScreen,
  EmojiPuzzle,
  GameConfig,
  GameRoom,
  RoomPlayer,
  RoundSubmission,
} from './types.ts';
import { soundEngine } from './utils/sound.ts';

const PENDING_JOIN_KEY = 'fmn_pending_join_code';

function parseHashRoute(): { screen: AppScreen; code: string } {
  // 1. Prioritize explicit ?join= / ?code= / ?room= query parameters so mobile redirects never land on Host Setup
  const params = new URLSearchParams(window.location.search);
  const queryJoin = (params.get('join') || params.get('code') || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
  if (queryJoin.length === 6) {
    try {
      sessionStorage.setItem(PENDING_JOIN_KEY, queryJoin);
    } catch {
      // Ignore storage restriction
    }
    return { screen: 'join', code: queryJoin };
  }

  const queryRoom = (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  if (queryRoom.length === 6) return { screen: 'room', code: queryRoom };

  // 2. Parse hash routes (#/join/CODE, #/room/CODE, #/host, or bare #CODE)
  const rawHash = window.location.hash.replace(/^#\/?/, '').trim();
  const [hashPath, hashQuery] = rawHash.split('?');
  const [segment, param] = (hashPath || '').split('/');
  const cleanHashCode = (param || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

  if (segment === 'join') {
    const hashQueryCode = hashQuery
      ? (new URLSearchParams(hashQuery).get('code') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
      : '';
    return { screen: 'join', code: cleanHashCode || hashQueryCode };
  }
  if (segment === 'room' && cleanHashCode.length === 6) return { screen: 'room', code: cleanHashCode };
  if (segment === 'host') return { screen: 'host-setup', code: '' };

  // Bare 6-character code in hash (e.g. #FMN84K)
  if (/^[A-Z0-9]{6}$/i.test(segment || '')) {
    return { screen: 'join', code: (segment || '').toUpperCase() };
  }

  // 3. Recover pending join code if mobile browser reloaded mid-sign-in
  try {
    const pending = (sessionStorage.getItem(PENDING_JOIN_KEY) || '').toUpperCase();
    if (/^[A-Z0-9]{6}$/.test(pending)) {
      return { screen: 'join', code: pending };
    }
  } catch {
    // Ignore storage restriction
  }

  return { screen: 'home', code: '' };
}

function MusicNightApp() {
  const initialRoute = parseHashRoute();
  const [screen, setScreen] = useState<AppScreen>(initialRoute.screen);
  const [activeRoomId, setActiveRoomId] = useState<string>(
    initialRoute.screen === 'room' ? initialRoute.code : ''
  );
  const [joinInitialCode, setJoinInitialCode] = useState<string>(
    initialRoute.screen === 'join' ? initialRoute.code : ''
  );
  const [quickJoinCode, setQuickJoinCode] = useState('');

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [muted, setMuted] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  // Live synced Firestore room state
  const [room, setRoom] = useState<GameRoom | null>(null);
  const [players, setPlayers] = useState<RoomPlayer[]>([]);
  const [submissions, setSubmissions] = useState<RoundSubmission[]>([]);
  const [roomLoading, setRoomLoading] = useState(false);

  // Hash-based navigation for GitHub Pages zero-404 reloads
  const navigateTo = useCallback((nextScreen: AppScreen, code = '') => {
    setBannerError(null);
    setScreen(nextScreen);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });

    const cleanBase = `${window.location.pathname}`;
    if (nextScreen === 'room') {
      try {
        sessionStorage.removeItem(PENDING_JOIN_KEY);
      } catch {
        // Ignore
      }
      setActiveRoomId(code);
      window.history.replaceState(null, '', `${cleanBase}#/room/${code}`);
    } else if (nextScreen === 'join') {
      setJoinInitialCode(code);
      window.history.replaceState(null, '', code ? `${cleanBase}#/join/${code}` : `${cleanBase}#/join`);
    } else if (nextScreen === 'host-setup') {
      try {
        sessionStorage.removeItem(PENDING_JOIN_KEY);
      } catch {
        // Ignore
      }
      window.history.replaceState(null, '', `${cleanBase}#/host`);
    } else {
      try {
        sessionStorage.removeItem(PENDING_JOIN_KEY);
      } catch {
        // Ignore
      }
      setActiveRoomId('');
      window.history.replaceState(null, '', `${cleanBase}#/`);
    }
  }, []);

  // Sync browser hashchange events
  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHashRoute();
      setScreen(parsed.screen);
      if (parsed.screen === 'room') setActiveRoomId(parsed.code);
      if (parsed.screen === 'join') setJoinInitialCode(parsed.code);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Android native hardware back button handler via @capacitor/app
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let listenerHandle: { remove: () => Promise<void> } | null = null;
    CapacitorApp.addListener('backButton', () => {
      if (screen !== 'home') {
        navigateTo('home');
      } else {
        CapacitorApp.exitApp();
      }
    }).then((handle) => {
      listenerHandle = handle;
    });

    return () => {
      listenerHandle?.remove();
    };
  }, [screen, navigateTo]);

  // Firebase Auth state subscription
  useEffect(() => {
    return subscribeAuth((u) => {
      setUser(u);
      setAuthLoading(false);
    });
  }, []);

  // Live Firestore subscriptions when inside a room & authenticated
  useEffect(() => {
    if (screen !== 'room' || !activeRoomId || !user) {
      setRoom(null);
      setPlayers([]);
      setSubmissions([]);
      return;
    }

    setRoomLoading(true);
    const unsubRoom = subscribeToRoom(
      activeRoomId,
      (r) => {
        setRoom(r);
        setRoomLoading(false);
      },
      (err) => {
        setBannerError(err.message);
        setRoomLoading(false);
      }
    );

    const unsubPlayers = subscribeToPlayers(activeRoomId, setPlayers, (err) => setBannerError(err.message));
    const unsubSubs = subscribeToSubmissions(activeRoomId, setSubmissions, (err) => setBannerError(err.message));

    return () => {
      unsubRoom();
      unsubPlayers();
      unsubSubs();
    };
  }, [screen, activeRoomId, user]);

  const handleSignIn = useCallback(async (): Promise<boolean> => {
    setBannerError(null);
    try {
      await signInWithGoogle();
      return true;
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Google Sign-In was cancelled.');
      return false;
    }
  }, []);

  const handleSignOut = async () => {
    await signOutUser();
    navigateTo('home');
  };

  const handleToggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.muted = next;
      return next;
    });
  };

  const handleCreateRoom = async (config: GameConfig, puzzles: EmojiPuzzle[], hostPlays: boolean) => {
    const roomId = await createGameRoom(config, puzzles, hostPlays);
    navigateTo('room', roomId);
  };

  const handleJoinAsHostContestant = async () => {
    if (!room || !user) return;
    const preset = pickAvatarPreset(user.uid);
    await joinGameRoom(
      room.roomId,
      user.displayName || 'Host',
      room.teams[0] || '',
      preset.emoji,
      preset.color
    );
  };

  const handleSubmitAnswer = async (params: {
    roundIndex: number;
    guess: string;
    answerMode: AnswerMode;
    isCorrect: boolean;
    usedHint: boolean;
    timeTakenMs: number;
    pointsAwarded: number;
  }) => {
    if (!room || !user) return;
    const me = players.find((p) => p.uid === user.uid);
    if (!me) return;
    await submitRoundAnswer({
      roomId: room.roomId,
      player: me,
      ...params,
    });
  };

  const handleRestartGame = async () => {
    if (!room) return;
    const freshConfig: GameConfig = {
      gameName: room.gameName,
      songCount: room.puzzles.length,
      maxPlayers: room.maxPlayers,
      mode: room.mode,
      difficulty: room.difficulty,
      language: room.language,
      teams: room.teams,
    };
    const hostWasPlaying = players.some((p) => p.uid === room.hostUid);
    const newRoomId = await createGameRoom(freshConfig, room.puzzles, hostWasPlaying);
    navigateTo('room', newRoomId);
  };

  const isHost = Boolean(room && user && room.hostUid === user.uid);

  const appBarTitle =
    screen === 'host-setup'
      ? 'Host Studio'
      : screen === 'join'
        ? 'Join Room'
        : screen === 'room' && room
          ? `${room.gameName} · ${room.roomId}`
          : 'Family Music Night';

  return (
    <div className="min-h-screen bg-[#10131C] text-[#F4F5F7] flex flex-col">
      <TopAppBar
        title={appBarTitle}
        showBack={screen !== 'home'}
        onBack={() => navigateTo('home')}
        activeScreen={screen}
        onNavigate={(next) => navigateTo(next)}
        user={user}
        authLoading={authLoading}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        muted={muted}
        onToggleMute={handleToggleMute}
      />

      {bannerError && (
        <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 pt-4">
          <div role="alert" className="p-3.5 rounded-xl bg-red-500/10 border border-red-400/30 text-sm text-red-200">
            {bannerError}
          </div>
        </div>
      )}

      <main className={screen !== 'room' ? 'flex-1 pb-20 md:pb-0' : 'flex-1'}>
        {/* HOME LANDING SCREEN */}
        {screen === 'home' && (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-10 space-y-8 sm:space-y-10">
            {/* Mobile-First Instant Join Banner (Visible immediately above the fold on Android & iPhone) */}
            <section className="md:hidden bg-[#181D2B] border border-amber-400/25 rounded-2xl p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-amber-400">Joining on your phone?</p>
                  <h2 className="font-display text-xl font-bold text-white mt-0.5">Enter 6-Digit Room Code</h2>
                </div>
                <QrCode className="w-6 h-6 text-amber-400 shrink-0" />
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = quickJoinCode.trim().toUpperCase();
                  navigateTo('join', clean.length === 6 ? clean : '');
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  maxLength={6}
                  value={quickJoinCode}
                  onChange={(e) => setQuickJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                  placeholder="e.g. FMN84K"
                  className="flex-1 min-h-[48px] px-3.5 rounded-xl bg-[#10131C] border border-white/15 font-mono text-base tracking-[0.2em] uppercase text-amber-300 placeholder:text-slate-500 placeholder:font-sans placeholder:tracking-normal placeholder:text-sm focus:outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  className="material-ripple min-h-[48px] px-5 rounded-xl bg-amber-400 text-[#10131C] font-semibold text-sm hover:bg-amber-300 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <span>Join</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </section>

            {/* Hero 2-Column Split */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-7 bg-[#181D2B] border border-white/[0.08] rounded-3xl p-6 sm:p-10 flex flex-col justify-between gap-8">
                <div className="space-y-4">
                  <p className="text-xs sm:text-sm font-medium text-amber-400">
                    Musical Emoji Quiz · Hindi, Gujarati & Mixed Playlists
                  </p>
                  <h1 className="font-display text-3xl sm:text-5xl font-bold text-white leading-[1.1] max-w-xl">
                    Guess the song from emojis, race the 30-second clock, sing the chorus together.
                  </h1>
                  <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
                    Write your favorite Hindi or Gujarati song names or lyric lines, let Gemini turn every song into clever emoji clues, and play live with family on their phones.
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row gap-3">
                    <button
                      type="button"
                      onClick={() => navigateTo('join')}
                      className="material-ripple min-h-[52px] px-6 py-3.5 rounded-xl bg-amber-400 text-[#10131C] font-semibold text-sm hover:bg-amber-300 flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <QrCode className="w-4 h-4" />
                      <span>Join with Room Code</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => navigateTo('host-setup')}
                      className="material-ripple min-h-[52px] px-6 py-3.5 rounded-xl bg-[#21283B] border border-white/10 text-white font-semibold text-sm hover:bg-[#2A334B] flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <Music className="w-4 h-4 text-amber-300" />
                      <span>Host a Music Night</span>
                    </button>
                  </div>

                  {/* Desktop Quick 6-Char Code Jump */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const clean = quickJoinCode.trim().toUpperCase();
                      if (clean.length === 6) navigateTo('join', clean);
                    }}
                    className="hidden md:flex items-center gap-2 max-w-sm pt-1"
                  >
                    <input
                      type="text"
                      maxLength={6}
                      value={quickJoinCode}
                      onChange={(e) => setQuickJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                      placeholder="Have a 6-digit code? Enter here"
                      className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#10131C] border border-white/10 font-mono text-xs sm:text-sm tracking-widest uppercase text-white placeholder:text-slate-500 placeholder:font-sans placeholder:tracking-normal focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="submit"
                      disabled={quickJoinCode.length !== 6}
                      className="material-ripple min-h-[44px] px-4 rounded-xl bg-[#21283B] text-amber-300 font-semibold text-xs disabled:opacity-40 hover:bg-[#2A334B] flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <span>Join</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>
              </div>

              {/* Stage Hero Artwork */}
              <div className="lg:col-span-5 relative rounded-3xl overflow-hidden border border-white/[0.08] bg-[#181D2B] min-h-[260px]">
                {!heroImgFailed ? (
                  <img
                    src={stageHeroImg}
                    alt="Warm acoustic evening family music lounge stage with vintage microphone and golden string lights"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover lg:h-full"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#1B2235] to-[#10131C]">
                    <Headphones className="w-16 h-16 text-amber-400/70" />
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#10131C]/90 via-[#10131C]/35 to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 space-y-2">
                  <p className="text-3xl tracking-widest select-none">🧡✨🎶🎤</p>
                  <p className="font-display text-lg font-bold text-white">Live Sample Puzzle</p>
                  <p className="text-xs text-slate-300">
                    Can your family name this Arijit Singh classic in under 10 seconds?
                  </p>
                </div>
              </div>
            </section>

            {/* 4-Column Feature Strip Below Hero */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-[#181D2B] border border-white/[0.08] rounded-2xl p-5 space-y-2">
                <Sparkles className="w-5 h-5 text-amber-400" />
                <h2 className="font-display text-base font-bold text-white">Text-to-Emoji AI</h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Type any song title or lyric line in English, Hindi, or Gujarati and get instant direct & creative emoji clues.
                </p>
              </div>
              <div className="bg-[#181D2B] border border-white/[0.08] rounded-2xl p-5 space-y-2">
                <Smartphone className="w-5 h-5 text-amber-400" />
                <h2 className="font-display text-base font-bold text-white">Live Phone Sync</h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Real-time Firestore rooms support 2 to 20 players in Individual or Team mode with QR join codes.
                </p>
              </div>
              <div className="bg-[#181D2B] border border-white/[0.08] rounded-2xl p-5 space-y-2">
                <Music className="w-5 h-5 text-amber-400" />
                <h2 className="font-display text-base font-bold text-white">Emoji Decode Reveal</h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Every round reveals the exact song line, artist clue, and how each emoji decoded the lyrics so everyone can sing along.
                </p>
              </div>
              <div className="bg-[#181D2B] border border-white/[0.08] rounded-2xl p-5 space-y-2">
                <Trophy className="w-5 h-5 text-amber-400" />
                <h2 className="font-display text-base font-bold text-white">Speed Scoring Podium</h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  1000-point speed decay timer rewards quick ears, crowning winners with confetti and round-by-round stats.
                </p>
              </div>
            </section>
          </div>
        )}

        {/* STEPS 1-3: HOST SETUP & AI PUZZLE STUDIO */}
        {screen === 'host-setup' && (
          <HostSetup
            isSignedIn={Boolean(user)}
            onRequireSignIn={handleSignIn}
            onCreateRoom={handleCreateRoom}
          />
        )}

        {/* STEP 4A: PLAYER JOIN FLOW */}
        {screen === 'join' && (
          <JoinRoomView
            initialCode={joinInitialCode}
            defaultDisplayName={user?.displayName || ''}
            isSignedIn={Boolean(user)}
            onRequireSignIn={handleSignIn}
            onJoinRoom={joinGameRoom}
            onJoinSuccess={(roomId) => navigateTo('room', roomId)}
          />
        )}

        {/* STEPS 4B, 5, 6, 7: LIVE ROOM LIFECYCLE */}
        {screen === 'room' && (
          <>
            {!user ? (
              <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
                <h2 className="font-display text-2xl font-bold text-white">Sign in to enter Room {activeRoomId}</h2>
                <p className="text-sm text-slate-400">
                  Real-time room sync uses your verified Google account to keep scores and teams synchronized.
                </p>
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="material-ripple min-h-[48px] px-6 py-3 rounded-xl bg-amber-400 text-[#10131C] font-semibold text-sm hover:bg-amber-300 cursor-pointer"
                >
                  Sign In with Google
                </button>
              </div>
            ) : roomLoading ? (
              <div className="max-w-md mx-auto px-4 py-20 text-center text-sm text-slate-400">
                Connecting to live room {activeRoomId}...
              </div>
            ) : !room ? (
              <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
                <h2 className="font-display text-2xl font-bold text-white">Room {activeRoomId} Not Found</h2>
                <p className="text-sm text-slate-400">
                  Double-check the 6-character code or ask your host for a fresh invite link.
                </p>
                <button
                  type="button"
                  onClick={() => navigateTo('home')}
                  className="material-ripple min-h-[48px] px-6 py-3 rounded-xl bg-[#21283B] text-white font-semibold text-sm hover:bg-[#2A334B] cursor-pointer"
                >
                  Return Home
                </button>
              </div>
            ) : room.status === 'lobby' ? (
              <RoomLobbyView
                room={room}
                players={players}
                currentUserUid={user.uid}
                isHost={isHost}
                onStartGame={() => startRound(room.roomId, 0)}
                onRemovePlayer={(uid) => removePlayerFromRoom(room.roomId, uid)}
                onJoinAsHostContestant={handleJoinAsHostContestant}
              />
            ) : room.status === 'playing' || room.status === 'reveal' ? (
              <EmojiStage
                room={room}
                players={players}
                submissions={submissions}
                currentUserUid={user.uid}
                isHost={isHost}
                onSubmitAnswer={handleSubmitAnswer}
                onRevealNow={() => triggerRoundReveal(room.roomId)}
                onNextRound={() => startRound(room.roomId, room.currentRound + 1)}
                onFinishGame={() => finishGameRoom(room.roomId)}
              />
            ) : (
              <Leaderboard
                room={room}
                players={players}
                submissions={submissions}
                isHost={isHost}
                onRestartGame={handleRestartGame}
                onGoHome={() => navigateTo('home')}
              />
            )}
          </>
        )}
      </main>

      {/* Android-Native Bottom Tab Bar for Mobile Devices (Home / Join Game / Host Game) */}
      {screen !== 'room' && (
        <nav
          aria-label="Primary mobile navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#10131C]/95 backdrop-blur-md border-t border-white/[0.08] pb-[env(safe-area-inset-bottom,0px)]"
        >
          <div className="grid grid-cols-3 h-14 items-center">
            <button
              type="button"
              onClick={() => navigateTo('home')}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                screen === 'home' ? 'text-amber-400' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Home className="w-5 h-5" />
              <span className="text-[11px] font-medium">Home</span>
            </button>
            <button
              type="button"
              onClick={() => navigateTo('join')}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                screen === 'join' ? 'text-amber-400' : 'text-slate-400 hover:text-white'
              }`}
            >
              <QrCode className="w-5 h-5" />
              <span className="text-[11px] font-medium">Join Game</span>
            </button>
            <button
              type="button"
              onClick={() => navigateTo('host-setup')}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                screen === 'host-setup' ? 'text-amber-400' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Music className="w-5 h-5" />
              <span className="text-[11px] font-medium">Host Game</span>
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MusicNightApp />
    </ErrorBoundary>
  );
}
