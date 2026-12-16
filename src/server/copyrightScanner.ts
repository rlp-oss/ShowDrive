import { GoogleGenAI } from '@google/genai';
import { KARAOKE_CATALOG } from '../data/karaokeCatalog.js';
import type { CopyrightScanReport, CopyrightScanSource, CopyrightScanVerdict } from '../types/index.js';

export interface CopyrightScanInput {
  bandName: string;
  songTitle: string;
  lyrics: string;
  proofOfOwnershipText: string;
  ownershipRegistrationId?: string;
  wavOriginalName?: string;
}

const SCAN_MODEL = 'gemini-4-hydrogen';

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

function normalize(str: string): string {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function checkBuiltInKaraokeCatalog(
  songTitle: string,
  bandName: string
): { matchedTitle: string; matchedArtist: string } | null {
  const normTitle = normalize(songTitle);
  const normBand = normalize(bandName);
  if (normTitle.length < 4) return null;

  for (const item of KARAOKE_CATALOG) {
    const catTitle = normalize(item.title);
    const catArtist = normalize(item.artist);
    if (!catTitle) continue;
    // Flag exact famous commercial song title match where the submitting band is NOT the famous artist
    if (catTitle === normTitle && catArtist && catArtist !== normBand) {
      return { matchedTitle: item.title, matchedArtist: item.artist };
    }
  }
  return null;
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fence ? fence[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(candidate.slice(start, end + 1));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function runCopyrightInfringementScan(
  input: CopyrightScanInput
): Promise<CopyrightScanReport> {
  const now = Date.now();
  const catalogMatch = checkBuiltInKaraokeCatalog(input.songTitle, input.bandName);

  const ai = getGeminiClient();
  if (!ai) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to run live copyright scans.'
    );
  }

  const lyricExcerpt = input.lyrics.slice(0, 3500);
  const systemInstruction = [
    'You are a music copyright compliance analyst screening artist submissions for a live venue original-song recording night.',
    'Use Google Search to check whether the submitted lyrics or song title belong to an existing commercial copyrighted song by a DIFFERENT artist/songwriter/record label.',
    'Rules:',
    '1) If the submitted lyrics clearly copy or reproduce a known copyrighted song (cover song, famous chorus/verse, or commercial karaoke track) by another artist, set verdict to "infringement_detected" with high confidence (80-100).',
    '2) If the lyrics appear original and do NOT match a third-party copyrighted song (or match only the submitting band/artist themselves) AND proof of ownership is plausible, set verdict to "clear".',
    '3) If the title matches a famous song but the lyrics are completely original, check carefully — same title alone is NOT infringement if lyrics are 100% original, unless the lyrics match the famous song.',
    '4) If lyrics are too vague/short or ownership is ambiguous (e.g. partial quotes of a famous song, or conflicting credits), set verdict to "needs_manual_review".',
    'Return ONLY a valid JSON object matching this exact shape (no extra text outside JSON):',
    '{"verdict":"clear"|"infringement_detected"|"needs_manual_review","confidence":0-100,"summary":"concise 1-2 sentence explanation","matchedTrackTitle":"optional existing track title or empty string","matchedRightsHolder":"optional existing artist/publisher or empty string","flags":["specific finding 1","specific finding 2"]}',
  ].join('\n');

  const prompt = [
    `Submitting Band / Artist: ${input.bandName}`,
    `Submitted Song Title: ${input.songTitle}`,
    `Backing Track Filename: ${input.wavOriginalName || 'N/A'}`,
    `Ownership Registration ID: ${input.ownershipRegistrationId || 'None provided'}`,
    `Proof of Ownership Statement: ${input.proofOfOwnershipText || 'None provided'}`,
    catalogMatch
      ? `Pre-check Note: Title matches commercial karaoke catalog entry "${catalogMatch.matchedTitle}" by "${catalogMatch.matchedArtist}" — verify whether the submitted lyrics are from that copyrighted song or are completely original.`
      : '',
    '',
    'Submitted Lyrics:',
    lyricExcerpt,
  ]
    .filter(Boolean)
    .join('\n');

  const interaction = await ai.interactions.create({
    model: SCAN_MODEL,
    system_instruction: systemInstruction,
    input: prompt,
    tools: [{ type: 'google_search' }],
    generation_config: { thinking_level: 'low' },
    store: false,
  });

  // Extract grounded Google Search citations
  const sources: CopyrightScanSource[] = [];
  const seenUrls = new Set<string>();
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url && !seenUrls.has(ann.url)) {
              seenUrls.add(ann.url);
              sources.push({ url: ann.url, title: ann.title });
            }
          }
        }
      }
    }
  }

  const rawText = (interaction.output_text || '').trim();
  const parsed = extractJsonObject(rawText);
  if (!parsed) {
    throw new Error('Copyright scanner returned an unreadable response. Please retry scan.');
  }

  const rawVerdict = String(parsed.verdict || '').trim();
  const verdict: CopyrightScanVerdict =
    rawVerdict === 'clear' || rawVerdict === 'infringement_detected' || rawVerdict === 'needs_manual_review'
      ? rawVerdict
      : 'needs_manual_review';

  const confidenceNum = Number(parsed.confidence);
  const confidence = Number.isFinite(confidenceNum)
    ? Math.max(0, Math.min(100, Math.round(confidenceNum)))
    : 50;

  const flags = Array.isArray(parsed.flags)
    ? parsed.flags.filter((f): f is string => typeof f === 'string' && f.trim().length > 0).slice(0, 8)
    : [];

  if (catalogMatch && verdict === 'infringement_detected' && flags.length === 0) {
    flags.push(`Matches commercial catalog track "${catalogMatch.matchedTitle}" by ${catalogMatch.matchedArtist}.`);
  }

  return {
    verdict,
    confidence,
    summary:
      typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim().slice(0, 600)
        : verdict === 'clear'
        ? 'No third-party copyrighted lyrics or commercial track matches found.'
        : verdict === 'infringement_detected'
        ? 'Submitted lyrics or song match an existing third-party copyrighted work.'
        : 'Manual host verification recommended before approval.',
    matchedTrackTitle:
      typeof parsed.matchedTrackTitle === 'string' && parsed.matchedTrackTitle.trim()
        ? parsed.matchedTrackTitle.trim().slice(0, 160)
        : undefined,
    matchedRightsHolder:
      typeof parsed.matchedRightsHolder === 'string' && parsed.matchedRightsHolder.trim()
        ? parsed.matchedRightsHolder.trim().slice(0, 160)
        : undefined,
    flags,
    sources: sources.slice(0, 6),
    scannedAt: now,
    model: SCAN_MODEL,
    autoDecisionApplied: 'none',
  };
}
