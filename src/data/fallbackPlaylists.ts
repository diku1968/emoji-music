import type { LanguageOption, SongLanguage, SongTextEntry } from '../types.ts';

export const HINDI_SAMPLE_SONGS: Array<{ songText: string; artistOrMovie: string }> = [
  { songText: 'फूल तुम्हें भेजा है ख़त में', artistOrMovie: 'Lata Mangeshkar & Mukesh · Saraswatichandra' },
  { songText: 'चंदा है तू, मेरा सूरज है तू', artistOrMovie: 'Lata Mangeshkar · Aradhana' },
  { songText: 'लग जा गले', artistOrMovie: 'Lata Mangeshkar · Woh Kaun Thi' },
  { songText: 'सूरज हुआ मद्धम', artistOrMovie: 'Sonu Nigam & Alka Yagnik · K3G' },
  { songText: 'काला चश्मा', artistOrMovie: 'Badshah & Neha Kakkar · Baar Baar Dekho' },
  { songText: 'छैया छैया', artistOrMovie: 'Sukhwinder Singh & Sapna Awasthi · Dil Se' },
  { songText: 'तारे ज़मीन पर', artistOrMovie: 'Shankar Mahadevan · Taare Zameen Par' },
  { songText: 'बदतमीज़ दिल', artistOrMovie: 'Benny Dayal · Yeh Jawaani Hai Deewani' },
  { songText: 'रातें लम्बियां', artistOrMovie: 'Jubin Nautiyal & Asees Kaur · Shershaah' },
  { songText: 'कल हो ना हो', artistOrMovie: 'Sonu Nigam · Kal Ho Naa Ho' },
];

export const GUJARATI_SAMPLE_SONGS: Array<{ songText: string; artistOrMovie: string }> = [
  { songText: 'પંખીડા ઓ પંખીડા', artistOrMovie: 'Praful Dave · Navratri Classic' },
  { songText: 'ચાંદ ને કહો', artistOrMovie: 'Jigardan Gadhavi · Chaal Jeevi Laiye' },
  { songText: 'ચાર ચાર બંગડી', artistOrMovie: 'Kinjal Dave · Gujarati Pop' },
  { songText: 'વ્હાલમ આવો ને', artistOrMovie: 'Jigardan Gadhavi · Love Ni Bhavai' },
  { songText: 'ખલાસી', artistOrMovie: 'Aditya Gadhvi · Coke Studio Bharat' },
  { songText: 'ચોગાડા તારા', artistOrMovie: 'Darshan Raval · Loveyatri' },
  { songText: 'નગાડા સંગ ઢોલ', artistOrMovie: 'Shreya Ghoshal · Ram-Leela' },
  { songText: 'ઢોલીડા', artistOrMovie: 'Janhvi Shrimankar · Gangubai Kathiawadi' },
  { songText: 'મોર બની થનગાટ કરે', artistOrMovie: 'Osman Mir · Ram-Leela' },
  { songText: 'સાયબો રે ગોવાળિયો', artistOrMovie: 'Gujarati Folk Classic' },
];

export const ENGLISH_SAMPLE_SONGS: Array<{ songText: string; artistOrMovie: string }> = [
  { songText: 'Yellow Submarine', artistOrMovie: 'The Beatles' },
  { songText: 'Fly Me to the Moon', artistOrMovie: 'Frank Sinatra' },
  { songText: 'Eye of the Tiger', artistOrMovie: 'Survivor' },
  { songText: 'Here Comes the Sun', artistOrMovie: 'The Beatles' },
  { songText: 'Firework', artistOrMovie: 'Katy Perry' },
  { songText: 'Umbrella', artistOrMovie: 'Rihanna' },
  { songText: 'Ring of Fire', artistOrMovie: 'Johnny Cash' },
  { songText: 'Rocket Man', artistOrMovie: 'Elton John' },
  { songText: 'Dancing Queen', artistOrMovie: 'ABBA' },
  { songText: 'Purple Rain', artistOrMovie: 'Prince' },
];

export function getSampleSongLines(language: LanguageOption, count = 10): string {
  let pool: Array<{ songText: string; artistOrMovie: string }>;
  if (language === 'hindi') {
    pool = HINDI_SAMPLE_SONGS;
  } else if (language === 'gujarati') {
    pool = GUJARATI_SAMPLE_SONGS;
  } else if (language === 'english') {
    pool = ENGLISH_SAMPLE_SONGS;
  } else {
    pool = [];
    const maxLen = Math.max(
      HINDI_SAMPLE_SONGS.length,
      GUJARATI_SAMPLE_SONGS.length,
      ENGLISH_SAMPLE_SONGS.length
    );
    for (let i = 0; i < maxLen; i++) {
      if (HINDI_SAMPLE_SONGS[i]) pool.push(HINDI_SAMPLE_SONGS[i]);
      if (GUJARATI_SAMPLE_SONGS[i]) pool.push(GUJARATI_SAMPLE_SONGS[i]);
      if (ENGLISH_SAMPLE_SONGS[i]) pool.push(ENGLISH_SAMPLE_SONGS[i]);
    }
  }
  return pool
    .slice(0, Math.max(1, Math.min(count, pool.length)))
    .map((s) => `${s.songText} - ${s.artistOrMovie}`)
    .join('\n');
}

export function detectSongLanguage(songText: string, selectedCategory: LanguageOption): SongLanguage {
  if (selectedCategory === 'hindi' || selectedCategory === 'gujarati' || selectedCategory === 'english') {
    return selectedCategory;
  }
  if (/[\u0A80-\u0AFF]/.test(songText)) return 'gujarati';
  if (/[\u0900-\u097F]/.test(songText)) return 'hindi';
  // Detect common English song titles vs Hinglish when in mixed mode
  if (
    /\b(the|of|to|in|my|you|me|fire|moon|sun|rain|queen|tiger|rocket|submarine|umbrella|dancing|yellow|purple|here|comes|fly|ring|eye|firework)\b/i.test(
      songText
    )
  ) {
    return 'english';
  }
  return 'hindi';
}

/**
 * Parses host-entered song text (one song title or lyric line per line).
 * Supports optional "Song Name - Singer / Movie" format, deduplicates entries,
 * and tags each song with its original language category.
 */
export function parseHostSongText(rawText: string, language: LanguageOption): SongTextEntry[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*\d+[\.\)]\s*/, '').trim())
    .filter((line) => line.length > 0);

  const entries: SongTextEntry[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    const [left, ...rest] = line.split(/\s+[-|–—]\s+/);
    const songText = (left || line).trim().slice(0, 100);
    const artistOrMovie = rest.join(' · ').trim().slice(0, 80);
    const norm = songText.toLowerCase().replace(/\s+/g, '');
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);

    const entryLang = detectSongLanguage(songText, language);

    entries.push({
      id: `song-${entries.length + 1}-${norm.slice(0, 12).replace(/[^a-z0-9]/g, '') || entries.length + 1}`,
      songText,
      artistOrMovie: artistOrMovie || undefined,
      language: entryLang,
    });

    if (entries.length >= 30) break;
  }

  return entries;
}
