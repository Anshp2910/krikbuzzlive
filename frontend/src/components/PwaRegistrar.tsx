'use client';

import { useEffect } from 'react';

export function PwaRegistrar() {
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      !('serviceWorker' in navigator) ||
      process.env.NODE_ENV === 'test'
    ) {
      return;
    }

    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Non-fatal if SW registration fails (e.g. insecure origin)
    });
  }, []);

  return null;
}
