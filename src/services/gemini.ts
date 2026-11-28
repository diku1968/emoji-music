import type { DifficultyLevel, EmojiPuzzle, LanguageOption, SongTextEntry } from '../types.ts';

// Get API Key from Vite env or LocalStorage fallback
function getGeminiApiKey(): string {
  const envKey = (import.meta.env?.VITE_GEMINI_API_KEY as string | undefined)?.trim();
  const localKey = (typeof window !== 'undefined' ? localStorage.getItem('GEMINI_API_KEY') : null)?.trim();
  const key = envKey || localKey || '';
  if (!key) {
    throw new Error(
      'Gemini API Key missing! Add VITE_GEMINI_API_KEY in GitHub Actions secrets or enter it in app settings.'
    );
  }
  return key;
}

export async function generateEmojiPuzzles(params: {
  entries: SongTextEntry[];
  difficulty: DifficultyLevel;
  language: LanguageOption;
  rerollFeedback?: string;
  preserveSongTitles?: boolean;
}): Promise<EmojiPuzzle[]> {
  const apiKey = getGeminiApiKey();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;

  const prompt = `
You are an expert Bollywood, Gujarati, and Global Music Emoji Puzzle Generator.
Translate each song into engaging emoji puzzles following these rules:
1. "directEmojis": Sequential literal translation of the key title words/lyrics (3-6 emojis).
2. "creativeEmojis": Thematic/contextual interpretation of the song's meaning or plot.
3. "variants": Easy (obvious icons), Medium (balanced), Hard (abstract/clever).
4. "wordMappings": Array mapping specific words to corresponding emojis.
5. "acceptedAnswers": Variations of song title in Latin script, Gujarati, Hindi, and common misspellings.

Language: ${params.language}
Difficulty: ${params.difficulty}
${params.rerollFeedback ? `Additional Instruction: ${params.rerollFeedback}` : ''}

Songs list:
${params.entries.map((e, idx) => `${idx + 1}. Title/Lyric: "${e.songText}" (Hint/Artist: "${e.artistOrMovie || ''}")`).join('\n')}

Return ONLY a valid JSON array of EmojiPuzzle objects matching this schema:
[
  {
    "id": "match input entry id or auto-generated index",
    "songTitle": "Official Clean Song Title",
    "artist": "Singer / Artist Name",
    "movie": "Movie Name or Album",
    "language": "${params.language}",
    "directEmojis": "🌸✉️",
    "creativeEmojis": "💌👩‍❤️‍👨",
    "emojiExplanation": "Brief explanation of how the emojis represent the lyrics",
    "wordMappings": [{"word": "फूल", "emoji": "🌸"}, {"word": "ख़त", "emoji": "✉️"}],
    "variants": { "easy": "🌸✉️", "medium": "🌸📩", "hard": "🌺💌" },
    "acceptedAnswers": ["Phool Tumhe Bheja Hai", "Phool Tumhe Bheja Hai Khat Mein", "फूल तुम्हें भेजा है ख़त में"],
    "activeDifficulty": "${params.difficulty}",
    "activeStyle": "direct"
  }
]
`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.7,
      },
    }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => null);
    throw new Error(errorData?.error?.message || `Gemini API request failed (${response.status})`);
  }

  const raw = await response.json();
  const jsonText = raw.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!jsonText) {
    throw new Error('Gemini API returned an empty response.');
  }

  try {
    const parsed = JSON.parse(jsonText);
    const puzzles: EmojiPuzzle[] = Array.isArray(parsed) ? parsed : (parsed.puzzles || []);
    
    return puzzles.map((p, index) => ({
      ...p,
      id: params.entries[index]?.id || p.id || `puzzle-${index}`,
      sourceText: params.entries[index]?.songText || p.songTitle,
      activeDifficulty: params.difficulty,
      activeStyle: p.activeStyle || 'direct',
    }));
  } catch (err) {
    console.error('Failed to parse Gemini output:', jsonText);
    throw new Error('Could not parse Gemini response into emoji puzzles.');
  }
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
  if (puzzle.activeDifficulty === 'easy') return puzzle.variants?.easy || puzzle.directEmojis;
  if (puzzle.activeDifficulty === 'hard') return puzzle.variants?.hard || puzzle.creativeEmojis;
  return puzzle.variants?.medium || puzzle.directEmojis;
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
