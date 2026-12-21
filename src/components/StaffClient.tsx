'use client';

import { useCallback, useEffect, useState, type FormEvent, type KeyboardEvent } from 'react';
import { api } from '@/lib/clientApi';
import { event } from '@/lib/event';
import Link from 'next/link';
import { AfterEventManager } from './AfterEventManager';
import { AttendanceManager } from './AttendanceManager';
import { GuestManager, type Automation, type Counts } from './GuestManager';
import { SurveyManager } from './SurveyManager';
import p from './portal.module.css';
import s from './staff.module.css';

type ApiError = Error & { status?: number };

const TABS = [
  { id: 'guests', label: 'Guests' },
  { id: 'attendance', label: 'Attendance' },
  { id: 'survey', label: 'Survey' },
  { id: 'after', label: 'After the event' },
] as const;
type Tab = (typeof TABS)[number]['id'];

const STATS: [keyof Counts, string][] = [
  ['total', 'On HR list'], ['sent', 'Invitations sent'], ['present', 'Present'],
  ['notArrived', 'Not arrived'], ['absent', 'Absent'],
];

/**
 * Password-protected staff dashboard: invitation and attendance totals, then four tools: the guest
 * list and invitations (with the automatic countdown emails), attendance (the check-in scanner and the
 * Excel sheet), the post-event survey, and the thank-you email with winners.
 */
export function StaffClient() {
  const [phase, setPhase] = useState<'checking' | 'login' | 'dashboard'>('checking');
  const [counts, setCounts] = useState<Counts | null>(null);
  const [loginStatus, setLoginStatus] = useState('');
  const [refreshNote, setRefreshNote] = useState('');
  const [password, setPassword] = useState('');
  const [automation, setAutomation] = useState<Automation | null>(null);
  const [tab, setTab] = useState<Tab>('guests');
  const [visited, setVisited] = useState<Set<Tab>>(() => new Set(['guests']));

  const refresh = useCallback(async () => {
    try {
      const data = await api<{ counts: Counts }>('summary');
      setCounts(data.counts);
      setRefreshNote('');
      setPhase('dashboard');
    } catch (e) {
      if ((e as ApiError).status === 401) setPhase('login');
      else {
        setPhase((current) => (current === 'checking' ? 'login' : current));
        setLoginStatus((e as Error).message);
        setRefreshNote(`Totals unavailable: ${(e as Error).message}`);
      }
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  useEffect(() => {
    if (phase !== 'dashboard' || automation) return;
    api<Automation>('automation').then(setAutomation).catch(() => {});
  }, [phase, automation]);

  const open = useCallback((next: Tab) => {
    setTab(next);
    setVisited((v) => (v.has(next) ? v : new Set(v).add(next)));
    history.replaceState(null, '', next === 'guests' ? location.pathname : `#${next}`);
  }, []);

  // /staff#attendance, #survey and #after open that section directly, so a link can be shared or bookmarked.
  useEffect(() => {
    const fromHash = TABS.find((t) => `#${t.id}` === location.hash)?.id;
    if (fromHash) open(fromHash);
  }, [open]);
  // Arrow keys move between tabs, as in any native tab bar.
  const onTabKey = (e: KeyboardEvent) => {
    const at = TABS.findIndex((t) => t.id === tab);
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = TABS[(at + step + TABS.length) % TABS.length].id;
    open(next);
    document.getElementById(`tab-${next}`)?.focus();
  };

  const signIn = async (e: FormEvent) => {
    e.preventDefault();
    setLoginStatus('Signing in…');
    try {
      await api('login', 'POST', { password });
      setPassword(''); setLoginStatus('');
      await refresh();
    } catch (err) {
      setLoginStatus((err as Error).message);
    }
  };

  const signOut = async () => {
    try { await api('logout', 'POST'); } catch { /* session already ended */ }
    setCounts(null); setAutomation(null); setPhase('login');
  };

  if (phase === 'checking') {
    return <div className={p.loading} role="status"><span className={p.spinner} /><span>Opening the staff dashboard…</span></div>;
  }

  if (phase === 'login') {
    return (
      <div className={`${p.panel} ${s.login}`}>
        <h1 className={p.title}>Staff dashboard</h1>
        <p className={p.text}>{event.dateText} · {event.ballroom}, {event.venue}. Sign in with the staff password to manage the guest list, invitations, attendance, survey and follow-up emails.</p>
        <form className={s.form} onSubmit={signIn}>
          <label htmlFor="staff-password">Staff password</label>
          <input id="staff-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <button className="btn btn-gold btn-block" type="submit">Open the dashboard</button>
        </form>
        <p className={`${p.message} ${p.messageError}`} role="status">{loginStatus}</p>
      </div>
    );
  }

  return (
    <div className={s.dashboard}>
      <div className={s.titleRow}>
        <div>
          <h1 className={p.title}>Staff dashboard</h1>
          <p className={p.text}>Upload the guest list, send the invitations and reminders, check guests in on the night, and follow up after the event.</p>
        </div>
        <div className={s.titleActions}>
          <Link className="btn btn-gold" href="/staff/checkin">Check-in scanner</Link>
          <button type="button" className="btn btn-ghost" onClick={refresh}>Refresh</button>
          <button type="button" className="btn btn-ghost" onClick={signOut}>Sign out</button>
        </div>
      </div>

      <dl className={s.stats}>
        {STATS.map(([key, label]) => (
          <div key={key} className={`${s.stat} ${key === 'present' ? s.statKey : ''}`}>
            <dt>{label}</dt>
            <dd>{counts ? counts[key] : '–'}</dd>
          </div>
        ))}
      </dl>
      {refreshNote && <p className={`${p.message} ${p.messageError}`} role="status">{refreshNote}</p>}

      <div className={s.tabs} role="tablist" aria-label="Dashboard sections" onKeyDown={onTabKey}>
        {TABS.map((t) => (
          <button
            key={t.id} id={`tab-${t.id}`} type="button" role="tab"
            aria-selected={tab === t.id} aria-controls={`panel-${t.id}`} tabIndex={tab === t.id ? 0 : -1}
            className={s.tab} onClick={() => open(t.id)}
          >{t.label}</button>
        ))}
      </div>

      {/* Each panel loads the first time it is opened, then stays mounted so work in progress is kept. */}
      <div id="panel-guests" role="tabpanel" aria-labelledby="tab-guests" hidden={tab !== 'guests'}>
        <GuestManager counts={counts} onCounts={setCounts} automation={automation} onAutomation={setAutomation} />
      </div>
      <div id="panel-attendance" role="tabpanel" aria-labelledby="tab-attendance" hidden={tab !== 'attendance'}>
        {visited.has('attendance') && <AttendanceManager counts={counts} onRefresh={refresh} />}
      </div>
      <div id="panel-survey" role="tabpanel" aria-labelledby="tab-survey" hidden={tab !== 'survey'}>
        {visited.has('survey') && <SurveyManager automationOn={automation ? automation.on : null} />}
      </div>
      <div id="panel-after" role="tabpanel" aria-labelledby="tab-after" hidden={tab !== 'after'}>
        {visited.has('after') && <AfterEventManager automationOn={automation ? automation.on : null} />}
      </div>
    </div>
  );
}
