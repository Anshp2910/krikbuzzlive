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
        className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold tracking-wider text-emerald-300"
      >
        <Radio className="h-3 w-3 animate-pulse text-emerald-400" aria-hidden="true" />
        LIVE
      </span>
    );
  }

  if (status === 'RECONNECTING') {
    return (
      <span
        role="status"
        aria-live="polite"
        aria-label="Stream status: Reconnecting"
        className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold tracking-wider text-amber-300"
      >
        <RefreshCw className="h-3 w-3 animate-spin text-amber-400" aria-hidden="true" />
        RECONNECTING...
      </span>
    );
  }

  return (
    <span
      role="status"
      aria-live="polite"
      aria-label="Stream status: Offline"
      className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold tracking-wider text-rose-300"
    >
      <WifiOff className="h-3 w-3 text-rose-400" aria-hidden="true" />
      OFFLINE
    </span>
  );
}
