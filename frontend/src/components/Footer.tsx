'use client';

import Link from 'next/link';

export function Footer() {
  return (
    <footer className="border-t border-line/80 bg-bg-deep/95 py-6" aria-label="Product footer">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          {/* Brand / Product Name */}
          <div className="mb-4 inline-block">
            <Link href="/" className="text-2xl font-bold text-gradient-emerald no-underline hover:underline">
              KRIK<span className="text-text-primary">BUZZ</span>
            </Link>
          </div>

          {/* Legal / Info */}
          <div className="text-xs text-text-dim/60">
            <p>© {new Date().getFullYear()} Krikbuzz. Live cricket data for entertainment only.</p>
          </div>
        </div>
      </div>
    </footer>
  );
}