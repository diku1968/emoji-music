import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Loader2, Play, QrCode, Share2, Trash2, Users } from 'lucide-react';
import {
  AVATAR_PRESETS,
  fetchRoomOnce,
  pickAvatarPreset,
} from '../services/firebase.ts';
import type { GameRoom, RoomPlayer } from '../types.ts';

interface JoinRoomViewProps {
  initialCode?: string;
  defaultDisplayName: string;
  isSignedIn: boolean;
  onRequireSignIn: () => Promise<boolean>;
  onJoinSuccess: (roomId: string) => void;
  onJoinRoom: (
    roomCode: string,
    displayName: string,
    team: string,
    avatarEmoji: string,
    avatarColor: string
  ) => Promise<string>;
}

export function JoinRoomView({
  initialCode = '',
  defaultDisplayName,
  isSignedIn,
  onRequireSignIn,
  onJoinSuccess,
  onJoinRoom,
}: JoinRoomViewProps) {
  const [roomCode, setRoomCode] = useState(initialCode.toUpperCase());
  const [displayName, setDisplayName] = useState(defaultDisplayName);
  const [selectedPreset, setSelectedPreset] = useState(() => pickAvatarPreset(defaultDisplayName || 'guest'));
  const [previewRoom, setPreviewRoom] = useState<GameRoom | null>(null);
  const [selectedTeam, setSelectedTeam] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [joining, setJoining] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialCode) {
      setRoomCode(initialCode.toUpperCase());
    }
  }, [initialCode]);

  useEffect(() => {
    if (defaultDisplayName && !displayName) {
      setDisplayName(defaultDisplayName);
    }
  }, [defaultDisplayName, displayName]);

  useEffect(() => {
    const clean = roomCode.trim().toUpperCase();
    if (!isSignedIn || clean.length !== 6) {
      setPreviewRoom(null);
      return;
    }
    let cancelled = false;
    setLookingUp(true);
    fetchRoomOnce(clean)
      .then((room) => {
        if (cancelled) return;
        setPreviewRoom(room);
        if (room?.mode === 'team' && room.teams.length > 0) {
          setSelectedTeam((prev) => (prev && room.teams.includes(prev) ? prev : room.teams[0]));
        } else {
          setSelectedTeam('');
        }
      })
      .catch(() => {
        if (!cancelled) setPreviewRoom(null);
      })
      .finally(() => {
        if (!cancelled) setLookingUp(false);
      });

    return () => {
      cancelled = true;
    };
  }, [roomCode, isSignedIn]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!isSignedIn) {
      const ok = await onRequireSignIn();
      if (!ok) return;
    }
    if (roomCode.trim().length !== 6) {
      setErrorMsg('Enter the 6-character room code shown on the host screen.');
      return;
    }
    if (!displayName.trim()) {
      setErrorMsg('Enter your name so everyone can see you on the leaderboard.');
      return;
    }

    setJoining(true);
    try {
      const joinedId = await onJoinRoom(
        roomCode.trim().toUpperCase(),
        displayName.trim(),
        selectedTeam,
        selectedPreset.emoji,
        selectedPreset.color
      );
      onJoinSuccess(joinedId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to join room.');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-6 py-8">
      <div className="bg-[#181D2B] border border-white/[0.08] rounded-2xl p-6 sm:p-7 space-y-6">
        <div>
          <p className="text-xs font-medium text-amber-400">Player Entry</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
            Join a Music Night Room
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Enter the 6-character code from the host screen or scan their QR code.
          </p>
        </div>

        {errorMsg && (
          <div role="alert" className="p-3.5 rounded-xl bg-red-500/10 border border-red-400/30 text-sm text-red-200">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="join-code" className="block text-sm font-medium text-slate-200 mb-1.5">
              Room Code
            </label>
            <input
              id="join-code"
              type="text"
              maxLength={6}
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              placeholder="e.g. FMN84K"
              className="w-full min-h-[54px] px-4 rounded-xl bg-[#10131C] border border-white/10 font-mono text-2xl tracking-[0.25em] text-center text-amber-300 uppercase placeholder:text-slate-600 placeholder:tracking-normal placeholder:text-base focus:outline-none focus:border-amber-400"
            />
            {lookingUp && <p className="text-xs text-slate-400 mt-1.5">Checking room...</p>}
            {previewRoom && (
              <p className="text-xs text-emerald-300 mt-1.5">
                Found: {previewRoom.gameName} · Hosted by {previewRoom.hostName} · {previewRoom.songCount} songs
              </p>
            )}
          </div>

          <div>
            <label htmlFor="player-name" className="block text-sm font-medium text-slate-200 mb-1.5">
              Your Display Name
            </label>
            <input
              id="player-name"
              type="text"
              maxLength={40}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Priya, Dad, Rohan"
              className="w-full min-h-[48px] px-4 rounded-xl bg-[#10131C] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>

          {/* Avatar Picker */}
          <div>
            <span className="block text-sm font-medium text-slate-200 mb-2">Pick Your Stage Icon</span>
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
              {AVATAR_PRESETS.map((preset) => {
                const active = selectedPreset.emoji === preset.emoji;
                return (
                  <button
                    key={preset.emoji}
                    type="button"
                    onClick={() => setSelectedPreset(preset)}
                    className={`min-h-[48px] rounded-xl flex items-center justify-center text-2xl border transition-transform cursor-pointer ${
                      active
                        ? 'border-amber-400 bg-amber-400/15 scale-105'
                        : 'border-white/10 bg-[#10131C] hover:border-white/25'
                    }`}
                  >
                    {preset.emoji}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dynamic Team Selector when joining a Team Mode room */}
          {previewRoom?.mode === 'team' && previewRoom.teams.length > 0 && (
            <div>
              <span className="block text-sm font-medium text-slate-200 mb-2">Choose Your Team</span>
              <div className="grid grid-cols-2 gap-2.5">
                {previewRoom.teams.map((team) => (
                  <button
                    key={team}
                    type="button"
                    onClick={() => setSelectedTeam(team)}
                    className={`min-h-[46px] px-3 py-2 rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                      selectedTeam === team
                        ? 'bg-amber-400 text-[#10131C] border-amber-400'
                        : 'bg-[#10131C] text-slate-200 border-white/10 hover:border-white/25'
                    }`}
                  >
                    {team}
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={joining}
            className="material-ripple w-full min-h-[50px] px-5 py-3 rounded-xl bg-amber-400 text-[#10131C] font-semibold text-sm hover:bg-amber-300 disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
          >
            {joining ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Joining Room...</span>
              </>
            ) : (
              <span>{isSignedIn ? 'Enter Lobby' : 'Sign In with Google & Join'}</span>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}

interface RoomLobbyViewProps {
  room: GameRoom;
  players: RoomPlayer[];
  currentUserUid: string;
  isHost: boolean;
  onStartGame: () => Promise<void>;
  onRemovePlayer: (uid: string) => Promise<void>;
  onJoinAsHostContestant: () => Promise<void>;
}

function resolvePublicBaseUrl(): { url: string; isDevPreview: boolean } {
  const origin = window.location.origin;
  const pathname = window.location.pathname.replace(/index\.html$/, '');
  const isDevPreview = /^https:\/\/ais-dev-/i.test(origin);
  const publicOrigin = isDevPreview ? origin.replace(/^https:\/\/ais-dev-/i, 'https://ais-pre-') : origin;
  return {
    url: `${publicOrigin}${pathname}`.replace(/\/+$/, ''),
    isDevPreview,
  };
}

export function RoomLobbyView({
  room,
  players,
  currentUserUid,
  isHost,
  onStartGame,
  onRemovePlayer,
  onJoinAsHostContestant,
}: RoomLobbyViewProps) {
  const [{ url: defaultBaseUrl, isDevPreview }] = useState(() => resolvePublicBaseUrl());
  const [customBaseUrl, setCustomBaseUrl] = useState(defaultBaseUrl);
  const [editingUrl, setEditingUrl] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [starting, setStarting] = useState(false);

  const normalizedBase = (customBaseUrl.trim() || defaultBaseUrl).replace(/\/+$/, '');
  // Include both ?join= query param and #/join/ hash so iOS Safari redirects & GitHub Pages both preserve the room code
  const shareUrl = `${normalizedBase}/?join=${room.roomId}#/join/${room.roomId}`;
  const isAlreadyInRoster = players.some((p) => p.uid === currentUserUid);

  useEffect(() => {
    QRCode.toDataURL(shareUrl, {
      width: 260,
      margin: 3,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#10131C',
        light: '#FFFFFF',
      },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [shareUrl]);

  const copyText = async (text: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      if (type === 'code') {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 1800);
      } else {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 1800);
      }
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${room.gameName} — Join Code ${room.roomId}`,
          text: `Join our Musical Emoji Quiz! Room Code: ${room.roomId}`,
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled or share unavailable — fall through to copy
      }
    }
    copyText(shareUrl, 'link');
  };

  const handleStart = async () => {
    setStarting(true);
    try {
      await onStartGame();
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 pb-24 space-y-6">
      {/* Header summary */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <p className="text-xs font-medium text-amber-400">
            Waiting Lobby · {room.mode === 'team' ? 'Team Mode' : 'Individual Mode'} · {room.language}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
            {room.gameName}
          </h1>
          <p className="text-sm text-slate-400 mt-1 tabular-nums">
            {room.songCount} AI emoji puzzles · 30s per song · Host: {room.hostName}
          </p>
        </div>

        {isHost && (
          <button
            type="button"
            disabled={starting || players.length === 0}
            onClick={handleStart}
            className="material-ripple min-h-[50px] px-6 py-3 rounded-xl bg-amber-400 text-[#10131C] font-semibold text-sm hover:bg-amber-300 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            {starting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Starting Round 1...</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                <span>Start Game ({players.length} {players.length === 1 ? 'player' : 'players'})</span>
              </>
            )}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Room Code & Scannable QR Card */}
        <section className="lg:col-span-5 bg-[#181D2B] border border-white/[0.08] rounded-2xl p-6 space-y-5 text-center">
          <div>
            <p className="text-xs font-medium text-slate-400">Room Join Code</p>
            <div className="mt-2 font-mono text-4xl sm:text-5xl font-bold tracking-[0.22em] text-amber-300 tabular-nums select-all">
              {room.roomId}
            </div>
          </div>

          <div className="flex justify-center">
            {qrDataUrl ? (
              <div className="p-3 bg-white rounded-2xl inline-block">
                <img
                  src={qrDataUrl}
                  alt={`QR code to join room ${room.roomId}`}
                  className="w-48 h-48 sm:w-52 sm:h-52 block"
                />
              </div>
            ) : (
              <div className="w-48 h-48 rounded-2xl bg-[#10131C] border border-white/10 flex flex-col items-center justify-center text-slate-400 gap-2">
                <QrCode className="w-8 h-8" />
                <span className="text-xs">Generating QR...</span>
              </div>
            )}
          </div>

          <div className="space-y-2 text-left bg-[#10131C] border border-white/[0.06] rounded-xl p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-400">QR Target URL</span>
              <button
                type="button"
                onClick={() => setEditingUrl((v) => !v)}
                className="text-[11px] font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
              >
                {editingUrl ? 'Done' : 'Change URL'}
              </button>
            </div>
            {editingUrl ? (
              <input
                type="url"
                value={customBaseUrl}
                onChange={(e) => setCustomBaseUrl(e.target.value)}
                placeholder="https://your-published-app-url"
                className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#181D2B] border border-white/15 font-mono text-xs text-white focus:outline-none focus:border-amber-400"
              />
            ) : (
              <p className="font-mono text-[11px] text-slate-300 break-all leading-relaxed">{shareUrl}</p>
            )}
            {isDevPreview && (
              <p className="text-[11px] text-amber-300/90 leading-relaxed pt-1 border-t border-white/[0.06]">
                Switched automatically to your Shared App URL for iPhone & Android browsers. If an iPhone still sees a login wall, publish/share the app first or paste your GitHub Pages URL via “Change URL”.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => copyText(room.roomId, 'code')}
              className="material-ripple min-h-[44px] px-3 py-2 rounded-xl bg-[#21283B] text-slate-200 hover:bg-[#2A334B] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {copiedCode ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              <span>{copiedCode ? 'Copied Code' : 'Copy Code'}</span>
            </button>
            <button
              type="button"
              onClick={handleNativeShare}
              className="material-ripple min-h-[44px] px-3 py-2 rounded-xl bg-[#21283B] text-slate-200 hover:bg-[#2A334B] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {copiedLink ? <Check className="w-4 h-4 text-emerald-400" /> : <Share2 className="w-4 h-4" />}
              <span>{copiedLink ? 'Link Copied' : 'Share Invite'}</span>
            </button>
          </div>
        </section>

        {/* Live Synchronized Player Roster */}
        <section className="lg:col-span-7 bg-[#181D2B] border border-white/[0.08] rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Users className="w-5 h-5 text-amber-400" />
              <h2 className="font-display text-lg font-bold text-white">
                Joined Players ({players.length} / {room.maxPlayers})
              </h2>
            </div>
            {isHost && !isAlreadyInRoster && (
              <button
                type="button"
                onClick={onJoinAsHostContestant}
                className="text-xs font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
              >
                + Join Roster Myself
              </button>
            )}
          </div>

          {players.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-medium text-slate-200">Waiting for players to join...</p>
              <p className="text-xs text-slate-400">
                Share the 6-character code or QR code above. Players appear here in real time.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {players.map((player) => (
                <div key={player.uid} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className="w-11 h-11 rounded-xl flex items-center justify-center text-xl shrink-0 border border-white/10"
                      style={{ backgroundColor: `${player.avatarColor}22` }}
                    >
                      {player.avatarEmoji}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">
                        {player.displayName}
                        {player.uid === currentUserUid ? ' (You)' : ''}
                      </p>
                      <p className="text-xs text-slate-400">
                        {player.isHost ? 'Host' : 'Contestant'}
                        {player.team ? ` · ${player.team}` : ''}
                      </p>
                    </div>
                  </div>

                  {isHost && player.uid !== currentUserUid && (
                    <button
                      type="button"
                      onClick={() => onRemovePlayer(player.uid)}
                      aria-label={`Remove ${player.displayName}`}
                      className="min-w-[40px] min-h-[40px] rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {!isHost && (
            <div className="px-5 py-4 bg-[#141825] border-t border-white/[0.08] text-xs text-slate-300">
              You are in the lobby. Stay on this screen — Round 1 starts automatically as soon as {room.hostName} begins the quiz.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
