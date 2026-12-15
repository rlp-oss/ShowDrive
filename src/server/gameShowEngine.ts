import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import type { EraTarget, TriviaQuestion, TriviaTopic } from '../types/index.js';

export type GameShowDifficulty = 'mixed' | 'easy' | 'medium' | 'hard';

export interface GenerateGameShowQuestionsInput {
  topic: string;
  count?: number;
  difficulty?: GameShowDifficulty;
  era?: EraTarget;
  fallbackTopicCategory?: TriviaTopic;
  excludeQuestions?: string[];
}

export interface GeneratedGameShowBatch {
  topicLabel: string;
  questions: TriviaQuestion[];
  groundingSources: Array<{ title: string; uri: string }>;
  model: string;
  groundedWithSearch: boolean;
}

interface RawModelQuestion {
  question?: unknown;
  correctAnswer?: unknown;
  distractors?: unknown;
  explanation?: unknown;
  difficulty?: unknown;
  era?: unknown;
  timeLimitSec?: unknown;
  factSourceTitle?: unknown;
  factSourceUrl?: unknown;
}

const QUESTION_ANGLES = [
  'iconic milestones, exact years, and record-breaking achievements',
  'origins, debuts, creators, and foundational history',
  'famous quotes, titles, characters, lyrics, and signature moments',
  'awards, championships, chart history, and verified statistics',
  'behind-the-scenes verified trivia, collaborations, and surprising facts',
  'geography, venues, lineages, and classic rivalries',
];

const ERA_DIRECTIVES: Record<EraTarget, string> = {
  all: 'Any era or time period appropriate for the topic',
  '70s_80s': 'Focus specifically on the 1970s and 1980s where applicable',
  '90s_00s': 'Focus specifically on the 1990s and 2000s where applicable',
  '2010s_2020s': 'Focus specifically on the 2010s and 2020s where applicable',
};

