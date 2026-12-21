import type { Metadata } from 'next';
import Link from 'next/link';
import { PortalShell } from '@/components/PortalShell';
import p from '@/components/portal.module.css';

export const metadata: Metadata = {
  title: 'Your pass',
  robots: { index: false, follow: false },
};

/**
 * Guests no longer scan their own pass: HR scans it at the entrance. This address stays because
 * invitation cards sent earlier mention it; it explains the change and leads to the guest's invitation.
 */
export default function ScanPage() {
  return (
    <PortalShell label="Your pass">
      <div className={p.panel}>
        <h1 className={p.title}>HR scans your pass at the entrance</h1>
        <p className={p.text}>
          Please bring your invitation card on the evening, on your phone or printed. HR will scan its QR code as you arrive
          and show you to your table.
        </p>
        <div className={p.actions}>
          <Link className="btn btn-gold" href="/invite">Open your invitation</Link>
          <Link className="btn btn-ghost" href="/">Event website</Link>
        </div>
      </div>
    </PortalShell>
  );
}
