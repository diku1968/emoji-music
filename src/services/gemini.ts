import type { DifficultyLevel, EmojiPuzzle, LanguageOption, PlaylistTrack } from '../types.ts';

export interface ParsePlaylistResponse {
  source: 'youtube' | 'fallback';
  playlistId: string | null;
  warning: string | null;
  tracks: PlaylistTrack[];
}

export async function parseYouTubePlaylist(params: {
  playlistUrl: string;
  language: LanguageOption;
  songCount: number;
}): Promise<ParsePlaylistResponse> {
  const response = await fetch('/api/youtube/playlist', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error || 'Could not load playlist tracks.');
  }
  return data as ParsePlaylistResponse;
}

export async function generateEmojiPuzzles(params: {
  tracks: PlaylistTrack[];
  difficulty: DifficultyLevel;
  language: LanguageOption;
  rerollFeedback?: string;
}): Promise<EmojiPuzzle[]> {
  const response = await fetch('/api/gemini/puzzles', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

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
  const track: PlaylistTrack = {
    id: puzzle.id,
    videoId: puzzle.videoId,
    rawTitle: puzzle.songTitle,
    cleanTitle: puzzle.songTitle,
    artist: puzzle.artist,
    movie: puzzle.movie,
    language: puzzle.language,
    hookStartSeconds: puzzle.hookStartSeconds,
    approved: true,
  };

  const [updated] = await generateEmojiPuzzles({
    tracks: [track],
    difficulty,
    language,
    rerollFeedback: `Generate a completely fresh, funnier, and more distinct set of emojis different from "${puzzle.directEmojis}" and "${puzzle.creativeEmojis}".`,
  });

  if (!updated) {
    throw new Error('AI returned an empty puzzle during reroll.');
  }
  return updated;
}

/**
 * Helper to return the currently selected emoji display string for a puzzle
 * based on the host's chosen difficulty variant or direct/creative style.
 */
export function getActivePuzzleEmojis(puzzle: EmojiPuzzle): string {
  if (puzzle.activeStyle === 'creative') {
    return puzzle.creativeEmojis;
  }
  if (puzzle.activeDifficulty === 'easy') return puzzle.variants.easy || puzzle.directEmojis;
  if (puzzle.activeDifficulty === 'hard') return puzzle.variants.hard || puzzle.creativeEmojis;
  return puzzle.variants.medium || puzzle.directEmojis;
}
