import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { cleanYouTubeSongTitle, getFallbackTracks } from './src/data/fallbackPlaylists.ts';
import type { DifficultyLevel, LanguageOption, PlaylistTrack } from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractPlaylistId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (/^[A-Za-z0-9_-]{12,64}$/.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    const listParam = parsed.searchParams.get('list');
    if (listParam && /^[A-Za-z0-9_-]{10,80}$/.test(listParam)) {
      return listParam;
    }
  } catch {
    const match = trimmed.match(/[?&]list=([A-Za-z0-9_-]{10,80})/);
    if (match) return match[1];
  }
  return null;
}

function extractYouTubePlaylistVideos(html: string): Array<{ videoId: string; rawTitle: string; channel: string }> {
  const results: Array<{ videoId: string; rawTitle: string; channel: string }> = [];
  const seen = new Set<string>();

  // Locate ytInitialData JSON payload embedded in YouTube playlist HTML
  const marker = 'var ytInitialData = ';
  const startIdx = html.indexOf(marker);
  if (startIdx !== -1) {
    const jsonStart = startIdx + marker.length;
    const endIdx = html.indexOf(';</script>', jsonStart);
    if (endIdx !== -1) {
      try {
        const data = JSON.parse(html.slice(jsonStart, endIdx));
        const walk = (node: unknown): void => {
          if (!node || typeof node !== 'object') return;
          if (Array.isArray(node)) {
            for (const item of node) walk(item);
            return;
          }
          const rec = node as Record<string, unknown>;
          if (rec.playlistVideoRenderer && typeof rec.playlistVideoRenderer === 'object') {
            const renderer = rec.playlistVideoRenderer as Record<string, unknown>;
            const videoId = typeof renderer.videoId === 'string' ? renderer.videoId : '';
            const titleObj = renderer.title as { runs?: Array<{ text?: string }>; simpleText?: string } | undefined;
            const rawTitle = titleObj?.runs?.map((r) => r.text ?? '').join('') || titleObj?.simpleText || '';
            const bylineObj = renderer.shortBylineText as { runs?: Array<{ text?: string }> } | undefined;
            const channel = bylineObj?.runs?.map((r) => r.text ?? '').join('') || '';
            if (videoId && rawTitle && !seen.has(videoId) && !/^\[?(deleted|private) video\]?$/i.test(rawTitle)) {
              seen.add(videoId);
              results.push({ videoId, rawTitle, channel });
            }
          }
          for (const key of Object.keys(rec)) {
            walk(rec[key]);
          }
        };
        walk(data);
      } catch {
        // Fall through to regex extraction if JSON shape differs
      }
    }
  }

  return results;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Step 2: YouTube Playlist Parser (with clean title normalization, deduplication & offline fallback)
  app.post('/api/youtube/playlist', async (req, res) => {
    try {
      const playlistUrl = typeof req.body?.playlistUrl === 'string' ? req.body.playlistUrl : '';
      const language: LanguageOption =
        req.body?.language === 'hindi' || req.body?.language === 'gujarati' || req.body?.language === 'mixed'
          ? req.body.language
          : 'mixed';
      const songCount = Math.max(1, Math.min(30, Number(req.body?.songCount) || 10));

      const playlistId = extractPlaylistId(playlistUrl);
      if (!playlistId) {
        const fallbackTracks = getFallbackTracks(language, songCount);
        res.json({
          source: 'fallback',
          playlistId: null,
          warning: 'Loaded curated offline song library (paste a valid YouTube playlist URL with ?list=... to parse live tracks).',
          tracks: fallbackTracks,
        });
        return;
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);

      try {
        const ytRes = await fetch(`https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}`, {
          signal: controller.signal,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
            'Accept-Language': 'en-US,en;q=0.9',
          },
        });
        clearTimeout(timeout);

        if (!ytRes.ok) {
          throw new Error(`YouTube returned HTTP ${ytRes.status}`);
        }

        const html = await ytRes.text();
        const extracted = extractYouTubePlaylistVideos(html);

        if (extracted.length === 0) {
          const fallbackTracks = getFallbackTracks(language, songCount);
          res.json({
            source: 'fallback',
            playlistId,
            warning:
              'Could not read public tracks from that playlist (it may be private or region-gated). Loaded the curated offline library so you can continue immediately.',
            tracks: fallbackTracks,
          });
          return;
        }

        // Clean titles and deduplicate by normalized song name
        const deduped: PlaylistTrack[] = [];
        const seenNormalized = new Set<string>();

        for (const item of extracted) {
          const { cleanTitle, artist } = cleanYouTubeSongTitle(item.rawTitle);
          const normKey = cleanTitle.toLowerCase().replace(/[^a-z0-9\u0900-\u097F\u0A80-\u0AFF]/g, '');
          if (!normKey || seenNormalized.has(normKey)) continue;
          seenNormalized.add(normKey);

          deduped.push({
            id: `yt-${deduped.length + 1}-${item.videoId}`,
            videoId: item.videoId,
            rawTitle: item.rawTitle,
            cleanTitle,
            artist: artist !== 'Various Artists' ? artist : item.channel || 'Various Artists',
            language: language === 'gujarati' ? 'gujarati' : 'hindi',
            hookStartSeconds: 38,
            approved: true,
          });

          if (deduped.length >= songCount) break;
        }

        res.json({
          source: 'youtube',
          playlistId,
          warning: null,
          tracks: deduped,
        });
      } catch (fetchErr) {
        clearTimeout(timeout);
        const fallbackTracks = getFallbackTracks(language, songCount);
        res.json({
          source: 'fallback',
          playlistId,
          warning: `YouTube playlist fetch unavailable (${fetchErr instanceof Error ? fetchErr.message : 'network blocked'}). Loaded curated offline library for testing.`,
          tracks: fallbackTracks,
        });
      }
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to parse playlist.',
      });
    }
  });

  // Step 3: Gemini AI Emoji Puzzle Generator
  app.post('/api/gemini/puzzles', async (req, res) => {
    try {
      const tracks = Array.isArray(req.body?.tracks) ? (req.body.tracks as PlaylistTrack[]) : [];
      const difficulty: DifficultyLevel =
        req.body?.difficulty === 'easy' ||
        req.body?.difficulty === 'medium' ||
        req.body?.difficulty === 'hard' ||
        req.body?.difficulty === 'mixed'
          ? req.body.difficulty
          : 'mixed';
      const language: LanguageOption =
        req.body?.language === 'hindi' || req.body?.language === 'gujarati' || req.body?.language === 'mixed'
          ? req.body.language
          : 'mixed';
      const rerollFeedback = typeof req.body?.rerollFeedback === 'string' ? req.body.rerollFeedback.slice(0, 200) : '';

      if (tracks.length === 0 || tracks.length > 30) {
        res.status(400).json({ error: 'Provide between 1 and 30 approved songs to generate emoji puzzles.' });
        return;
      }

      const ai = createGeminiClient();

      const songListText = tracks
        .map(
          (t, i) =>
            `${i + 1}. id="${t.id}" | title="${t.cleanTitle}" | artist="${t.artist}" | movie="${t.movie || ''}" | lang="${t.language}"`
        )
        .join('\n');

      const prompt = `Create musical emoji quiz puzzles for these ${tracks.length} Indian songs (language focus: ${language}, target difficulty: ${difficulty}).
${rerollFeedback ? `Special reroll instruction: ${rerollFeedback}\n` : ''}
Songs:
${songListText}

Rules for EVERY song:
1. directEmojis: 3 to 6 vivid emojis translating the song title word-by-word directly (no text, emojis only).
2. creativeEmojis: 3 to 6 clever emojis capturing the song's iconic music video scene, emotion, or cultural vibe (no text, emojis only).
3. easyEmojis: 4 to 6 super clear, unmistakable emojis for casual/family players.
4. mediumEmojis: 3 to 5 balanced playful emojis.
5. hardEmojis: 2 to 4 cryptic, clever metaphorical emojis.
6. acceptedVariations: 4 to 7 accepted spellings including phonetic English variations (e.g., "kesariya", "kesaria"), shortened common names, and authentic Hindi Devanagari or Gujarati script title.
7. hintArtistOrMovie: Concise hint naming the singer and movie/album (max 50 chars) without giving away the exact song title.
8. distractors: Exactly 3 plausible decoy song titles from the same language/era (different from the real answer) for Multiple Choice mode.
9. hookStartSeconds: Integer between 20 and 75 representing the iconic chorus hook timestamp in the official YouTube video.
10. Keep songId identical to the input id.`;

      const responseSchema = {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            songId: { type: Type.STRING },
            directEmojis: { type: Type.STRING },
            creativeEmojis: { type: Type.STRING },
            easyEmojis: { type: Type.STRING },
            mediumEmojis: { type: Type.STRING },
            hardEmojis: { type: Type.STRING },
            acceptedVariations: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            hintArtistOrMovie: { type: Type.STRING },
            distractors: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            hookStartSeconds: { type: Type.INTEGER },
          },
          required: [
            'songId',
            'directEmojis',
            'creativeEmojis',
            'easyEmojis',
            'mediumEmojis',
            'hardEmojis',
            'acceptedVariations',
            'hintArtistOrMovie',
            'distractors',
            'hookStartSeconds',
          ],
        },
      };

      const systemInstruction =
        'You are an expert Bollywood and Gujarati music trivia host crafting hilarious, clever, accurate emoji puzzles for a family game night. Return strictly valid JSON matching the schema.';

      const isTransientError = (err: unknown): boolean => {
        const msg = err instanceof Error ? err.message : String(err);
        return (
          msg.includes('503') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('high demand') ||
          msg.includes('overloaded') ||
          msg.includes('429') ||
          msg.includes('RESOURCE_EXHAUSTED')
        );
      };

      const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

      // Attempt primary model with exponential backoff, then fall back to gemini-3.1-flash-lite on transient 503 spikes
      const attempts: Array<{ model: string; useThinking: boolean; delayMs: number }> = [
        { model: 'gemini-4-hydrogen', useThinking: true, delayMs: 0 },
        { model: 'gemini-4-hydrogen', useThinking: true, delayMs: 1200 },
        { model: 'gemini-3.1-flash-lite', useThinking: false, delayMs: 1500 },
        { model: 'gemini-3.1-flash-lite', useThinking: false, delayMs: 2500 },
      ];

      let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
      let lastError: unknown = null;

      for (const attempt of attempts) {
        if (attempt.delayMs > 0) {
          await sleep(attempt.delayMs);
        }
        try {
          response = await ai.models.generateContent({
            model: attempt.model,
            contents: prompt,
            config: {
              systemInstruction,
              ...(attempt.useThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
              responseMimeType: 'application/json',
              responseSchema,
            },
          });
          break;
        } catch (err) {
          lastError = err;
          if (!isTransientError(err)) {
            throw err;
          }
          console.warn(`Transient Gemini error on ${attempt.model}, retrying...`, err instanceof Error ? err.message : err);
        }
      }

      if (!response) {
        throw lastError || new Error('Gemini service is temporarily busy. Please try again in a moment.');
      }

      const rawJson = (response.text ?? '[]').trim();
      const generated = JSON.parse(rawJson) as Array<{
        songId: string;
        directEmojis: string;
        creativeEmojis: string;
        easyEmojis: string;
        mediumEmojis: string;
        hardEmojis: string;
        acceptedVariations: string[];
        hintArtistOrMovie: string;
        distractors: string[];
        hookStartSeconds: number;
      }>;

      const byId = new Map(generated.map((g) => [g.songId, g]));
      const difficultyCycle: Array<'easy' | 'medium' | 'hard'> = ['easy', 'medium', 'hard'];

      const puzzles = tracks.map((track, idx) => {
        const aiItem = byId.get(track.id) ?? generated[idx];
        const assignedDiff: 'easy' | 'medium' | 'hard' =
          difficulty === 'mixed' ? difficultyCycle[idx % 3] : difficulty;

        return {
          id: track.id,
          videoId: track.videoId,
          songTitle: track.cleanTitle,
          artist: track.artist,
          movie: track.movie || '',
          language: track.language,
          directEmojis: aiItem?.directEmojis || '🎵🎤✨',
          creativeEmojis: aiItem?.creativeEmojis || '🎬🎶💫',
          variants: {
            easy: aiItem?.easyEmojis || aiItem?.directEmojis || '🎵🎤✨',
            medium: aiItem?.mediumEmojis || aiItem?.creativeEmojis || '🎶✨❤️',
            hard: aiItem?.hardEmojis || '🎼🌌✨',
          },
          activeDifficulty: assignedDiff,
          activeStyle: 'direct' as const,
          acceptedVariations: Array.isArray(aiItem?.acceptedVariations)
            ? aiItem.acceptedVariations.slice(0, 8)
            : [track.cleanTitle],
          hintArtistOrMovie: aiItem?.hintArtistOrMovie || `${track.artist}${track.movie ? ` · ${track.movie}` : ''}`,
          distractors:
            Array.isArray(aiItem?.distractors) && aiItem.distractors.length >= 3
              ? aiItem.distractors.slice(0, 3)
              : ['Tum Hi Ho', 'Chogada', 'Kabira'].filter((d) => d.toLowerCase() !== track.cleanTitle.toLowerCase()),
          hookStartSeconds:
            typeof aiItem?.hookStartSeconds === 'number' && aiItem.hookStartSeconds >= 10 && aiItem.hookStartSeconds <= 120
              ? Math.round(aiItem.hookStartSeconds)
              : track.hookStartSeconds || 38,
        };
      });

      res.json({ puzzles });
    } catch (error) {
      console.error('Gemini puzzle generation error:', error);
      const rawMessage = error instanceof Error ? error.message : 'Failed to generate emoji puzzles with Gemini.';
      let friendlyMessage = rawMessage;
      try {
        const parsed = JSON.parse(rawMessage);
        if (parsed?.error?.message) {
          friendlyMessage = parsed.error.message;
        }
      } catch {
        // Keep rawMessage
      }

      const status =
        rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED')
          ? 403
          : rawMessage.includes('RESOURCE_EXHAUSTED') || rawMessage.includes('429')
            ? 429
            : rawMessage.includes('503') || rawMessage.includes('UNAVAILABLE')
              ? 503
              : 500;
      res.status(status).json({ error: friendlyMessage });
    }
  });

  // Vite dev middleware vs production static assets
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Family Music Night server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
