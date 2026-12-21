import type { ReactNode } from 'react';
import { SiteHeader } from './SiteHeader';
import p from './portal.module.css';

/**
 * Shared frame for the guest and staff pages: header, a centred column on black and the crystal cluster
 * in the corner. `crystals` is off on HR's working screens, where the artwork would sit behind dense panels.
 */
export function PortalShell({ children, label, wide = false, crystals = true }: { children: ReactNode; label: string; wide?: boolean; crystals?: boolean }) {
  return (
    <div className={p.shell}>
      {crystals && <img className={p.crystals} src="/brand/crystals-corner.webp" width={660} height={1120} alt="" aria-hidden="true" decoding="async" />}
      <SiteHeader variant="portal" label={label} />
      <main className={`${p.main} ${wide ? p.wide : ''}`}>{children}</main>
    </div>
  );
}
