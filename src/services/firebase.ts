import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AnswerMode,
  EmojiPuzzle,
  GameConfig,
  GameRoom,
  RoomPlayer,
  RoundSubmission,
} from '../types.ts';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export function subscribeAuth(callback: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const result = await signInWithPopup(auth, provider);
    return result.user;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('auth/popup-blocked')) {
      throw new Error('Safari blocked the Google sign-in window. Tap Allow on the pop-up prompt or try tapping Sign In again.');
    }
    throw error;
  }
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

export const AVATAR_PRESETS = [
  { emoji: '🎤', color: '#F59E0B' },
  { emoji: '🎸', color: '#10B981' },
  { emoji: '🥁', color: '#38BDF8' },
  { emoji: '🎹', color: '#EC4899' },
  { emoji: '🎺', color: '#F97316' },
  { emoji: '🎻', color: '#A78BFA' },
  { emoji: '🎧', color: '#14B8A6' },
  { emoji: '🕺', color: '#EAB308' },
];

export function pickAvatarPreset(seedText: string) {
  let hash = 0;
  for (let i = 0; i < seedText.length; i++) {
    hash = (hash * 31 + seedText.charCodeAt(i)) | 0;
  }
  return AVATAR_PRESETS[Math.abs(hash) % AVATAR_PRESETS.length];
}

function sanitizePuzzle(puzzle: EmojiPuzzle): EmojiPuzzle {
  const safeLanguage =
    puzzle.language === 'gujarati' || puzzle.language === 'english' ? puzzle.language : 'hindi';
  const safeSequence = Array.isArray(puzzle.emojiSequence)
    ? puzzle.emojiSequence.map((e) => String(e).slice(0, 16)).filter(Boolean).slice(0, 6)
    : [];
  const safeMappings = Array.isArray(puzzle.wordMappings)
    ? puzzle.wordMappings
        .map((m) => ({
          emoji: String(m?.emoji || '').slice(0, 16),
          word: String(m?.word || '').slice(0, 60),
        }))
        .filter((m) => m.emoji.length > 0 && m.word.length > 0)
        .slice(0, 6)
    : [];

  return {
    id: String(puzzle.id || 'song').slice(0, 64),
    songTitle: String(puzzle.songTitle || 'Untitled Song').slice(0, 100),
    artist: String(puzzle.artist || 'Unknown / Custom').slice(0, 80),
    movie: String(puzzle.movie || '').slice(0, 80),
    language: safeLanguage,
    directEmojis: String(puzzle.directEmojis || '').slice(0, 48),
    creativeEmojis: String(puzzle.creativeEmojis || '').slice(0, 48),
    variants: {
      easy: String(puzzle.variants?.easy || puzzle.directEmojis || '').slice(0, 48),
      medium: String(puzzle.variants?.medium || puzzle.creativeEmojis || '').slice(0, 48),
      hard: String(puzzle.variants?.hard || '').slice(0, 48),
    },
    emojiSequence: safeSequence,
    wordMappings: safeMappings,
    activeDifficulty:
      puzzle.activeDifficulty === 'easy' || puzzle.activeDifficulty === 'medium' || puzzle.activeDifficulty === 'hard'
        ? puzzle.activeDifficulty
        : 'medium',
    activeStyle: puzzle.activeStyle === 'creative' ? 'creative' : 'direct',
    acceptedVariations: (puzzle.acceptedVariations || [puzzle.songTitle])
      .map((v) => String(v).slice(0, 100))
      .slice(0, 8),
    hintArtistOrMovie: String(puzzle.hintArtistOrMovie || puzzle.artist || 'Popular Song').slice(0, 80),
    distractors: (puzzle.distractors || ['Yellow Submarine', 'Dancing Queen', 'Purple Rain'])
      .map((d) => String(d).slice(0, 100))
      .slice(0, 3),
    emojiExplanation: String(puzzle.emojiExplanation || '').slice(0, 160),
    sourceType:
      puzzle.sourceType === 'host_lyrics' || puzzle.sourceType === 'custom_text'
        ? puzzle.sourceType
        : 'verified_title',
    qualityStatus: puzzle.qualityStatus === 'needs_review' ? 'needs_review' : 'approved',
  };
}

