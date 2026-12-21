import { event } from '@/lib/event';
import { Icon, type IconName } from './Brand';
import { CalendarButton } from './CalendarButton';
import s from './home.module.css';

const swatchName = (name: string) => name.replace(/^Red \((.+)\)$/, '$1');

/*
 * "The details", set as the Crystal invitation is: four labelled rows with thin gold icons under a
 * gold rule, the check-in line beneath, and the crystal cluster spilling in from the right edge.
 */
export function EventDetails() {
  const rows: { icon: IconName; label: string; value: string; detail?: string; swatches?: boolean }[] = [
    { icon: 'calendar', label: 'Date', value: `${event.dayText} ${event.dateText}` },
    { icon: 'clock', label: 'Time', value: event.timeText.replace(' – ', ' to '), detail: event.timezoneText },
    { icon: 'pin', label: 'Venue', value: `${event.ballroom}, ${event.level}`, detail: `${event.venue}, ${event.city}` },
    { icon: 'bow', label: 'Dress code', value: event.dressCode, swatches: true },
  ];

  return (
    <section className={`${s.section} ${s.details}`} id="details" aria-labelledby="details-title">
      <img className={s.detailsCrystals} src="/brand/crystals-corner.webp" width={660} height={1120} alt="" loading="lazy" decoding="async" />
      <div className="container">
        <h2 id="details-title" className={s.heading}>The details</h2>
        <dl className={s.facts}>
          {rows.map((r) => (
            <div key={r.label} className={s.fact}>
              <Icon name={r.icon} size={30} />
              <div>
                <dt className="caps">{r.label}</dt>
                <dd>
                  <span className={s.factValue}>{r.value}</span>
                  {r.detail && <span className={s.factDetail}>{r.detail}</span>}
                  {r.swatches && (
                    <span className={s.swatches}>
                      {event.theme.map((t) => (
                        <span key={t.name}><i style={{ background: t.colour }} aria-hidden="true" />{swatchName(t.name)}</span>
                      ))}
                    </span>
                  )}
                </dd>
              </div>
            </div>
          ))}
        </dl>
        <div className={s.checkin}>
          <p className="caps"><Icon name="qr" size={22} /> {event.checkInNote}</p>
          <CalendarButton />
        </div>
      </div>
    </section>
  );
}
