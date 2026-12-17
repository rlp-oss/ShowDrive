import { GoogleGenAI } from '@google/genai';

export interface HelpAgentTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface HelpAgentContext {
  currentView?: 'landing' | 'host' | 'guest' | 'stage' | 'social' | 'kiosk';
  userRole?: string;
  venueName?: string;
  roomCode?: string;
  obsConnected?: boolean;
  hasActiveSubscription?: boolean;
  subscriptionTier?: string;
}

export type HelpAgentActionId =
  | 'open_tutorials_obs'
  | 'open_tutorials_daw'
  | 'open_tutorials_dj_booth'
  | 'open_tutorials_karaoke_screens'
  | 'open_tutorials_game_shows'
  | 'open_tutorials_contracting'
  | 'open_tutorials_all'
  | 'open_obs_panel'
  | 'open_local_bridge'
  | 'open_recording_studio';

export interface HelpAgentResponse {
  answer: string;
  steps?: string[];
  suggestedActions: Array<{
    id: HelpAgentActionId;
    label: string;
  }>;
  followUpPrompts: string[];
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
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

const VALID_ACTIONS = new Set<HelpAgentActionId>([
  'open_tutorials_obs',
  'open_tutorials_daw',
  'open_tutorials_dj_booth',
  'open_tutorials_karaoke_screens',
  'open_tutorials_game_shows',
  'open_tutorials_contracting',
  'open_tutorials_all',
  'open_obs_panel',
  'open_local_bridge',
  'open_recording_studio',
]);

const SHOWDRIVE_HELP_SYSTEM_INSTRUCTION = `You are the ShowDrive Live Help & Setup Guide Agent.
Your job is to answer questions and guide Hosts, DJs, Audio/Video Engineers, Singers, Bands, and Venue Guests step by step through anything in ShowDrive.

ACCURATE SHOWDRIVE PRODUCT KNOWLEDGE:
1. Unified Dual-Deck DJ & Karaoke Booth:
   - Top segmented mode bar switches between DJ, Karaoke, Both, and Recording Studio.
   - Quick-Search bar toggles between Local (indexed hard drive/USB/Google Drive vault) and YouTube tracks; also includes Saved Playlists & Auto-Mix crossfading.
   - Glowing Beat Grid, Auto BPM Sync phase lock, Hot Cues, Pitch/Tempo slider, and 5-Stem AI Isolation (Vocals, Drums, Bass, Keys/Guitar, Other).
   - Compact track readiness pills: 5-STEM (cached stems), DAW MASTER (recorded & mastered studio track), LOCAL (verified local drive track).
   - Real-time Frequency Analyzer, Auto Room Tuning EQ, and class-compliant USB MIDI DJ controller mapping via Web MIDI.

2. OBS Studio WebSocket v5 & Multi-Cam Video Production:
   - Click "OBS Studio" in the Host Booth toolbar to connect to OBS Studio v28+ via WebSocket v5 (Tools -> WebSocket Server Settings -> Enable WebSocket server -> Port 4455 + password).
   - Features: live tally indicators, Stream/Record/Pause/Replay Buffer/Virtual Cam controls, 1-click Scene Switcher, ShowDrive Auto-Scene Switching (automatically switches OBS scenes when switching between DJ, Karaoke, Recording Studio, Game Show, and Intermission), DAW Recording Sync (triggers OBS multi-cam recording when DAW recording starts/stops), and copyable 1920x1080 Browser Source overlay URLs (Stage Lyrics, Crowd Game Leaderboard, QR Join Banner).
   - Helpful OBS plugins: Move Transition, Source Record, Audio Monitor, Downstream Keyer, Advanced Scene Switcher, Application Audio Capture.

3. External DAW Bridge & Local Drivers:
   - ShowDrive's one-click Local Bridge installer (Windows .bat / macOS .command, accessible via Setup & Admin -> Local Bridge or Recording Studio) creates ~/Documents/ShowDrive (Masters, Stems, Recordings, Projects) and runs a zero-dependency local bridge daemon on 127.0.0.1:47290 with no npm install required.
   - Automatically assists with loopMIDI + VB-Cable (Windows) or BlackHole 2ch + built-in IAC MIDI Driver (macOS).
   - Works with REAPER, Ableton Live, Logic Pro, Pro Tools, FL Studio, PreSonus Studio One, and Cubase/Nuendo via Mackie Control / HUI / MIDI transport sync and audio loopback.

4. Live Karaoke, Local Media Vault & Multi-Screen HDMI Displays:
   - Zero-download mobile Singer App: guests scan the venue QR code or enter the Room Code to search songs, shift key (-6 to +6), submit requests, and view queue rotation.
   - Local Media Vault indexes 50,000–250,000+ MP3+CDG, ZIP, MP4, WAV, FLAC files locally plus Read-Only Google Drive Vaults.
   - Walk-Up Booth Kiosk mode for guests without phones.
   - Multi-Screen HDMI Routing (1–6 TVs/projectors) with 1-click "Identify Screens" badges so Stage Lyrics, Bar Queue, and Game Boards always land on the right screen.

5. Crowd Game Shows & Venue Promos:
   - Click "Crowd" or Game Show tools for Fact-Checked Trivia, Music Bingo, Fortune Wheel, 3-Round Vocal Showcase, and Live Audience Polls.
   - Venue drink/food promos & verifiable digital winner prize receipts broadcast straight to TVs and guest phones.

6. Per-Engineer Live Contracting, Two-Party Agreements, Escrow & Trial Billing:
   - In Recording Studio, each engineer sets their own recording package prices above ShowDrive's locked studio cost floor and toggles "Go Live for Contracting".
   - When live, every connected Singer App shows a scrolling top banner with a pinned "Pricing ->" button opening that engineer's live rate card.
   - Performers sign a Two-Party Recording Services Agreement electronically (retaining 100% copyright ownership) and engineers countersign in the booth; both parties can download the executed .txt agreement.
   - Sunday Original Sessions include an automated Copyright Scanner, Stripe Connect Express escrow payouts, and CRA Form T2125 CSV tax exports.
   - 14-Day Free Trial: all zero-cost booth features (including OBS WebSocket v5 and automatic Documents/ShowDrive + MIDI/VB-Cable/BlackHole drivers) remain unlocked for 14 days; features with real API/encoding costs (YouTube search/import, AI Trivia, Copyright Scans, Song & Video Recording Exports) have starter free trial limits and optional pay-per-use packs or 50% off Month 1 subscription.

STYLE & RESPONSE RULES:
- Be warm, clear, concise, and practical. Tailor guidance to the user's current screen/role when helpful.
- Never invent features that don't exist, never mention internal API keys or model names, and never print raw email addresses.
- Provide actionable numbered steps in the "steps" array whenever the user asks "how to" do something (keep to 3–6 crisp steps).
- Pick 1–3 relevant "suggestedActions" from the allowed enum so the user can jump directly to the matching tutorial guide or ShowDrive tool.
- Only recommend 'open_obs_panel', 'open_local_bridge', or 'open_recording_studio' when the user is on the Host view (or mention they can sign into Host Console first); 'open_tutorials_*' actions work from ANY view!
- Provide 2–3 short, natural "followUpPrompts" the user might want to ask next.`;

export async function runShowDriveHelpAgent(params: {
  message: string;
  history: HelpAgentTurn[];
  context: HelpAgentContext;
}): Promise<HelpAgentResponse> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_NOT_CONFIGURED');
  }

  const sanitizedHistory = (Array.isArray(params.history) ? params.history : [])
    .slice(-10)
    .filter((t) => t && typeof t.content === 'string' && t.content.trim().length > 0)
    .map((t) => `${t.role === 'user' ? 'User' : 'Help Agent'}: ${t.content.trim().slice(0, 1200)}`)
    .join('\n');

  const contextSummary = [
    `Current Screen: ${params.context.currentView || 'landing'}`,
    `User Role: ${params.context.userRole || 'visitor'}`,
    params.context.venueName ? `Active Venue: ${params.context.venueName}` : null,
    params.context.roomCode ? `Room Code: ${params.context.roomCode}` : null,
    typeof params.context.obsConnected === 'boolean'
      ? `OBS Studio Connected: ${params.context.obsConnected ? 'Yes' : 'No'}`
      : null,
    params.context.subscriptionTier ? `Plan Tier: ${params.context.subscriptionTier}` : null,
  ]
    .filter(Boolean)
    .join(' | ');

  const userPrompt = [
    `[User Context] ${contextSummary}`,
    sanitizedHistory ? `[Recent Conversation]\n${sanitizedHistory}` : null,
    `[Latest User Question]\n${params.message.trim().slice(0, 2000)}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: userPrompt,
    system_instruction: SHOWDRIVE_HELP_SYSTEM_INSTRUCTION,
    generation_config: {
      thinking_level: 'low',
    },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          answer: {
            type: 'string',
            description: 'Direct, helpful explanation addressing the user question in 1-3 clear sentences.',
          },
          steps: {
            type: 'array',
            items: { type: 'string' },
            description: 'Optional 3-6 concise step-by-step instructions when guiding a setup or workflow.',
          },
          suggestedActions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: {
                  type: 'string',
                  enum: [
                    'open_tutorials_obs',
                    'open_tutorials_daw',
                    'open_tutorials_dj_booth',
                    'open_tutorials_karaoke_screens',
                    'open_tutorials_game_shows',
                    'open_tutorials_contracting',
                    'open_tutorials_all',
                    'open_obs_panel',
                    'open_local_bridge',
                    'open_recording_studio',
                  ],
                },
                label: { type: 'string', description: 'Short 2-5 word button label.' },
              },
              required: ['id', 'label'],
            },
          },
          followUpPrompts: {
            type: 'array',
            items: { type: 'string' },
            description: '2-3 short follow-up questions the user can tap next.',
          },
        },
        required: ['answer', 'suggestedActions', 'followUpPrompts'],
      },
    },
  });

  const rawText = (interaction.output_text || '').trim();
  if (!rawText) {
    throw new Error('Help Agent returned an empty response.');
  }

  const parsed = JSON.parse(rawText) as Partial<HelpAgentResponse>;
  const safeActions = Array.isArray(parsed.suggestedActions)
    ? parsed.suggestedActions
        .filter((a): a is { id: HelpAgentActionId; label: string } =>
          Boolean(a && typeof a.id === 'string' && VALID_ACTIONS.has(a.id as HelpAgentActionId) && typeof a.label === 'string')
        )
        .slice(0, 3)
        .map((a) => ({
          id: a.id,
          label: a.label.trim().slice(0, 48),
        }))
    : [];

  const safeSteps = Array.isArray(parsed.steps)
    ? parsed.steps
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .slice(0, 6)
        .map((s) => s.trim().slice(0, 320))
    : [];

  const safeFollowUps = Array.isArray(parsed.followUpPrompts)
    ? parsed.followUpPrompts
        .filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
        .slice(0, 3)
        .map((q) => q.trim().slice(0, 90))
    : [];

  return {
    answer: String(parsed.answer || 'Here is how to get that set up in ShowDrive.').slice(0, 2000),
    steps: safeSteps.length > 0 ? safeSteps : undefined,
    suggestedActions: safeActions,
    followUpPrompts: safeFollowUps,
  };
}
