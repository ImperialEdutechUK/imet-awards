import type { Metadata } from 'next';
import { PortalShell } from '@/components/PortalShell';
import { StaffClient } from '@/components/StaffClient';

export const metadata: Metadata = {
  title: 'Staff dashboard',
  robots: { index: false, follow: false },
};

export default function StaffPage() {
  return (
    <PortalShell label="Staff dashboard" wide crystals={false}>
      <StaffClient />
    </PortalShell>
  );
}
