'use client';

import { useEffect, useState } from 'react';
import { event } from '@/lib/event';
import s from './home.module.css';

type Winner = { award: string; name: string; department: string };

/** The award winners, shown on the home page only after HR publishes them from the staff dashboard. */
export function WinnersSection() {
  const [winners, setWinners] = useState<Winner[]>([]);
  useEffect(() => {
    fetch('/api/winners')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.ok && Array.isArray(d.winners)) setWinners(d.winners); })
      .catch(() => {});
  }, []);
  if (!winners.length) return null;
  return (
    <section className={`${s.section} ${s.dark}`} id="winners" aria-labelledby="winners-title">
      <div className="container">
        <div className={s.sectionHead}>
          <h2 id="winners-title" className={s.heading}>The award winners</h2>
          <p className={s.body}>Congratulations to everyone recognised at the {event.name}.</p>
        </div>
        <dl className={s.winners}>
          {winners.map((w, i) => (
            <div key={`${w.award}-${i}`}>
              <dt>{w.award}</dt>
              <dd>{w.name}{w.department && <small>{w.department}</small>}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
