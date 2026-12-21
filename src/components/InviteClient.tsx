'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { event } from '@/lib/event';
import { fetchGuest, findByEmail, forgetSavedPass, isPassCode, type SavedGuest } from '@/lib/guestPass';
import { Icon } from './Brand';
import { useIntroRevealed } from './CurtainIntro';
import { CardViewer, InlineCard, useCardDownload, useCardImage, type CardViewerHandle } from './InvitationCard';
import p from './portal.module.css';

type Guest = SavedGuest;

/** Set when the guest leaves for the full-screen pass, so coming back does not open the card again. */
const FROM_PASS = 'imet-from-pass';

/**
 * A guest's personal invitation page: their name, department and invitation card, which opens full
 * screen as it loads. Guests arrive from the link in their email, or open the page from the website
 * and type the email address HR invited them with. Nothing is remembered on the device. There is no
 * RSVP: HR scans the QR pass on the card at the entrance.
 */
export function InviteClient() {
  const linkToken = useSearchParams().get('token') ?? '';
  const fromLink = isPassCode(linkToken);
  const [found, setFound] = useState<{ token: string; guest: Guest } | null>(null);
  const [guest, setGuest] = useState<Guest | null>(null);
  const [error, setError] = useState('');

  // Passes saved on this device by earlier versions of the site are removed.
  useEffect(() => { forgetSavedPass(); }, []);

  useEffect(() => {
    if (!fromLink) return;
    let live = true;
    setGuest(null); setError('');
    fetchGuest(linkToken)
      .then((g) => { if (live) setGuest(g); })
      .catch((e: Error) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [fromLink, linkToken]);

  const token = fromLink ? linkToken : found?.token ?? '';
  const shown = fromLink ? guest : found?.guest ?? null;

  return (
    <>
      <div className={p.intro}>
        <h1 className={p.title}>Your invitation</h1>
        <p className={p.meta}>
          {event.dayText}, {event.dateText}
          <br />
          {event.timeText}
          <br />
          {event.ballroom}, {event.level}
          <br />
          {event.venue}
        </p>
        {shown && <p className={p.text}>This page is personal to you. Please keep it private.</p>}
      </div>

      <div className={p.panel}>
        {fromLink && error ? (
          <div>
            <h2 className={p.errorTitle}>We could not find your details</h2>
            <p className={p.text}>{error}</p>
            <div className={p.actions}>
              <Link href="/invite" className="btn btn-gold"><Icon name="invite" size={19} />Find it with your email</Link>
              <Link href="/" className="btn btn-ghost"><Icon name="back" size={19} />Return to the event website</Link>
            </div>
          </div>
        ) : shown && token ? (
          <GuestInvitation guest={shown} token={token} />
        ) : fromLink ? (
          <div className={p.loading} role="status">
            <span className={p.spinner} />
            <span>Retrieving your details…</span>
          </div>
        ) : (
          <FindByEmail onFound={setFound} />
        )}
      </div>

      {found && !fromLink && (
        <p className={p.note}>
          Not you?{' '}
          <button type="button" className="link-quiet" onClick={() => setFound(null)}>Use a different email address</button>
        </p>
      )}
      <p className={p.note}>Unable to attend, or need to update your details? Please contact HR directly.</p>
    </>
  );
}

/** The guest types the email address HR invited them with, and their invitation opens. */
function FindByEmail({ onFound }: { onFound: (f: { token: string; guest: Guest }) => void }) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    try {
      onFound(await findByEmail(email.trim()));
    } catch (err) {
      setError((err as Error).message);
      input.current?.focus();
    } finally { setBusy(false); }
  };

  return (
    <form className={p.find} onSubmit={submit}>
      <h2 className={p.findTitle}>Open your invitation</h2>
      <p className={p.text}>Enter the email address your invitation was sent to, usually your office email.</p>
      <div className={p.findField}>
        <label htmlFor="invite-email">Email address</label>
        <input ref={input} id="invite-email" type="email" inputMode="email" autoComplete="email" autoCapitalize="off" spellCheck={false}
          required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@imet.lk"
          aria-invalid={error ? true : undefined} aria-describedby={error ? 'invite-email-error' : undefined} />
      </div>
      {error && <p id="invite-email-error" className={`${p.message} ${p.messageError}`} role="alert">{error}</p>}
      <div className={p.actions}>
        <button type="submit" className="btn btn-gold" disabled={busy}>
          <Icon name="invite" size={19} />{busy ? 'Finding your invitation…' : 'View my invitation'}
        </button>
      </div>
    </form>
  );
}

function GuestInvitation({ guest, token }: { guest: Guest; token: string }) {
  const revealed = useIntroRevealed();
  const viewer = useRef<CardViewerHandle>(null);
  const opened = useRef(false);
  const image = useCardImage(guest.name, token);
  const { busy, note, download } = useCardDownload(token, guest.name);
  const seatingPlan = /^https:\/\//i.test(event.seatingPlanUrl) ? event.seatingPlanUrl : '';
  const passHref = `/ticket?token=${encodeURIComponent(token)}`;
  const leaveForPass = () => { try { sessionStorage.setItem(FROM_PASS, '1'); } catch { /* storage unavailable */ } };

  // The card opens full screen as the page loads (after the curtain), but not when coming back from the pass.
  useEffect(() => {
    if (!revealed || opened.current) return;
    opened.current = true;
    let back = false;
    try { back = sessionStorage.getItem(FROM_PASS) === '1'; sessionStorage.removeItem(FROM_PASS); } catch { /* storage unavailable */ }
    if (!back) viewer.current?.open();
  }, [revealed]);

  return (
    <div>
      <h2 className={p.name}>{guest.name}</h2>
      {guest.department && <p className={p.dept}>Department: {guest.department}</p>}

      <InlineCard image={image} name={guest.name} onOpen={() => viewer.current?.open()} />
      <p className={`${p.caption} ${p.cardCaption}`}>
        Please show this card at the entrance, on your phone or printed. HR will scan its QR code and show you to
        your table. It is personal to you and should not be shared.
      </p>
      <div className={p.actions}>
        <Link className="btn btn-gold" href={passHref} onClick={leaveForPass}><Icon name="qr" size={19} />Open full-screen pass</Link>
        <button type="button" className="btn btn-ghost" onClick={download} disabled={busy}><Icon name="download" size={19} />{busy ? 'Preparing…' : 'Download card'}</button>
        {seatingPlan && <a className={`link-quiet ${p.ack}`} href={seatingPlan} target="_blank" rel="noopener noreferrer">View the seating plan</a>}
      </div>
      {note && <p className={p.message} role="status">{note}</p>}

      <CardViewer ref={viewer} image={image} name={guest.name} token={token} onPass={leaveForPass} />
    </div>
  );
}
