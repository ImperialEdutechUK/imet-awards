'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { api } from '@/lib/clientApi';
import { isPassCode } from '@/lib/guestPass';
import { imageAlt, imageSrc, type Answers, type Survey } from '@/lib/survey';
import { SurveyForm } from './SurveyForm';
import p from './portal.module.css';
import c from './surveyPage.module.css';

type Form = {
  survey: Survey; anonymous: boolean; needsEmail: boolean; guest: { name: string } | null;
  answered: boolean; done: boolean; previous: Answers | null; closed: boolean;
};
type Who = { email: string; name: string; answered: boolean };

const CODE_RE = /^[a-f0-9]{32}$/;
const CLIENT_KEY = 'imet-survey-client';
/** A random id kept in this browser, so an anonymous person can come back and change their answers without saying who they are. */
function clientId() {
  try {
    const saved = window.localStorage.getItem(CLIENT_KEY);
    if (saved && CODE_RE.test(saved)) return saved;
    const made = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
    window.localStorage.setItem(CLIENT_KEY, made);
    return made;
  } catch {
    return [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
}

/**
 * The survey, opened from a guest's personal email link (?token=) or from the link HR shares in
 * Teams (?link=). On a named survey, the shared link first asks for the email HR invited.
 */
export function SurveyClient() {
  const params = useSearchParams();
  const token = params.get('token') ?? '';
  const link = params.get('link') ?? '';
  const byEmail = isPassCode(token);
  const byLink = !byEmail && CODE_RE.test(link);
  const [client, setClient] = useState('');
  const [form, setForm] = useState<Form | null>(null);
  const [who, setWho] = useState<Who | null>(null);
  const [error, setError] = useState('');
  const [thanks, setThanks] = useState<string | null>(null);

  useEffect(() => { setClient(clientId()); }, []);

  useEffect(() => {
    if (!client || (!byEmail && !byLink)) return;
    let live = true;
    const query = byEmail ? `token=${encodeURIComponent(token)}` : `link=${encodeURIComponent(link)}`;
    api<Form>(`survey?${query}&client=${client}`)
      .then((data) => { if (live) setForm(data); })
      .catch((e: Error) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [client, byEmail, byLink, token, link]);

  const access = useMemo(() => {
    const a: Record<string, string> = byEmail ? { token, client } : { link, client };
    if (!byEmail && who) a.email = who.email;
    return a;
  }, [byEmail, token, link, client, who]);

  const submit = async (answers: Answers) => {
    const res = await api<{ thankYou: string }>('survey', 'POST', { ...access, answers });
    setThanks(res.thankYou || 'Your answers have been recorded. We appreciate you taking the time.');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const problem = !byEmail && !byLink ? 'Please open the survey link from your email, or the link HR shared with you.' : error;
  const home = <div className={p.actions}><Link href="/" className="btn btn-ghost">Return to the event website</Link></div>;

  if (thanks !== null) {
    return (
      <div className={`${p.panel} ${c.thanks}`}>
        <Burst />
        <h1 className={p.title}>Thank you</h1>
        <p className={p.text}>{thanks}</p>
        {home}
      </div>
    );
  }
  if (problem) {
    return (
      <div className={p.panel}>
        <h1 className={p.errorTitle}>The survey could not be opened</h1>
        <p className={p.text}>{problem}</p>
        {home}
      </div>
    );
  }
  if (!form) return <div className={p.loading} role="status"><span className={p.spinner} /><span>Opening the survey…</span></div>;

  const cover = <SurveyCover survey={form.survey} name={form.guest?.name ?? who?.name} />;
  if (form.closed || form.done) {
    return (
      <>
        {cover}
        <div className={p.panel}>
          <p className={p.text}>{form.done ? 'You have already answered this survey. Thank you for taking part.' : 'This survey is no longer accepting responses. Thank you for your interest.'}</p>
          {home}
        </div>
      </>
    );
  }
  if (form.needsEmail && !who) {
    return <>{cover}<EmailStep link={link} onDone={setWho} /></>;
  }

  return (
    <>
      {cover}
      <div className={`${p.panel} ${c.formPanel}`}>
        {(form.answered || who?.answered) && (
          <p className={c.notice}>
            {form.previous ? 'You have answered before. Your earlier answers are filled in; submitting again replaces them.' : 'You have answered before. Submitting again replaces your earlier answers.'}
          </p>
        )}
        <SurveyForm survey={form.survey} seed={byEmail ? token : client || link} initial={form.previous} access={access} onSubmit={submit} />
      </div>
    </>
  );
}

/** The top of the form: the cover photo with the title over it, and who is answering (or that it is anonymous). */
export function SurveyCover({ survey, name }: { survey: Survey; name?: string }) {
  return (
    <header className={`${c.cover} ${survey.cover ? '' : c.coverPlain}`}>
      {survey.cover && <img className={c.coverImg} src={imageSrc(survey.cover)} alt={imageAlt(survey.cover)} />}
      <div className={c.coverText}>
        <h1 className={c.coverTitle}>{survey.title}</h1>
        {survey.message && <p className={c.coverMessage}>{survey.message}</p>}
        <p className={c.coverMeta}>
          {survey.anonymous ? (
            <>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="10.5" width="14" height="9.5" rx="2.5" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></svg>
              Anonymous: HR sees your answers without your name
            </>
          ) : name ? <>Answering as {name}</> : <>HR records your name with your answers</>}
        </p>
      </div>
    </header>
  );
}

/** Named survey opened from the shared link: the person gives the email their invitation went to. */
function EmailStep({ link, onDone }: { link: string; onDone: (w: Who) => void }) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const go = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setNote('');
    try {
      const res = await api<{ name: string; answered: boolean }>('survey/who', 'POST', { link, email });
      onDone({ email: email.trim(), name: res.name, answered: res.answered });
    } catch (err) {
      setNote((err as Error).message);
    } finally { setBusy(false); }
  };
  return (
    <form className={`${p.panel} ${c.emailStep}`} onSubmit={go}>
      <h2 className={c.stepTitle}>Who is answering?</h2>
      <p className={p.text}>Enter the work email your invitation was sent to. HR records your name with your answers.</p>
      <label className={c.field}>
        <span>Work email</span>
        <input type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@imet.lk" />
      </label>
      <button type="submit" className="btn btn-gold" disabled={busy || !email.trim()}>{busy ? 'Checking…' : 'Continue'}</button>
      <p className={c.stepNote} role="status" aria-live="polite">{note}</p>
    </form>
  );
}

/** A short burst of gold light when the answers are in. Still for people who prefer less motion. */
function Burst() {
  const rays = Array.from({ length: 14 }, (_, i) => i);
  return (
    <svg className={c.burst} viewBox="0 0 200 200" aria-hidden="true">
      {rays.map((i) => {
        const a = (i / rays.length) * Math.PI * 2;
        const x = 100 + Math.cos(a) * 70, y = 100 + Math.sin(a) * 70;
        return <circle key={i} cx={x.toFixed(1)} cy={y.toFixed(1)} r={i % 3 === 0 ? 4 : 2.4} style={{ ['--dx' as string]: `${(Math.cos(a) * 26).toFixed(1)}px`, ['--dy' as string]: `${(Math.sin(a) * 26).toFixed(1)}px`, animationDelay: `${(i % 4) * 40}ms` }} />;
      })}
      <path className={c.burstStar} d="M100 70 Q104 96 130 100 Q104 104 100 130 Q96 104 70 100 Q96 96 100 70Z" />
    </svg>
  );
}