export async function createGameRoom(
  config: GameConfig,
  puzzles: EmojiPuzzle[],
  hostJoinsAsPlayer = true
): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in with Google to host a live room.');

  const sanitizedPuzzles = puzzles.slice(0, 30).map(sanitizePuzzle);
  if (sanitizedPuzzles.length === 0) {
    throw new Error('At least one emoji puzzle is required to create a room.');
  }

  let roomId = generateRoomCode();
  const roomRef = doc(db, 'rooms', roomId);
  try {
    const existingSnap = await getDoc(roomRef);
    if (existingSnap.exists()) {
      roomId = generateRoomCode();
    }
  } catch {
    // Proceed with generated code
  }

  const finalRoomRef = doc(db, 'rooms', roomId);
  const teams =
    config.mode === 'team'
      ? config.teams
          .map((t) => t.trim().slice(0, 32))
          .filter(Boolean)
          .slice(0, 4)
      : [];

  const hostName = (user.displayName || 'Host').trim().slice(0, 60) || 'Host';
  const roomPayload: GameRoom = {
    roomId,
    hostUid: user.uid,
    hostName,
    gameName: (config.gameName.trim() || 'Family Music Night').slice(0, 80),
    mode: config.mode,
    difficulty: config.difficulty,
    language: config.language,
    maxPlayers: Math.max(2, Math.min(20, Math.floor(config.maxPlayers))),
    songCount: sanitizedPuzzles.length,
    status: 'lobby',
    currentRound: 0,
    roundStartedAtMs: 0,
    roundDurationSec: 30,
    puzzles: sanitizedPuzzles,
    teams: teams.length > 0 ? teams : config.mode === 'team' ? ['Team Melody', 'Team Rhythm'] : [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const roomPath = `rooms/${roomId}`;
  try {
    await setDoc(finalRoomRef, roomPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, roomPath);
  }

  if (hostJoinsAsPlayer) {
    const preset = pickAvatarPreset(user.uid);
    const playerPath = `rooms/${roomId}/players/${user.uid}`;
    const playerPayload: RoomPlayer = {
      uid: user.uid,
      roomId,
      displayName: hostName.slice(0, 40),
      avatarColor: preset.color,
      avatarEmoji: preset.emoji,
      team: roomPayload.teams[0] || '',
      score: 0,
      correctCount: 0,
      streak: 0,
      isHost: true,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'rooms', roomId, 'players', user.uid), playerPayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, playerPath);
    }
  }

  return roomId;
}

export async function fetchRoomOnce(rawCode: string): Promise<GameRoom | null> {
  const roomId = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(roomId)) return null;
  const path = `rooms/${roomId}`;
  try {
    const snap = await getDoc(doc(db, 'rooms', roomId));
    if (!snap.exists()) return null;
    return snap.data() as GameRoom;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function joinGameRoom(
  rawCode: string,
  displayName: string,
  team: string,
  avatarEmoji: string,
  avatarColor: string
): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in with Google to join a room.');

  const roomId = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(roomId)) {
    throw new Error('Room code must be 6 letters or numbers.');
  }

  const room = await fetchRoomOnce(roomId);
  if (!room) {
    throw new Error(`Room ${roomId} was not found. Check the 6-character code and try again.`);
  }
  if (room.status === 'finished') {
    throw new Error(`Room ${roomId} has already finished. Ask the host for a new game code.`);
  }

  const playersPath = `rooms/${roomId}/players`;
  const existingPlayerRef = doc(db, 'rooms', roomId, 'players', user.uid);
  const existingPlayerSnap = await getDoc(existingPlayerRef);

  if (!existingPlayerSnap.exists()) {
    try {
      const currentPlayers = await getDocs(
        query(collection(db, 'rooms', roomId, 'players'), where('roomId', '==', roomId))
      );
      if (currentPlayers.size >= room.maxPlayers) {
        throw new Error(`Room ${roomId} is full (${room.maxPlayers} players max).`);
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes('is full')) throw error;
      handleFirestoreError(error, OperationType.LIST, playersPath);
    }
  }

  const safeName = (displayName.trim() || user.displayName || 'Player').slice(0, 40);
  const safeTeam = room.mode === 'team' ? (team.trim() || room.teams[0] || 'Team Melody').slice(0, 40) : '';
  const playerPath = `rooms/${roomId}/players/${user.uid}`;

  if (existingPlayerSnap.exists()) {
    if (room.status === 'lobby') {
      try {
        await updateDoc(existingPlayerRef, {
          displayName: safeName,
          team: safeTeam,
          avatarEmoji: avatarEmoji.slice(0, 16),
          avatarColor: avatarColor.slice(0, 24),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, playerPath);
      }
    }
    return roomId;
  }

  const playerPayload: RoomPlayer = {
    uid: user.uid,
    roomId,
    displayName: safeName,
    avatarColor: avatarColor.slice(0, 24),
    avatarEmoji: avatarEmoji.slice(0, 16),
    team: safeTeam,
    score: 0,
    correctCount: 0,
    streak: 0,
    isHost: room.hostUid === user.uid,
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(existingPlayerRef, playerPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, playerPath);
  }

  return roomId;
}

