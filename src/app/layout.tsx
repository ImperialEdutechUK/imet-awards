import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/jost'; // the Crystal look's one typeface, self-hosted
import './globals.css';
import { Providers } from '@/components/Providers';
import { event } from '@/lib/event';

export const metadata: Metadata = {
  title: { default: `${event.name} | ${event.dateText} | ${event.ballroom}, ${event.venue}`, template: `%s | ${event.name}` },
  description: `${event.name}: ${event.dayText}, ${event.dateText}, ${event.timeText} at the ${event.ballroom}, ${event.level}, ${event.venue}, ${event.city}.`,
};

const curtainMarker = `try{if(sessionStorage.getItem('imet-curtain')==='1')document.documentElement.dataset.curtain='seen'}catch(e){}`;

export const viewport: Viewport = { themeColor: '#000000', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        {/* Runs before the page paints, so guests who have already entered never see the intro flash. */}
        <script dangerouslySetInnerHTML={{ __html: curtainMarker }} />
        <noscript><style>{'[data-intro-curtain]{display:none!important}'}</style></noscript>
        <div className="wall" aria-hidden="true" />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
