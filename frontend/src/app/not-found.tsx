'use client';

import Link from 'next/link';
import { RefreshCw } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="broadcast-frame min-h-screen flex flex-col items-center justify-center p-4 text-center">
      <div className="mx-auto max-w-md">
        {/* Logo / Brand */}
        <div className="mb-6 inline-block">
          <h1 className="text-4xl font-extrabold text-text-primary">
            KRIK<span className="text-gradient-emerald">BUZZ</span>
          </h1>
        </div>

        {/* Icon */}
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-xl bg-accent/15 text-accent-light shadow-md">
          <RefreshCw className="h-6 w-6" aria-hidden="true" />
        </div>

        {/* Message */}
        <h2 className="mb-3 text-2xl font-bold text-text-primary">
          Page not found
        </h2>
        <p className="mb-6 max-w-sm text-text-dim/80">
          The match or page you're looking for doesn't exist or has moved.
        </p>

        {/* Actions */}
        <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
          <Link
            href="/"
            className="btn-primary px-6 py-2 text-base shadow-xl hover:scale-[1.02]"
          >
            Back to Live Match
          </Link>
          <button
            onClick={() => window.location.reload()}
            className="btn-secondary px-5 py-2 text-base"
          >
            Refresh
          </button>
        </div>
      </div>
    </div>
  );
}