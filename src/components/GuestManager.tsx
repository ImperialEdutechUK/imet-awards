'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { api } from '@/lib/clientApi';
import { readGuestFile, type GuestFile } from '@/lib/guestFile';
import { formatShort, formatWhen } from '@/lib/staffTime';
import { NoteLine, sendInBatches, type Note } from './staffKit';
import s from './staff.module.css';

export type Counts = { total: number; sent: number; pending: number; present: number; notArrived: number; absent: number; problems: number };
export type Automation = { on: boolean; lastRun: string; lastResult: string; quotaLeft: number };
export type Guest = {
  name: string; firstName: string; lastName: string; email: string; department: string; table: string;
  invitedAt: string; error: string; attendance: 'Present' | 'Not arrived' | 'Absent'; checkedInAt: string; checkInVia: string;
};
type TestGuest = { email: string; name: string; invitedAt: string; checkedInAt: string; link: string };
type ImportReply = { added: number; updated: number; unchanged: number; skipped: number; counts: Counts };

const PAGE = 60;

/** Staff: upload the guest list, send the invitations, switch on the countdown emails, and see every guest. */
export function GuestManager({ counts, onCounts, automation, onAutomation }: {
  counts: Counts | null; onCounts: (c: Counts) => void;
  automation: Automation | null; onAutomation: (a: Automation) => void;
}) {
  const [file, setFile] = useState<(GuestFile & { name: string }) | null>(null);
  const [fileNote, setFileNote] = useState<Note>({ text: '' });
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState<'' | 'upload' | 'invite' | 'auto' | 'test' | 'weekly'>('');
  const [weeklyEmail, setWeeklyEmail] = useState('');
  const [confirmInvite, setConfirmInvite] = useState(false);
  const [inviteNote, setInviteNote] = useState<Note>({ text: '' });
  const [testEmail, setTestEmail] = useState('');
  const [testName, setTestName] = useState('');
  const [tests, setTests] = useState<TestGuest[]>([]);
  const [testNote, setTestNote] = useState<Note>({ text: '' });
  const [autoNote, setAutoNote] = useState<Note>({ text: '' });
  const [guests, setGuests] = useState<Guest[] | null>(null);
  const [listNote, setListNote] = useState('');
  const [query, setQuery] = useState('');
  const [removing, setRemoving] = useState('');
  const [shown, setShown] = useState(PAGE);
  const input = useRef<HTMLInputElement>(null);

  const loadGuests = useCallback(async () => {
    try { setGuests((await api<{ guests: Guest[] }>('guests')).guests); setListNote(''); }
    catch (e) { setListNote((e as Error).message); }
  }, []);
  useEffect(() => { loadGuests(); }, [loadGuests]);

  const pick = async (chosen?: File | null) => {
    if (!chosen) return;
    setFile(null); setFileNote({ text: 'Reading the file…' });
    try {
      const read = await readGuestFile(chosen);
      setFile({ ...read, name: chosen.name });
      setFileNote(read.guests.length ? { text: '' } : { bad: true, text: 'No guests with both a name and a valid email were found in this file.' });
    } catch (e) {
      setFileNote({ bad: true, text: (e as Error).message });
    }
  };
  const onInput = (e: ChangeEvent<HTMLInputElement>) => { pick(e.target.files?.[0]); e.target.value = ''; };
  const onDrop = (e: DragEvent) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files?.[0]); };

  const upload = async () => {
    if (!file?.guests.length) return;
    setBusy('upload'); setFileNote({ text: `Adding ${file.guests.length} guests to the list…` });
    try {
      const data = await api<ImportReply>('guests', 'POST', { action: 'import', guests: file.guests });
      onCounts(data.counts);
      const parts = [
        data.added && `${data.added} added`, data.updated && `${data.updated} updated`,
        data.unchanged && `${data.unchanged} already on the list`, data.skipped && `${data.skipped} skipped`,
      ].filter(Boolean);
      setFileNote({ text: `Done: ${parts.join(', ') || 'no changes'}.${data.added ? ' New guests are ready to be invited below.' : ''}` });
      setFile(null);
      loadGuests();
    } catch (e) {
      setFileNote({ bad: true, text: (e as Error).message });
    } finally { setBusy(''); }
  };

  // Takes one guest off the list, for example someone added only to try the system.
  const remove = async (g: Guest) => {
    setRemoving(''); setListNote(`Removing ${g.name}…`);
    try {
      const d = await api<{ removed: string; counts: Counts }>('guests', 'POST', { action: 'remove', email: g.email });
      onCounts(d.counts);
      setGuests((list) => list?.filter((x) => x.email !== g.email) ?? list);
      setListNote(`Removed ${d.removed} from the guest list.`);
    } catch (e) { setListNote((e as Error).message); }
  };

  const invite = async () => {
    setConfirmInvite(false); setBusy('invite');
    await sendInBatches<{ counts?: Counts; sent?: number; remaining?: number }>('guests', { action: 'invite' }, 'invitation', setInviteNote, (d) => d.counts && onCounts(d.counts));
    setBusy(''); loadGuests();
  };

  // Test invitations: one real email to any address, kept out of the guest list and every bulk email.
  useEffect(() => { api<{ tests: TestGuest[] }>('guests', 'POST', { action: 'testList' }).then((d) => setTests(d.tests)).catch(() => {}); }, []);
  const sendTest = async (e: FormEvent) => {
    e.preventDefault();
    setBusy('test'); setTestNote({ text: `Sending a test invitation to ${testEmail}…` });
    try {
      const d = await api<{ tests: TestGuest[]; note: string }>('guests', 'POST', { action: 'test', email: testEmail, name: testName });
      setTests(d.tests); setTestNote({ text: `${d.note} It can take a minute to arrive; check the junk folder too.` });
    } catch (err) { setTestNote({ bad: true, text: (err as Error).message }); }
    finally { setBusy(''); }
  };
  const removeTest = async (email: string) => {
    try { const d = await api<{ tests: TestGuest[]; note: string }>('guests', 'POST', { action: 'testRemove', email }); setTests(d.tests); setTestNote({ text: d.note }); }
    catch (err) { setTestNote({ bad: true, text: (err as Error).message }); }
  };

  // HR sees this week's Monday countdown email before guests do.
  const sendWeekly = async (e: FormEvent) => {
    e.preventDefault();
    setBusy('weekly'); setAutoNote({ text: `Sending this week's countdown email to ${weeklyEmail}…` });
    try {
      const d = await api<{ tests: TestGuest[]; note: string }>('guests', 'POST', { action: 'testWeekly', email: weeklyEmail });
      setTests(d.tests); setAutoNote({ text: `${d.note} It can take a minute to arrive.` });
    } catch (err) { setAutoNote({ bad: true, text: (err as Error).message }); }
    finally { setBusy(''); }
  };

  const toggleAuto = async () => {
    if (!automation) return;
    setBusy('auto'); setAutoNote({ text: automation.on ? 'Switching off…' : 'Switching on…' });
    try {
      const data = await api<Automation>('automation', 'POST', { on: !automation.on });
      onAutomation(data);
      setAutoNote({ text: data.on ? 'Automatic emails are on. The first check runs within the hour.' : 'Automatic emails are off.' });
    } catch (e) {
      setAutoNote({ bad: true, text: (e as Error).message });
    } finally { setBusy(''); }
  };

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!guests) return [];
    return q ? guests.filter((g) => [g.name, g.email, g.department, g.table, g.attendance].some((v) => v.toLowerCase().includes(q))) : guests;
  }, [guests, query]);

  const pending = counts?.pending ?? 0;

  return (
    <div className={s.stack}>
      <section className={s.card} aria-labelledby="upload-title">
        <h2 id="upload-title">Upload the guest list</h2>
        <p>Upload a CSV or Excel file with First Name, Last Name and Email Address (Office) columns (one Name column also works). Department and Table Number are optional (there are no seat numbers). Guests already on the list are matched by email and updated, never added twice.</p>

        <label
          className={`${s.drop} ${dragging ? s.dropActive : ''}`}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <input ref={input} type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={onInput} disabled={busy === 'upload'} />
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
          </svg>
          <strong>{file ? file.name : 'Choose a file or drop it here'}</strong>
          <span>CSV or Excel (.xlsx), up to 2,000 guests</span>
        </label>
        <p className={s.hint}><a className={s.inlineLink} href="/guest-list-template.csv" download>Download a template</a> to see the expected columns.</p>

        {file && file.guests.length > 0 && (
          <div className={s.preview}>
            <p>
              <strong>{file.guests.length} {file.guests.length === 1 ? 'guest' : 'guests'} ready to add</strong>
              {' '}· columns found: {file.columns.join(', ')}
            </p>
            <div className={s.tableWrap}>
              <table className={s.table}>
                <thead><tr><th>First name</th><th>Last name</th><th>Email</th><th>Department</th><th>Table</th></tr></thead>
                <tbody>
                  {file.guests.slice(0, 5).map((g) => (
                    <tr key={g.email}>
                      <td>{g.firstName || g.name}</td><td>{g.lastName || '–'}</td><td>{g.email}</td>
                      <td>{g.department || '–'}</td><td>{g.table || '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {file.guests.length > 5 && <p className={s.hint}>And {file.guests.length - 5} more.</p>}
          </div>
        )}
        {file && file.problems.length > 0 && (
          <div className={s.problems}>
            <strong>{file.problems.length} {file.problems.length === 1 ? 'row' : 'rows'} will be left out</strong>
            <ul>{file.problems.slice(0, 8).map((p) => <li key={p.row}>Row {p.row}: {p.text}</li>)}</ul>
            {file.problems.length > 8 && <p>And {file.problems.length - 8} more. Fix them in the file and upload it again if they should be invited.</p>}
          </div>
        )}
        {file && file.guests.length > 0 && (
          <div className={s.row}>
            <button type="button" className="btn btn-gold" disabled={busy !== ''} onClick={upload}>
              Add {file.guests.length} {file.guests.length === 1 ? 'guest' : 'guests'} to the list
            </button>
            <button type="button" className="btn btn-ghost" disabled={busy !== ''} onClick={() => { setFile(null); setFileNote({ text: '' }); }}>Cancel</button>
          </div>
        )}
        <NoteLine note={fileNote} />
      </section>

      <div className={s.split}>
        <section className={s.card} aria-labelledby="invite-title">
          <h2 id="invite-title">Invitations</h2>
          <p>Each guest gets one invitation email with their personal invitation card and QR pass, which HR scans at the entrance. Guests added later can be invited from here at any time.</p>
          <dl className={s.figures}>
            <div><dt>Not yet invited</dt><dd>{counts ? pending : '–'}</dd></div>
            <div><dt>Invited</dt><dd>{counts ? counts.sent : '–'}</dd></div>
            <div><dt>Problems</dt><dd className={counts?.problems ? s.figureBad : ''}>{counts ? counts.problems : '–'}</dd></div>
          </dl>
          {confirmInvite ? (
            <div className={s.confirm}>
              <p>Email the invitation to {pending} {pending === 1 ? 'guest' : 'guests'} now?</p>
              <div className={s.row}>
                <button type="button" className="btn btn-gold" onClick={invite}>Send now</button>
                <button type="button" className="btn btn-ghost" onClick={() => setConfirmInvite(false)}>Cancel</button>
              </div>
            </div>
          ) : (
            <div className={s.row}>
              <button type="button" className="btn btn-gold" disabled={busy !== '' || pending < 1} onClick={() => setConfirmInvite(true)}>
                {pending < 1 ? 'Everyone is invited' : `Send ${pending} ${pending === 1 ? 'invitation' : 'invitations'}`}
              </button>
            </div>
          )}
          <NoteLine note={inviteNote} />

          <form className={s.testForm} onSubmit={sendTest}>
            <h3>Send a test invitation</h3>
            <p className={s.hint}>Sends one real invitation, with a working QR pass, to any address. Use it to try the check-in scanner too: test guests can be scanned, but they are not counted, not in the attendance sheet, and never get countdown emails, surveys or thank-you emails.</p>
            <div className={s.testRow}>
              <input type="email" required placeholder="Email address" aria-label="Test email address" value={testEmail} onChange={(e) => setTestEmail(e.target.value)} />
              <input placeholder="Name in the email (optional)" aria-label="Name in the test email" value={testName} maxLength={120} onChange={(e) => setTestName(e.target.value)} />
              <button type="submit" className="btn btn-ghost" disabled={busy !== '' || !testEmail}>Send test</button>
            </div>
            <NoteLine note={testNote} />
            {tests.length > 0 && (
              <ul className={s.testList}>
                {tests.map((t) => (
                  <li key={t.email}>
                    <span><strong>{t.email}</strong><small>{t.invitedAt ? `Sent ${formatShort(t.invitedAt)}` : 'Not sent'}{t.checkedInAt ? ` · Checked in ${formatShort(t.checkedInAt)}` : ''}</small></span>
                    <a className="link-quiet" href={t.link} target="_blank" rel="noopener noreferrer">Open their invitation page</a>
                    <button type="button" className="link-quiet" onClick={() => removeTest(t.email)}>Remove</button>
                  </li>
                ))}
              </ul>
            )}
          </form>
        </section>

        <section className={s.card} aria-labelledby="auto-title">
          <h2 id="auto-title">Automatic emails</h2>
          <p>When on, the system checks every hour. It sends a countdown email with photos every Monday until the event, a last reminder with the invitation card the day before, and any survey or thank-you email at its scheduled time. Every invited guest gets them.</p>
          <div className={s.switchRow}>
            <button
              type="button" role="switch" aria-checked={Boolean(automation?.on)} aria-labelledby="auto-label"
              className={s.switch} disabled={!automation || busy !== ''} onClick={toggleAuto}
            ><span /></button>
            <span id="auto-label" className={s.switchLabel}>
              {!automation ? 'Checking…' : automation.on ? 'On' : 'Off'}
            </span>
          </div>
          {automation && (
            <p className={s.hint}>
              {automation.lastRun ? `Last check ${formatWhen(automation.lastRun)}: ${automation.lastResult || 'nothing due'}.` : 'Has not run yet.'}
              {' '}Emails left today: {automation.quotaLeft}.
            </p>
          )}
          <form className={s.testForm} onSubmit={sendWeekly}>
            <h3>Preview the Monday email</h3>
            <p className={s.hint}>Sends this week&apos;s countdown email to any address, so you can see it before guests do. Each Monday has its own photos and message.</p>
            <div className={s.testRow}>
              <input type="email" required placeholder="Email address" aria-label="Email address for the preview" value={weeklyEmail} onChange={(e) => setWeeklyEmail(e.target.value)} />
              <button type="submit" className="btn btn-ghost" disabled={busy !== '' || !weeklyEmail}>Send preview</button>
            </div>
          </form>
          <NoteLine note={autoNote} />
        </section>
      </div>

      <section className={s.card} aria-labelledby="list-title">
        <div className={s.cardHead}>
          <h2 id="list-title">Guest list</h2>
          <div className={s.cardTools}>
            <input className={s.search} type="search" placeholder="Search guests" aria-label="Search guests" value={query} onChange={(e) => { setQuery(e.target.value); setShown(PAGE); }} />
            <button type="button" className="link-quiet" onClick={loadGuests}>Refresh</button>
          </div>
        </div>
        {guests && listNote && <p className={s.hint} role="status">{listNote}</p>}
        {!guests ? (
          <p className={s.hint}>{listNote || 'Loading the guest list…'}</p>
        ) : guests.length < 1 ? (
          <p className={s.hint}>No guests yet. Upload the list above.</p>
        ) : (
          <>
            <div className={s.tableWrap}>
              <table className={s.table}>
                <thead><tr><th>Name</th><th>Department</th><th>Table</th><th>Invitation</th><th>Attendance</th><th><span className="visually-hidden">Remove</span></th></tr></thead>
                <tbody>
                  {list.slice(0, shown).map((g) => (
                    <tr key={g.email}>
                      <td><strong>{g.name}</strong><small>{g.email}</small></td>
                      <td>{g.department || '–'}</td>
                      <td>{g.table || '–'}</td>
                      <td>
                        {g.error ? <span className={`${s.tag} ${s.tagBad}`} title={g.error}>Email failed</span>
                          : g.invitedAt ? <span className={s.tag}>Sent {formatShort(g.invitedAt)}</span>
                          : <span className={`${s.tag} ${s.tagQuiet}`}>Not sent</span>}
                      </td>
                      <td><AttendanceTag guest={g} /></td>
                      <td>
                        {removing === g.email ? (
                          <span className={s.removeConfirm}>
                            Remove {g.firstName || g.name}?
                            <button type="button" className="link-quiet" onClick={() => remove(g)}>Yes, remove</button>
                            <button type="button" className="link-quiet" onClick={() => setRemoving('')}>Keep</button>
                          </span>
                        ) : (
                          <button type="button" className="link-quiet" onClick={() => setRemoving(g.email)}>Remove</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={s.hint}>
              Showing {Math.min(shown, list.length)} of {list.length}{query ? ' matching' : ''} {list.length === 1 ? 'guest' : 'guests'}.
              {list.length > shown && <> <button type="button" className="link-quiet" onClick={() => setShown(shown + PAGE)}>Show more</button></>}
            </p>
          </>
        )}
      </section>
    </div>
  );
}

/** Present (with the check-in time), Not arrived, or Absent after the cut-off. */
export function AttendanceTag({ guest: g }: { guest: Pick<Guest, 'attendance' | 'checkedInAt' | 'checkInVia'> }) {
  if (g.attendance === 'Present') {
    return <span className={`${s.tag} ${s.tagGood}`} title={g.checkInVia === 'Name' ? 'Checked in by name' : 'Checked in by QR scan'}>Present {formatShort(g.checkedInAt)}</span>;
  }
  if (g.attendance === 'Absent') return <span className={`${s.tag} ${s.tagBad}`}>Absent</span>;
  return <span className={`${s.tag} ${s.tagQuiet}`}>Not arrived</span>;
}
