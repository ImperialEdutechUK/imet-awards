import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

/** Lets HR add the check-in scanner to their phone's home screen, so it opens like an app (and offline). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Imperial Excellence Awards & Gala: Check-in',
    short_name: 'iMET Check-in',
    description: 'HR check-in at the entrance: scan a guest’s QR pass or find their name',
    start_url: '/staff/checkin',
    scope: '/',
    display: 'standalone',
    background_color: '#000000',
    theme_color: '#000000',
    icons: [
      { src: '/pwa-icon.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/pwa-icon.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/pwa-icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
  };
}
