import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { EmojiPuzzle } from '../types.ts';
import {
  MAX_EMOJI_COUNT,
  MIN_EMOJI_COUNT,
  extractEmojis,
  validateDifficultyVariants,
  validateEmojiSequence,
  validateLanguageConsistency,
  validatePuzzleQuality,
  validateSongRelevance,
  validateWordMappings,
} from './emojiPuzzleValidator.ts';

function makeValidHindiPuzzle(overrides: Partial<EmojiPuzzle> = {}): EmojiPuzzle {
  return {
    id: 'song-hi-1',
    songTitle: 'फूल तुम्हें भेजा है ख़त में',
    artist: 'Lata Mangeshkar & Mukesh',
    movie: 'Saraswatichandra',
    language: 'hindi',
    directEmojis: '🌸👉📩💌✉️',
    creativeEmojis: '🌹👉📬💌🖋️',
    variants: {
      easy: '🌸👉📩💌✉️',
      medium: '🌹👉📨💌',
      hard: '💐📬🖋️',
    },
    emojiSequence: ['🌸', '👉', '📩', '💌', '✉️'],
    wordMappings: [
      { emoji: '🌸', word: 'फूल' },
      { emoji: '👉', word: 'तुम्हें' },
      { emoji: '📩', word: 'भेजा है' },
      { emoji: '💌', word: 'ख़त' },
      { emoji: '✉️', word: 'में / पत्र' },
    ],
    activeDifficulty: 'easy',
    activeStyle: 'direct',
    acceptedVariations: ['फूल तुम्हें भेजा है ख़त में', 'Phool Tumhe Bheja Hai Khat Mein'],
    hintArtistOrMovie: 'Saraswatichandra · Lata Mangeshkar & Mukesh',
    distractors: ['लग जा गले', 'चंदा है तू, मेरा सूरज है तू', 'सूरज हुआ मद्धम'],
    emojiExplanation: 'फूल (🌸) तुम्हें (👉) भेजा है (📩) ख़त (💌) में (✉️) in exact song order.',
    sourceType: 'verified_title',
    qualityStatus: 'approved',
    sourceText: 'फूल तुम्हें भेजा है ख़त में',
    ...overrides,
  };
}

describe('Emoji count rules (strictly 3–6 emojis)', () => {
  it('accepts valid 3 to 6 emoji sequences including directional arrows, keycaps, flags, and ZWJ', () => {
    assert.equal(extractEmojis('🤗❤️👩').length, MIN_EMOJI_COUNT);
    assert.equal(extractEmojis('🌸👉📩💌✉️').length, 5);
    assert.equal(extractEmojis('4️⃣4️⃣🚗💍💃🕺').length, MAX_EMOJI_COUNT);

    const res3 = validateEmojiSequence('🤗❤️👩', { songTitle: 'लग जा गले' });
    assert.equal(res3.isValid, true);
    assert.equal(res3.emojiCount, 3);

    const res5 = validateEmojiSequence('🌸👉📩💌✉️', { songTitle: 'फूल तुम्हें भेजा है ख़त में' });
    assert.equal(res5.isValid, true);
    assert.equal(res5.emojiCount, 5);

    const res6 = validateEmojiSequence('4️⃣4️⃣🚗💍💃🕺', { songTitle: 'ચાર ચાર બંગડી' });
    assert.equal(res6.isValid, true);
    assert.equal(res6.emojiCount, 6);
  });

  it('rejects puzzles with fewer than 3 emojis (0, 1, or 2)', () => {
    assert.equal(validateEmojiSequence('', { songTitle: 'लग जा गले' }).isValid, false);
    assert.equal(validateEmojiSequence('🌸', { songTitle: 'फूल तुम्हें भेजा है ख़त में' }).isValid, false);
    const twoEmoji = validateEmojiSequence('🕶️💃', { songTitle: 'काला चश्मा' });
    assert.equal(twoEmoji.isValid, false);
    assert.ok(twoEmoji.issues.some((i) => i.includes('Too few emojis')));
  });

  it('rejects puzzles with more than 6 emojis', () => {
    const sevenEmoji = validateEmojiSequence('🌸👉📩💌✉️❤️🌹', {
      songTitle: 'फूल तुम्हें भेजा है ख़त में',
    });
    assert.equal(sevenEmoji.isValid, false);
    assert.equal(sevenEmoji.emojiCount, 7);
    assert.ok(sevenEmoji.issues.some((i) => i.includes('Too many emojis')));
  });

  it('rejects non-emoji letters or numbers mixed into emoji sequences', () => {
    const mixed = validateEmojiSequence('🌸👉 Khat 💌', { songTitle: 'फूल तुम्हें भेजा है ख़त में' });
    assert.equal(mixed.isValid, false);
    assert.ok(mixed.issues.some((i) => i.includes('non-emoji')));
  });
});

