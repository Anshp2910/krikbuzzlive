import type { Metadata, Viewport } from 'next';
import { PwaRegistrar } from '@/components/PwaRegistrar';
import './globals.css';

export const metadata: Metadata = {
  title: 'Krikbuzz Live | Real-Time Cricket Match Centre',
  description:
    'Live ball-by-ball cricket scoreboard, over predictions, fan chat, and grounded AI match insights.',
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
