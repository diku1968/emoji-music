import { Type } from '@google/genai';
import type {
  DifficultyLevel,
  EmojiPuzzle,
  EmojiWordMapping,
  LanguageOption,
  PuzzleQualityStatus,
  PuzzleSourceType,
  SongLanguage,
  SongTextEntry,
} from '../types.ts';
import {
  buildHostQualityWarning,
  buildRegenerationCritique,
  compactEmojiString,
  extractEmojis,
  validatePuzzleQuality,
  type PuzzleQualityReport,
} from './emojiPuzzleValidator.ts';

export interface RawAiPuzzleItem {
  songId: string;
  language?: string;
  songTitle: string;
  singer: string;
  movie: string;
  emojiSequence: string[];
  wordMappings: EmojiWordMapping[];
  directEmojis: string;
  creativeEmojis: string;
  easyEmojis: string;
  mediumEmojis: string;
  hardEmojis: string;
  acceptedVariations: string[];
  hintArtistOrMovie: string;
  distractors: string[];
  answerExplanation: string;
  sourceType: PuzzleSourceType;
  confidence?: 'high' | 'medium' | 'low';
  reviewNote?: string;
}

export const RAW_PUZZLE_RESPONSE_SCHEMA = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      songId: { type: Type.STRING },
      language: {
        type: Type.STRING,
        description: 'Original song language: "Hindi", "Gujarati", or "English".',
      },
      songTitle: {
        type: Type.STRING,
        description:
          'Song title in its original language script (Hindi Devanagari for Hindi, Gujarati script for Gujarati, English for English). Never translate into another language.',
      },
      singer: {
        type: Type.STRING,
        description:
          'Original singer name ONLY if verified/known or supplied by host; otherwise "Unknown / Custom". Never fabricate singer names.',
      },
      movie: {
        type: Type.STRING,
        description: 'Original movie or album name if verified, otherwise "".',
      },
      emojiSequence: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Array of 3 to 6 single emojis in the exact original song word sequence.',
      },
      wordMappings: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            emoji: { type: Type.STRING },
            word: {
              type: Type.STRING,
              description:
                'The exact song title word or short phrase (in the song original language) represented by this emoji.',
            },
          },
          required: ['emoji', 'word'],
        },
        description:
          '3 to 6 sequential emoji-to-word mappings matching emojiSequence 1-to-1 in original song word order.',
      },
      directEmojis: {
        type: Type.STRING,
        description: '3 to 6 sequential word-to-emoji clues matching emojiSequence (emojis only, zero letters).',
      },
      creativeEmojis: {
        type: Type.STRING,
        description: '3 to 6 visually clever emojis still directly anchored to the actual song words/scenes.',
      },
      easyEmojis: {
        type: Type.STRING,
        description: '3 to 6 direct word-for-word emojis of the actual song title in sequence; zero complicated wordplay.',
      },
      mediumEmojis: {
        type: Type.STRING,
        description: '3 to 6 emojis mixing direct title words with simple visual/verified lyric clues.',
      },
      hardEmojis: {
        type: Type.STRING,
        description: '3 to 6 indirect but meaningful emoji combinations representing original song words.',
      },
      acceptedVariations: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description:
          '4 to 7 accepted answer spellings including original script, host text, and phonetic/Romanized spellings.',
      },
      hintArtistOrMovie: { type: Type.STRING },
      distractors: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Exactly 3 plausible decoy song titles in the same language category.',
      },
      answerExplanation: {
        type: Type.STRING,
        description:
          'One concise sentence (max 140 chars) explaining how the emoji sequence represents the original song words in order.',
      },
      sourceType: {
        type: Type.STRING,
        description: '"verified_title", "host_lyrics", or "custom_text".',
      },
      confidence: {
        type: Type.STRING,
        description: '"high", "medium", or "low".',
      },
      reviewNote: {
        type: Type.STRING,
        description: 'Empty string if high/medium confidence; short note for the host only if low confidence.',
      },
    },
    required: [
      'songId',
      'language',
      'songTitle',
      'singer',
      'movie',
      'emojiSequence',
      'wordMappings',
      'directEmojis',
      'creativeEmojis',
      'easyEmojis',
      'mediumEmojis',
      'hardEmojis',
      'acceptedVariations',
      'hintArtistOrMovie',
      'distractors',
      'answerExplanation',
      'sourceType',
      'confidence',
      'reviewNote',
    ],
  },
};

