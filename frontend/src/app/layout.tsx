import type { Metadata, Viewport } from 'next';
import { PwaRegistrar } from '@/components/PwaRegistrar';
import './globals.css';

export const metadata: Metadata = {
  title: 'Krikbuzz | Real-Time Cricket Match Centre',
  description:
    'Live ball-by-ball cricket scoreboard, over predictions, fan chat, and grounded AI match insights.',
  openGraph: {
    title: 'Krikbuzz | Live Cricket Scoreboard & Predictions',
    description:
      'Live ball-by-ball cricket scoreboard, over predictions, fan chat, and grounded AI match insights.',
    url: 'https://frontend-eight-kappa-abxzud278w.vercel.app/',
    images: [
      {
        url: 'https://frontend-eight-kappa-abxzud278w.vercel.app/og-image.png',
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
    images: ['https://frontend-eight-kappa-abxzud278w.vercel.app/og-image.png'],
  },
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
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased">
        <PwaRegistrar />
        {children}
      </body>
    </html>
  );
}
