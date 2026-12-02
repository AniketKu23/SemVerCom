import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { SiteHeader } from '../components/SiteHeader';
import './globals.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: 'SemVerCop — npm TypeScript Compatibility Observatory',
  description:
    'Detect unannounced breaking TypeScript .d.ts and package.json exports changes inside npm minor and patch updates.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="min-h-screen antialiased">
        <Providers>
          <SiteHeader />
          {children}
        </Providers>
      </body>
    </html>
  );
}
