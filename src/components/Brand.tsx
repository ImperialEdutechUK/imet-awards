import type { CSSProperties } from 'react';
import { event } from '@/lib/event';
import b from './brand.module.css';

/** The white iMET mark with its coral full stop, as on every Crystal piece. */
export function ImetMark({ width = 120, className = '', decorative = false }: { width?: number; className?: string; decorative?: boolean }) {
  return (
    <img
      src="/brand/imet-mark.png"
      width={width}
      height={Math.round(width * 0.46)}
      alt={decorative ? '' : 'iMET Imperial EduTech'}
      className={`${b.mark} ${className}`}
      style={{ width }}
      decoding="async"
    />
  );
}

/**
 * The event's title lockup: IMPERIAL in light gold capitals, EXCELLENCE in bold gold foil, and
 * AWARDS & GALA beside the slanted gold 2026 tag. `size` is the capital height unit in CSS.
 */
export function Lockup({ size, as: Tag = 'p', id, className = '' }: { size: string; as?: 'h1' | 'h2' | 'p' | 'span'; id?: string; className?: string }) {
  return (
    <Tag id={id} className={`${b.lockup} ${className}`} style={{ '--lk': size } as CSSProperties} aria-label={event.name}>
      <span className={b.top} aria-hidden="true">{event.title.top}</span>
      <span className={b.main} aria-hidden="true">{event.title.main}</span>
      <span className={b.subRow} aria-hidden="true">
        <span className={b.sub}>{event.title.sub}</span>
        <YearTag />
      </span>
    </Tag>
  );
}

export function YearTag({ className = '' }: { className?: string }) {
  return <span className={`${b.year} ${className}`}><span>{event.title.year}</span></span>;
}

/** Two thin gold lines crossing a corner on the diagonal, as on the LED wall and the awards pillar. */
export function Hairlines({ className = '' }: { className?: string }) {
  return (
    <svg className={`${b.hairlines} ${className}`} viewBox="0 0 600 400" preserveAspectRatio="none" aria-hidden="true">
      <line x1="40" y1="400" x2="600" y2="40" />
      <line x1="150" y1="400" x2="600" y2="110" />
    </svg>
  );
}

type IconName = 'calendar' | 'clock' | 'pin' | 'bow' | 'qr' | 'lift' | 'camera' | 'arrow' | 'invite' | 'download' | 'back' | 'prev' | 'next' | 'play' | 'pause';
const paths: Record<IconName, string> = {
  calendar: 'M4.5 6.5h15v13h-15zM4.5 10.5h15M8.5 4v4M15.5 4v4',
  clock: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5V12l3 2.5',
  pin: 'M12 21s-6.5-6.1-6.5-11a6.5 6.5 0 0 1 13 0c0 4.9-6.5 11-6.5 11zM12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  bow: 'M3.5 7.5v9l6-3v-3zM20.5 7.5v9l-6-3v-3zM9.5 10.5h5v3h-5z',
  qr: 'M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM14 14h2M18 14h1.5v2M14 17.5h2v2M18.5 18.5h1',
  lift: 'M5.5 3.5h13v17h-13zM12 3.5v17M8.75 10.5l-1.5-2-1.5 2M15.25 13.5l1.5 2 1.5-2',
  camera: 'M4 8h3.5l1.5-2.5h6L16.5 8H20v11H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  arrow: 'M12 21V3.5M5 10.5l7-7 7 7',
  invite: 'M3.5 6.5h17v11h-17zM3.5 6.5l8.5 6.5 8.5-6.5',
  download: 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14',
  back: 'M19.5 12H5M11 6l-6 6 6 6',
  prev: 'M14.5 5.5 8 12l6.5 6.5',
  next: 'M9.5 5.5 16 12l-6.5 6.5',
  play: 'M8.5 5.5v13l10-6.5z',
  pause: 'M9 6v12M15 6v12',
};

/** Thin gold line icons, one stroke weight, drawn for the Crystal pieces' details rows. */
export function Icon({ name, size = 24, className = '' }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg className={`${b.icon} ${className}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}
export type { IconName };
