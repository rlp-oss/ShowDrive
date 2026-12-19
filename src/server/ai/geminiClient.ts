import { GoogleGenAI } from '@google/genai';

/**
 * Reads the server-side Gemini API key from environment variables,
 * stripping any accidental surrounding quotes or whitespace.
 */
export function getGeminiApiKey(): string {
  const rawKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
  return rawKey.replace(/^['"\s]+|['"\s]+$/g, '');
}

/**
 * Returns a configured GoogleGenAI client for server-side agents and scanners,
 * or null if no Gemini API key is configured.
 */
export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = getGeminiApiKey();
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
