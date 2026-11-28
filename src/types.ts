export type GameMode = 'individual' | 'team';
export type DifficultyLevel = 'easy' | 'medium' | 'hard' | 'mixed';
export type SongLanguage = 'hindi' | 'gujarati' | 'english';
export type LanguageOption = 'hindi' | 'gujarati' | 'english' | 'mixed';
export type RoomStatus = 'lobby' | 'playing' | 'reveal' | 'finished';
export type AnswerMode = 'text' | 'choice';
export type EmojiStyle = 'direct' | 'creative';
export type PuzzleSourceType = 'verified_title' | 'host_lyrics' | 'custom_text';
export type PuzzleQualityStatus = 'approved' | 'needs_review';

export interface EmojiWordMapping {
  emoji: string;
  word: string;
}

export interface SongTextEntry {
  id: string;
  songText: string;
  artistOrMovie?: string;
  language: SongLanguage;
}

export interface EmojiPuzzle {
  id: string;
  songTitle: string;
  artist: string;
  movie: string;
  language: SongLanguage;
  directEmojis: string;
  creativeEmojis: string;
  variants: {
    easy: string;
    medium: string;
    hard: string;
  };
  emojiSequence: string[];
  wordMappings: EmojiWordMapping[];
  activeDifficulty: 'easy' | 'medium' | 'hard';
  activeStyle: EmojiStyle;
  acceptedVariations: string[];
  hintArtistOrMovie: string;
  distractors: string[];
  emojiExplanation: string;
  sourceType?: PuzzleSourceType;
  qualityStatus?: PuzzleQualityStatus;
  sourceText?: string;
  qualityWarning?: string;
  qualityScore?: number;
}

export interface GameConfig {
  gameName: string;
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
