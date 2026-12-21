'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { Html5Qrcode } from 'html5-qrcode';
import { api } from '@/lib/clientApi';
import {
  checkinId, dropSent, effectiveTimes, enqueue, fold, forgetAll, passCode, readQueue, readRoster, saveRoster,
  type Entry, type Roster, type RosterGuest,
} from '@/lib/checkinStore';
import { downloadCsv } from '@/lib/guestFile';
import { keepForOffline } from '@/lib/offline';
import c from './checkin.module.css';
import p from './portal.module.css';

type Via = 'QR' | 'Name';
type Result =
  | { kind: 'in'; guest: RosterGuest; at: string; fresh: boolean }
  | { kind: 'problem'; heading: string; text: string };
type ApiError = Error & { status?: number };

const TZ = 'Asia/Colombo';
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true });
const dayClock = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
const timeOf = (iso: string) => clock.format(new Date(iso));
/** The server could not be reached (no internet, or the hotel Wi-Fi's sign-in page), as opposed to a refusal. */
const unreachable = (e: unknown) => {
  const s = (e as ApiError).status;
  // No answer, a server error, or a page that is not from this site (the hotel Wi-Fi's sign-in page).
  return !s || s >= 500 || (e as Error).message === 'Unexpected server response';
};

/**
 * HR's check-in scanner for the entrance. Scanning a guest's QR pass (or finding their name when they
 * have none) checks them in and shows their full name and table number. The guest list and every
 * check-in are kept on the phone first, so it carries on with no internet; check-ins are sent to the
 * server as soon as it can be reached, and the attendance sheet on the staff dashboard fills in.
 */
