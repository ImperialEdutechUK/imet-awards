import { event } from '@/lib/event';
import s from './home.module.css';

const endText = event.timeText.split(/\s+[–-]\s+/)[1] ?? '';

/*
 * The evening's agenda. Until HR has the timings (event.agenda is empty) it shows the two times that
 * are fixed, doors open and close, with "Coming soon" between them.
 */
export function Agenda() {
  const items = event.agenda;
  return (
    <section className={`${s.section} ${s.agenda}`} id="agenda" aria-labelledby="agenda-title">
      <div className={`container ${s.agendaGrid}`}>
        <div>
          <h2 id="agenda-title" className={s.heading}>Agenda</h2>
          <p className={s.body}>The running order for {event.dayText} evening, from the doors opening to the close.</p>
        </div>

        {items.length ? (
          <ol className={s.agendaList}>
            {items.map((row) => (
              <li key={`${row.time} ${row.item}`}>
                <span className={s.agendaTime}>{row.time}</span>
                <span className={s.agendaItem}>{row.item}</span>
              </li>
            ))}
          </ol>
        ) : (
          <ol className={s.agendaList}>
            <li>
              <span className={s.agendaTime}>{event.startText}</span>
              <span className={s.agendaItem}>Doors open: check in and the photo wall</span>
            </li>
            <li className={s.agendaSoon}>
              <span className={s.agendaTime} aria-hidden="true" />
              <span>
                <span className={s.agendaSoonTitle}>Coming soon</span>
                <span className={s.agendaSoonText}>The full agenda, with the timings for the awards and dinner, will be published here closer to the night.</span>
              </span>
            </li>
            {endText && (
              <li>
                <span className={s.agendaTime}>{endText}</span>
                <span className={s.agendaItem}>The evening closes</span>
              </li>
            )}
          </ol>
        )}
      </div>
    </section>
  );
}
