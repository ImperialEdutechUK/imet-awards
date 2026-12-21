'use client';

import { useEffect, useState } from 'react';
import { QR_STYLE } from '@/lib/cardLayout';

/**
 * The guest's QR pass, drawn on the device (no internet needed). It holds the same pass link as the
 * code on the invitation card: the site's /ticket address with the guest's random pass code.
 */
export function PassQr({ token, className, size }: { token: string; className?: string; size: number }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let live = true;
    import('qrcode')
      .then((QR) => QR.toDataURL(`${location.origin}/ticket?token=${encodeURIComponent(token)}`, { ...QR_STYLE, width: 720 }))
      .then((url) => { if (live) setSrc(url); })
      .catch(() => { if (live) setSrc(`/api/qr?token=${encodeURIComponent(token)}`); });
    return () => { live = false; };
  }, [token]);
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img className={className} src={src} alt="Your personal QR pass" width={size} height={size} /> : <div className={className} aria-hidden="true" />;
}
