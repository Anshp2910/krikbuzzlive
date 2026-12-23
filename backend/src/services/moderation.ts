import { z } from 'zod';
import { env } from '../config/env';
// moderation lives in this file
import { RateLimitRedisClient } from '../services/rateLimit';

// NVIDIA moderation API endpoint
const NVIDIA_MODERATION_ENDPOINT = 'https://api.nvidia.com/v1/moderations';

// NVIDIA moderation client
async function nvidiaModerate(text: string): Promise<{ flagged: boolean; reason?: string }> {
  try {
    const response = await fetch(NVIDIA_MODERATION_ENDPOINT, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.NVIDIA_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        input: text,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      console.warn(
        '[moderation] NVIDIA API error:',
        response.status,
        errorText.slice(0, 300),
      );
      return { flagged: false };
    }

    let data: any;
    try {
      data = await response.json();
    } catch (parseErr) {
      console.warn('[moderation] NVIDIA response parse error:', parseErr);
      return { flagged: false };
    }

    console.log('[moderation] NVIDIA response status:', response.status, 'flagged:', data?.flagged);
    return { flagged: data?.flagged ?? false, reason: data?.reason };
  } catch (error) {
    console.warn('[moderation] NVIDIA moderation error:', error);
    return { flagged: false };
  }
}

// Moderation service class - NVIDIA only
export class ModerationService {
  private readonly apiKey: string;

  constructor() {
    // Validate NVIDIA key is configured
    if (!env.NVIDIA_API_KEY || env.NVIDIA_API_KEY.length < 20) {
      console.warn('[moderation] NVIDIA API key not configured properly');
    }
    this.apiKey = env.NVIDIA_API_KEY ?? '';
  }

  // Moderate a chat message
  async moderate(message: string): Promise<{ flagged: boolean; reason?: string }> {
    return await nvidiaModerate(message);
  }
}

// Singleton instance
let moderationServiceInstance: ModerationService | null = null;

export function getModerationService(): ModerationService {
  if (!moderationServiceInstance) {
    moderationServiceInstance = new ModerationService();
  }
  return moderationServiceInstance;
}
// Compatibility exports used by routes/matches until call sites migrate.
export interface ModerationOptions {
  provider?: 'nvidia';
}

export async function moderateChatMessage(
  text: string,
  options?: ModerationOptions
): Promise<{ flagged: boolean; reason?: string }> {
  const service = getModerationService();
  return service.moderate(text);
}
