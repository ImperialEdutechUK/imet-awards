import Link from 'next/link';
import { event, venueFull } from '@/lib/event';
import s from './chrome.module.css';

export function SiteFooter() {
  return (
    <footer className={s.footer}>
      <div className={`container ${s.footerInner}`}>
        <p className={s.footerText}>
          <span className={s.footerBrand}>{event.name}</span>
          <span>{event.dayText} {event.dateText}, {event.timeText.replace(' – ', ' to ')}. {venueFull}.</span>
          {event.contactEmail ? <a href={`mailto:${event.contactEmail}`}>Contact the event team</a> : null}
        </p>
        <Link href="/staff" className={s.staffLink}>Staff dashboard</Link>
      </div>
    </footer>
  );
}
