import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ENGLISH_SAMPLE_SONGS,
  GUJARATI_SAMPLE_SONGS,
  HINDI_SAMPLE_SONGS,
  parseHostSongText,
} from '../data/fallbackPlaylists.ts';
import type { SongTextEntry } from '../types.ts';
import {
  buildPuzzleGenerationPrompt,
  generateValidatedPuzzles,
  type RawAiPuzzleItem,
} from './emojiPuzzleGenerator.ts';
import { extractEmojis } from './emojiPuzzleValidator.ts';
import { buildPlayerStageSnapshot } from './gemini.ts';

const HINDI_FIXTURES: RawAiPuzzleItem[] = [
  {
    songId: 'hi-1',
    language: 'Hindi',
    songTitle: 'फूल तुम्हें भेजा है ख़त में',
    singer: 'Lata Mangeshkar & Mukesh',
    movie: 'Saraswatichandra',
    emojiSequence: ['🌸', '👉', '📩', '💌', '✉️'],
    wordMappings: [
      { emoji: '🌸', word: 'फूल' },
      { emoji: '👉', word: 'तुम्हें' },
      { emoji: '📩', word: 'भेजा है' },
      { emoji: '💌', word: 'ख़त' },
      { emoji: '✉️', word: 'में / पत्र' },
    ],
    directEmojis: '🌸👉📩💌✉️',
    creativeEmojis: '🌹👉📬💌🖋️',
    easyEmojis: '🌸👉📩💌✉️',
    mediumEmojis: '🌹👉📨💌',
    hardEmojis: '💐📬🖋️',
    acceptedVariations: ['फूल तुम्हें भेजा है ख़त में', 'Phool Tumhe Bheja Hai Khat Mein'],
    hintArtistOrMovie: 'Saraswatichandra · Lata Mangeshkar & Mukesh',
    distractors: ['लग जा गले', 'सूरज हुआ मद्धम', 'काला चश्मा'],
    answerExplanation: 'फूल (🌸) तुम्हें (👉) भेजा है (📩) ख़त (💌) में (✉️) क्रम से दर्शाए गए हैं।',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
  {
    songId: 'hi-2',
    language: 'Hindi',
    songTitle: 'चंदा है तू, मेरा सूरज है तू',
    singer: 'Lata Mangeshkar',
    movie: 'Aradhana',
    emojiSequence: ['🌙', '❤️', '👶', '☀️'],
    wordMappings: [
      { emoji: '🌙', word: 'चंदा' },
      { emoji: '❤️', word: 'मेरा प्यार' },
      { emoji: '👶', word: 'तू' },
      { emoji: '☀️', word: 'सूरज' },
    ],
    directEmojis: '🌙❤️👶☀️',
    creativeEmojis: '🌕🤱👶🌞',
    easyEmojis: '🌙❤️👶☀️',
    mediumEmojis: '🌕👶🌞❤️',
    hardEmojis: '🌃🤱🌅',
    acceptedVariations: ['चंदा है तू, मेरा सूरज है तू', 'Chanda Hai Tu Mera Suraj Hai Tu'],
    hintArtistOrMovie: 'Aradhana · Lata Mangeshkar',
    distractors: ['लग जा गले', 'तारे ज़मीन पर', 'कल हो ना हो'],
    answerExplanation: 'चंदा (🌙), प्यार (❤️), तू/बच्चा (👶), और सूरज (☀️) गीत के शब्दों को दर्शाते हैं।',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
  {
    songId: 'hi-3',
    language: 'Hindi',
    songTitle: 'लग जा गले',
    singer: 'Lata Mangeshkar',
    movie: 'Woh Kaun Thi',
    emojiSequence: ['🤗', '❤️', '👩'],
    wordMappings: [
      { emoji: '🤗', word: 'लग जा' },
      { emoji: '❤️', word: 'गले मिलने का प्यार' },
      { emoji: '👩', word: 'प्रिय व्यक्ति' },
    ],
    directEmojis: '🤗❤️👩',
    creativeEmojis: '🫂🌙⏳',
    easyEmojis: '🤗❤️👩',
    mediumEmojis: '🫂👩🌙',
    hardEmojis: '🤝🌙⏳',
    acceptedVariations: ['लग जा गले', 'Lag Ja Gale'],
    hintArtistOrMovie: 'Woh Kaun Thi · Lata Mangeshkar',
    distractors: ['फूल तुम्हें भेजा है ख़त में', 'रातें लम्बियां', 'कल हो ना हो'],
    answerExplanation: 'गले लगना (🤗), प्यार (❤️), और प्रिय व्यक्ति (👩) सीधे शीर्षक से जुड़े हैं।',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
  {
    songId: 'hi-4',
    language: 'Hindi',
    songTitle: 'सूरज हुआ मद्धम',
    singer: 'Sonu Nigam & Alka Yagnik',
    movie: 'Kabhi Khushi Kabhie Gham',
    emojiSequence: ['☀️', '⬇️', '🌅', '🌙'],
    wordMappings: [
      { emoji: '☀️', word: 'सूरज' },
      { emoji: '⬇️', word: 'हुआ' },
      { emoji: '🌅', word: 'मद्धम' },
      { emoji: '🌙', word: 'चाँद जलने लगा' },
    ],
    directEmojis: '☀️⬇️🌅🌙',
    creativeEmojis: '🏜️🌅💑🧣',
    easyEmojis: '☀️⬇️🌅🌙',
    mediumEmojis: '🌞🌅🌙💑',
    hardEmojis: '🏜️🌇🧣',
    acceptedVariations: ['सूरज हुआ मद्धम', 'Suraj Hua Maddham'],
    hintArtistOrMovie: 'K3G · Sonu Nigam & Alka Yagnik',
    distractors: ['कल हो ना हो', 'बदतमीज़ दिल', 'छैया छैया'],
    answerExplanation: 'सूरज (☀️) धीमा/मद्धम (⬇️🌅) और चाँद (🌙) क्रम से गीत दर्शाते हैं।',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
  {
    songId: 'hi-5',
    language: 'Hindi',
    songTitle: 'काला चश्मा',
    singer: 'Badshah & Neha Kakkar',
    movie: 'Baar Baar Dekho',
    emojiSequence: ['🖤', '🕶️', '😎', '💃'],
    wordMappings: [
      { emoji: '🖤', word: 'काला' },
      { emoji: '🕶️', word: 'चश्मा' },
      { emoji: '😎', word: 'जचदा है' },
      { emoji: '💃', word: 'डांस' },
    ],
    directEmojis: '🖤🕶️😎💃',
    creativeEmojis: '🕶️👰🕺💃',
    easyEmojis: '🖤🕶️😎💃',
    mediumEmojis: '🕶️👀💃🕺',
    hardEmojis: '🌑👓🕺',
    acceptedVariations: ['काला चश्मा', 'Kala Chashma'],
    hintArtistOrMovie: 'Baar Baar Dekho · Badshah',
    distractors: ['बदतमीज़ दिल', 'छैया छैया', 'रातें लम्बियां'],
    answerExplanation: 'काला (🖤) चश्मा (🕶️) और स्वैग डांस (😎💃) सीधे शीर्षक दर्शाते हैं।',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
  {
    songId: 'hi-6',
    language: 'Hindi',
    songTitle: 'छैया छैया',
    singer: 'Sukhwinder Singh & Sapna Awasthi',
    movie: 'Dil Se',
    emojiSequence: ['🚂', '🕺', '💃', '🌳'],
    wordMappings: [
      { emoji: '🚂', word: 'चलती ट्रेन' },
      { emoji: '🕺', word: 'छैया' },
      { emoji: '💃', word: 'छैया' },
      { emoji: '🌳', word: 'छांव' },
    ],
    directEmojis: '🚂🕺💃🌳',
    creativeEmojis: '🚆⛰️🕺💨',
    easyEmojis: '🚂🕺💃🌳',
    mediumEmojis: '🚆🕺⛰️🌳',
    hardEmojis: '🛤️👞💃',
    acceptedVariations: ['छैया छैया', 'Chaiyya Chaiyya'],
    hintArtistOrMovie: 'Dil Se · Sukhwinder Singh',
    distractors: ['काला चश्मा', 'बदतमीज़ दिल', 'सूरज हुआ मद्धम'],
    answerExplanation: 'ट्रेन (🚂) की छत पर नाच (🕺💃) और छांव (🌳) गीत को पहचानते हैं।',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
  {
    songId: 'hi-7',
    language: 'Hindi',
    songTitle: 'तारे ज़मीन पर',
    singer: 'Shankar Mahadevan',
    movie: 'Taare Zameen Par',
    emojiSequence: ['⭐', '⬇️', '🌍', '👦'],
    wordMappings: [
      { emoji: '⭐', word: 'तारे' },
      { emoji: '⬇️', word: 'पर / नीचे' },
      { emoji: '🌍', word: 'ज़मीन' },
      { emoji: '👦', word: 'बच्चा' },
    ],
    directEmojis: '⭐⬇️🌍👦',
    creativeEmojis: '🌟🎨📚👦',
    easyEmojis: '⭐⬇️🌍👦',
    mediumEmojis: '🌟🌍🎨👦',
    hardEmojis: '🌌🌱🖌️',
    acceptedVariations: ['तारे ज़मीन पर', 'Taare Zameen Par'],
    hintArtistOrMovie: 'Shankar Mahadevan · Aamir Khan',
    distractors: ['चंदा है तू, मेरा सूरज है तू', 'कल हो ना हो', 'लग जा गले'],
    answerExplanation: 'तारे (⭐) नीचे (⬇️) ज़मीन (🌍) और बच्चा (👦) शीर्षक को सीधे दर्शाते हैं।',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
  {
    songId: 'hi-8',
    language: 'Hindi',
    songTitle: 'बदतमीज़ दिल',
    singer: 'Benny Dayal',
    movie: 'Yeh Jawaani Hai Deewani',
    emojiSequence: ['😈', '😜', '❤️', '🕺'],
    wordMappings: [
      { emoji: '😈', word: 'बदतमीज़' },
      { emoji: '😜', word: 'माने ना' },
      { emoji: '❤️', word: 'दिल' },
      { emoji: '🕺', word: 'नाच' },
    ],
    directEmojis: '😈😜❤️🕺',
    creativeEmojis: '😈❤️🥃💃',
    easyEmojis: '😈😜❤️🕺',
    mediumEmojis: '😜❤️🚫🕺',
    hardEmojis: '🃏💓🚫',
    acceptedVariations: ['बदतमीज़ दिल', 'Badtameez Dil'],
    hintArtistOrMovie: 'YJHD · Benny Dayal',
    distractors: ['काला चश्मा', 'छैया छैया', 'कल हो ना हो'],
    answerExplanation: 'शरारती/बदतमीज़ (😈😜) दिल (❤️) और डांस (🕺) शीर्षक दर्शाते हैं।',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
  {
    songId: 'hi-9',
    language: 'Hindi',
    songTitle: 'रातें लम्बियां',
    singer: 'Jubin Nautiyal & Asees Kaur',
    movie: 'Shershaah',
    emojiSequence: ['🌃', '🌙', '↔️', '💑'],
    wordMappings: [
      { emoji: '🌃', word: 'रातें' },
      { emoji: '🌙', word: 'चाँदनी रात' },
      { emoji: '↔️', word: 'लम्बियां' },
      { emoji: '💑', word: 'साथ' },
    ],
    directEmojis: '🌃🌙↔️💑',
    creativeEmojis: '🌙📏📞💑',
    easyEmojis: '🌃🌙↔️💑',
    mediumEmojis: '🌙⏳💑🗣️',
    hardEmojis: '🦉📏🌌',
    acceptedVariations: ['रातें लम्बियां', 'Raataan Lambiyan'],
    hintArtistOrMovie: 'Shershaah · Jubin Nautiyal',
    distractors: ['सूरज हुआ मद्धम', 'लग जा गले', 'कल हो ना हो'],
    answerExplanation: 'रातें (🌃🌙) और लम्बी दूरी/समय (↔️) सीधे शीर्षक को दर्शाते हैं।',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
  {
    songId: 'hi-10',
    language: 'Hindi',
    songTitle: 'कल हो ना हो',
    singer: 'Sonu Nigam',
    movie: 'Kal Ho Naa Ho',
    emojiSequence: ['📅', '➡️', '❓', '🚫'],
    wordMappings: [
      { emoji: '📅', word: 'कल' },
      { emoji: '➡️', word: 'आने वाला' },
      { emoji: '❓', word: 'हो' },
      { emoji: '🚫', word: 'ना हो' },
    ],
    directEmojis: '📅➡️❓🚫',
    creativeEmojis: '🗽📅⏳❤️',
    easyEmojis: '📅➡️❓🚫',
    mediumEmojis: '📆❓🚫⏳',
    hardEmojis: '🌅❔❌🗽',
    acceptedVariations: ['कल हो ना हो', 'Kal Ho Naa Ho'],
    hintArtistOrMovie: 'Sonu Nigam · Shah Rukh Khan',
    distractors: ['सूरज हुआ मद्धम', 'लग जा गले', 'रातें लम्बियां'],
    answerExplanation: 'कल (📅➡️) हो (❓) ना हो (🚫) क्रम से शीर्षक के शब्दों को दिखाता है।',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
];

const GUJARATI_FIXTURES: RawAiPuzzleItem[] = [
  {
    songId: 'gu-1',
    language: 'Gujarati',
    songTitle: 'પંખીડા ઓ પંખીડા',
    singer: 'Praful Dave',
    movie: 'Navratri Classic',
    emojiSequence: ['🐦', '✈️', '🛕', '💃'],
    wordMappings: [
      { emoji: '🐦', word: 'પંખીડા' },
      { emoji: '✈️', word: 'ઊડીને જા' },
      { emoji: '🛕', word: 'પાવાગઢ' },
      { emoji: '💃', word: 'ગરબા' },
    ],
    directEmojis: '🐦✈️🛕💃',
    creativeEmojis: '🕊️⛰️🛕🥁',
    easyEmojis: '🐦✈️🛕💃',
    mediumEmojis: '🕊️💨🥁💃',
    hardEmojis: '🪶⛰️🥁',
    acceptedVariations: ['પંખીડા ઓ પંખીડા', 'Pankhida O Pankhida'],
    hintArtistOrMovie: 'Navratri Garba · Praful Dave',
    distractors: ['ચોગાડા તારા', 'ઢોલીડા', 'ચાંદ ને કહો'],
    answerExplanation: 'પંખીડા (🐦) ઊડીને (✈️) મંદિર/પાવાગઢ (🛕) અને ગરબા (💃) દર્શાવે છે.',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
  {
    songId: 'gu-2',
    language: 'Gujarati',
    songTitle: 'ચાંદ ને કહો',
    singer: 'Jigardan Gadhavi',
    movie: 'Chaal Jeevi Laiye',
    emojiSequence: ['🌙', '👉', '🗣️', '🌌'],
    wordMappings: [
      { emoji: '🌙', word: 'ચાંદ' },
      { emoji: '👉', word: 'ને' },
      { emoji: '🗣️', word: 'કહો' },
      { emoji: '🌌', word: 'આકાશ / રાત' },
    ],
    directEmojis: '🌙👉🗣️🌌',
    creativeEmojis: '🌕💬🏔️🚙',
    easyEmojis: '🌙👉🗣️🌌',
    mediumEmojis: '🌕🗣️🌃',
    hardEmojis: '🌛💬⏳',
    acceptedVariations: ['ચાંદ ને કહો', 'Chand Ne Kaho'],
    hintArtistOrMovie: 'Chaal Jeevi Laiye · Jigardan Gadhavi',
    distractors: ['વ્હાલમ આવો ને', 'ખલાસી', 'પંખીડા ઓ પંખીડા'],
    answerExplanation: 'ચાંદ (🌙) ને (👉) કહો (🗣️) મૂળ ગુજરાતી શબ્દોનો ક્રમ બતાવે છે.',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
  {
    songId: 'gu-3',
    language: 'Gujarati',
    songTitle: 'ચાર ચાર બંગડી',
    singer: 'Kinjal Dave',
    movie: 'Gujarati Pop',
    emojiSequence: ['4️⃣', '4️⃣', '🚗', '💍'],
    wordMappings: [
      { emoji: '4️⃣', word: 'ચાર' },
      { emoji: '4️⃣', word: 'ચાર' },
      { emoji: '🚗', word: 'ગાડી' },
      { emoji: '💍', word: 'બંગડી / રિંગ' },
    ],
    directEmojis: '4️⃣4️⃣🚗💍',
    creativeEmojis: '4️⃣⭕🚗💃',
    easyEmojis: '4️⃣4️⃣🚗💍',
    mediumEmojis: '4️⃣🚗💍💃',
    hardEmojis: '4️⃣⭕🏎️',
    acceptedVariations: ['ચાર ચાર બંગડી', 'Char Char Bangdi'],
    hintArtistOrMovie: 'Gujarati Pop · Kinjal Dave',
    distractors: ['ચોગાડા તારા', 'ઢોલીડા', 'ખલાસી'],
    answerExplanation: 'ચાર (4️⃣) ચાર (4️⃣) ગાડી (🚗) અને બંગડી (💍) સીધા શબ્દો દર્શાવે છે.',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
  {
    songId: 'gu-4',
    language: 'Gujarati',
    songTitle: 'વ્હાલમ આવો ને',
    singer: 'Jigardan Gadhavi',
    movie: 'Love Ni Bhavai',
    emojiSequence: ['💑', '👋', '👉', '🏠'],
    wordMappings: [
      { emoji: '💑', word: 'વ્હાલમ' },
      { emoji: '👋', word: 'આવો' },
      { emoji: '👉', word: 'ને / અહીં' },
      { emoji: '🏠', word: 'પાસે / ઘરે' },
    ],
    directEmojis: '💑👋👉🏠',
    creativeEmojis: '❤️📻👋🚗',
    easyEmojis: '💑👋👉🏠',
    mediumEmojis: '❤️👋📞🏠',
    hardEmojis: '💌🚪⏳',
    acceptedVariations: ['વ્હાલમ આવો ને', 'Vhalam Aavo Ne'],
    hintArtistOrMovie: 'Love Ni Bhavai · Jigardan Gadhavi',
    distractors: ['ચાંદ ને કહો', 'ખલાસી', 'સાયબો રે ગોવાળિયો'],
    answerExplanation: 'વ્હાલમ (💑) આવો (👋) ને (👉🏠) ગીતના શબ્દો ક્રમ પ્રમાણે દર્શાવે છે.',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
  {
    songId: 'gu-5',
    language: 'Gujarati',
    songTitle: 'ખલાસી',
    singer: 'Aditya Gadhvi',
    movie: 'Coke Studio Bharat',
    emojiSequence: ['⛵', '⚓', '🌊', '🧭'],
    wordMappings: [
      { emoji: '⛵', word: 'વહાણ' },
      { emoji: '⚓', word: 'ખલાસી' },
      { emoji: '🌊', word: 'દરિયો' },
      { emoji: '🧭', word: 'સફર / દિશા' },
    ],
    directEmojis: '⛵⚓🌊🧭',
    creativeEmojis: '🚢🌊🏝️🌅',
    easyEmojis: '⛵⚓🌊🧭',
    mediumEmojis: '⛵🌊🌅🧔',
    hardEmojis: '⚓🗺️💨',
    acceptedVariations: ['ખલાસી', 'Khalasi'],
    hintArtistOrMovie: 'Coke Studio Bharat · Aditya Gadhvi',
    distractors: ['ચાંદ ને કહો', 'વ્હાલમ આવો ને', 'પંખીડા ઓ પંખીડા'],
    answerExplanation: 'વહાણ (⛵), ખલાસી (⚓), દરિયો (🌊), અને સફર (🧭) ખલાસી ગીત દર્શાવે છે.',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
  {
    songId: 'gu-6',
    language: 'Gujarati',
    songTitle: 'ચોગાડા તારા',
    singer: 'Darshan Raval',
    movie: 'Loveyatri',
    emojiSequence: ['💃', '🕺', '⭐', '🎉'],
    wordMappings: [
      { emoji: '💃', word: 'ચોગાડા ગરબા' },
      { emoji: '🕺', word: 'રાસ' },
      { emoji: '⭐', word: 'તારા' },
      { emoji: '🎉', word: 'રંગીલા ઉત્સવ' },
    ],
    directEmojis: '💃🕺⭐🎉',
    creativeEmojis: '🪩💃⭐🥁',
    easyEmojis: '💃🕺⭐🎉',
    mediumEmojis: '💃⭐🥁🌃',
    hardEmojis: '🌠👗🥢',
    acceptedVariations: ['ચોગાડા તારા', 'Chogada Tara', 'Chogada'],
    hintArtistOrMovie: 'Loveyatri · Darshan Raval',
    distractors: ['ઢોલીડા', 'નગાડા સંગ ઢોલ', 'ચાર ચાર બંગડી'],
    answerExplanation: 'ગરબા રાસ (💃🕺), તારા (⭐), અને ઉત્સવ (🎉) ચોગાડા તારા દર્શાવે છે.',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
  {
    songId: 'gu-7',
    language: 'Gujarati',
    songTitle: 'નગાડા સંગ ઢોલ',
    singer: 'Shreya Ghoshal',
    movie: 'Ram-Leela',
    emojiSequence: ['🥁', '🤝', '🪘', '💃'],
    wordMappings: [
      { emoji: '🥁', word: 'નગાડા' },
      { emoji: '🤝', word: 'સંગ' },
      { emoji: '🪘', word: 'ઢોલ' },
      { emoji: '💃', word: 'ગરબા નૃત્ય' },
    ],
    directEmojis: '🥁🤝🪘💃',
    creativeEmojis: '🥁🪔💃👗',
    easyEmojis: '🥁🤝🪘💃',
    mediumEmojis: '🥁🪘🪔💃',
    hardEmojis: '🪘🔥👗',
    acceptedVariations: ['નગાડા સંગ ઢોલ', 'Nagada Sang Dhol'],
    hintArtistOrMovie: 'Ram-Leela · Shreya Ghoshal',
    distractors: ['ઢોલીડા', 'ચોગાડા તારા', 'મોર બની થનગાટ કરે'],
    answerExplanation: 'નગાડા (🥁) સંગ (🤝) ઢોલ (🪘) અને નૃત્ય (💃) સીધો અર્થ બતાવે છે.',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
  {
    songId: 'gu-8',
    language: 'Gujarati',
    songTitle: 'ઢોલીડા',
    singer: 'Janhvi Shrimankar',
    movie: 'Gangubai Kathiawadi',
    emojiSequence: ['🥁', '👱‍♀️', '🤍', '💃'],
    wordMappings: [
      { emoji: '🥁', word: 'ઢોલીડા' },
      { emoji: '👱‍♀️', word: 'નાયિકા' },
      { emoji: '🤍', word: 'સફેદ સાડી' },
      { emoji: '💃', word: 'ગરબા' },
    ],
    directEmojis: '🥁👱‍♀️🤍💃',
    creativeEmojis: '🥁🌙👗💃',
    easyEmojis: '🥁👱‍♀️🤍💃',
    mediumEmojis: '🥁💃🌙👏',
    hardEmojis: '🪘🤍👏',
    acceptedVariations: ['ઢોલીડા', 'Dholida'],
    hintArtistOrMovie: 'Gangubai Kathiawadi · Janhvi Shrimankar',
    distractors: ['નગાડા સંગ ઢોલ', 'ચોગાડા તારા', 'પંખીડા ઓ પંખીડા'],
    answerExplanation: 'ઢોલ વગાડનાર ઢોલીડા (🥁) અને ગરબા (🤍💃) ગીત દર્શાવે છે.',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
  {
    songId: 'gu-9',
    language: 'Gujarati',
    songTitle: 'મોર બની થનગાટ કરે',
    singer: 'Osman Mir',
    movie: 'Ram-Leela',
    emojiSequence: ['🦚', '🌧️', '💃', '🌈'],
    wordMappings: [
      { emoji: '🦚', word: 'મોર' },
      { emoji: '🌧️', word: 'વરસાદ / વાદળ' },
      { emoji: '💃', word: 'થનગાટ કરે' },
      { emoji: '🌈', word: 'રંગીન આનંદ' },
    ],
    directEmojis: '🦚🌧️💃🌈',
    creativeEmojis: '🦚⛈️🕺🌿',
    easyEmojis: '🦚🌧️💃🌈',
    mediumEmojis: '🦚☁️🕺🌿',
    hardEmojis: '🪶🌦️🕺',
    acceptedVariations: ['મોર બની થનગાટ કરે', 'Mor Bani Thanghat Kare'],
    hintArtistOrMovie: 'Ram-Leela · Osman Mir',
    distractors: ['પંખીડા ઓ પંખીડા', 'નગાડા સંગ ઢોલ', 'ખલાસી'],
    answerExplanation: 'મોર (🦚) વરસાદમાં (🌧️) થનગાટ/નાચ કરે (💃) સીધો અર્થ દર્શાવે છે.',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
  {
    songId: 'gu-10',
    language: 'Gujarati',
    songTitle: 'સાયબો રે ગોવાળિયો',
    singer: 'Gujarati Folk Classic',
    movie: '',
    emojiSequence: ['🤠', '🐄', '🪈', '❤️'],
    wordMappings: [
      { emoji: '🤠', word: 'સાયબો / ગોવાળિયો' },
      { emoji: '🐄', word: 'ગાયો' },
      { emoji: '🪈', word: 'વાંસળી' },
      { emoji: '❤️', word: 'પ્રેમ' },
    ],
    directEmojis: '🤠🐄🪈❤️',
    creativeEmojis: '🐄🌾🪈💑',
    easyEmojis: '🤠🐄🪈❤️',
    mediumEmojis: '🐄🪈🌾💑',
    hardEmojis: '🥛🪈🌅',
    acceptedVariations: ['સાયબો રે ગોવાળિયો', 'Saybo Re Govaliyo'],
    hintArtistOrMovie: 'Traditional Gujarati Folk Song',
    distractors: ['વ્હાલમ આવો ને', 'ખલાસી', 'મોર બની થનગાટ કરે'],
    answerExplanation: 'ગોવાળિયો સાયબો (🤠), ગાયો (🐄), વાંસળી (🪈), અને પ્રેમ (❤️) દર્શાવે છે.',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
];

const ENGLISH_FIXTURES: RawAiPuzzleItem[] = [
  {
    songId: 'en-1',
    language: 'English',
    songTitle: 'Yellow Submarine',
    singer: 'The Beatles',
    movie: 'Revolver',
    emojiSequence: ['💛', '🚤', '🌊'],
    wordMappings: [
      { emoji: '💛', word: 'Yellow' },
      { emoji: '🚤', word: 'Submarine' },
      { emoji: '🌊', word: 'Under the sea' },
    ],
    directEmojis: '💛🚤🌊',
    creativeEmojis: '🟡🚢🤿🌊',
    easyEmojis: '💛🚤🌊',
    mediumEmojis: '🟡🚢🤿🌊',
    hardEmojis: '🍋⚓🫧',
    acceptedVariations: ['Yellow Submarine'],
    hintArtistOrMovie: 'The Beatles · 1966 Classic',
    distractors: ['Here Comes the Sun', 'Rocket Man', 'Purple Rain'],
    answerExplanation: 'Yellow (💛) Submarine (🚤) under the sea (🌊) maps the title directly.',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
  {
    songId: 'en-2',
    language: 'English',
    songTitle: 'Fly Me to the Moon',
    singer: 'Frank Sinatra',
    movie: '',
    emojiSequence: ['✈️', '🙋', '👉', '🌙'],
    wordMappings: [
      { emoji: '✈️', word: 'Fly' },
      { emoji: '🙋', word: 'Me' },
      { emoji: '👉', word: 'to the' },
      { emoji: '🌙', word: 'Moon' },
    ],
    directEmojis: '✈️🙋👉🌙',
    creativeEmojis: '🚀🙋🌕🌌',
    easyEmojis: '✈️🙋👉🌙',
    mediumEmojis: '🕊️🙋🚀🌕',
    hardEmojis: '🪽🌌🪐',
    acceptedVariations: ['Fly Me to the Moon'],
    hintArtistOrMovie: 'Frank Sinatra · Jazz Classic',
    distractors: ['Rocket Man', 'Here Comes the Sun', 'Dancing Queen'],
    answerExplanation: 'Fly (✈️) Me (🙋) to the (👉) Moon (🌙) in exact word sequence.',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
  {
    songId: 'en-3',
    language: 'English',
    songTitle: 'Eye of the Tiger',
    singer: 'Survivor',
    movie: 'Rocky III',
    emojiSequence: ['👁️', '👉', '🐯'],
    wordMappings: [
      { emoji: '👁️', word: 'Eye' },
      { emoji: '👉', word: 'of the' },
      { emoji: '🐯', word: 'Tiger' },
    ],
    directEmojis: '👁️👉🐯',
    creativeEmojis: '🥊👁️🐅💪',
    easyEmojis: '👁️👉🐯',
    mediumEmojis: '👀🥊🐯',
    hardEmojis: '🥊🐾🔥',
    acceptedVariations: ['Eye of the Tiger'],
    hintArtistOrMovie: 'Survivor · Rocky III Theme',
    distractors: ['Ring of Fire', 'Firework', 'Rocket Man'],
    answerExplanation: 'Eye (👁️) of the (👉) Tiger (🐯) maps the title words in order.',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
  {
    songId: 'en-4',
    language: 'English',
    songTitle: 'Here Comes the Sun',
    singer: 'The Beatles',
    movie: 'Abbey Road',
    emojiSequence: ['📍', '🚶', '➡️', '☀️'],
    wordMappings: [
      { emoji: '📍', word: 'Here' },
      { emoji: '🚶', word: 'Comes' },
      { emoji: '➡️', word: 'the' },
      { emoji: '☀️', word: 'Sun' },
    ],
    directEmojis: '📍🚶➡️☀️',
    creativeEmojis: '🌅☀️😊🌼',
    easyEmojis: '📍🚶➡️☀️',
    mediumEmojis: '👋🌅☀️',
    hardEmojis: '❄️➡️🌅',
    acceptedVariations: ['Here Comes the Sun'],
    hintArtistOrMovie: 'The Beatles · Abbey Road',
    distractors: ['Yellow Submarine', 'Fly Me to the Moon', 'Purple Rain'],
    answerExplanation: 'Here (📍) Comes (🚶➡️) the Sun (☀️) follows the original title order.',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
  {
    songId: 'en-5',
    language: 'English',
    songTitle: 'Firework',
    singer: 'Katy Perry',
    movie: 'Teenage Dream',
    emojiSequence: ['🔥', '💼', '🎆'],
    wordMappings: [
      { emoji: '🔥', word: 'Fire' },
      { emoji: '💼', word: 'Work' },
      { emoji: '🎆', word: 'Firework burst' },
    ],
    directEmojis: '🔥💼🎆',
    creativeEmojis: '🎆🎇🌃💥',
    easyEmojis: '🔥💼🎆',
    mediumEmojis: '🔥🛠️🎇',
    hardEmojis: '🧨🌌💥',
    acceptedVariations: ['Firework'],
    hintArtistOrMovie: 'Katy Perry · Pop Anthem',
    distractors: ['Ring of Fire', 'Dancing Queen', 'Umbrella'],
    answerExplanation: 'Fire (🔥) + Work (💼) = Firework (🎆) directly maps the song word.',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
  {
    songId: 'en-6',
    language: 'English',
    songTitle: 'Umbrella',
    singer: 'Rihanna',
    movie: 'Good Girl Gone Bad',
    emojiSequence: ['☂️', '🌧️', '🧍‍♀️'],
    wordMappings: [
      { emoji: '☂️', word: 'Umbrella' },
      { emoji: '🌧️', word: 'Rain' },
      { emoji: '🧍‍♀️', word: 'Stand under' },
    ],
    directEmojis: '☂️🌧️🧍‍♀️',
    creativeEmojis: '☔⛈️👫🤝',
    easyEmojis: '☂️🌧️🧍‍♀️',
    mediumEmojis: '☔💧🤝',
    hardEmojis: '⛈️🛡️👫',
    acceptedVariations: ['Umbrella'],
    hintArtistOrMovie: 'Rihanna · 2007 Hit',
    distractors: ['Purple Rain', 'Firework', 'Dancing Queen'],
    answerExplanation: 'Umbrella (☂️) in the rain (🌧️) standing under it (🧍‍♀️) identifies the title.',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
  {
    songId: 'en-7',
    language: 'English',
    songTitle: 'Ring of Fire',
    singer: 'Johnny Cash',
    movie: '',
    emojiSequence: ['💍', '⭕', '🔥'],
    wordMappings: [
      { emoji: '💍', word: 'Ring' },
      { emoji: '⭕', word: 'of (circle)' },
      { emoji: '🔥', word: 'Fire' },
    ],
    directEmojis: '💍⭕🔥',
    creativeEmojis: '⭕🔥⬇️🤠',
    easyEmojis: '💍⭕🔥',
    mediumEmojis: '⭕🔥⬇️🎸',
    hardEmojis: '🔄🌋🤠',
    acceptedVariations: ['Ring of Fire'],
    hintArtistOrMovie: 'Johnny Cash · Country Classic',
    distractors: ['Firework', 'Eye of the Tiger', 'Rocket Man'],
    answerExplanation: 'Ring (💍⭕) of Fire (🔥) directly maps the song title words.',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
  {
    songId: 'en-8',
    language: 'English',
    songTitle: 'Rocket Man',
    singer: 'Elton John',
    movie: 'Honky Chateau',
    emojiSequence: ['🚀', '👨', '🌌'],
    wordMappings: [
      { emoji: '🚀', word: 'Rocket' },
      { emoji: '👨', word: 'Man' },
      { emoji: '🌌', word: 'Space' },
    ],
    directEmojis: '🚀👨🌌',
    creativeEmojis: '👨‍🚀🚀🪐🎹',
    easyEmojis: '🚀👨🌌',
    mediumEmojis: '🚀👨‍🚀🪐',
    hardEmojis: '🛸🧑‍🚀☄️',
    acceptedVariations: ['Rocket Man'],
    hintArtistOrMovie: 'Elton John · 1972 Classic',
    distractors: ['Fly Me to the Moon', 'Yellow Submarine', 'Here Comes the Sun'],
    answerExplanation: 'Rocket (🚀) Man (👨) in space (🌌) directly maps the song title.',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
  {
    songId: 'en-9',
    language: 'English',
    songTitle: 'Dancing Queen',
    singer: 'ABBA',
    movie: 'Arrival',
    emojiSequence: ['💃', '👑', '👸'],
    wordMappings: [
      { emoji: '💃', word: 'Dancing' },
      { emoji: '👑', word: 'Crown' },
      { emoji: '👸', word: 'Queen' },
    ],
    directEmojis: '💃👑👸',
    creativeEmojis: '🪩💃👑👠',
    easyEmojis: '💃👑👸',
    mediumEmojis: '🪩💃👸',
    hardEmojis: '👠🪩🏰',
    acceptedVariations: ['Dancing Queen'],
    hintArtistOrMovie: 'ABBA · 1976 Disco Classic',
    distractors: ['Firework', 'Umbrella', 'Yellow Submarine'],
    answerExplanation: 'Dancing (💃) + Queen (👑👸) directly represents the song title.',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
  {
    songId: 'en-10',
    language: 'English',
    songTitle: 'Purple Rain',
    singer: 'Prince',
    movie: 'Purple Rain',
    emojiSequence: ['💜', '🟣', '🌧️'],
    wordMappings: [
      { emoji: '💜', word: 'Purple' },
      { emoji: '🟣', word: 'Purple color' },
      { emoji: '🌧️', word: 'Rain' },
    ],
    directEmojis: '💜🟣🌧️',
    creativeEmojis: '🟣☔🎸👑',
    easyEmojis: '💜🟣🌧️',
    mediumEmojis: '🟣⛈️💧🎸',
    hardEmojis: '🍇🌧️🎸',
    acceptedVariations: ['Purple Rain'],
    hintArtistOrMovie: 'Prince · 1984 Iconic Ballad',
    distractors: ['Umbrella', 'Here Comes the Sun', 'Ring of Fire'],
    answerExplanation: 'Purple (💜🟣) Rain (🌧️) maps the exact title words in sequence.',
    sourceType: 'verified_title',
    confidence: 'high',
    reviewNote: '',
  },
];

describe('30-song multi-language verification (10 Hindi, 10 Gujarati, 10 English)', () => {
  const catalogSuites: Array<{
    label: string;
    language: 'hindi' | 'gujarati' | 'english';
    samples: Array<{ songText: string; artistOrMovie: string }>;
    fixtures: RawAiPuzzleItem[];
  }> = [
    { label: '10 Hindi songs', language: 'hindi', samples: HINDI_SAMPLE_SONGS, fixtures: HINDI_FIXTURES },
    { label: '10 Gujarati songs', language: 'gujarati', samples: GUJARATI_SAMPLE_SONGS, fixtures: GUJARATI_FIXTURES },
    { label: '10 English songs', language: 'english', samples: ENGLISH_SAMPLE_SONGS, fixtures: ENGLISH_FIXTURES },
  ];

  for (const suite of catalogSuites) {
    it(`validates all ${suite.label} for language, 3–6 emojis, sequential mappings, difficulty, and zero player leakage`, async () => {
      assert.equal(suite.samples.length, 10);
      assert.equal(suite.fixtures.length, 10);

      const rawText = suite.samples.map((s) => `${s.songText} - ${s.artistOrMovie}`).join('\n');
      const entries = parseHostSongText(rawText, suite.language);
      assert.equal(entries.length, 10);

      const alignedFixtures = suite.fixtures.map((f, idx) => ({
        ...f,
        songId: entries[idx].id,
      }));

      const result = await generateValidatedPuzzles({
        entries,
        difficulty: 'mixed',
        language: suite.language,
        callModel: async () => alignedFixtures,
      });

      assert.equal(result.puzzles.length, 10);
      assert.equal(result.warningCount, 0, `Expected 0 warnings for ${suite.label}`);
      assert.equal(result.regeneratedSongIds.length, 0);

      const seenDifficulties = new Set<string>();

      for (const puzzle of result.puzzles) {
        // 1. Correct language
        assert.equal(puzzle.language, suite.language);
        assert.equal(puzzle.qualityStatus, 'approved');
        assert.equal(puzzle.qualityWarning, undefined);

        // 2. Strict 3–6 emojis across all variants
        for (const seq of [
          puzzle.directEmojis,
          puzzle.creativeEmojis,
          puzzle.variants.easy,
          puzzle.variants.medium,
          puzzle.variants.hard,
        ]) {
          const count = extractEmojis(seq).length;
          assert.ok(count >= 3 && count <= 6, `${puzzle.songTitle} had ${count} emojis (${seq})`);
        }

        // 3. Exact 1-to-1 sequential wordMappings
        assert.equal(puzzle.wordMappings.length, puzzle.emojiSequence.length);
        assert.ok(puzzle.wordMappings.length >= 3 && puzzle.wordMappings.length <= 6);
        for (const m of puzzle.wordMappings) {
          assert.ok(m.emoji.length > 0 && m.word.length > 0);
        }

        // 4. Difficulty progression
        assert.notEqual(puzzle.variants.easy, puzzle.variants.hard);
        seenDifficulties.add(puzzle.activeDifficulty);

        // 5. ZERO answer leakage during gameplay
        const playingView = buildPlayerStageSnapshot('playing', puzzle);
        assert.equal(playingView.phase, 'playing');
        assert.ok(extractEmojis(playingView.activeEmoji).length >= 3);
        assert.equal(playingView.songTitle, null);
        assert.equal(playingView.singer, null);
        assert.equal(playingView.wordMappings.length, 0);
        assert.equal(playingView.explanation, null);

        // 6. Full answer + language + singer + word mappings on Reveal
        const revealView = buildPlayerStageSnapshot('reveal', puzzle);
        assert.equal(revealView.phase, 'reveal');
        assert.equal(revealView.songTitle, puzzle.songTitle);
        assert.equal(revealView.singer, puzzle.artist);
        assert.equal(
          revealView.languageLabel,
          suite.language === 'hindi' ? 'Hindi' : suite.language === 'gujarati' ? 'Gujarati' : 'English'
        );
        assert.equal(revealView.wordMappings.length, puzzle.wordMappings.length);
        assert.ok(revealView.explanation && revealView.explanation.length > 0);
      }

      assert.deepEqual(seenDifficulties, new Set(['easy', 'medium', 'hard']));
    });
  }
});

describe('Automatic regeneration, host warning fallback, and title preservation', () => {
  it('automatically rejects generic/2-emoji output and regenerates with targeted critique', async () => {
    const entries: SongTextEntry[] = [
      {
        id: 'hi-repair',
        songText: 'फूल तुम्हें भेजा है ख़त में',
        artistOrMovie: 'Lata Mangeshkar & Mukesh',
        language: 'hindi',
      },
    ];

    const prompts: string[] = [];
    let callCount = 0;

    const result = await generateValidatedPuzzles({
      entries,
      difficulty: 'easy',
      language: 'hindi',
      callModel: async (prompt) => {
        callCount++;
        prompts.push(prompt);
        if (callCount === 1) {
          return [
            {
              ...HINDI_FIXTURES[0],
              songId: 'hi-repair',
              emojiSequence: ['❤️', '✨'],
              wordMappings: [
                { emoji: '❤️', word: 'vibe' },
                { emoji: '✨', word: 'mood' },
              ],
              directEmojis: '❤️✨',
              creativeEmojis: '❤️✨🎵',
              easyEmojis: '❤️✨',
              mediumEmojis: '❤️✨',
              hardEmojis: '❤️✨',
            },
          ];
        }
        return [{ ...HINDI_FIXTURES[0], songId: 'hi-repair' }];
      },
    });

    assert.equal(callCount, 2);
    assert.deepEqual(result.regeneratedSongIds, ['hi-repair']);
    assert.equal(result.warningCount, 0);
    assert.equal(result.puzzles[0].qualityStatus, 'approved');
    assert.equal(result.puzzles[0].directEmojis, '🌸👉📩💌✉️');
    assert.ok(prompts[1].includes('PREVIOUS ATTEMPT REJECTED'));
  });

  it('flags needs_review with a host warning instead of silently saving a poor puzzle', async () => {
    const entries: SongTextEntry[] = [
      {
        id: 'custom-1',
        songText: 'Unrecognized Custom Song',
        language: 'english',
      },
    ];

    const result = await generateValidatedPuzzles({
      entries,
      difficulty: 'medium',
      language: 'english',
      maxRepairPasses: 1,
      callModel: async () => [
        {
          songId: 'custom-1',
          language: 'English',
          songTitle: 'Unrecognized Custom Song',
          singer: 'Unknown / Custom',
          movie: '',
          emojiSequence: ['❤️', '✨', '🎵'],
          wordMappings: [
            { emoji: '❤️', word: 'vibe' },
            { emoji: '✨', word: 'mood' },
            { emoji: '🎵', word: 'music vibe' },
          ],
          directEmojis: '❤️✨🎵',
          creativeEmojis: '❤️✨🎵',
          easyEmojis: '❤️✨🎵',
          mediumEmojis: '❤️✨🎵',
          hardEmojis: '❤️✨🎵',
          acceptedVariations: ['Unrecognized Custom Song'],
          hintArtistOrMovie: 'Custom Song',
          distractors: ['Yellow Submarine', 'Purple Rain', 'Rocket Man'],
          answerExplanation: 'Custom song entry.',
          sourceType: 'custom_text',
          confidence: 'low',
          reviewNote: 'Could not map concrete words cleanly; please edit manually.',
        },
      ],
    });

    assert.equal(result.warningCount, 1);
    assert.equal(result.puzzles[0].qualityStatus, 'needs_review');
    assert.ok(result.puzzles[0].qualityWarning?.includes('edit manually'));
  });

  it('locks songTitle during reroll when preserveSongTitles is true and includes 3-language examples in prompt', async () => {
    const entries: SongTextEntry[] = [
      {
        id: 'en-lock',
        songText: 'Yellow Submarine',
        language: 'english',
      },
    ];

    const prompt = buildPuzzleGenerationPrompt({
      entries,
      difficulty: 'mixed',
      language: 'english',
      preserveSongTitles: true,
    });

    assert.ok(prompt.includes('फूल तुम्हें भेजा है ख़त में'));
    assert.ok(prompt.includes('પંખીડા ઓ પંખીડા'));
    assert.ok(prompt.includes('Yellow Submarine'));
    assert.ok(prompt.includes('3–6'));

    const result = await generateValidatedPuzzles({
      entries,
      difficulty: 'easy',
      language: 'english',
      preserveSongTitles: true,
      callModel: async () => [
        {
          ...ENGLISH_FIXTURES[0],
          songId: 'en-lock',
          songTitle: 'Different Renamed Song',
        },
      ],
    });

    assert.equal(result.puzzles[0].songTitle, 'Yellow Submarine');
  });
});
