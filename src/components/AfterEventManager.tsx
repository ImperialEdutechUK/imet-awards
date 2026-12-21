'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/clientApi';
import { event } from '@/lib/event';
import { formatWhen } from '@/lib/staffTime';
import { NoteLine, ScheduleControl, sendInBatches, type Note } from './staffKit';
import s from './staff.module.css';

type Winner = { award: string; name: string; department: string };
type After = { subject: string; message: string; albumUrl: string; showWinners: boolean; skipAbsent: boolean };
type Overview = {
  after: After; winners: Winner[]; scheduledAt: string; sentAt: string;
  stats: { sent: number; waiting: number };
  sent?: number; failed?: number; remaining?: number; quotaLeft?: number;
};

const starter: After = {
  subject: 'Thank you for a wonderful evening',
  message: `Thank you for joining us at the ${event.name}. It was a privilege to celebrate the achievements of 2026 together.\n\nWe have shared the photos from the evening below, along with this year's award winners. Congratulations to everyone recognised.`,
  albumUrl: '', showWinners: false, skipAbsent: false,
};
const blankWinner = (): Winner => ({ award: '', name: '', department: '' });

/** Staff: the thank-you email after the event, with the photo album link and the award winners. */
export function AfterEventManager({ automationOn }: { automationOn: boolean | null }) {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [draft, setDraft] = useState<After>(starter);
  const [winners, setWinners] = useState<Winner[]>([blankWinner()]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<'' | 'save' | 'send'>('');
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState<Note>({ text: '' });

  const take = (data: Overview) => {
    setOverview(data);
    if (data.after.subject) setDraft(data.after);
    setWinners(data.winners.length ? data.winners : [blankWinner()]);
    setDirty(false);
  };
  const load = useCallback(async () => {
    try { take(await api<Overview>('after-event')); }
    catch (e) { setNote({ bad: true, text: (e as Error).message }); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const edit = (patch: Partial<After>) => { setDraft({ ...draft, ...patch }); setDirty(true); setConfirming(false); };
  const editWinner = (i: number, patch: Partial<Winner>) => { setWinners(winners.map((w, n) => (n === i ? { ...w, ...patch } : w))); setDirty(true); setConfirming(false); };

  const save = async () => {
    setBusy('save'); setNote({ text: 'Saving…' });
    try {
      const filled = winners.filter((w) => w.award.trim() || w.name.trim());
      const data = await api<Overview>('after-event', 'POST', { action: 'save', after: { ...draft, winners: filled } });
      take(data);
      setNote({ text: data.after.showWinners ? 'Saved. The winners will appear on the home page within a few minutes.' : 'Saved.' });
    } catch (e) {
      setNote({ bad: true, text: (e as Error).message });
    } finally { setBusy(''); }
  };

  const send = async () => {
    setConfirming(false); setBusy('send');
    await sendInBatches<Overview>('after-event', { action: 'send' }, 'guest', setNote, setOverview);
    setBusy('');
  };

  const schedule = async (at: string) => {
    try {
      const data = await api<Overview>('after-event', 'POST', { action: 'schedule', at });
      setOverview(data);
      setNote({ text: at ? `The thank-you email will go out on ${formatWhen(at)}.` : 'Schedule cancelled.' });
    } catch (e) {
      setNote({ bad: true, text: (e as Error).message });
    }
  };

  if (!overview) {
    return <section className={s.card}><h2>After the event</h2><p className={s.hint}>{note.bad ? note.text : 'Loading…'}</p></section>;
  }
  const saved = Boolean(overview.after.subject);
  const waiting = overview.stats.waiting;

  return (
    <div className={s.stack}>
      <section className={s.card} aria-labelledby="thanks-title">
        <h2 id="thanks-title">Thank-you email</h2>
        <p>Written once and emailed to each guest, with a button to the photo album and the list of award winners.</p>
        <div className={s.form}>
          <label htmlFor="thanks-subject">Subject and heading</label>
          <input id="thanks-subject" value={draft.subject} maxLength={120} onChange={(e) => edit({ subject: e.target.value })} />
          <label htmlFor="thanks-message">Message</label>
          <textarea id="thanks-message" rows={6} maxLength={2000} value={draft.message} onChange={(e) => edit({ message: e.target.value })} />
          <p className={s.hint}>Leave a blank line between paragraphs.</p>
          <label htmlFor="thanks-album">Photo and video album link (optional)</label>
          <input id="thanks-album" type="url" inputMode="url" placeholder="https://…" value={draft.albumUrl} onChange={(e) => edit({ albumUrl: e.target.value })} />
          <p className={s.hint}>For example a shared OneDrive or SharePoint folder. Make sure anyone with the link can view it.</p>
          <label className={s.check}>
            <input type="checkbox" checked={draft.skipAbsent} onChange={(e) => edit({ skipAbsent: e.target.checked })} />
            Leave out guests marked absent
          </label>
        </div>
      </section>

      <section className={s.card} aria-labelledby="winners-title">
        <h2 id="winners-title">Award winners</h2>
        <p>Included in the thank-you email. Switch on the option below to also show them on the home page.</p>
        <ol className={s.winners}>
          {winners.map((w, i) => (
            <li key={i}>
              <input aria-label={`Award ${i + 1}`} placeholder="Award" value={w.award} maxLength={120} onChange={(e) => editWinner(i, { award: e.target.value })} />
              <input aria-label={`Winner ${i + 1}`} placeholder="Winner's name" value={w.name} maxLength={120} onChange={(e) => editWinner(i, { name: e.target.value })} />
              <input aria-label={`Department ${i + 1}`} placeholder="Department (optional)" value={w.department} maxLength={120} onChange={(e) => editWinner(i, { department: e.target.value })} />
              <button type="button" className="link-quiet" aria-label={`Remove winner ${i + 1}`} onClick={() => { setWinners(winners.length > 1 ? winners.filter((_, n) => n !== i) : [blankWinner()]); setDirty(true); }}>Remove</button>
            </li>
          ))}
        </ol>
        <div className={s.row}>
          <button type="button" className="btn btn-ghost" disabled={winners.length >= 80} onClick={() => setWinners([...winners, blankWinner()])}>Add a winner</button>
        </div>
        <label className={`${s.check} ${s.checkSpaced}`}>
          <input type="checkbox" checked={draft.showWinners} onChange={(e) => edit({ showWinners: e.target.checked })} />
          Show the winners on the website&apos;s home page
        </label>
      </section>

      <section className={s.card} aria-labelledby="thanks-send-title">
        <div className={s.cardHead}>
          <h2 id="thanks-send-title">Save and send</h2>
          <button type="button" className="btn btn-wine" disabled={busy !== '' || (!dirty && saved)} onClick={save}>
            {!dirty && saved ? 'Saved' : 'Save changes'}
          </button>
        </div>
        <dl className={s.figures}>
          <div><dt>Waiting</dt><dd>{waiting}</dd></div>
          <div><dt>Sent</dt><dd>{overview.stats.sent}</dd></div>
        </dl>
        {overview.sentAt && <p className={s.hint}>First sent on {formatWhen(overview.sentAt)}. Changes you save now only reach guests who have not had it yet, and the home page.</p>}
        {saved && !dirty && waiting > 0 && (
          <ScheduleControl key={overview.scheduledAt} id="thanks-at" scheduledAt={overview.scheduledAt} automationOn={automationOn} disabled={busy !== ''} onSave={schedule} />
        )}
        {confirming ? (
          <div className={s.confirm}>
            <p>Email the thank-you message to {waiting} {waiting === 1 ? 'guest' : 'guests'} now?</p>
            <div className={s.row}>
              <button type="button" className="btn btn-gold" onClick={send}>Send now</button>
              <button type="button" className="btn btn-ghost" onClick={() => setConfirming(false)}>Cancel</button>
            </div>
          </div>
        ) : (
          <div className={s.row}>
            <button type="button" className="btn btn-gold" disabled={busy !== '' || !saved || dirty || waiting < 1} onClick={() => setConfirming(true)}>
              {waiting < 1 && saved ? 'Everyone has been sent it' : `Send to ${waiting} ${waiting === 1 ? 'guest' : 'guests'} now`}
            </button>
          </div>
        )}
        {(dirty || !saved) && <p className={s.hint}>Save your changes before sending or scheduling.</p>}
        <NoteLine note={note} />
      </section>
    </div>
  );
}