export const EMOJI_QUIZ_SYSTEM_INSTRUCTION = `You are a precision Word-to-Emoji Song Puzzle Designer for Hindi, Gujarati, and English music quizzes.

THIS IS A WORD-TO-EMOJI SONG IDENTIFICATION GAME — NOT A GENERIC VIBE/MOOD QUIZ.
Players must identify the exact original song by reading the emojis in sequence word-by-word.

MANDATORY RULES:
1. ORIGINAL WORD-TO-EMOJI MAPPING (PRIORITY ORDER):
   - Priority 1: Exact words from the song title in their original word order.
   - Priority 2: Important words from host-supplied lyrics (only if the host supplied lyrics).
   - Priority 3: Memorable objects, characters, or actions directly mentioned in the song.
   - Maintain the original song word sequence wherever possible.
   - Use arrows/pointing emojis (👉, ➡️, ⬆️, ⬇️) ONLY when they directly represent a word like "तुम्हें" / "to" / "comes" and improve word readability.
2. STRICT EMOJI COUNT & CLEANLINESS:
   - Minimum 3 emojis, maximum 6 emojis (3–6) in EVERY variant (emojiSequence, directEmojis, creativeEmojis, easyEmojis, mediumEmojis, hardEmojis).
   - Common Unicode emojis ONLY — zero letters, words, punctuation, or obscure specialist symbols.
   - NO random decorative emojis (✨, 🎉, 🎵, 🎶, 💫, ❤️) unless directly mapped to an actual word in the song.
   - Every single emoji in emojiSequence MUST have a 1-to-1 entry in wordMappings with the exact mapped word/phrase in the song's original language.
3. THREE DIFFICULTY LEVELS (MUST BE DISTINCT):
   - easyEmojis (3–6 emojis): Direct literal emojis for the actual song title words in original order. Fast to recognize, no complicated wordplay.
   - mediumEmojis (3–6 emojis): Direct title words combined with simple visual interpretation or verified short clues.
   - hardEmojis (3–6 emojis): Indirect, clever emoji combinations of original song words without losing the real connection to the song.
4. THREE ORIGINAL LANGUAGE CATEGORIES (NEVER TRANSLATE LYRICS ACROSS LANGUAGES):
   - Hindi: Song title in Hindi Devanagari (if host wrote Hindi/Hinglish for a known Hindi song), wordMappings in Hindi, Hindi answer reveal (also include phonetic Hinglish in acceptedVariations).
   - Gujarati: Song title in Gujarati script (if host wrote Gujarati/Romanized Gujarati for a known Gujarati song), wordMappings in Gujarati, Gujarati answer reveal (also include Romanized Gujarati in acceptedVariations).
   - English: Song title in English, wordMappings in English, English answer reveal.
   - NEVER translate one language's lyrics into another language and pretend they are original lyrics.
5. COPYRIGHT, LYRICS & SINGER INTEGRITY:
   - NEVER display or generate complete copyrighted lyrics. Use only song titles and short word-level clues.
   - NEVER invent lyrics or falsely attribute words to a song. If only the title is available, set sourceType to "verified_title" and derive clues strictly from the song title.
   - NEVER fabricate singer names. Use the verified original singer or host-supplied singer, or "Unknown / Custom" if unsure.
   - If the song text is ambiguous or unrecognized so a clean word-to-emoji mapping is uncertain, set confidence to "low" and explain briefly in reviewNote.

Return strictly valid JSON matching the schema.`;

