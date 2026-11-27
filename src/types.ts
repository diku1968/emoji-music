export type GameMode = 'individual' | 'team';
export type DifficultyLevel = 'easy' | 'medium' | 'hard' | 'mixed';
export type LanguageOption = 'hindi' | 'gujarati' | 'mixed';
export type RoomStatus = 'lobby' | 'playing' | 'reveal' | 'finished';
export type AnswerMode = 'text' | 'choice';
export type EmojiStyle = 'direct' | 'creative';

export interface PlaylistTrack {
  id: string;
  videoId: string;
  rawTitle: string;
  cleanTitle: string;
  artist: string;
  movie?: string;
  language: 'hindi' | 'gujarati';
  hookStartSeconds: number;
  approved: boolean;
}

export interface EmojiPuzzle {
  id: string;
  videoId: string;
  songTitle: string;
  artist: string;
  movie: string;
  language: 'hindi' | 'gujarati';
  directEmojis: string;
  creativeEmojis: string;
  variants: {
    easy: string;
    medium: string;
    hard: string;
  };
  activeDifficulty: 'easy' | 'medium' | 'hard';
  activeStyle: EmojiStyle;
  acceptedVariations: string[];
  hintArtistOrMovie: string;
  distractors: string[];
  hookStartSeconds: number;
}

export interface GameConfig {
  gameName: string;
  playlistUrl: string;
  songCount: number;
  maxPlayers: number;
  mode: GameMode;
  difficulty: DifficultyLevel;
  language: LanguageOption;
  teams: string[];
}

export interface GameRoom {
  roomId: string;
  hostUid: string;
  hostName: string;
  gameName: string;
  mode: GameMode;
  difficulty: DifficultyLevel;
  language: LanguageOption;
  maxPlayers: number;
  songCount: number;
  status: RoomStatus;
  currentRound: number;
  roundStartedAtMs: number;
  roundDurationSec: number;
  puzzles: EmojiPuzzle[];
  teams: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoomPlayer {
  uid: string;
  roomId: string;
  displayName: string;
  avatarColor: string;
  avatarEmoji: string;
  team: string;
  score: number;
  correctCount: number;
  streak: number;
  isHost: boolean;
  joinedAt?: unknown;
  updatedAt?: unknown;
}

export interface RoundSubmission {
  id?: string;
  roomId: string;
  uid: string;
  playerName: string;
  team: string;
  roundIndex: number;
  guess: string;
  answerMode: AnswerMode;
  isCorrect: boolean;
  usedHint: boolean;
  timeTakenMs: number;
  pointsAwarded: number;
  submittedAt?: unknown;
}

export type AppScreen = 'home' | 'host-setup' | 'join' | 'room';