export async function removePlayerFromRoom(roomId: string, playerUid: string): Promise<void> {
  const path = `rooms/${roomId}/players/${playerUid}`;
  try {
    await deleteDoc(doc(db, 'rooms', roomId, 'players', playerUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateRoomPuzzles(roomId: string, puzzles: EmojiPuzzle[]): Promise<void> {
  const path = `rooms/${roomId}`;
  const sanitized = puzzles.slice(0, 30).map(sanitizePuzzle);
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      puzzles: sanitized,
      songCount: sanitized.length,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function startRound(roomId: string, roundIndex: number): Promise<void> {
  const path = `rooms/${roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      status: 'playing',
      currentRound: Math.max(0, Math.floor(roundIndex)),
      roundStartedAtMs: Math.floor(Date.now()),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function triggerRoundReveal(roomId: string): Promise<void> {
  const path = `rooms/${roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      status: 'reveal',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function finishGameRoom(roomId: string): Promise<void> {
  const path = `rooms/${roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      status: 'finished',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Atomically submits a player's round answer and updates their score/streak in one batch.
 */
export async function submitRoundAnswer(params: {
  roomId: string;
  player: RoomPlayer;
  roundIndex: number;
  guess: string;
  answerMode: AnswerMode;
  isCorrect: boolean;
  usedHint: boolean;
  timeTakenMs: number;
  pointsAwarded: number;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required to submit answers.');

  const roundInt = Math.max(0, Math.floor(params.roundIndex));
  const submissionId = `${roundInt}_${user.uid}`;
  const clampedTimeMs = Math.max(0, Math.min(35000, Math.floor(params.timeTakenMs)));
  const safePoints = params.isCorrect ? Math.max(0, Math.min(1000, Math.floor(params.pointsAwarded))) : 0;

  const submissionRef = doc(db, 'rooms', params.roomId, 'submissions', submissionId);
  const playerRef = doc(db, 'rooms', params.roomId, 'players', user.uid);

  const submissionPayload: RoundSubmission = {
    roomId: params.roomId,
    uid: user.uid,
    playerName: params.player.displayName.slice(0, 40),
    team: (params.player.team || '').slice(0, 40),
    roundIndex: roundInt,
    guess: params.guess.trim().slice(0, 120),
    answerMode: params.answerMode,
    isCorrect: params.isCorrect,
    usedHint: params.usedHint,
    timeTakenMs: clampedTimeMs,
    pointsAwarded: safePoints,
    submittedAt: serverTimestamp(),
  };

  const nextScore = Math.min(100000, params.player.score + safePoints);
  const nextCorrectCount = Math.min(50, params.player.correctCount + (params.isCorrect ? 1 : 0));
  const nextStreak = params.isCorrect ? Math.min(50, params.player.streak + 1) : 0;

  const batch = writeBatch(db);
  batch.set(submissionRef, submissionPayload);
  batch.update(playerRef, {
    score: nextScore,
    correctCount: nextCorrectCount,
    streak: nextStreak,
    updatedAt: serverTimestamp(),
  });

  const batchPath = `rooms/${params.roomId}/submissions/${submissionId}`;
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, batchPath);
  }
}

export function subscribeToRoom(
  roomId: string,
  onData: (room: GameRoom | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `rooms/${roomId}`;
  return onSnapshot(
    doc(db, 'rooms', roomId),
    (snap) => {
      onData(snap.exists() ? (snap.data() as GameRoom) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeToPlayers(
  roomId: string,
  onData: (players: RoomPlayer[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `rooms/${roomId}/players`;
  const q = query(collection(db, 'rooms', roomId, 'players'), where('roomId', '==', roomId));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as RoomPlayer);
      list.sort((a, b) => b.score - a.score || a.displayName.localeCompare(b.displayName));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeToSubmissions(
  roomId: string,
  onData: (submissions: RoundSubmission[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `rooms/${roomId}/submissions`;
  const q = query(collection(db, 'rooms', roomId, 'submissions'), where('roomId', '==', roomId));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as RoundSubmission) }));
      list.sort((a, b) => a.timeTakenMs - b.timeTakenMs);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}
