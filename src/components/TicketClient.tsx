'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { event } from '@/lib/event';
import { fetchGuest, isPassCode } from '@/lib/guestPass';
import { PassQr } from './PassQr';
import p from './portal.module.css';

/** The guest's QR pass, full screen, for HR to scan at the entrance. */
export function TicketClient() {
  const token = useSearchParams().get('token') ?? '';
  const valid = isPassCode(token);
  const [guest, setGuest] = useState<{ name: string; table?: string; seat?: string } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!valid) return;
    let live = true;
    fetchGuest(token)
      .then((g) => { if (live) setGuest(g); })
      .catch((e: Error) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [valid, token]);

  const problem = !valid ? 'Open your invitation with the link in your email, or with your email address on the invitation page.' : error;

  return (
    <div className={p.panel}>
      <h1 className={p.title}>Your QR pass</h1>
      {guest && <p className={p.name}>{guest.name}</p>}
      <p className={p.meta}>
        {event.dayText}, {event.dateText}
        <br />
        {event.timeText}
        <br />
        {event.ballroom}, {event.level}
        <br />
        {event.venue}
      </p>
      {problem ? (
        <p className={`${p.status} ${p.messageError}`} role="alert">{problem}</p>
      ) : !guest ? (
        <div className={p.loading} role="status"><span className={p.spinner} /><span>Retrieving your pass…</span></div>
      ) : (
        <>
          <PassQr className={`${p.qr} ${p.qrLarge}`} token={token} size={320} />
          <p className={p.status}>{guest.table ? `Table ${guest.table}${guest.seat ? ` · Seat ${guest.seat}` : ''}` : 'HR will show you to your table at the entrance.'}</p>
          <p className={p.caption}>Show this code at the entrance for HR to scan. Your pass is personal and should not be shared.</p>
        </>
      )}
      <div className={p.actions}>
        <Link className="link-quiet" href={valid ? `/invite?token=${encodeURIComponent(token)}` : '/invite'}>
          {valid ? 'Back to your invitation' : 'Open your invitation'}
        </Link>
      </div>
    </div>
  );
}
