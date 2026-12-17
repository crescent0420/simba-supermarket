import type { Metadata, Viewport } from 'next';
import { Nunito_Sans, Rubik } from 'next/font/google';
import { Providers } from '@/components/Providers';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import './globals.css';

// Two fonts only (UI UX Pro Max, e-commerce pairing): Rubik for headings, Nunito Sans for text.
const rubik = Rubik({ subsets: ['latin'], variable: '--font-rubik', weight: ['500', '600', '700'] });
const nunito = Nunito_Sans({ subsets: ['latin'], variable: '--font-nunito' });

export const metadata: Metadata = {
  title: { default: 'Simba Supermarket — groceries in Kigali', template: '%s · Simba Supermarket' },
  description: 'Order groceries from Simba Supermarket. Pick up at a Kigali branch or get it delivered. Pay a 30% deposit with mobile money.',
  icons: { icon: '/icon.svg' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#c2410c',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${rubik.variable} ${nunito.variable}`}>
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:p-3">
          Skip to content
        </a>
        <Providers>
          <Header />
          <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
            {children}
          </main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
