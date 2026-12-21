import type { Metadata } from 'next';
import { CheckInClient } from '@/components/CheckInClient';
import { PortalShell } from '@/components/PortalShell';

export const metadata: Metadata = {
  title: 'Check-in scanner',
  description: 'HR check-in at the entrance: scan a guest’s QR pass or find their name.',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
  appleWebApp: { capable: true, title: 'iMET Check-in', statusBarStyle: 'black-translucent' },
};

/** HR's check-in scanner. Staff sign-in required; works offline once the guest list is on the phone. */
export default function CheckInPage() {
  return (
    <PortalShell label="Check-in" crystals={false}>
      <CheckInClient />
    </PortalShell>
  );
}
