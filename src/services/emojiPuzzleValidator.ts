import type { EmojiPuzzle, EmojiWordMapping, SongLanguage } from '../types.ts';

export const MIN_EMOJI_COUNT = 3;
export const MAX_EMOJI_COUNT = 6;

const graphemeSegmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });

const EXTENDED_PICTOGRAPHIC_RE = /\p{Extended_Pictographic}/u;
const REGIONAL_INDICATOR_FLAG_RE = /^[\u{1F1E6}-\u{1F1FF}]{2}$/u;
const KEYCAP_EMOJI_RE = /^[0-9#*]\uFE0F?\u20E3$/u;

const DEVANAGARI_RE = /[\u0900-\u097F]/;
const GUJARATI_RE = /[\u0A80-\u0AFF]/;

export function normalizeEmoji(grapheme: string): string {
  return grapheme.replace(/\uFE0F/g, '');
}

export function isEmojiGrapheme(grapheme: string): boolean {
  const trimmed = grapheme.trim();
  if (!trimmed) return false;
  return (
    EXTENDED_PICTOGRAPHIC_RE.test(trimmed) ||
    REGIONAL_INDICATOR_FLAG_RE.test(trimmed) ||
    KEYCAP_EMOJI_RE.test(trimmed)
  );
}

/**
 * Extracts individual user-perceived emoji graphemes from a string.
 * Accurately handles ZWJ sequences, skin-tone modifiers, flags, keycaps, and variation selectors.
 */
export function extractEmojis(input: string): string[] {
  if (!input || typeof input !== 'string') return [];
  const emojis: string[] = [];
  for (const { segment } of graphemeSegmenter.segment(input)) {
    if (isEmojiGrapheme(segment)) {
      emojis.push(segment);
    }
  }
  return emojis;
}

/**
 * Returns true if the emoji string contains raw letters, words, digits, or punctuation
 * outside of valid emojis and whitespace.
 */
export function hasNonEmojiText(input: string): boolean {
  if (!input || typeof input !== 'string') return false;
  for (const { segment } of graphemeSegmenter.segment(input)) {
    if (!segment.trim()) continue;
    if (!isEmojiGrapheme(segment)) {
      return true;
    }
  }
  return false;
}

/**
 * Compacts an emoji string to clean consecutive emojis without stray letters/spaces.
 */
export function compactEmojiString(input: string): string {
  return extractEmojis(input).join('');
}

/**
 * Random decorative/generic emojis that should NOT be padded onto puzzles
 * unless explicitly justified by an actual word in the song title or lyrics.
 */
export const GENERIC_FILLER_EMOJIS = new Set(
  [
    '✨',
    '🌟',
    '⭐',
    '💫',
    '🎵',
    '🎶',
    '🎼',
    '🎤',
    '🎧',
    '🎹',
    '🎉',
    '🎊',
    '💯',
    '💖',
    '💗',
    '💓',
    '💞',
    '💕',
    '💘',
    '💝',
    '💟',
    '❣',
    '😍',
    '🥰',
    '😘',
    '😊',
    '🌸',
    '🌺',
    '🌷',
    '💐',
    '❤',
    '🔥',
  ].map(normalizeEmoji)
);

/**
 * Pure mood/color/music emojis that cannot carry a puzzle alone
 * without concrete words, objects, actions, characters, or places.
 */
export const MOOD_OR_COLOR_ONLY_EMOJIS = new Set(
  [
    '❤',
    '💔',
    '🧡',
    '💛',
    '💚',
    '💙',
    '💜',
    '🖤',
    '🤍',
    '🤎',
    '💖',
    '💗',
    '💓',
    '💞',
    '💕',
    '💘',
    '🔴',
    '🟠',
    '🟡',
    '🟢',
    '🔵',
    '🟣',
    '⚫',
    '⚪',
    '🟤',
    '✨',
    '💫',
    '🌟',
    '⭐',
    '💭',
    '😢',
    '😭',
    '😔',
    '😞',
    '🥺',
    '😍',
    '🥰',
    '😘',
    '😊',
    '😌',
    '🎵',
    '🎶',
    '🎼',
    '🎉',
    '🎊',
  ].map(normalizeEmoji)
);

/**
 * Obscure, technical, zodiac, mahjong, or specialist emojis that ordinary players cannot decode.
 * Note: directional/pointing emojis like 👉, ➡️, ⬆️, ⬇️ are ALLOWED when improving word meaning.
 */
export const OBSCURE_EMOJIS = new Set(
  [
    '⚗',
    '⚛',
    '☸',
    '✡',
    '🔯',
    '☯',
    '☦',
    '⛎',
    '♈',
    '♉',
    '♊',
    '♋',
    '♌',
    '♍',
    '♎',
    '♏',
    '♐',
    '♑',
    '♒',
    '♓',
    '🀄',
    '🎴',
    '💠',
    '💱',
    '💹',
    '〰',
    '➰',
    '➿',
    '〽',
    '✳',
    '✴',
    '❇',
    '🈳',
    '🈂',
    '🈷',
    '🈶',
    '🈯',
    '🉐',
    '🈹',
    '🈚',
    '🈲',
    '🉑',
    '🈸',
    '🈴',
    '㊗',
    '㊙',
    '🈺',
    '🈵',
    '🪯',
    '🧬',
    '🧫',
    '🧪',
    '🧮',
    '🩻',
    '🪪',
    '🗜',
    '⚙',
    '📡',
    '🪫',
    '♾',
    '⚜',
    '📛',
    '🔰',
  ].map(normalizeEmoji)
);

interface LiteralEmojiJustification {
  pattern: RegExp;
  allowedEmojis: string[];
}

const LITERAL_GENERIC_JUSTIFICATIONS: LiteralEmojiJustification[] = [
  {
    pattern:
      /\b(dil|dhadkan|heart|pyar|pyaar|ishq|prem|mohabbat|chahat|love|gale|mera|vhalam|valam|saybo)\b|दिल|प्यार|इश्क़|प्रेम|गले|मेरा|દિલ|પ્રેમ|હૈયું|વ્હાલમ|સાયબો/i,
    allowedEmojis: ['❤', '💔', '💖', '💕', '💘'],
  },
  {
    pattern: /\b(phool|phoolon|gulab|pushpa|kamal|flower|rose)\b|फूल|गुलाब|ફૂલ|ગુલાબ/i,
    allowedEmojis: ['🌸', '🌺', '🌷', '💐', '🌹'],
  },
  {
    pattern: /\b(taara|taare|taaron|sitare|sitara|star|stars|chamak|tara|firework)\b|तारा|तारे|सितारे|તારા|તારો/i,
    allowedEmojis: ['⭐', '🌟', '✨'],
  },
  {
    pattern: /\b(geet|gaana|sangeet|sur|dhun|raag|tarana|song|music|mehfil|sing)\b|गीत|गाना|संगीत|ગીત|સંગીત/i,
    allowedEmojis: ['🎵', '🎶', '🎤', '🎼'],
  },
  {
    pattern: /\b(kala|kaala|kali|kaali|black|shyam)\b|काला|काली|કાળા|કાળો|કાળી/i,
    allowedEmojis: ['🖤', '⚫', '⬛'],
  },
  {
    pattern: /\b(kesariya|kesar|saffron|narangi|orange|gerua)\b|केसरिया|કેસરિયા|કેસરી/i,
    allowedEmojis: ['🧡', '🟠', '🟧'],
  },
  {
    pattern: /\b(lal|laal|sindoor|red)\b|लाल|લાલ/i,
    allowedEmojis: ['❤', '🔴', '🟥'],
  },
  {
    pattern: /\b(yellow|peela|pila|sona|gold|golden)\b|पीला|सोना|પીળા|સોના/i,
    allowedEmojis: ['💛', '🟡', '🌟'],
  },
  {
    pattern: /\b(purple|baingani)\b|बैंगनी|જાંબલી/i,
    allowedEmojis: ['💜', '🟣', '🟪'],
  },
  {
    pattern: /\b(aag|shola|angara|fire|flame|firework)\b|आग|અગ્નિ|આગ/i,
    allowedEmojis: ['🔥', '🎆', '🎇'],
  },
  {
    pattern: /\b(party|celebrate|festival|jashn|garba|chogada)\b|जश्न|ગરબા|ચોગાડા/i,
    allowedEmojis: ['🎉', '🎊'],
  },
];

interface VisualAnchorRule {
  label: string;
  pattern: RegExp;
  expectedEmojis: string[];
}

/**
 * Word-level visual anchors across Hindi, Gujarati, and English song titles/lyrics.
 * Verifies that literal words in the song title are directly represented in the Easy/Direct puzzle.
 */
export const SONG_VISUAL_ANCHORS: VisualAnchorRule[] = [
  {
    label: 'flower/phool',
    pattern: /\b(phool|phoolon|flower|rose)\b|फूल|ફૂલ/i,
    expectedEmojis: ['🌸', '🌹', '🌺', '🌷', '🌼', '💐'],
  },
  {
    label: 'letter/khat',
    pattern: /\b(khat|chithi|letter|mail)\b|ख़त|खत|चिट्ठी|પત્ર/i,
    expectedEmojis: ['💌', '✉️', '📩', '📨', '📬', '📝'],
  },
  {
    label: 'hug/gale',
    pattern: /\b(gale|lag\s+ja|hug|embrace)\b|लग\s+जा\s+गले|गले/i,
    expectedEmojis: ['🤗', '🫂', '💑'],
  },
  {
    label: 'sunglasses/chashma',
    pattern: /\b(chashma|chashme|goggles|sunglasses)\b|चश्मा|ચશ્મા/i,
    expectedEmojis: ['🕶', '👓', '😎', '🤓'],
  },
  {
    label: 'sun/suraj',
    pattern: /\b(suraj|sooraj|surya|dhoop|sun|sunshine)\b|सूरज|सूर्य|સૂરજ/i,
    expectedEmojis: ['☀', '🌞', '🌅', '🌇', '🌤', '⛅'],
  },
  {
    label: 'moon/chand',
    pattern: /\b(chand|chaand|chanda|chandi|channa|moon|poonam)\b|चांद|चाँद|चंदा|ચાંદ|પૂનમ/i,
    expectedEmojis: ['🌙', '🌕', '🌛', '🌜', '🌝', '🌚', '🌃'],
  },
  {
    label: 'bird/pankhida',
    pattern: /\b(pankhida|panchhi|parinda|chidiya|kabootar|koyal|bird)\b|पंछी|परिंदा|પંખીડા|પંખી/i,
    expectedEmojis: ['🐦', '🕊', '🦜', '🦅', '🐥', '🐣', '🪽', '🪶'],
  },
  {
    label: 'drum/dhol/nagada',
    pattern: /\b(dhol|dholida|dholi|nagada|nagade|tabla|damru)\b|ढोल|नगाड़ा|ઢોલ|નગાડા|ઢોલીડા/i,
    expectedEmojis: ['🥁', '🪘'],
  },
  {
    label: 'night/raat',
    pattern: /\b(raat|raataan|raatein|shab|night|nisha)\b|रात|रातें|रातां|રાત/i,
    expectedEmojis: ['🌙', '🌃', '🌌', '🌉', '⭐', '🌠', '😴', '🛏'],
  },
  {
    label: 'train/chaiyya',
    pattern: /\b(chaiyya|chhaiya|rail|train)\b|छैया|છૈયા/i,
    expectedEmojis: ['🚂', '🚆', '🚃', '🚄', '🛤'],
  },
  {
    label: 'car/bangdi',
    pattern: /\b(bangdi|audi|car|gaadi)\b|બંગડી|ગાડી/i,
    expectedEmojis: ['🚗', '🚙', '🚘', '🏎', '🚕', '💍', '4️⃣'],
  },
  {
    label: 'rain/barish',
    pattern: /\b(barish|baarish|barsaat|varsad|rimjhim|rain)\b|बारिश|बरसात|વરસાદ/i,
    expectedEmojis: ['🌧', '☔', '☂', '⛈', '💧', '💦'],
  },
  {
    label: 'umbrella',
    pattern: /\b(umbrella|chhatri)\b|छतरी|છત્રી/i,
    expectedEmojis: ['☂', '☔', '⛱'],
  },
  {
    label: 'eye/aankh',
    pattern: /\b(eye|eyes|aankh|aankhon|aankhein|nain|naina)\b|आंख|आँख|नैन|આંખ/i,
    expectedEmojis: ['👀', '👁', '😉'],
  },
  {
    label: 'tiger',
    pattern: /\b(tiger|sher)\b|शेर|વાઘ/i,
    expectedEmojis: ['🐯', '🐅'],
  },
  {
    label: 'submarine',
    pattern: /\b(submarine)\b/i,
    expectedEmojis: ['🚤', '🚢', '⚓', '🌊', '🤿', '⛴', '🛳'],
  },
  {
    label: 'firework/fire',
    pattern: /\b(firework|fire|aag)\b|आग|આગ/i,
    expectedEmojis: ['🎆', '🎇', '🔥', '💥', '🧨'],
  },
  {
    label: 'ring',
    pattern: /\b(ring|angoothi)\b|अंगूठी|વીંટી/i,
    expectedEmojis: ['💍', '⭕', '🔄'],
  },
  {
    label: 'rocket',
    pattern: /\b(rocket)\b/i,
    expectedEmojis: ['🚀'],
  },
  {
    label: 'queen',
    pattern: /\b(queen|rani)\b|रानी|રાણી/i,
    expectedEmojis: ['👑', '👸', '💃'],
  },
  {
    label: 'peacock/mor',
    pattern: /\b(mor|morni|morlo|peacock)\b|मोर|મોર/i,
    expectedEmojis: ['🦚'],
  },
  {
    label: 'sailor/sea/khalasi',
    pattern: /\b(khalasi|dariya|samundar|sagar|boat|sailor|sea|ocean)\b|ખલાસી|દરિયા|સાગર/i,
    expectedEmojis: ['⛵', '🚢', '⚓', '🌊', '🧭', '🛶', '🚤'],
  },
  {
    label: 'star/taare',
    pattern: /\b(taare|taara|taaron|star|stars)\b|तारे|तारा|તારા/i,
    expectedEmojis: ['⭐', '🌟', '✨', '🌠'],
  },
  {
    label: 'earth/zameen',
    pattern: /\b(zameen|dharti|earth|world|duniya)\b|ज़मीन|जमीन|धरती|ધરતી/i,
    expectedEmojis: ['🌍', '🌎', '🌏', '🗺', '🌱'],
  },
];

function getJustifiedGenericSet(songText: string): Set<string> {
  const justified = new Set<string>();
  for (const rule of LITERAL_GENERIC_JUSTIFICATIONS) {
    if (rule.pattern.test(songText)) {
      for (const e of rule.allowedEmojis) {
        justified.add(normalizeEmoji(e));
      }
    }
  }
  return justified;
}

export interface SequenceValidationOptions {
  difficulty?: 'easy' | 'medium' | 'hard';
  style?: 'direct' | 'creative';
  songTitle?: string;
  sourceText?: string;
  wordMappings?: EmojiWordMapping[];
}

export interface SequenceValidationResult {
  isValid: boolean;
  emojiCount: number;
  emojis: string[];
  issues: string[];
  genericCount: number;
  concreteCount: number;
}

export function validateEmojiSequence(
  sequence: string,
  options: SequenceValidationOptions = {}
): SequenceValidationResult {
  const issues: string[] = [];
  const raw = (sequence || '').trim();
  const emojis = extractEmojis(raw);
  const emojiCount = emojis.length;
  const mappingWords = (options.wordMappings || []).map((m) => m.word).join(' ');
  const combinedText = `${options.songTitle || ''} ${options.sourceText || ''} ${mappingWords}`.trim();
  const justifiedGenerics = getJustifiedGenericSet(combinedText);

  if (hasNonEmojiText(raw)) {
    issues.push('Contains non-emoji letters, numbers, or punctuation.');
  }

  if (emojiCount < MIN_EMOJI_COUNT) {
    issues.push(`Too few emojis (${emojiCount}); must have ${MIN_EMOJI_COUNT}–${MAX_EMOJI_COUNT} emojis.`);
  } else if (emojiCount > MAX_EMOJI_COUNT) {
    issues.push(`Too many emojis (${emojiCount}); must have ${MIN_EMOJI_COUNT}–${MAX_EMOJI_COUNT} emojis.`);
  }

  const normalized = emojis.map(normalizeEmoji);
  const uniqueNormalized = new Set(normalized);

  if (emojiCount >= MIN_EMOJI_COUNT && uniqueNormalized.size < 2) {
    issues.push('Repeats a single emoji without variety; use distinct word-to-emoji clues.');
  }

  const obscureFound = emojis.filter((e) => OBSCURE_EMOJIS.has(normalizeEmoji(e)));
  if (obscureFound.length > 0) {
    issues.push(`Uses obscure or specialist emoji(s): ${obscureFound.join(' ')}.`);
  }

  const unjustifiedGeneric = normalized.filter(
    (e) => GENERIC_FILLER_EMOJIS.has(e) && !justifiedGenerics.has(e)
  );
  const allGeneric = emojiCount > 0 && normalized.every((e) => GENERIC_FILLER_EMOJIS.has(e));
  const concreteCount = normalized.filter((e) => !GENERIC_FILLER_EMOJIS.has(e)).length;

  if (emojiCount >= MIN_EMOJI_COUNT) {
    if (allGeneric && unjustifiedGeneric.length > 0) {
      issues.push('Uses only generic decorative/music emojis (✨, 🎉, 🎵, ❤️) without concrete word mappings.');
    } else if (unjustifiedGeneric.length >= 2 || unjustifiedGeneric.length / emojiCount >= 0.5) {
      issues.push('Contains random decorative emojis unrelated to the song words.');
    }
  }

  const allMoodOrColor =
    emojiCount >= MIN_EMOJI_COUNT &&
    normalized.every((e) => MOOD_OR_COLOR_ONLY_EMOJIS.has(e));
  const hasJustifiedWord = normalized.some((e) => justifiedGenerics.has(e));
  if (allMoodOrColor && !hasJustifiedWord) {
    issues.push('Relies only on general mood or color instead of original song words.');
  }

  return {
    isValid: issues.length === 0,
    emojiCount,
    emojis,
    issues,
    genericCount: unjustifiedGeneric.length,
    concreteCount,
  };
}

export interface WordMappingValidationResult {
  isValid: boolean;
  issues: string[];
}

/**
 * Validates that every emoji in the primary sequence has an explicit,
 * sequential, non-empty word-to-emoji mapping in the song's original language.
 */
export function validateWordMappings(
  emojiSequence: string[],
  wordMappings: EmojiWordMapping[] | undefined,
  language: SongLanguage
): WordMappingValidationResult {
  const issues: string[] = [];

  if (!Array.isArray(wordMappings) || wordMappings.length < MIN_EMOJI_COUNT || wordMappings.length > MAX_EMOJI_COUNT) {
    issues.push(`Word mappings must contain ${MIN_EMOJI_COUNT}–${MAX_EMOJI_COUNT} emoji-to-word entries.`);
    return { isValid: false, issues };
  }

  if (emojiSequence.length > 0 && wordMappings.length !== emojiSequence.length) {
    issues.push(
      `Word mapping count (${wordMappings.length}) does not match emoji sequence count (${emojiSequence.length}).`
    );
  }

  for (let i = 0; i < wordMappings.length; i++) {
    const item = wordMappings[i];
    const mappedEmojis = extractEmojis(item?.emoji || '');
    if (mappedEmojis.length !== 1) {
      issues.push(`Mapping #${i + 1} must contain exactly 1 valid emoji.`);
    } else if (emojiSequence[i] && normalizeEmoji(mappedEmojis[0]) !== normalizeEmoji(emojiSequence[i])) {
      issues.push(
        `Mapping #${i + 1} emoji (${mappedEmojis[0]}) is out of order with sequence emoji (${emojiSequence[i]}).`
      );
    }

    const word = (item?.word || '').trim();
    if (word.length === 0) {
      issues.push(`Mapping #${i + 1} is missing the mapped song word or phrase.`);
    } else if (/^(vibe|mood|decoration|aesthetic|music vibe|random)$/i.test(word)) {
      issues.push(`Mapping #${i + 1} uses generic filler meaning ("${word}") instead of a real song word.`);
    }
  }

  // Language script integrity: prevent translating one language into another and pretending it's original
  const allMappedText = wordMappings.map((m) => m.word || '').join(' ');
  if (language === 'english' && (DEVANAGARI_RE.test(allMappedText) || GUJARATI_RE.test(allMappedText))) {
    issues.push('English song word mappings must be in English, not Hindi or Gujarati script.');
  }
  if (language === 'hindi' && GUJARATI_RE.test(allMappedText)) {
    issues.push('Hindi song word mappings contain Gujarati script; keep original Hindi words.');
  }
  if (language === 'gujarati' && DEVANAGARI_RE.test(allMappedText)) {
    issues.push('Gujarati song word mappings contain Devanagari script; keep original Gujarati words.');
  }

  return {
    isValid: issues.length === 0,
    issues,
  };
}

export interface LanguageConsistencyResult {
  isValid: boolean;
  issues: string[];
}

export function validateLanguageConsistency(
  songTitle: string,
  language: SongLanguage,
  sourceText?: string
): LanguageConsistencyResult {
  const issues: string[] = [];
  const title = (songTitle || '').trim();
  const src = (sourceText || '').trim();

  if (language === 'english') {
    if (DEVANAGARI_RE.test(title) || GUJARATI_RE.test(title)) {
      issues.push('English category song title must remain in English.');
    }
  } else if (language === 'hindi') {
    if (GUJARATI_RE.test(title)) {
      issues.push('Hindi category song title contains Gujarati script.');
    }
    if (DEVANAGARI_RE.test(src) && !DEVANAGARI_RE.test(title)) {
      issues.push('Preserve original Hindi Devanagari script for Hindi song title.');
    }
  } else if (language === 'gujarati') {
    if (DEVANAGARI_RE.test(title)) {
      issues.push('Gujarati category song title contains Hindi Devanagari script.');
    }
    if (GUJARATI_RE.test(src) && !GUJARATI_RE.test(title)) {
      issues.push('Preserve original Gujarati script for Gujarati song title.');
    }
  }

  return {
    isValid: issues.length === 0,
    issues,
  };
}

export interface RelevanceCheckResult {
  isRelevant: boolean;
  matchedAnchors: string[];
  missingAnchors: string[];
  issues: string[];
}

/**
 * Checks whether literal visual song words present in the song title/text
 * are directly reflected in the Easy / Direct emoji clues.
 */
export function validateSongRelevance(
  sequence: string,
  songTitle: string,
  sourceText?: string
): RelevanceCheckResult {
  const combinedText = `${songTitle || ''} ${sourceText || ''}`.trim();
  const normalizedEmojis = new Set(extractEmojis(sequence).map(normalizeEmoji));
  const matchedAnchors: string[] = [];
  const missingAnchors: string[] = [];

  for (const rule of SONG_VISUAL_ANCHORS) {
    if (rule.pattern.test(combinedText)) {
      const hit = rule.expectedEmojis.some((e) => normalizedEmojis.has(normalizeEmoji(e)));
      if (hit) {
        matchedAnchors.push(rule.label);
      } else {
        missingAnchors.push(rule.label);
      }
    }
  }

  const issues: string[] = [];
  if (missingAnchors.length > 0 && matchedAnchors.length === 0) {
    issues.push(
      `Direct/Easy clue misses literal song word visual (${missingAnchors.join(', ')}) from "${songTitle}".`
    );
  }

  return {
    isRelevant: issues.length === 0,
    matchedAnchors,
    missingAnchors,
    issues,
  };
}

export interface DifficultyValidationResult {
  isValid: boolean;
  issues: string[];
}

export function validateDifficultyVariants(
  puzzle: Pick<EmojiPuzzle, 'songTitle' | 'directEmojis' | 'creativeEmojis' | 'variants'>
): DifficultyValidationResult {
  const issues: string[] = [];
  const easy = compactEmojiString(puzzle.variants?.easy || '');
  const medium = compactEmojiString(puzzle.variants?.medium || '');
  const hard = compactEmojiString(puzzle.variants?.hard || '');

  if (easy && hard && easy === hard) {
    issues.push('Easy and Hard difficulty variants are identical; Hard must be more indirect than Easy.');
  }

  const uniqueTiers = new Set([easy, medium, hard].filter(Boolean));
  if (uniqueTiers.size < 2) {
    issues.push('Difficulty variants (Easy, Medium, Hard) lack distinct progression.');
  }

  return {
    isValid: issues.length === 0,
    issues,
  };
}

function jaccardSimilarity(a: string[], b: string[]): number {
  const setA = new Set(a.map(normalizeEmoji));
  const setB = new Set(b.map(normalizeEmoji));
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function validateExplanationGrounding(
  explanation: string,
  songTitle: string,
  sourceText?: string
): string[] {
  const issues: string[] = [];
  const trimmed = (explanation || '').trim();
  if (trimmed.length < 8) {
    issues.push('Missing a clear word-to-emoji explanation for the host and reveal screen.');
    return issues;
  }

  const providedWordCount = (sourceText || songTitle || '').trim().split(/\s+/).filter(Boolean).length;
  if (
    providedWordCount <= 5 &&
    /\b(the lyric|lyrics say|line in the song says|from the verse)\s*["“']/i.test(trimmed)
  ) {
    issues.push('Explanation quotes unverified lyrics instead of sticking to the verified song title.');
  }

  return issues;
}

export interface PuzzleQualityReport {
  isValid: boolean;
  severity: 'pass' | 'warning' | 'reject';
  score: number;
  issues: string[];
  criticalIssues: string[];
  warnings: string[];
  perVariant: {
    direct: SequenceValidationResult;
    creative: SequenceValidationResult;
    easy: SequenceValidationResult;
    medium: SequenceValidationResult;
    hard: SequenceValidationResult;
  };
  wordMappingCheck: WordMappingValidationResult;
  languageCheck: LanguageConsistencyResult;
  relevance: RelevanceCheckResult;
  difficultyCheck: DifficultyValidationResult;
}

export function validatePuzzleQuality(
  puzzle: EmojiPuzzle,
  context: { sourceText?: string; existingPuzzles?: EmojiPuzzle[] } = {}
): PuzzleQualityReport {
  const sourceText = context.sourceText || puzzle.sourceText || puzzle.songTitle;
  const criticalIssues: string[] = [];
  const warnings: string[] = [];

  const direct = validateEmojiSequence(puzzle.directEmojis, {
    style: 'direct',
    songTitle: puzzle.songTitle,
    sourceText,
    wordMappings: puzzle.wordMappings,
  });
  const creative = validateEmojiSequence(puzzle.creativeEmojis, {
    style: 'creative',
    songTitle: puzzle.songTitle,
    sourceText,
    wordMappings: puzzle.wordMappings,
  });
  const easy = validateEmojiSequence(puzzle.variants?.easy || '', {
    difficulty: 'easy',
    songTitle: puzzle.songTitle,
    sourceText,
    wordMappings: puzzle.wordMappings,
  });
  const medium = validateEmojiSequence(puzzle.variants?.medium || '', {
    difficulty: 'medium',
    songTitle: puzzle.songTitle,
    sourceText,
    wordMappings: puzzle.wordMappings,
  });
  const hard = validateEmojiSequence(puzzle.variants?.hard || '', {
    difficulty: 'hard',
    songTitle: puzzle.songTitle,
    sourceText,
    wordMappings: puzzle.wordMappings,
  });

  const variantEntries: Array<[string, SequenceValidationResult]> = [
    ['Direct', direct],
    ['Creative', creative],
    ['Easy', easy],
    ['Medium', medium],
    ['Hard', hard],
  ];

  for (const [label, res] of variantEntries) {
    for (const issue of res.issues) {
      criticalIssues.push(`${label}: ${issue}`);
    }
  }

  // Validate emojiSequence + wordMappings alignment & language
  const primarySequence =
    Array.isArray(puzzle.emojiSequence) && puzzle.emojiSequence.length > 0
      ? puzzle.emojiSequence
      : direct.emojis;
  const wordMappingCheck = validateWordMappings(primarySequence, puzzle.wordMappings, puzzle.language);
  for (const issue of wordMappingCheck.issues) {
    criticalIssues.push(issue);
  }

  // Validate language consistency (no cross-language translation pretending to be original)
  const languageCheck = validateLanguageConsistency(puzzle.songTitle, puzzle.language, sourceText);
  for (const issue of languageCheck.issues) {
    criticalIssues.push(issue);
  }

  // Relevance check on Easy + Direct
  const easyRelevance = validateSongRelevance(puzzle.variants?.easy || '', puzzle.songTitle, sourceText);
  const directRelevance = validateSongRelevance(puzzle.directEmojis || '', puzzle.songTitle, sourceText);
  const combinedRelevance: RelevanceCheckResult = {
    isRelevant: easyRelevance.isRelevant || directRelevance.isRelevant,
    matchedAnchors: [...new Set([...easyRelevance.matchedAnchors, ...directRelevance.matchedAnchors])],
    missingAnchors:
      easyRelevance.matchedAnchors.length > 0 || directRelevance.matchedAnchors.length > 0
        ? []
        : easyRelevance.missingAnchors,
    issues: easyRelevance.isRelevant || directRelevance.isRelevant ? [] : easyRelevance.issues,
  };

  for (const issue of combinedRelevance.issues) {
    criticalIssues.push(issue);
  }

  // Difficulty differentiation check
  const difficultyCheck = validateDifficultyVariants(puzzle);
  for (const issue of difficultyCheck.issues) {
    criticalIssues.push(issue);
  }

  // Explanation grounding check
  const explanationIssues = validateExplanationGrounding(
    puzzle.emojiExplanation,
    puzzle.songTitle,
    sourceText
  );
  for (const issue of explanationIssues) {
    warnings.push(issue);
  }

  // Cross-puzzle distinctiveness check (prevent repeating generic emojis across unrelated songs)
  if (context.existingPuzzles && context.existingPuzzles.length > 0) {
    const myEasy = easy.emojis;
    const myDirect = direct.emojis;
    for (const other of context.existingPuzzles) {
      if (other.id === puzzle.id) continue;
      const otherEasy = extractEmojis(other.variants?.easy || '');
      const otherDirect = extractEmojis(other.directEmojis || '');
      const easySim = jaccardSimilarity(myEasy, otherEasy);
      const directSim = jaccardSimilarity(myDirect, otherDirect);
      if (easySim >= 0.75 || directSim >= 0.75) {
        criticalIssues.push(
          `Too similar to another song in this quiz ("${other.songTitle}"); make the word-to-emoji sequence distinctive.`
        );
        break;
      }
    }
  }

  let score = 100;
  score -= criticalIssues.length * 16;
  score -= warnings.length * 8;
  score = Math.max(0, Math.min(100, score));

  const issues = [...criticalIssues, ...warnings];
  const severity: 'pass' | 'warning' | 'reject' =
    criticalIssues.length > 0 ? 'reject' : warnings.length > 0 ? 'warning' : 'pass';

  return {
    isValid: criticalIssues.length === 0,
    severity,
    score,
    issues,
    criticalIssues,
    warnings,
    perVariant: { direct, creative, easy, medium, hard },
    wordMappingCheck,
    languageCheck,
    relevance: combinedRelevance,
    difficultyCheck,
  };
}

export function buildRegenerationCritique(report: PuzzleQualityReport): string {
  const unique = [...new Set(report.issues)];
  return unique.slice(0, 6).join(' ');
}

export function buildHostQualityWarning(
  report: PuzzleQualityReport,
  aiReviewNote?: string
): string {
  if (aiReviewNote && aiReviewNote.trim().length > 0) {
    return `${aiReviewNote.trim()} Tap Edit to adjust emojis or word mappings.`;
  }
  if (report.criticalIssues.length > 0) {
    return `Needs host review: ${report.criticalIssues[0]} Tap Edit to customize or Re-roll.`;
  }
  if (report.warnings.length > 0) {
    return `${report.warnings[0]} Tap Edit to review.`;
  }
  return 'AI was unsure about this song entry. Tap Edit to customize emojis and word mappings.';
}
