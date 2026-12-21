'use client';

import { useState } from 'react';
import { api } from '@/lib/clientApi';
import { formatWhen, fromLocalInput, toLocalInput } from '@/lib/staffTime';
import s from './staff.module.css';

export type Note = { text: string; bad?: boolean };
type BatchReply = { sent?: number; failed?: number; remaining?: number; quotaLeft?: number };

/**
 * Emails go out a few at a time so each request stays short; keep asking until no one is waiting.
 * Calls onData with each reply so the page can refresh its figures as it goes.
 */
export async function sendInBatches<T extends BatchReply>(
  path: string, body: Record<string, unknown>, noun: string,
  onNote: (n: Note) => void, onData?: (data: T) => void,
) {
  let total = 0, failed = 0;
  const plural = (n: number) => `${n} ${n === 1 ? noun : `${noun}s`}`;
  try {
    for (let round = 0; round < 200; round++) {
      onNote({ text: total ? `Sending… ${total} sent so far.` : 'Sending…' });
      const data = await api<T>(path, 'POST', body);
      onData?.(data);
      total += data.sent ?? 0; failed += data.failed ?? 0;
      const waiting = data.remaining ?? 0;
      if (!waiting) {
        onNote(failed
          ? { bad: true, text: `${total} sent. ${plural(failed)} could not be emailed; the guest list shows why.` }
          : { text: total ? `Sent to ${plural(total)}.` : `Everyone has already been sent it.` });
        return;
      }
      if (!data.sent) {
        onNote({ bad: true, text: data.quotaLeft === 0
          ? `The daily email limit has been reached. ${total} sent; ${waiting} still waiting. Send again tomorrow, or schedule it.`
          : `${plural(failed || waiting)} could not be emailed. The guest list in the Guests section shows why; fix the address and send again.` });
        return;
      }
    }
  } catch (e) {
    onNote({ bad: true, text: `${(e as Error).message}${total ? ` (${total} sent before this.)` : ''}` });
  }
}

export function NoteLine({ note }: { note: Note }) {
  return <p className={`${s.note} ${note.bad ? s.noteBad : ''}`} role="status" aria-live="polite">{note.text}</p>;
}

/** Picks the date and time an email goes out automatically, in Sri Lanka time. */
export function ScheduleControl({ id, scheduledAt, automationOn, disabled, onSave }: {
  id: string; scheduledAt: string; automationOn: boolean | null; disabled?: boolean;
  onSave: (iso: string) => Promise<void>;
}) {
  const [value, setValue] = useState(() => toLocalInput(scheduledAt));
  const [busy, setBusy] = useState(false);
  const save = async (iso: string) => { setBusy(true); try { await onSave(iso); } finally { setBusy(false); } };
  const changed = fromLocalInput(value) !== (scheduledAt ? new Date(scheduledAt).toISOString() : '');

  return (
    <div className={s.schedule}>
      <label htmlFor={id}>Send automatically on</label>
      <div className={s.scheduleRow}>
        <input id={id} type="datetime-local" value={value} disabled={disabled || busy} onChange={(e) => setValue(e.target.value)} />
        <button type="button" className="btn btn-ghost" disabled={disabled || busy || !value || !changed} onClick={() => save(fromLocalInput(value))}>
          {scheduledAt ? 'Change time' : 'Schedule'}
        </button>
        {scheduledAt && (
          <button type="button" className="link-quiet" disabled={disabled || busy} onClick={() => { setValue(''); save(''); }}>Cancel schedule</button>
        )}
      </div>
      <p className={s.hint}>
        {scheduledAt ? `Scheduled for ${formatWhen(scheduledAt)}, Sri Lanka time.` : 'Times are Sri Lanka time.'}
        {scheduledAt && automationOn === false && <strong className={s.warn}> Automatic emails are switched off, so it will not go out. Turn them on in the Guests section.</strong>}
      </p>
    </div>
  );
}
