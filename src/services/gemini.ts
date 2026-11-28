import type { DifficultyLevel, EmojiPuzzle, LanguageOption, SongTextEntry } from '../types.ts';

function getGeminiApiEndpoint(): string {
  const base = ((import.meta.env?.VITE_API_BASE_URL as string | undefined) || '')
    .trim()
    .replace(/\/+$/, '');
  return `${base}/api/gemini/puzzles`;
}

export async function generateEmojiPuzzles(params: {
  entries: SongTextEntry[];
  difficulty: DifficultyLevel;
  language: LanguageOption;
  rerollFeedback?: string;
  preserveSongTitles?: boolean;
}): Promise<EmojiPuzzle[]> {
  const endpoint = getGeminiApiEndpoint();
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'AI backend server was not reached. If hosting on GitHub Pages, set VITE_API_BASE_URL to your deployed backend URL (e.g., Cloud Run or Render) in GitHub Repository Variables.'
    );
  }

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error || 'Failed to generate emoji puzzles with Gemini.');
  }

  return (data.puzzles ?? []) as EmojiPuzzle[];
}

export async function rerollSinglePuzzle(
  puzzle: EmojiPuzzle,
  difficulty: DifficultyLevel,
  language: LanguageOption
): Promise<EmojiPuzzle> {
  const entry: SongTextEntry = {
    id: puzzle.id,
    songText: puzzle.sourceText || puzzle.songTitle,
    artistOrMovie: [puzzle.artist, puzzle.movie].filter(Boolean).join(' · '),
    language: puzzle.language,
  };

  const [updated] = await generateEmojiPuzzles({
    entries: [entry],
    difficulty,
    language,
    preserveSongTitles: true,
    rerollFeedback: `Keep the exact same song "${puzzle.songTitle}" in ${puzzle.language}. Generate a fresh, sequential 3–6 word-to-emoji sequence with accurate wordMappings different from "${puzzle.directEmojis}" and "${puzzle.creativeEmojis}".`,
  });

  if (!updated) {
    throw new Error('AI returned an empty puzzle during reroll.');
  }

  return {
    ...updated,
    songTitle: puzzle.songTitle,
    language: puzzle.language,
    activeDifficulty: puzzle.activeDifficulty,
    activeStyle: puzzle.activeStyle,
  };
}

export function formatLanguageLabel(language: string): string {
  if (language === 'gujarati') return 'Gujarati';
  if (language === 'english') return 'English';
  if (language === 'mixed') return 'Mixed';
  return 'Hindi';
}

export function getActivePuzzleEmojis(puzzle: EmojiPuzzle): string {
  if (puzzle.activeStyle === 'creative') {
    return puzzle.creativeEmojis;
  }
  if (puzzle.activeDifficulty === 'easy') return puzzle.variants.easy || puzzle.directEmojis;
  if (puzzle.activeDifficulty === 'hard') return puzzle.variants.hard || puzzle.creativeEmojis;
  return puzzle.variants.medium || puzzle.directEmojis;
}

export interface PlayerStageSnapshot {
  phase: 'playing' | 'reveal';
  languageLabel: string;
  activeEmoji: string;
  songTitle: string | null;
  singer: string | null;
  movie: string | null;
  wordMappings: EmojiPuzzle['wordMappings'];
  explanation: string | null;
}

/**
 * Pure projection guaranteeing zero answer leakage: song title, singer,
 * word mappings, and explanation remain strictly hidden until status === 'reveal'.
 */
export function buildPlayerStageSnapshot(
  status: 'lobby' | 'playing' | 'reveal' | 'finished',
  puzzle: EmojiPuzzle
): PlayerStageSnapshot {
  const languageLabel = formatLanguageLabel(puzzle.language);
  const activeEmoji = getActivePuzzleEmojis(puzzle);

  if (status !== 'reveal') {
    return {
      phase: 'playing',
      languageLabel,
      activeEmoji,
      songTitle: null,
      singer: null,
      movie: null,
      wordMappings: [],
      explanation: null,
    };
  }

  return {
    phase: 'reveal',
    languageLabel,
    activeEmoji,
    songTitle: puzzle.songTitle,
    singer: puzzle.artist,
    movie: puzzle.movie || null,
    wordMappings: Array.isArray(puzzle.wordMappings) ? puzzle.wordMappings : [],
    explanation: puzzle.emojiExplanation || null,
  };
}
