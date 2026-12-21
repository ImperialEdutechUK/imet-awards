'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { downloadAttendance } from '@/lib/attendanceSheet';
import { api } from '@/lib/clientApi';
import { formatWhen } from '@/lib/staffTime';
import { AttendanceTag, type Counts, type Guest } from './GuestManager';
import { NoteLine, type Note } from './staffKit';
import s from './staff.module.css';

const PAGE = 60;
type Filter = 'all' | Guest['attendance'];

/**
 * Staff: attendance on the night. Opens HR's check-in scanner, shows who is present, and downloads
 * the attendance Excel sheet (HR's columns, then Status and Check-in Time).
 */
export function AttendanceManager({ counts, onRefresh }: { counts: Counts | null; onRefresh: () => void }) {
  const [guests, setGuests] = useState<Guest[] | null>(null);
  const [closesAt, setClosesAt] = useState('');
  const [note, setNote] = useState<Note>({ text: '' });
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [shown, setShown] = useState(PAGE);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await api<{ guests: Guest[]; attendanceClosesAt: string }>('guests');
      setGuests(d.guests); setClosesAt(d.attendanceClosesAt);
      return d.guests;
    } catch (e) { setNote({ bad: true, text: (e as Error).message }); return null; }
  }, []);
  useEffect(() => { load(); }, [load]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (guests ?? []).filter((g) => (filter === 'all' || g.attendance === filter)
      && (!q || [g.name, g.email, g.department, g.table, g.seat].some((v) => v.toLowerCase().includes(q))));
  }, [guests, query, filter]);

  // Always from the latest list, so the sheet includes every check-in sent so far.
  const download = async () => {
    setBusy(true); setNote({ text: 'Preparing the Excel sheet…' });
    try {
      const latest = await load();
      if (!latest) return;
      onRefresh();
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' }).format(new Date());
      await downloadAttendance(latest, `Gala attendance ${day}.xlsx`);
      setNote({ text: `Downloaded the attendance of ${latest.length} ${latest.length === 1 ? 'guest' : 'guests'}.` });
    } catch (e) {
      setNote({ bad: true, text: `The sheet could not be made: ${(e as Error).message}` });
    } finally { setBusy(false); }
  };

  return (
    <div className={s.stack}>
      <section className={s.card} aria-labelledby="checkin-title">
        <h2 id="checkin-title">Check-in at the entrance</h2>
        <p>
          Open the scanner on each HR phone. Scan the QR code on a guest&apos;s invitation card to check them in and see their
          full name and table number. If a guest has no QR code with them, find them by name instead.
        </p>
        <p className={s.hint}>
          Works without internet: open the scanner on each phone while connected before the doors open, so it can download the
          guest list. Check-ins made offline are kept on the phone and sent automatically once it is connected again.
        </p>
        <div className={s.row}>
          <Link className="btn btn-gold" href="/staff/checkin">Open the check-in scanner</Link>
        </div>
      </section>

      <section className={s.card} aria-labelledby="sheet-title">
        <h2 id="sheet-title">Attendance sheet</h2>
        <dl className={s.figures}>
          <div><dt>Present</dt><dd>{counts ? counts.present : '–'}</dd></div>
          <div><dt>Not arrived</dt><dd>{counts ? counts.notArrived : '–'}</dd></div>
          <div><dt>Absent</dt><dd className={counts?.absent ? s.figureBad : ''}>{counts ? counts.absent : '–'}</dd></div>
        </dl>
        <p>
          The Excel sheet lists every guest with First Name, Last Name, Department, Table Number, Seat Number and Email Address
          (Office), then their Status and Check-in Time. Guests not checked in by {closesAt ? formatWhen(closesAt) : 'the cut-off'} are
          marked Absent, here and in the sheet; until then they show as Not arrived.
        </p>
        <div className={s.row}>
          <button type="button" className="btn btn-gold" disabled={busy || !guests?.length} onClick={download}>Download attendance (Excel)</button>
        </div>
        <NoteLine note={note} />
      </section>

      <section className={s.card} aria-labelledby="present-title">
        <div className={s.cardHead}>
          <h2 id="present-title">Who has arrived</h2>
          <div className={s.cardTools}>
            <select className={s.search} aria-label="Show" value={filter} onChange={(e) => { setFilter(e.target.value as Filter); setShown(PAGE); }}>
              <option value="all">Everyone</option>
              <option value="Present">Present</option>
              <option value="Not arrived">Not arrived</option>
              <option value="Absent">Absent</option>
            </select>
            <input className={s.search} type="search" placeholder="Search guests" aria-label="Search guests" value={query} onChange={(e) => { setQuery(e.target.value); setShown(PAGE); }} />
            <button type="button" className="link-quiet" onClick={() => { load(); onRefresh(); }}>Refresh</button>
          </div>
        </div>
        {!guests ? <p className={s.hint}>Loading…</p> : (
          <>
            <div className={s.tableWrap}>
              <table className={s.table}>
                <thead><tr><th>Name</th><th>Department</th><th>Table</th><th>Seat</th><th>Attendance</th></tr></thead>
                <tbody>
                  {list.slice(0, shown).map((g) => (
                    <tr key={g.email}>
                      <td><strong>{g.name}</strong><small>{g.email}</small></td>
                      <td>{g.department || '–'}</td><td>{g.table || '–'}</td><td>{g.seat || '–'}</td>
                      <td><AttendanceTag guest={g} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={s.hint}>
              Showing {Math.min(shown, list.length)} of {list.length} {list.length === 1 ? 'guest' : 'guests'}.
              {list.length > shown && <> <button type="button" className="link-quiet" onClick={() => setShown(shown + PAGE)}>Show more</button></>}
            </p>
          </>
        )}
      </section>
    </div>
  );
}
