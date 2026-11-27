/**
 * Fuzzy string matching supporting phonetic English, Hindi Devanagari, and Gujarati script guesses.
 */

export function normalizeGuess(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKC')
    // Strip Latin punctuation while keeping Devanagari (\u0900-\u097F) and Gujarati (\u0A80-\u0AFF)
    .replace(/[^a-z0-9\u0900-\u097F\u0A80-\u0AFF\s]/gi, ' ')
    // Collapse repeated vowels for Indian phonetic leniency (e.g., raataan -> ratan, aashiqui -> ashiqui)
    .replace(/([aeiou])\1+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);

  for (let j = 0; j <= b.length; j++) {
    prev[j] = j;
  }

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) {
      prev[j] = curr[j];
    }
  }
  return prev[b.length];
}

export function isFuzzyMatch(guess: string, songTitle: string, acceptedVariations: string[]): boolean {
  const normGuess = normalizeGuess(guess);
  if (normGuess.length < 2) return false;

  const candidates = [songTitle, ...acceptedVariations]
    .map((c) => normalizeGuess(c))
    .filter((c) => c.length >= 2);

  for (const target of candidates) {
    if (normGuess === target) return true;

    // Allow containment if user typed full phrase or core song hook (at least 65% of target)
    if (normGuess.length >= 4 && (target.includes(normGuess) || normGuess.includes(target))) {
      const ratio = Math.min(normGuess.length, target.length) / Math.max(normGuess.length, target.length);
      if (ratio >= 0.65) return true;
    }

    const distance = levenshteinDistance(normGuess, target);
    const maxLen = Math.max(normGuess.length, target.length);
    const similarity = 1 - distance / maxLen;

    // Strict enough to prevent random guesses, tolerant enough for Indian phonetic typos
    if (similarity >= 0.78 || (maxLen <= 7 && distance <= 1) || (maxLen > 7 && distance <= 2)) {
      return true;
    }
  }

  return false;
}

/**
 * High-precision speed scoring:
 * 1000 pts base with smooth time decay over the 30-second round.
 * Minimum 250 pts for a valid correct answer before hint penalty.
 * Hint penalty: -200 pts (floor 100 pts).
 */
export function calculateRoundPoints(
  isCorrect: boolean,
  timeTakenMs: number,
  durationSec: number,
  usedHint: boolean
): number {
  if (!isCorrect) return 0;
  const clampedMs = Math.max(0, Math.min(timeTakenMs, durationSec * 1000));
  const fractionRemaining = 1 - clampedMs / (durationSec * 1000);
  // 250 base floor + up to 750 speed bonus = 1000 max
  const rawScore = Math.round(250 + 750 * Math.pow(fractionRemaining, 0.85));
  const afterHint = usedHint ? Math.max(100, rawScore - 200) : rawScore;
  return Math.max(100, Math.min(1000, afterHint));
}
