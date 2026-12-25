'use client';

import { Radio, RefreshCw, WifiOff } from 'lucide-react';
import { WsConnectionStatus } from '@/types/match';

interface StatusPillProps {
  status: WsConnectionStatus;
}

export function StatusPill({ status }: StatusPillProps) {
  if (status === 'LIVE') {
    return (
      <span
        role="status"
        aria-live="polite"
        aria-label="Stream status: Live"
        className="inline-flex items-center gap-1.5 rounded-full border border-accent/50 bg-accent/8 px-2.5 py-1 text-[11px] font-semibold tracking-wider text-accent-light tabular-nums-strict shadow-[0_0_12px_#10b981]/30 animate-neon-pulse"
      >
        <Radio className="h-3 w-3 animate-pulse text-accent-light" aria-hidden="true" />
        <span>LIVE</span>
      </span>
    );
  }

  if (status === 'RECONNECTING') {
    return (
      <span
        role="status"
        aria-live="polite"
        aria-label="Stream status: Reconnecting"
        className="inline-flex items-center gap-1.5 rounded-full border border-amber/50 bg-amber/8 px-2.5 py-1 text-[11px] font-semibold tracking-wider text-amber tabular-nums-strict shadow-[0_0_10px_#f59e0b]/30 animate-neon-pulse"
      >
        <RefreshCw className="h-3 w-3 animate-spin text-amber" aria-hidden="true" />
        <span>RECONNECTING...</span>
      </span>
    );
  }

  return (
    <span
      role="status"
      aria-live="polite"
      aria-label="Stream status: Offline"
      className="inline-flex items-center gap-1.5 rounded-full border border-rose/50 bg-rose/8 px-2.5 py-1 text-[11px] font-semibold tracking-wider text-rose tabular-nums-strict shadow-[0_0_10px_#f43f5e]/30"
    >
      <WifiOff className="h-3 w-3 text-rose" aria-hidden="true" />
      <span>OFFLINE</span>
    </span>
  );
}
