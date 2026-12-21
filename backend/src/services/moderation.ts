import { env } from '../config/env';

export interface ModerationResult {
  flagged: boolean;
  reason: string;
}

const KEYWORD_BLOCKLIST: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /\b(fuck(?:ing|er|ed|s)?|shit(?:ty|s)?|bitch(?:es)?|asshole(?:s)?|bastard(?:s)?|cunt(?:s)?|dickhead(?:s)?|motherfucker(?:s)?)\b/i,
    reason: 'Profanity detected',
  },
  {
    pattern: /\b(kill\s+yourself|kys|go\s+die|i\s+will\s+kill\s+you)\b/i,
    reason: 'Harassment or violent threat detected',
  },
  {
    pattern: /\b(nigger(?:s)?|nigga(?:s)?|faggot(?:s)?|chink(?:s)?|spic(?:s)?|kike(?:s)?|retard(?:ed|s)?)\b/i,
    reason: 'Hate speech or slur detected',
  },
];

const MODERATION_SYSTEM_PROMPT = [
  'You are a strict real-time chat moderator for a live sports match centre.',
  'Evaluate the user message for hate speech, slurs, abuse, profanity, harassment, or violent threats.',
  'Normal cricket banter (e.g., cheering, criticizing a bad shot, predicting wickets) is allowed.',
  'Return ONLY valid JSON matching exactly: {"flagged": boolean, "reason": string}.',
  'If clean, return {"flagged": false, "reason": ""}.',
].join(' ');

export interface ModerationOptions {
  apiKey?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export function fastKeywordPrecheck(text: string): ModerationResult | null {
  for (const rule of KEYWORD_BLOCKLIST) {
    if (rule.pattern.test(text)) {
      return {
        flagged: true,
        reason: rule.reason,
      };
    }
  }
  return null;
}

function extractGeminiJson(rawText: string): ModerationResult | null {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');

  const parsed = JSON.parse(cleaned) as Partial<ModerationResult>;
  if (typeof parsed.flagged !== 'boolean') {
    return null;
  }

  return {
    flagged: parsed.flagged,
    reason:
      typeof parsed.reason === 'string' && parsed.reason.trim().length > 0
        ? parsed.reason.trim()
        : parsed.flagged
          ? 'Flagged by AI moderation'
          : '',
  };
}

export async function moderateChatMessage(
  text: string,
  options: ModerationOptions = {},
): Promise<ModerationResult> {
  const precheck = fastKeywordPrecheck(text);
  if (precheck) {
    return precheck;
  }

  const apiKey = options.apiKey ?? env.GEMINI_API_KEY;
  if (!apiKey) {
    return { flagged: false, reason: '' };
  }

  const timeoutMs = options.timeoutMs ?? 2000;
  const fetchImpl = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
      },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: MODERATION_SYSTEM_PROMPT }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text }],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!response.ok) {
      console.warn(`[moderation] Gemini API returned HTTP ${response.status}`);
      return { flagged: false, reason: '' };
    }

    const payload = (await response.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string }>;
        };
      }>;
    };

    const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return { flagged: false, reason: '' };
    }

    return extractGeminiJson(rawText) ?? { flagged: false, reason: '' };
  } catch (error) {
    const isAbort =
      error instanceof Error &&
      (error.name === 'AbortError' || error.message.toLowerCase().includes('abort'));
    console.warn(
      `[moderation] Gemini check ${isAbort ? `timed out after ${timeoutMs}ms` : 'failed'}; falling back to allow`,
    );
    return { flagged: false, reason: '' };
  } finally {
    clearTimeout(timer);
  }
}
