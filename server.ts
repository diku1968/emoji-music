import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { DifficultyLevel, LanguageOption, SongTextEntry } from './src/types.ts';
import {
  EMOJI_QUIZ_SYSTEM_INSTRUCTION,
  RAW_PUZZLE_RESPONSE_SCHEMA,
  generateValidatedPuzzles,
  type RawAiPuzzleItem,
} from './src/services/emojiPuzzleGenerator.ts';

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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Allow cross-origin requests from GitHub Pages (or configured ALLOWED_ORIGINS) to /api/*
  const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use('/api', (req, res, next) => {
    const requestOrigin = req.headers.origin;
    if (allowedOrigins.length === 0) {
      res.setHeader('Access-Control-Allow-Origin', '*');
    } else if (requestOrigin && allowedOrigins.includes(requestOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', requestOrigin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Gemini AI Emoji Puzzle Generator from Host-entered Song Titles / Lyrics Text
  app.post('/api/gemini/puzzles', async (req, res) => {
    try {
      const entries = Array.isArray(req.body?.entries) ? (req.body.entries as SongTextEntry[]) : [];
      const difficulty: DifficultyLevel =
        req.body?.difficulty === 'easy' ||
        req.body?.difficulty === 'medium' ||
        req.body?.difficulty === 'hard' ||
        req.body?.difficulty === 'mixed'
          ? req.body.difficulty
          : 'mixed';
      const language: LanguageOption =
        req.body?.language === 'hindi' ||
        req.body?.language === 'gujarati' ||
        req.body?.language === 'english' ||
        req.body?.language === 'mixed'
          ? req.body.language
          : 'mixed';
      const rerollFeedback =
        typeof req.body?.rerollFeedback === 'string' ? req.body.rerollFeedback.slice(0, 300) : '';
      const preserveSongTitles = Boolean(req.body?.preserveSongTitles);

      if (entries.length === 0 || entries.length > 30) {
        res.status(400).json({ error: 'Enter between 1 and 30 songs to generate emoji puzzles.' });
        return;
      }

      const ai = createGeminiClient();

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

      const callModel = async (prompt: string): Promise<RawAiPuzzleItem[]> => {
        const attempts: Array<{ model: string; thinkingLevel?: ThinkingLevel; delayMs: number }> = [
          { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.MEDIUM, delayMs: 0 },
          { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, delayMs: 1200 },
          { model: 'gemini-3.1-flash-lite', delayMs: 1500 },
          { model: 'gemini-3.1-flash-lite', delayMs: 2500 },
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
                systemInstruction: EMOJI_QUIZ_SYSTEM_INSTRUCTION,
                ...(attempt.thinkingLevel
                  ? { thinkingConfig: { thinkingLevel: attempt.thinkingLevel } }
                  : {}),
                responseMimeType: 'application/json',
                responseSchema: RAW_PUZZLE_RESPONSE_SCHEMA,
              },
            });
            break;
          } catch (err) {
            lastError = err;
            if (!isTransientError(err)) {
              throw err;
            }
            console.warn(
              `Transient Gemini error on ${attempt.model}, retrying...`,
              err instanceof Error ? err.message : err
            );
          }
        }

        if (!response) {
          throw lastError || new Error('Gemini service is temporarily busy. Please try again in a moment.');
        }

        const rawJson = (response.text ?? '[]').trim();
        const parsed = JSON.parse(rawJson);
        return Array.isArray(parsed) ? (parsed as RawAiPuzzleItem[]) : [];
      };

      const result = await generateValidatedPuzzles({
        entries,
        difficulty,
        language,
        rerollFeedback,
        preserveSongTitles,
        maxRepairPasses: 2,
        callModel,
      });

      res.json({
        puzzles: result.puzzles,
        regeneratedSongIds: result.regeneratedSongIds,
        warningCount: result.warningCount,
      });
    } catch (error) {
      console.error('Gemini puzzle generation error:', error);
      const rawMessage =
        error instanceof Error ? error.message : 'Failed to generate emoji puzzles with Gemini.';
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