export interface PromptBuildParams {
  entries: SongTextEntry[];
  difficulty: DifficultyLevel;
  language: LanguageOption;
  rerollFeedback?: string;
  preserveSongTitles?: boolean;
  critiqueBySongId?: Map<string, string>;
  existingEmojiSignatures?: string[];
}

export function buildPuzzleGenerationPrompt(params: PromptBuildParams): string {
  const {
    entries,
    difficulty,
    language,
    rerollFeedback,
    preserveSongTitles,
    critiqueBySongId,
    existingEmojiSignatures,
  } = params;

  const songListText = entries
    .map((entry, i) => {
      const critique = critiqueBySongId?.get(entry.id);
      return [
        `${i + 1}. id="${entry.id}" | category="${entry.language.toUpperCase()}" | hostSongText="${entry.songText}" | hostNote="${entry.artistOrMovie || ''}"`,
        critique ? `   -> PREVIOUS ATTEMPT REJECTED. FIX THIS: ${critique}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n');

  const avoidListBlock =
    existingEmojiSignatures && existingEmojiSignatures.length > 0
      ? `\nAlready used in other rounds of this quiz (do NOT repeat the same emoji pattern):\n${existingEmojiSignatures
          .slice(0, 20)
          .map((sig) => `- ${sig}`)
          .join('\n')}\n`
      : '';

  return `Generate original word-to-emoji song identification puzzles for these ${entries.length} song(s).
Selected Language Category: ${language} | Target Game Difficulty: ${difficulty}.
${preserveSongTitles ? 'IMPORTANT: Keep songTitle IDENTICAL to hostSongText — do NOT change or rename the song.\n' : ''}${
    rerollFeedback ? `Special host instruction: ${rerollFeedback}\n` : ''
  }${avoidListBlock}
ILLUSTRATIVE WORD-TO-EMOJI EXAMPLES (Maintain word sequence, 3–6 emojis, exact wordMappings):

A. HINDI EXAMPLES:
1) Song: "फूल तुम्हें भेजा है ख़त में"
   - emojiSequence: ["🌸", "👉", "📩", "💌", "✉️"]
   - wordMappings: [{"emoji":"🌸","word":"फूल"}, {"emoji":"👉","word":"तुम्हें"}, {"emoji":"📩","word":"भेजा है"}, {"emoji":"💌","word":"ख़त"}, {"emoji":"✉️","word":"में / पत्र"}]
   - easyEmojis: "🌸👉📩💌✉️" | mediumEmojis: "🌹👉📨💌" | hardEmojis: "💐📬🖋️"
2) Song: "चंदा है तू, मेरा सूरज है तू"
   - emojiSequence: ["🌙", "❤️", "👶", "☀️"]
   - wordMappings: [{"emoji":"🌙","word":"चंदा"}, {"emoji":"❤️","word":"मेरा प्यार"}, {"emoji":"👶","word":"तू"}, {"emoji":"☀️","word":"सूरज"}]
   - easyEmojis: "🌙❤️👶☀️" | mediumEmojis: "🌕👶🌞❤️" | hardEmojis: "🌃🤱🌅"
3) Song: "लग जा गले"
   - emojiSequence: ["🤗", "❤️", "👩"]
   - wordMappings: [{"emoji":"🤗","word":"लग जा"}, {"emoji":"❤️","word":"गले मिलने का प्यार"}, {"emoji":"👩","word":"प्रिय व्यक्ति"}]
   - easyEmojis: "🤗❤️👩" | mediumEmojis: "🫂👩🌙" | hardEmojis: "🤝🌙⏳"

B. GUJARATI EXAMPLES:
1) Song: "પંખીડા ઓ પંખીડા"
   - emojiSequence: ["🐦", "✈️", "🛕", "💃"]
   - wordMappings: [{"emoji":"🐦","word":"પંખીડા"}, {"emoji":"✈️","word":"ઊડીને જા"}, {"emoji":"🛕","word":"પાવાગઢ / મંદિર"}, {"emoji":"💃","word":"ગરબા"}]
   - easyEmojis: "🐦✈️🛕💃" | mediumEmojis: "🕊️💨🥁💃" | hardEmojis: "🪶⛰️🥁"