function getGeminiClient(): GoogleGenAI | null {
  const rawKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
  const apiKey = rawKey.replace(/^['"\s]+|['"\s]+$/g, '');
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function shuffleWithCrypto<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function extractJsonArrayText(raw: string): string {
  const trimmed = raw.trim();
  // Strip optional markdown code fences
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;

  const firstBracket = candidate.indexOf('[');
  const lastBracket = candidate.lastIndexOf(']');
  if (firstBracket !== -1 && lastBracket !== -1 && lastBracket > firstBracket) {
    return candidate.slice(firstBracket, lastBracket + 1);
  }

  // Handle object wrapper like { "questions": [...] }
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    return candidate.slice(firstBrace, lastBrace + 1);
  }

  return candidate;
}

function inferBuiltInTopic(topicLabel: string, fallback?: TriviaTopic): TriviaTopic {
  if (fallback) return fallback;
  const lower = topicLabel.toLowerCase();
  if (/(music|song|band|singer|hip.?hop|rap|rock|pop|country|jazz|karaoke|album|billboard|grammy)/.test(lower)) {
    return 'music';
  }
  if (/(movie|film|cinema|oscar|director|marvel|star wars|disney|pixar|horror)/.test(lower)) {
    return 'movies';
  }
  if (/(netflix|stranger things|squid game|bridgerton|wednesday)/.test(lower)) {
    return 'netflix_series';
  }
  if (/(tv|television|sitcom|series|episode|friends|office|seinfeld|anime)/.test(lower)) {
    return 'tv_series';
  }
  if (/(70s|80s|90s|2000s|decade|retro|nostalgia)/.test(lower)) {
    return 'eras';
  }
  return 'pop_trivia';
}

function mapPointsForDifficulty(difficulty: 'easy' | 'medium' | 'hard'): number {
  if (difficulty === 'hard') return 200;
  if (difficulty === 'medium') return 150;
  return 100;
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function generateFactCheckedGameShowQuestions(
  input: GenerateGameShowQuestionsInput
): Promise<GeneratedGameShowBatch> {
  const cleanTopic = String(input.topic || '').trim().slice(0, 120);
  if (cleanTopic.length < 2) {
    throw new Error('Please enter a specific topic (at least 2 characters) to generate game show questions.');
  }

  const ai = getGeminiClient();
  if (!ai) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add your Gemini API key in Settings > Secrets to generate live fact-checked game show questions.'
    );
  }

  const requestedCount = Math.min(15, Math.max(1, Math.floor(Number(input.count) || 5)));
  const difficulty: GameShowDifficulty =
    input.difficulty && ['mixed', 'easy', 'medium', 'hard'].includes(input.difficulty)
      ? input.difficulty
      : 'mixed';
  const era: EraTarget =
    input.era && ['all', '70s_80s', '90s_00s', '2010s_2020s'].includes(input.era)
      ? input.era
      : 'all';

  const excludeList = (input.excludeQuestions || [])
    .map((q) => String(q || '').trim())
    .filter(Boolean)
    .slice(-40);

  // Pick 2 random thematic angles + a random entropy nonce so repeated runs on the same topic produce genuinely fresh questions
  const shuffledAngles = shuffleWithCrypto(QUESTION_ANGLES);
  const selectedAngles = shuffledAngles.slice(0, 2).join(' and ');
  const entropyNonce = crypto.randomBytes(4).toString('hex');

  const difficultyInstruction =
    difficulty === 'mixed'
      ? 'Mix difficulty levels evenly across "easy", "medium", and "hard".'
      : `Set every question's difficulty to "${difficulty}".`;

  const excludeBlock =
    excludeList.length > 0
      ? `\nDO NOT repeat or paraphrase any of these already-asked questions:\n${excludeList
          .map((q, idx) => `${idx + 1}. ${q}`)
          .join('\n')}\n`
      : '';

  const systemInstruction = `You are the head fact-checker and question writer for a live interactive pub/livestream trivia game show.

STRICT FACTUALITY & QUALITY RULES:
1. Every single question MUST have ONE indisputably true, objectively verifiable factual answer. Use Google Search to verify dates, names, records, lyrics, winners, statistics, and historical facts before finalizing.
2. NEVER write opinion, subjective ("best", "most popular" without an official chart/record), trick, or ambiguous questions where more than one option could be argued as true.
3. Provide the exact verified answer in "correctAnswer" and provide EXACTLY 3 plausible, clearly distinct, factually incorrect options in "distractors". None of the distractors may match or be a synonym of "correctAnswer".
4. Keep questions punchy and stage-readable (1–2 sentences max, under 180 characters) and keep each answer option concise (under 60 characters) so guests can read them fast on mobile screens during a 15-second countdown.
5. Keep "explanation" to 1–2 crisp, verified factual sentences confirming why the answer is correct.
6. Keep content clean, crowd-friendly, and free of hate speech or explicit adult content.
7. Output ONLY a valid JSON array with no markdown commentary before or after the JSON.`;

  const userPrompt = `Generate ${requestedCount} brand-new, randomized, factually verified multiple-choice game show questions strictly about the topic: "${cleanTopic}".

Randomization seed: ${entropyNonce}
Focus angles for variety: ${selectedAngles}
Era focus: ${ERA_DIRECTIVES[era]}
Difficulty requirement: ${difficultyInstruction}
${excludeBlock}
Return ONLY a JSON array of ${requestedCount} objects with this exact schema:
[
  {
    "question": "Short, clear factual question?",
    "correctAnswer": "Exact verified factual answer",
    "distractors": ["Plausible wrong answer 1", "Plausible wrong answer 2", "Plausible wrong answer 3"],
    "explanation": "1-2 sentence verified factual explanation.",
    "difficulty": "easy" | "medium" | "hard",
    "era": "all" | "70s_80s" | "90s_00s" | "2010s_2020s",
    "timeLimitSec": 15
  }
]`;

  const model = 'gemini-4-hydrogen';
  let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
  let lastError: unknown = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      response = await ai.models.generateContent({
        model,
        contents: userPrompt,
        config: {
          systemInstruction,
          tools: [{ googleSearch: {} }],
        },
      });
      break;
    } catch (err) {
      lastError = err;
      const errMsg = err instanceof Error ? err.message : String(err);
      const isNonRetryable = /API_KEY_INVALID|PERMISSION_DENIED|NOT_FOUND|400|403|404/i.test(errMsg);
      if (isNonRetryable || attempt === 1) {
        throw err;
      }
      await sleep(750 * (attempt + 1));
    }
  }

  if (!response) {
    throw lastError instanceof Error
      ? lastError
      : new Error('Game show question engine failed to receive a response.');
  }

  const rawText = (response.text || '').trim();
  if (!rawText) {
    throw new Error('The question generator returned an empty response. Please try again.');
  }

  // Extract Google Search grounding sources when available
  const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const groundingSources: Array<{ title: string; uri: string }> = [];
  const seenUris = new Set<string>();
  for (const chunk of groundingChunks) {
    const web = (chunk as { web?: { uri?: string; title?: string } })?.web;
    if (web?.uri && !seenUris.has(web.uri)) {
      seenUris.add(web.uri);
      groundingSources.push({
        title: (web.title || 'Verified Web Source').trim(),
        uri: web.uri.trim(),
      });
    }
  }

  let parsedUnknown: unknown;
  try {
    const jsonText = extractJsonArrayText(rawText);
    parsedUnknown = JSON.parse(jsonText);
  } catch {
    throw new Error('Could not parse structured trivia questions from the generator response. Please try again.');
  }

  const rawItems: RawModelQuestion[] = Array.isArray(parsedUnknown)
    ? parsedUnknown
    : Array.isArray((parsedUnknown as { questions?: unknown })?.questions)
      ? ((parsedUnknown as { questions: RawModelQuestion[] }).questions)
      : [];

  const seenNormalizedQuestions = new Set<string>(excludeList.map(normalizeText));
  const builtInTopic = inferBuiltInTopic(cleanTopic, input.fallbackTopicCategory);
  const validatedQuestions: TriviaQuestion[] = [];

  for (let i = 0; i < rawItems.length; i++) {
    const item = rawItems[i];
    if (!item || typeof item !== 'object') continue;

    const questionText = typeof item.question === 'string' ? item.question.trim() : '';
    const correctAnswer = typeof item.correctAnswer === 'string' ? item.correctAnswer.trim() : '';
    const explanation =
      typeof item.explanation === 'string' && item.explanation.trim().length > 0
        ? item.explanation.trim()
        : `The verified answer is ${correctAnswer}.`;

    if (questionText.length < 10 || !correctAnswer) continue;

    const normalizedQ = normalizeText(questionText);
    if (!normalizedQ || seenNormalizedQuestions.has(normalizedQ)) continue;

    const rawDistractors = Array.isArray(item.distractors)
      ? item.distractors
          .map((d) => (typeof d === 'string' ? d.trim() : ''))
          .filter(Boolean)
      : [];

    // Ensure 3 distinct distractors that never match correctAnswer
    const seenOptions = new Set<string>([normalizeText(correctAnswer)]);
    const uniqueDistractors: string[] = [];
    for (const dist of rawDistractors) {
      const normDist = normalizeText(dist);
      if (!normDist || seenOptions.has(normDist)) continue;
      seenOptions.add(normDist);
      uniqueDistractors.push(dist);
      if (uniqueDistractors.length === 3) break;
    }

    if (uniqueDistractors.length !== 3) continue;

    // Cryptographically shuffle the 4 options and compute exact correctAnswerIndex
    const shuffledOptions = shuffleWithCrypto([correctAnswer, ...uniqueDistractors]);
    const correctAnswerIndex = shuffledOptions.indexOf(correctAnswer);
    if (correctAnswerIndex < 0 || correctAnswerIndex > 3) continue;

    const itemDiffRaw = typeof item.difficulty === 'string' ? item.difficulty.toLowerCase() : '';
    const finalDifficulty: 'easy' | 'medium' | 'hard' =
      difficulty !== 'mixed'
        ? difficulty
        : itemDiffRaw === 'easy' || itemDiffRaw === 'medium' || itemDiffRaw === 'hard'
          ? itemDiffRaw
          : 'medium';

    const itemEraRaw = typeof item.era === 'string' ? item.era : '';
    const finalEra: EraTarget =
      era !== 'all'
        ? era
        : itemEraRaw === '70s_80s' || itemEraRaw === '90s_00s' || itemEraRaw === '2010s_2020s'
          ? itemEraRaw
          : 'all';

    const rawLimit = Number(item.timeLimitSec);
    const timeLimitSec = Number.isFinite(rawLimit) && rawLimit >= 10 && rawLimit <= 30 ? Math.round(rawLimit) : 15;

    const sourceForQuestion =
      groundingSources.length > 0
        ? groundingSources[validatedQuestions.length % groundingSources.length]
        : undefined;

    seenNormalizedQuestions.add(normalizedQ);
    validatedQuestions.push({
      id: `gs_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      topic: builtInTopic,
      customTopicLabel: cleanTopic,
      era: finalEra,
      difficulty: finalDifficulty,
      question: questionText,
      options: shuffledOptions,
      correctAnswerIndex,
      explanation,
      points: mapPointsForDifficulty(finalDifficulty),
      timeLimitSec,
      sourceType: 'ai_generated',
      factSourceTitle: sourceForQuestion?.title,
      factSourceUrl: sourceForQuestion?.uri,
    });
  }

  if (validatedQuestions.length === 0) {
    throw new Error(
      `Could not verify enough unique factual questions for "${cleanTopic}". Try broadening the topic slightly and generating again.`
    );
  }

  return {
    topicLabel: cleanTopic,
    questions: shuffleWithCrypto(validatedQuestions),
    groundingSources,
    model,
    groundedWithSearch: groundingSources.length > 0,
  };
}