export function CheckInClient() {
  const [phase, setPhase] = useState<'starting' | 'login' | 'nolist' | 'ready'>('starting');
  const [roster, setRoster] = useState<Roster | null>(null);
  const [queue, setQueue] = useState<Entry[]>([]);
  const [online, setOnline] = useState(true);
  const [signedOut, setSignedOut] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [mode, setMode] = useState<'qr' | 'name'>('qr');
  const [result, setResult] = useState<Result | null>(null);
  const [picked, setPicked] = useState<RosterGuest | null>(null);
  const [query, setQuery] = useState('');
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [password, setPassword] = useState('');
  const [loginNote, setLoginNote] = useState('');
  const [confirmForget, setConfirmForget] = useState(false);
  const scanner = useRef<Html5Qrcode | null>(null);
  const handling = useRef(false);
  const lastCode = useRef({ text: '', t: 0 });
  const sending = useRef(false);
  const wakeLock = useRef<WakeLockSentinel | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);

  /* ---------------- the guest list and sending check-ins */
  const fetchList = useCallback(async (): Promise<'ok' | 'signedOut' | 'offline'> => {
    try {
      const d = await api<{ guests: RosterGuest[]; attendanceClosesAt: string }>('checkin');
      const r: Roster = { savedAt: new Date().toISOString(), closesAt: d.attendanceClosesAt, guests: d.guests };
      saveRoster(r); setRoster(r); setSignedOut(false); setOnline(true);
      return 'ok';
    } catch (e) {
      if ((e as ApiError).status === 401) { setSignedOut(true); setOnline(true); return 'signedOut'; }
      setOnline(false); return 'offline';
    }
  }, []);

  const sync = useCallback(async () => {
    const pending = readQueue();
    if (sending.current || !pending.length) return;
    sending.current = true; setSyncing(true);
    try {
      const d = await api<{ results: { id: string; checkedInAt: string }[] }>('checkin', 'POST', { entries: pending });
      dropSent(pending.length);
      const r = readRoster();
      if (r) {
        const confirmed = new Map(d.results.map((x) => [x.id, x.checkedInAt]));
        r.guests = r.guests.map((g) => (confirmed.has(g.id) ? { ...g, checkedInAt: confirmed.get(g.id) ?? '' } : g));
        saveRoster(r); setRoster(r);
      }
      setQueue(readQueue()); setSyncError(''); setOnline(true); setSignedOut(false);
    } catch (e) {
      if ((e as ApiError).status === 401) { setSignedOut(true); setOnline(true); }
      else if (unreachable(e)) setOnline(false);
      else setSyncError((e as Error).message);
    } finally { sending.current = false; setSyncing(false); }
  }, []);

  useEffect(() => {
    setRoster(readRoster()); setQueue(readQueue()); setOnline(navigator.onLine);
    let live = true;
    (async () => {
      const res = await fetchList();
      if (!live) return;
      if (res === 'ok') { setPhase('ready'); sync(); }
      else if (readRoster()) setPhase('ready'); // carry on with the list saved on this phone
      else setPhase(res === 'signedOut' ? 'login' : 'nolist');
    })();
    return () => { live = false; };
  }, [fetchList, sync]);

  // Keeps this page, its code and the scanner on the phone, so it opens with no internet.
  useEffect(() => {
    if (phase !== 'ready') return;
    import('html5-qrcode').then(() => keepForOffline()).catch(() => {});
  }, [phase]);

  // Sends saved check-ins whenever a connection is there; refreshes the list to see other phones' check-ins.
  useEffect(() => {
    if (phase !== 'ready') return;
    const goOnline = () => { setOnline(true); sync(); fetchList(); };
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    const send = setInterval(() => { if (readQueue().length) sync(); }, 15_000);
    const refresh = setInterval(() => { if (document.visibilityState === 'visible') fetchList(); }, 45_000);
    return () => {
      window.removeEventListener('online', goOnline); window.removeEventListener('offline', goOffline);
      clearInterval(send); clearInterval(refresh);
    };
  }, [phase, sync, fetchList]);

  /* ---------------- checking in */
  const times = useMemo(() => effectiveTimes(roster, queue), [roster, queue]);
  const real = useMemo(() => (roster?.guests ?? []).filter((g) => !g.test), [roster]);
  const arrived = useMemo(() => real.filter((g) => times.get(g.id)).length, [real, times]);

  const checkIn = useCallback((g: RosterGuest, via: Via) => {
    const prior = effectiveTimes(readRoster(), readQueue()).get(g.id);
    if (prior) { setResult({ kind: 'in', guest: g, at: prior, fresh: false }); return; }
    const at = new Date().toISOString();
    try { setQueue(enqueue({ id: g.id, at, via })); }
    catch (e) { setResult({ kind: 'problem', heading: 'The check-in was not saved', text: (e as Error).message }); return; }
    try { navigator.vibrate?.(70); } catch { /* not supported */ }
    setResult({ kind: 'in', guest: g, at, fresh: true });
    sync();
  }, [sync]);

  /* ---------------- the camera */
  const keepAwake = async () => {
    try { wakeLock.current = await navigator.wakeLock?.request('screen'); } catch { /* not supported */ }
  };
  const pauseCamera = () => {
    try { if (scanner.current?.getState() === 2) scanner.current.pause(true); } catch { /* not running */ }
  };
  const resumeCamera = () => {
    try { if (scanner.current?.getState() === 3) scanner.current.resume(); } catch { /* not paused */ }
  };
  const stopCamera = useCallback(async () => {
    try { if (scanner.current && scanner.current.getState() !== 1) await scanner.current.stop(); } catch { /* already stopped */ }
    setScanning(false);
    wakeLock.current?.release().catch(() => {}); wakeLock.current = null;
  }, []);
  useEffect(() => () => { stopCamera(); }, [stopCamera]);

  const onScan = async (text: string) => {
    const now = Date.now();
    if (handling.current || (text === lastCode.current.text && now - lastCode.current.t < 4000)) return;
    lastCode.current = { text, t: now };
    handling.current = true;
    pauseCamera();
    try {
      const code = passCode(text);
      if (!code) {
        setResult({ kind: 'problem', heading: 'This is not an event pass', text: 'Scan the QR code on the guest’s invitation card, or find them by name.' });
        return;
      }
      const id = await checkinId(code);
      const g = readRoster()?.guests.find((x) => x.id === id);
      if (!g) {
        setResult({ kind: 'problem', heading: 'Not on the guest list', text: 'This pass is not on the list saved on this phone. If HR added the guest today, update the list while connected, or find them by name.' });
        return;
      }
      checkIn(g, 'QR');
    } catch {
      setResult({ kind: 'problem', heading: 'The pass could not be read', text: 'Try again, or find the guest by name.' });
    } finally { handling.current = false; }
  };
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  const startCamera = async () => {
    setCameraError(''); setResult(null);
    try {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode');
      scanner.current ??= new Html5Qrcode('reader', {
        verbose: false, formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        experimentalFeatures: { useBarCodeDetectorIfSupported: true },
      });
      await scanner.current.start(
        { facingMode: 'environment' },
        { fps: 12, qrbox: (w: number, h: number) => { const s = Math.floor(Math.min(w, h) * 0.78); return { width: s, height: s }; } },
        (value) => { onScanRef.current(value); },
        () => {},
      );
      setScanning(true);
      keepAwake();
    } catch {
      await stopCamera();
      setCameraError('The camera could not start. Allow camera access for this site in the browser settings, then try again.');
    }
  };

  const next = () => {
    setResult(null); setPicked(null);
    if (mode === 'qr') resumeCamera();
    else { setQuery(''); setTimeout(() => nameInput.current?.focus(), 0); }
  };
  const undo = (g: RosterGuest) => {
    try { setQueue(enqueue({ id: g.id, at: new Date().toISOString(), via: 'QR', undo: true })); } catch { /* storage full */ }
    sync();
    next();
  };
  const switchMode = async (m: 'qr' | 'name') => {
    if (m === mode) return;
    setResult(null); setPicked(null); setCameraError('');
    if (m === 'name') { await stopCamera(); setTimeout(() => nameInput.current?.focus(), 0); }
    setMode(m);
  };

  /* ---------------- finding a name */
  const matches = useMemo(() => {
    const words = fold(query).split(' ').filter(Boolean);
    if (!words.length || !roster) return [];
    return roster.guests
      .map((g) => ({ g, n: fold(g.name) }))
      .filter(({ n }) => words.every((w) => n.includes(w)))
      .sort((a, b) => Number(!b.n.startsWith(words[0])) - Number(!a.n.startsWith(words[0])) || a.n.localeCompare(b.n))
      .slice(0, 30)
      .map(({ g }) => g);
  }, [query, roster]);

  /* ---------------- sign-in, backup and clearing the phone */
  const signIn = async (e: FormEvent) => {
    e.preventDefault();
    setLoginNote('Signing in…');
    try {
      await api('login', 'POST', { password });
      setPassword(''); setLoginNote('');
      const res = await fetchList();
      if (res === 'ok') { setPhase('ready'); sync(); }
      else setLoginNote('Signed in, but the guest list could not be downloaded. Check the connection and try again.');
    } catch (err) {
      setLoginNote(unreachable(err) ? 'No connection. Signing in needs the internet.' : (err as Error).message);
    }
  };

  const saveBackup = () => {
    const byId = new Map((roster?.guests ?? []).map((g) => [g.id, g]));
    downloadCsv(`Unsent check-ins ${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.csv`, [
      ['Name', 'Department', 'Table', 'Seat', 'Action', 'Time', 'How'],
      ...readQueue().map((e) => {
        const g = byId.get(e.id);
        return [g?.name ?? e.id, g?.department ?? '', g?.table ?? '', g?.seat ?? '', e.undo ? 'Check-in undone' : 'Checked in', dayClock.format(new Date(e.at)), e.undo ? '' : e.via];
      }),
    ]);
  };

  const forgetPhone = async () => {
    await stopCamera();
    forgetAll();
    try { await api('logout', 'POST'); } catch { /* offline: the session ends by itself */ }
    setRoster(null); setQueue([]); setConfirmForget(false); setPhase('login');
  };

  /* ---------------- screens */
  if (phase === 'starting') {
    return <div className={p.loading} role="status"><span className={p.spinner} /><span>Opening the check-in scanner…</span></div>;
  }

  const loginForm = (
    <form className={c.login} onSubmit={signIn}>
      <label htmlFor="checkin-password">Staff password</label>
      <input id="checkin-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      <button className="btn btn-gold btn-block" type="submit">Sign in</button>
      {loginNote && <p className={c.loginNote} role="status">{loginNote}</p>}
    </form>
  );

  if (phase === 'login') {
    return (
      <div className={`${p.panel} ${c.narrow}`}>
        <h1 className={p.title}>Check-in scanner</h1>
        <p className={p.text}>For HR at the entrance. Sign in with the staff password to download the guest list to this phone.</p>
        {loginForm}
      </div>
    );
  }

  if (phase === 'nolist') {
    return (
      <div className={`${p.panel} ${c.narrow}`}>
        <h1 className={p.title}>No connection</h1>
        <p className={p.text}>
          The guest list has not been downloaded to this phone yet. Connect to the internet (mobile data or Wi-Fi) once, then try
          again. After that, the scanner works without internet.
        </p>
        <button type="button" className="btn btn-gold btn-block" onClick={() => window.location.reload()}>Try again</button>
      </div>
    );
  }

  const pending = queue.length;
  const status = signedOut
    ? { tone: c.warn, text: pending ? `Signed out. ${pending} check-in${pending === 1 ? ' is' : 's are'} saved on this phone: sign in to send ${pending === 1 ? 'it' : 'them'}.` : 'Signed out. Scanning still works; sign in to send check-ins.' }
    : !online
      ? { tone: c.off, text: pending ? `Offline. ${pending} check-in${pending === 1 ? '' : 's'} saved on this phone, sent automatically once connected.` : 'Offline. Scanning works from the guest list saved on this phone.' }
      : syncError
        ? { tone: c.warn, text: `${pending} check-in${pending === 1 ? '' : 's'} not sent yet: ${syncError}` }
        : pending
          ? { tone: c.off, text: syncing ? `Sending ${pending} check-in${pending === 1 ? '' : 's'}…` : `${pending} check-in${pending === 1 ? '' : 's'} waiting to send.` }
          : { tone: c.on, text: 'Online. All check-ins sent.' };

  return (
    <div className={c.app}>
      <div className={c.top}>
        <div>
          <h1 className={c.heading}>Check-in</h1>
          <p className={c.count}><strong>{arrived}</strong> of {real.length} guests checked in</p>
        </div>
        <Link className="link-quiet" href="/staff#attendance">Dashboard</Link>
      </div>

      <p className={`${c.status} ${status.tone}`} role="status" aria-live="polite"><span aria-hidden="true" />{status.text}</p>
      {signedOut && <div className={c.signInBox}>{loginForm}</div>}

      <div className={c.modes} role="tablist" aria-label="How to check in">
        <button type="button" role="tab" aria-selected={mode === 'qr'} className={c.mode} onClick={() => switchMode('qr')}>Scan QR code</button>
        <button type="button" role="tab" aria-selected={mode === 'name'} className={c.mode} onClick={() => switchMode('name')}>Find by name</button>
      </div>

      {result && (
        result.kind === 'in' ? (
          <div className={`${c.result} ${result.fresh ? c.resultIn : c.resultAgain}`} aria-live="assertive">
            <p className={c.resultState}>
              {result.fresh ? `Checked in at ${timeOf(result.at)}` : `Already checked in at ${timeOf(result.at)}`}
              {result.guest.test && ' · test guest'}
            </p>
            <p className={c.resultName}>{result.guest.name}</p>
            <div className={c.table}>
              <span>Table</span>
              <strong>{result.guest.table || '–'}</strong>
            </div>
            <dl className={c.facts}>
              <div><dt>Seat</dt><dd>{result.guest.seat || '–'}</dd></div>
              <div><dt>Department</dt><dd>{result.guest.department || '–'}</dd></div>
            </dl>
            <div className={c.resultActions}>
              <button type="button" className="btn btn-gold btn-block" onClick={next}>{mode === 'qr' ? 'Scan the next guest' : 'Find the next guest'}</button>
              {result.fresh && <button type="button" className="btn btn-ghost btn-block" onClick={() => undo(result.guest)}>Undo: wrong person</button>}
            </div>
          </div>
        ) : (
          <div className={`${c.result} ${c.resultProblem}`} role="alert">
            <p className={c.resultName}>{result.heading}</p>
            <p className={c.problemText}>{result.text}</p>
            <div className={c.resultActions}>
              <button type="button" className="btn btn-gold btn-block" onClick={next}>Try again</button>
              {mode === 'qr' && <button type="button" className="btn btn-ghost btn-block" onClick={() => switchMode('name')}>Find by name</button>}
            </div>
          </div>
        )
      )}

      {/* Kept mounted: the scanner library holds on to this element. */}
      <div hidden={mode !== 'qr' || Boolean(result)}>
        <div className={c.reader}>
          <div id="reader" />
          {!scanning && (
            <div className={c.readerOff}>
              <span className={c.frame} aria-hidden="true" />
              <button type="button" className="btn btn-gold" onClick={startCamera}>Start scanning</button>
            </div>
          )}
        </div>
        {cameraError && <p className={c.cameraError} role="alert">{cameraError}</p>}
        {scanning && <p className={c.hint}>Hold the guest’s QR code inside the frame. Their name and table appear as soon as it is read.</p>}
      </div>

      {mode === 'name' && !result && (
        picked ? (
          <div className={c.confirm}>
            <p className={c.resultName}>{picked.name}</p>
            <p className={c.confirmMeta}>{picked.department || 'No department'} · Table {picked.table || '–'}{picked.seat ? ` · Seat ${picked.seat}` : ''}</p>
            <div className={c.resultActions}>
              <button type="button" className="btn btn-gold btn-block" onClick={() => checkIn(picked, 'Name')}>Check in</button>
              <button type="button" className="btn btn-ghost btn-block" onClick={() => setPicked(null)}>Back to the list</button>
            </div>
          </div>
        ) : (
          <div className={c.finder}>
            <label className={c.findLabel} htmlFor="find-name">Guest’s full name</label>
            <input
              id="find-name" ref={nameInput} className={c.findInput} type="search" autoComplete="off" autoCorrect="off" spellCheck={false}
              placeholder="Start typing a first or last name" value={query} onChange={(e) => setQuery(e.target.value)}
            />
            {query.trim() && (
              matches.length ? (
                <ul className={c.matches}>
                  {matches.map((g) => {
                    const t = times.get(g.id);
                    return (
                      <li key={g.id}>
                        <button type="button" onClick={() => (t ? setResult({ kind: 'in', guest: g, at: t, fresh: false }) : setPicked(g))}>
                          <span className={c.matchName}>{g.name}{g.test && <em> · test</em>}</span>
                          <span className={c.matchMeta}>{g.department || 'No department'} · Table {g.table || '–'}</span>
                          {t && <span className={c.matchIn}>In {timeOf(t)}</span>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className={c.hint}>No guest on the list matches “{query.trim()}”. Check the spelling, or try the last name only.</p>
            )}
          </div>
        )
      )}

      <div className={c.foot}>
        {roster && (
          <p>
            Guest list on this phone: {real.length} guests, saved {dayClock.format(new Date(roster.savedAt))}.{' '}
            <button type="button" className="link-quiet" onClick={() => { fetchList(); sync(); }}>Update now</button>
          </p>
        )}
        {pending > 0 && (
          <p>
            {pending} check-in{pending === 1 ? '' : 's'} not sent yet.{' '}
            <button type="button" className="link-quiet" onClick={saveBackup}>Save them to a file</button> as a backup.
          </p>
        )}
        {confirmForget ? (
          <p>
            Remove the guest list from this phone and sign out?{' '}
            <button type="button" className="link-quiet" onClick={forgetPhone}>Remove</button>{' · '}
            <button type="button" className="link-quiet" onClick={() => setConfirmForget(false)}>Cancel</button>
          </p>
        ) : (
          <p>
            {pending > 0
              ? 'After the event, once every check-in is sent, you can remove the guest list from this phone.'
              : <button type="button" className="link-quiet" onClick={() => setConfirmForget(true)}>After the event: remove the guest list from this phone</button>}
          </p>
        )}
      </div>
    </div>
  );
}
