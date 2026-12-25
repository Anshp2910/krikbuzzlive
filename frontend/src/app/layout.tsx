import type { Metadata, Viewport } from 'next';
import { PwaRegistrar } from '@/components/PwaRegistrar';
import './globals.css';

// Site origin for OG/Twitter metadata. Set NEXT_PUBLIC_SITE_URL on Vercel if
// the domain changes; the default is the current production deployment.
const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? 'https://krikbuzzlive.com/'
).replace(/\/+$/, '');
const OG_IMAGE_URL = `${SITE_URL}/og-image.png`;

export const metadata: Metadata = {
  title: 'Krikbuzz | Real-Time Cricket Match Centre',
  description:
    'Live ball-by-ball cricket scoreboard, over predictions, fan chat, and grounded AI match insights.',
  openGraph: {
    title: 'Krikbuzz | Live Cricket Scoreboard & Predictions',
    description:
      'Live ball-by-ball cricket scoreboard, over predictions, fan chat, and grounded AI match insights.',
    url: `${SITE_URL}/`,
    images: [
      {
        url: OG_IMAGE_URL,
        width: 1200,
        height: 630,
        alt: 'Krikbuzz - Live Cricket Scoreboard',
      },
    ],
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Krikbuzz | Live Cricket Scoreboard & Predictions',
    description:
      'Live ball-by-ball cricket scoreboard, over predictions, fan chat, and grounded AI match insights.',
    images: [OG_IMAGE_URL],
  },
  icons: [
    {
      url: '/icons/icon.svg',
      sizes: 'any',
      type: 'image/svg+xml',
    },
  ],
  manifest: '/manifest.json',
};

export const viewport: Viewport = {
  themeColor: '#020617',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased bg-[radial-gradient(ellipse_at_top,_var(--bg-deep),_var(--bg-deep))]">
        <PwaRegistrar />
        {children}
      </body>
    </html>
  );
}