2) Song: "ચાંદ ને કહો"
   - emojiSequence: ["🌙", "👉", "🗣️", "🌌"]
   - wordMappings: [{"emoji":"🌙","word":"ચાંદ"}, {"emoji":"👉","word":"ને"}, {"emoji":"🗣️","word":"કહો"}, {"emoji":"🌌","word":"રાત / આકાશ"}]
   - easyEmojis: "🌙👉🗣️" | mediumEmojis: "🌕🗣️🌃" | hardEmojis: "🌛💬⏳"

C. ENGLISH EXAMPLES:
1) Song: "Yellow Submarine"
   - emojiSequence: ["💛", "🚤", "🌊"]
   - wordMappings: [{"emoji":"💛","word":"Yellow"}, {"emoji":"🚤","word":"Submarine"}, {"emoji":"🌊","word":"Under the sea"}]
   - easyEmojis: "💛🚤🌊" | mediumEmojis: "🟡🚢🤿🌊" | hardEmojis: "🍋⚓🫧"
2) Song: "Fly Me to the Moon"
   - emojiSequence: ["✈️", "🙋", "👉", "🌙"]
   - wordMappings: [{"emoji":"✈️","word":"Fly"}, {"emoji":"🙋","word":"Me"}, {"emoji":"👉","word":"to the"}, {"emoji":"🌙","word":"Moon"}]
   - easyEmojis: "✈️🙋👉🌙" | mediumEmojis: "🕊️🙋🚀🌕" | hardEmojis: "🪽🌌🪐"

BAD EXAMPLES (NEVER GENERATE):
- BAD: "❤️✨🎵🎉" (random decorative love/music emojis unrelated to words)
- BAD: "🌸💫" (fewer than 3 emojis)
- BAD: Translating a Hindi song's wordMappings into English or Gujarati.

Host Song Entries:
${songListText}

