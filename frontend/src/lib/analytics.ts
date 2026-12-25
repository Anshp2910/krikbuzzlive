'use client';

const _SITE_ID = 'krikbuzz';
const _SITE_URL = 'https://frontend-8i1t4n5zh-anshp2910s-projects.vercel.app';

export type Page = 'home' | 'match';
export type Tab = 'feed' | 'predict' | 'chat' | 'ask';
export type ConnStatus = 'CONNECTING' | 'LIVE' | 'RECONNECTING' | 'OFFLINE';

export type Event =
  | { event: 'page_view'; page: Page }
  | { event: 'tab_switch'; tab: Tab }
  | { event: 'prediction_submitted'; tab: Tab; innings: number; over: number; bucket: string }
  | { event: 'chat_sent'; tab: Tab }
  | { event: 'ai_asked'; tab: Tab; questionLen: number }
  | { event: 'ws_status'; status: ConnStatus };

export function trackEvent(event: Event): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent('krikbuzz:track', { detail: event }));
  } catch {
    // no-op
  }
}