describe('Word-to-emoji mapping, language integrity, and anti-generic rules', () => {
  it('validates 1-to-1 sequential wordMappings in original language', () => {
    const puzzle = makeValidHindiPuzzle();
    const res = validateWordMappings(puzzle.emojiSequence, puzzle.wordMappings, 'hindi');
    assert.equal(res.isValid, true);

    // Out-of-order mapping should fail
    const outOfOrder = validateWordMappings(
      ['🌸', '👉', '📩', '💌', '✉️'],
      [
        { emoji: '💌', word: 'ख़त' },
        { emoji: '🌸', word: 'फूल' },
        { emoji: '👉', word: 'तुम्हें' },
        { emoji: '📩', word: 'भेजा है' },
        { emoji: '✉️', word: 'में' },
      ],
      'hindi'
    );
    assert.equal(outOfOrder.isValid, false);
    assert.ok(outOfOrder.issues.some((i) => i.includes('out of order')));

    // Generic filler mapping ("vibe") should fail
    const genericWord = validateWordMappings(
      ['🌸', '👉', '💌'],
      [
        { emoji: '🌸', word: 'फूल' },
        { emoji: '👉', word: 'vibe' },
        { emoji: '💌', word: 'ख़त' },
      ],
      'hindi'
    );
    assert.equal(genericWord.isValid, false);
  });

  it('enforces language consistency and rejects cross-language script leaks', () => {
    assert.equal(validateLanguageConsistency('Yellow Submarine', 'english').isValid, true);
    assert.equal(validateLanguageConsistency('फूल तुम्हें भेजा है ख़त में', 'english').isValid, false);
    assert.equal(validateLanguageConsistency('પંખીડા ઓ પંખીડા', 'hindi').isValid, false);
    assert.equal(validateLanguageConsistency('लग जा गले', 'gujarati').isValid, false);

    // English mappings containing Devanagari must fail
    const badEnglishMappings = validateWordMappings(
      ['💛', '🚤', '🌊'],
      [
        { emoji: '💛', word: 'पीला' },
        { emoji: '🚤', word: 'Submarine' },
        { emoji: '🌊', word: 'Sea' },
      ],
      'english'
    );
    assert.equal(badEnglishMappings.isValid, false);
  });

  it('rejects generic decorative love/music soup and obscure specialist emojis', () => {
    const genericSoup = validateEmojiSequence('❤️✨🎵🎉', { songTitle: 'छैया छैया' });
    assert.equal(genericSoup.isValid, false);

    const obscure = validateEmojiSequence('⚗️♑🀄', { songTitle: 'Yellow Submarine' });
    assert.equal(obscure.isValid, false);
    assert.ok(obscure.issues.some((i) => i.toLowerCase().includes('obscure')));
  });

  it('validates concrete visual relevance across Hindi, Gujarati, and English titles', () => {
    assert.equal(validateSongRelevance('🌸👉📩💌✉️', 'फूल तुम्हें भेजा है ख़त में').isRelevant, true);
    assert.equal(validateSongRelevance('🌙❤️👶☀️', 'चंदा है तू, मेरा सूरज है तू').isRelevant, true);
    assert.equal(validateSongRelevance('🤗❤️👩', 'लग जा गले').isRelevant, true);
    assert.equal(validateSongRelevance('🐦✈️🛕💃', 'પંખીડા ઓ પંખીડા').isRelevant, true);
    assert.equal(validateSongRelevance('💛🚤🌊', 'Yellow Submarine').isRelevant, true);
    assert.equal(validateSongRelevance('👁️👉🐯', 'Eye of the Tiger').isRelevant, true);

    // Missing obvious literal word visual fails relevance
    assert.equal(validateSongRelevance('💃🕺🥳', 'काला चश्मा').isRelevant, false);
    assert.equal(validateSongRelevance('💃🎤🎉', 'Yellow Submarine').isRelevant, false);
  });
});

describe('Difficulty differentiation & quality report', () => {
  it('approves a complete word-to-emoji puzzle with distinct Easy, Medium, and Hard variants', () => {
    const report = validatePuzzleQuality(makeValidHindiPuzzle());
    assert.equal(report.isValid, true);
    assert.equal(report.severity, 'pass');
    assert.ok(report.score >= 90);
  });

  it('rejects identical Easy, Medium, and Hard difficulty variants', () => {
    const identical = makeValidHindiPuzzle({
      variants: {
        easy: '🌸👉📩💌✉️',
        medium: '🌸👉📩💌✉️',
        hard: '🌸👉📩💌✉️',
      },
    });
    assert.equal(validateDifficultyVariants(identical).isValid, false);
    const report = validatePuzzleQuality(identical);
    assert.equal(report.isValid, false);
    assert.equal(report.severity, 'reject');
  });
});