For EVERY entry:
1. Keep language strictly aligned with its category (Hindi, Gujarati, or English). Never translate original song words into another language.
2. Read the exact song title (and any host-provided text). Never invent lyrics or quote full lyrics.
3. Produce 3–6 emojis in emojiSequence + exact 1-to-1 sequential wordMappings matching the original song words.
4. Set directEmojis equal to emojiSequence joined (no spaces). Make easyEmojis direct literal title words, mediumEmojis title + visual clue, hardEmojis indirect but clearly connected to the original song words, creativeEmojis visually fun yet grounded.
5. Provide verified singer (or host-supplied singer, or "Unknown / Custom" — NEVER fabricate), acceptedVariations (original script + Romanized phonetic spellings), concise hintArtistOrMovie, 3 same-language distractors, concise answerExplanation, sourceType, confidence, and reviewNote.
6. Keep songId IDENTICAL to the input id.`;
}

function normalizeLanguage(rawLang: string | undefined, fallback: SongLanguage): SongLanguage {
  const lower = (rawLang || '').trim().toLowerCase();
  if (lower === 'hindi') return 'hindi';
  if (lower === 'gujarati') return 'gujarati';
  if (lower === 'english') return 'english';
  return fallback;
}

function normalizeSourceType(raw: string | undefined, songText: string): PuzzleSourceType {
  if (raw === 'verified_title' || raw === 'host_lyrics' || raw === 'custom_text') {
    return raw;
  }
  return songText.trim().split(/\s+/).length >= 7 ? 'host_lyrics' : 'verified_title';
}

function mapRawItemToPuzzle(
  entry: SongTextEntry,
  aiItem: RawAiPuzzleItem | undefined,
  assignedDiff: 'easy' | 'medium' | 'hard',
  preserveSongTitle: boolean
): EmojiPuzzle {
  const songLang = entry.language || normalizeLanguage(aiItem?.language, 'hindi');
  const cleanTitle = preserveSongTitle
    ? entry.songText.trim().slice(0, 100)
    : (aiItem?.songTitle || entry.songText).trim().slice(0, 100);

  const accepted = new Set<string>([entry.songText, cleanTitle]);
  if (Array.isArray(aiItem?.acceptedVariations)) {
    for (const v of aiItem.acceptedVariations) {
      if (v && v.trim()) accepted.add(v.trim());
    }
  }

  const rawMappings: EmojiWordMapping[] = Array.isArray(aiItem?.wordMappings)
    ? aiItem.wordMappings
        .map((m) => ({
          emoji: extractEmojis(String(m?.emoji || ''))[0] || '',
          word: String(m?.word || '').trim().slice(0, 60),
        }))
        .filter((m) => m.emoji.length > 0 && m.word.length > 0)
        .slice(0, 6)
    : [];

  const rawSeqFromArray = Array.isArray(aiItem?.emojiSequence)
    ? aiItem.emojiSequence.flatMap((e) => extractEmojis(String(e || ''))).slice(0, 6)
    : [];

  const directFromAi = compactEmojiString(aiItem?.directEmojis || '');
  const emojiSequence =
    rawSeqFromArray.length > 0
      ? rawSeqFromArray
      : rawMappings.length > 0
        ? rawMappings.map((m) => m.emoji)
        : extractEmojis(directFromAi);

  const directClean = emojiSequence.length > 0 ? emojiSequence.join('') : directFromAi;
  const creativeClean = compactEmojiString(aiItem?.creativeEmojis || '');
  const easyClean = compactEmojiString(aiItem?.easyEmojis || '') || directClean;
  const mediumClean = compactEmojiString(aiItem?.mediumEmojis || '') || creativeClean || directClean;
  const hardClean = compactEmojiString(aiItem?.hardEmojis || '') || creativeClean;

  // Keep wordMappings synchronized with emojiSequence when present
  const wordMappings: EmojiWordMapping[] =
    rawMappings.length > 0 ? rawMappings : [];

  const distractors =
    Array.isArray(aiItem?.distractors) && aiItem.distractors.length >= 3
      ? aiItem.distractors
          .map((d) => String(d).trim())
          .filter((d) => d && d.toLowerCase() !== cleanTitle.toLowerCase())
          .slice(0, 3)
      : [];

  const fallbackDecoys =
    songLang === 'gujarati'
      ? ['ચોગાડા તારા', 'ખલાસી', 'વ્હાલમ આવો ને', 'ચાંદ ને કહો']
      : songLang === 'english'
        ? ['Yellow Submarine', 'Dancing Queen', 'Purple Rain', 'Rocket Man']
        : ['लग जा गले', 'सूरज हुआ मद्धम', 'काला चश्मा', 'छैया छैया'];

  for (const decoy of fallbackDecoys) {
    if (distractors.length >= 3) break;
    if (
      decoy.toLowerCase() !== cleanTitle.toLowerCase() &&
      !distractors.some((d) => d.toLowerCase() === decoy.toLowerCase())
    ) {
      distractors.push(decoy);
    }
  }

  return {
    id: entry.id,
    songTitle: cleanTitle,
    artist: (aiItem?.singer || entry.artistOrMovie || 'Unknown / Custom').slice(0, 80),
    movie: (aiItem?.movie || '').slice(0, 80),
    language: songLang,
    directEmojis: directClean,
    creativeEmojis: creativeClean,
    variants: {
      easy: easyClean,
      medium: mediumClean,
      hard: hardClean,
    },
    emojiSequence,
    wordMappings,
    activeDifficulty: assignedDiff,
    activeStyle: 'direct',
    acceptedVariations: [...accepted].slice(0, 8),
    hintArtistOrMovie: (
      aiItem?.hintArtistOrMovie ||
      entry.artistOrMovie ||
      `Popular ${songLang.charAt(0).toUpperCase() + songLang.slice(1)} Song`
    ).slice(0, 80),
    distractors: distractors.slice(0, 3),
    emojiExplanation: (
      aiItem?.answerExplanation || `The emojis map the original song words of "${cleanTitle}" in sequence.`
    ).slice(0, 160),
    sourceType: normalizeSourceType(aiItem?.sourceType, entry.songText),
    qualityStatus: 'approved',
    sourceText: entry.songText,
  };
}

export interface GenerateValidatedPuzzlesParams {
  entries: SongTextEntry[];
  difficulty: DifficultyLevel;
  language: LanguageOption;
  rerollFeedback?: string;
  preserveSongTitles?: boolean;
  maxRepairPasses?: number;
  callModel: (prompt: string) => Promise<RawAiPuzzleItem[]>;
}

export interface ValidatedGenerationResult {
  puzzles: EmojiPuzzle[];
  regeneratedSongIds: string[];
  warningCount: number;
}

/**
 * Generates word-to-emoji puzzles via the supplied AI model caller, validates every puzzle
 * for 3–6 emojis, sequential wordMappings, language consistency, relevance, and difficulty
 * differentiation, automatically regenerates failing puzzles (up to 2 passes), and flags
 * any remaining uncertain puzzles with qualityStatus = "needs_review" + qualityWarning.
 */
export async function generateValidatedPuzzles(
  params: GenerateValidatedPuzzlesParams
): Promise<ValidatedGenerationResult> {
  const {
    entries,
    difficulty,
    language,
    rerollFeedback,
    preserveSongTitles = false,
    maxRepairPasses = 2,
    callModel,
  } = params;

  const difficultyCycle: Array<'easy' | 'medium' | 'hard'> = ['easy', 'medium', 'hard'];
  const assignedDiffById = new Map<string, 'easy' | 'medium' | 'hard'>();
  entries.forEach((entry, idx) => {
    assignedDiffById.set(
      entry.id,
      difficulty === 'mixed' ? difficultyCycle[idx % 3] : difficulty
    );
  });

  const initialPrompt = buildPuzzleGenerationPrompt({
    entries,
    difficulty,
    language,
    rerollFeedback,
    preserveSongTitles,
  });

  const initialRaw = await callModel(initialPrompt);
  const initialById = new Map(initialRaw.map((item) => [item.songId, item]));

  const bestPuzzleById = new Map<string, EmojiPuzzle>();
  const bestReportById = new Map<string, PuzzleQualityReport>();
  const aiMetaById = new Map<string, { confidence?: string; reviewNote?: string }>();

  const evaluateAll = (candidateMap: Map<string, EmojiPuzzle>) => {
    const ordered = entries
      .map((e) => candidateMap.get(e.id))
      .filter((p): p is EmojiPuzzle => Boolean(p));

    const reports = new Map<string, PuzzleQualityReport>();
    for (const entry of entries) {
      const puzzle = candidateMap.get(entry.id);
      if (!puzzle) continue;
      const priorPuzzles = ordered.slice(0, ordered.findIndex((p) => p.id === entry.id));
      reports.set(
        entry.id,
        validatePuzzleQuality(puzzle, {
          sourceText: entry.songText,
          existingPuzzles: priorPuzzles,
        })
      );
    }
    return reports;
  };

  entries.forEach((entry, idx) => {
    const rawItem = initialById.get(entry.id) ?? initialRaw[idx];
    const puzzle = mapRawItemToPuzzle(
      entry,
      rawItem,
      assignedDiffById.get(entry.id) || 'medium',
      preserveSongTitles
    );
    bestPuzzleById.set(entry.id, puzzle);
    aiMetaById.set(entry.id, {
      confidence: rawItem?.confidence,
      reviewNote: rawItem?.reviewNote,
    });
  });

  const initialReports = evaluateAll(bestPuzzleById);
  for (const [id, report] of initialReports.entries()) {
    bestReportById.set(id, report);
  }

  const regeneratedSet = new Set<string>();

  for (let pass = 0; pass < maxRepairPasses; pass++) {
    const failedEntries = entries.filter((entry) => {
      const report = bestReportById.get(entry.id);
      return !report || report.severity === 'reject';
    });

    if (failedEntries.length === 0) break;

    const critiqueBySongId = new Map<string, string>();
    for (const entry of failedEntries) {
      const report = bestReportById.get(entry.id);
      if (report) {
        critiqueBySongId.set(entry.id, buildRegenerationCritique(report));
      }
      regeneratedSet.add(entry.id);
    }

    const passingSignatures = entries
      .filter((e) => bestReportById.get(e.id)?.isValid)
      .map((e) => {
        const p = bestPuzzleById.get(e.id);
        return p ? `${p.songTitle}: ${p.directEmojis}` : '';
      })
      .filter(Boolean);

    const repairPrompt = buildPuzzleGenerationPrompt({
      entries: failedEntries,
      difficulty,
      language,
      rerollFeedback,
      preserveSongTitles: true,
      critiqueBySongId,
      existingEmojiSignatures: passingSignatures,
    });

    let repairedRaw: RawAiPuzzleItem[];
    try {
      repairedRaw = await callModel(repairPrompt);
    } catch (repairErr) {
      console.warn('Automatic puzzle repair pass failed; flagging puzzles for host review:', repairErr);
      break;
    }

    const repairedById = new Map(repairedRaw.map((item) => [item.songId, item]));
    const candidateMap = new Map(bestPuzzleById);

    failedEntries.forEach((entry, idx) => {
      const rawItem = repairedById.get(entry.id) ?? repairedRaw[idx];
      if (!rawItem) return;
      const repairedPuzzle = mapRawItemToPuzzle(
        entry,
        rawItem,
        assignedDiffById.get(entry.id) || 'medium',
        preserveSongTitles
      );
      candidateMap.set(entry.id, repairedPuzzle);
      aiMetaById.set(entry.id, {
        confidence: rawItem.confidence,
        reviewNote: rawItem.reviewNote,
      });
    });

    const repairedReports = evaluateAll(candidateMap);

    for (const entry of failedEntries) {
      const prevReport = bestReportById.get(entry.id);
      const nextReport = repairedReports.get(entry.id);
      const nextPuzzle = candidateMap.get(entry.id);
      if (nextPuzzle && nextReport && (!prevReport || nextReport.score >= prevReport.score)) {
        bestPuzzleById.set(entry.id, nextPuzzle);
        bestReportById.set(entry.id, nextReport);
      }
    }
  }

  let warningCount = 0;
  const finalPuzzles: EmojiPuzzle[] = entries.map((entry) => {
    const puzzle = bestPuzzleById.get(entry.id)!;
    const report = bestReportById.get(entry.id)!;
    const meta = aiMetaById.get(entry.id);

    const needsReview =
      report.severity === 'reject' ||
      meta?.confidence === 'low' ||
      (report.severity === 'warning' && report.score < 85);

    const qualityStatus: PuzzleQualityStatus = needsReview ? 'needs_review' : 'approved';

    if (needsReview) {
      warningCount++;
      return {
        ...puzzle,
        qualityStatus,
        qualityScore: report.score,
        qualityWarning: buildHostQualityWarning(report, meta?.reviewNote),
      };
    }

    return {
      ...puzzle,
      qualityStatus,
      qualityScore: report.score,
    };
  });

  return {
    puzzles: finalPuzzles,
    regeneratedSongIds: [...regeneratedSet],
    warningCount,
  };
}
