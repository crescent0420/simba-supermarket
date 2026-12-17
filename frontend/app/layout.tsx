import type { Metadata, Viewport } from 'next';
import { Nunito_Sans, Rubik } from 'next/font/google';
import { Providers } from '@/components/Providers';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { LanguageProvider } from '@/lib/i18n/client';
import { getLocale, getT } from '@/lib/i18n/server';
import { themeScript } from '@/lib/theme';
import './globals.css';

// Two fonts only (UI UX Pro Max, e-commerce pairing): Rubik for headings, Nunito Sans for text.
const rubik = Rubik({ subsets: ['latin'], variable: '--font-rubik', weight: ['500', '600', '700'] });
const nunito = Nunito_Sans({ subsets: ['latin'], variable: '--font-nunito' });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: { default: t.meta.title, template: '%s · Simba Supermarket' },
    description: t.meta.description,
    icons: { icon: '/icon.svg' },
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Colour of the phone's browser bar, matching the theme.
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#c2410c' },
    { media: '(prefers-color-scheme: dark)', color: '#1c1917' },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const t = await getT();
  return (
    // suppressHydrationWarning: the theme script changes data-theme before React starts.
    <html lang={locale} className={`${rubik.variable} ${nunito.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:p-3">
          {t.common.skipToContent}
        </a>
        <LanguageProvider locale={locale}>
          <Providers>
            <Header />
            <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
              {children}
            </main>
            <Footer />
          </Providers>
        </LanguageProvider>
      </body>
    </html>
  );
}
