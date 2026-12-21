'use client';

import { useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { api } from '@/lib/clientApi';
import {
  FILE_KINDS, OTHER, answerError, cleanAnswer, imageAlt, imageSrc, nextPage, pages, seededShuffle,
  type Answer, type Answers, type ChoiceAnswer, type FileRef, type Question, type Survey, type Symbol,
} from '@/lib/survey';
import s from './surveyForm.module.css';

type Props = {
  survey: Survey;
  seed: string;                 // keeps shuffled orders stable for one guest
  initial?: Answers | null;
  preview?: boolean;            // staff preview: nothing is uploaded or saved
  /** Who is answering, sent with file uploads: { token } or { link, email } and the browser's client id. */
  access?: Record<string, string>;
  onSubmit: (answers: Answers) => Promise<void>;
};

/** The survey as a guest fills it in, page by page, following HR's branching rules. */
export function SurveyForm({ survey, seed, initial, preview, access, onSubmit }: Props) {
  const list = useMemo(() => pages(survey), [survey]);
  const [answers, setAnswers] = useState<Answers>(() => initial ?? {});
  const [trail, setTrail] = useState<number[]>([0]); // pages visited, so Back retraces branches
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const top = useRef<HTMLDivElement>(null);

  const at = trail[trail.length - 1];
  const page = list[at];
  const next = nextPage(survey, list, at, answers);
  const order = useMemo(() => (survey.shuffleQuestions ? seededShuffle(page.questions, `${seed}:${at}`) : page.questions), [page, survey.shuffleQuestions, seed, at]);
  const numberOf = useMemo(() => new Map(survey.questions.filter((q) => q.type !== 'section').map((q, i) => [q.id, i + 1])), [survey]);

  const set = (q: Question, a: Answer | undefined) => {
    setAnswers((cur) => { const n = { ...cur }; if (a === undefined) delete n[q.id]; else n[q.id] = a; return n; });
    setErrors((cur) => { if (!cur[q.id]) return cur; const n = { ...cur }; delete n[q.id]; return n; });
  };

  const check = () => {
    const found: Record<string, string> = {};
    page.questions.forEach((q) => { const e = answerError(q, cleanAnswer(q, answers[q.id])); if (e) found[q.id] = e; });
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) { document.getElementById(`q-${first}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); setNote('Please check the highlighted questions.'); }
    else setNote('');
    return !first;
  };

  const go = (e: FormEvent) => {
    e.preventDefault();
    if (!check()) return;
    if (next != null) { setTrail((t) => [...t, next]); top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    // Only answers on the pages this guest actually saw are sent.
    const seen = new Set(trail.flatMap((i) => list[i].questions.map((q) => q.id)));
    const send: Answers = {};
    Object.entries(answers).forEach(([id, a]) => { if (seen.has(id)) send[id] = a; });
    setBusy(true); setNote(preview ? '' : 'Sending your answers…');
    onSubmit(send).catch((err: Error & { errors?: Record<string, string> }) => { setNote(err.message); if (err.errors) setErrors(err.errors); }).finally(() => setBusy(false));
  };

  const back = () => { setTrail((t) => t.slice(0, -1)); setErrors({}); setNote(''); };
  const progress = list.length > 1 ? Math.round(((trail.length - 1) / (trail.length - 1 + (next == null ? 1 : Math.max(1, list.length - at)))) * 100) : 0;

  return (
    <form className={s.form} onSubmit={go} noValidate>
      <div ref={top} />
      {survey.showProgress && list.length > 1 && (
        <div className={s.progress} aria-label={`Page ${trail.length} of up to ${list.length}`}>
          <span style={{ width: `${Math.max(6, progress)}%` }} />
        </div>
      )}
      {page.section && (
        <header className={s.section}>
          <h2>{page.section.title}</h2>
          {page.section.subtitle && <p>{page.section.subtitle}</p>}
        </header>
      )}

      {order.map((q) => (
        <fieldset key={q.id} id={`q-${q.id}`} className={`${s.question} ${errors[q.id] ? s.invalid : ''}`} aria-describedby={errors[q.id] ? `e-${q.id}` : undefined}>
          <legend>
            <span className={s.num}>{numberOf.get(q.id)}.</span> {q.title}
            {q.required && <span className={s.req} aria-label="required"> *</span>}
          </legend>
          {q.subtitle && <p className={s.sub}>{q.subtitle}</p>}
          {q.image && (
            <figure className={s.qImage}>
              <img src={imageSrc(q.image, 's')} alt={imageAlt(q.image)} loading="lazy" decoding="async" />
            </figure>
          )}
          <Field q={q} value={answers[q.id]} onChange={(a) => set(q, a)} seed={seed} preview={preview} access={access} />
          {errors[q.id] && <p id={`e-${q.id}`} className={s.err} role="alert">{errors[q.id]}</p>}
        </fieldset>
      ))}

      <div className={s.nav}>
        {trail.length > 1 && <button type="button" className="btn btn-ghost" onClick={back} disabled={busy}>Back</button>}
        <button type="submit" className="btn btn-gold" disabled={busy}>{next != null ? 'Next' : preview ? 'Finish preview' : 'Submit'}</button>
      </div>
      <p className={s.note} role="status" aria-live="polite">{note}</p>
    </form>
  );
}

/* ------------------------------------------------------------------ one answer field per type */
function Field({ q, value, onChange, seed, preview, access }: { q: Question; value: Answer | undefined; onChange: (a: Answer | undefined) => void; seed: string; preview?: boolean; access?: Record<string, string> }) {
  switch (q.type) {
    case 'choice': return <Choice q={q} value={value as ChoiceAnswer | undefined} onChange={onChange} seed={seed} />;
    case 'text': {
      const numeric = q.restriction !== 'none';
      const props = { value: String(value ?? ''), onChange: (e: { target: { value: string } }) => onChange(e.target.value || undefined), 'aria-label': q.title, placeholder: numeric ? 'Enter a number' : 'Enter your answer' };
      return q.long && !numeric ? <textarea className={s.input} rows={4} maxLength={4000} {...props} />
        : <input className={s.input} inputMode={numeric ? 'decimal' : 'text'} maxLength={numeric ? 30 : 500} {...props} />;
    }
    case 'rating': return <Scale from={1} to={q.levels} symbol={q.symbol} value={value as number | undefined} onChange={onChange} low={q.lowLabel} high={q.highLabel} name={q.title} />;
    case 'nps': return <Scale from={0} to={10} symbol="number" value={value as number | undefined} onChange={onChange} low={q.lowLabel} high={q.highLabel} name={q.title} nps />;
    case 'date': return <input type="date" className={`${s.input} ${s.date}`} value={String(value ?? '')} onChange={(e) => onChange(e.target.value || undefined)} aria-label={q.title} />;
    case 'ranking': return <Ranking q={q} value={value as string[] | undefined} onChange={onChange} />;
    case 'likert': return <Likert q={q} value={value as string[] | undefined} onChange={onChange} />;
    case 'file': return <Upload q={q} value={value as FileRef[] | undefined} onChange={onChange} preview={preview} access={access} />;
    default: return null;
  }
}

function Choice({ q, value, onChange, seed }: { q: Question; value?: ChoiceAnswer; onChange: (a: Answer | undefined) => void; seed: string }) {
  const options = useMemo(() => (q.shuffle ? seededShuffle(q.options, `${seed}:${q.id}`) : q.options), [q, seed]);
  const selected = value?.selected ?? [];
  const toggle = (o: string) => {
    const next = q.multiple ? (selected.includes(o) ? selected.filter((x) => x !== o) : [...selected, o]) : [o];
    onChange(next.length ? { selected: next, ...(next.includes(OTHER) ? { other: value?.other ?? '' } : {}) } : undefined);
  };
  if (q.pictures) {
    return (
      <>
        <div className={s.pictures} role={q.multiple ? 'group' : 'radiogroup'} aria-label={q.title}>
          {options.map((o) => {
            const on = selected.includes(o);
            const ref = q.optionImages[o];
            return (
              <label key={o} className={`${s.picture} ${on ? s.on : ''}`}>
                <input type={q.multiple ? 'checkbox' : 'radio'} name={q.id} checked={on} onChange={() => toggle(o)} />
                <span className={s.pictureFrame}>
                  {ref && <img src={imageSrc(ref, 's')} alt="" loading="lazy" decoding="async" />}
                  <span className={s.pictureCheck} aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                  </span>
                </span>
                <span className={s.pictureLabel}>{o}</span>
              </label>
            );
          })}
        </div>
        {q.other && (
          <div className={s.options}>
            <label className={`${s.option} ${selected.includes(OTHER) ? s.on : ''}`}>
              <input type={q.multiple ? 'checkbox' : 'radio'} name={q.id} checked={selected.includes(OTHER)} onChange={() => toggle(OTHER)} />
              <span className={q.multiple ? s.box : s.dot} aria-hidden="true" />
              <span className={s.otherRow}>Other
                <input className={s.otherInput} value={value?.other ?? ''} placeholder="Please specify" maxLength={300}
                  onFocus={() => { if (!selected.includes(OTHER)) toggle(OTHER); }}
                  onChange={(e) => onChange({ selected: selected.includes(OTHER) ? selected : [...(q.multiple ? selected : []), OTHER], other: e.target.value })} aria-label="Other answer" />
              </span>
            </label>
          </div>
        )}
      </>
    );
  }
  if (q.dropdown && !q.multiple) {
    return (
      <select className={s.input} value={selected[0] ?? ''} onChange={(e) => onChange(e.target.value ? { selected: [e.target.value] } : undefined)} aria-label={q.title}>
        <option value="">Select your answer</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    );
  }
  return (
    <div className={s.options}>
      {[...options, ...(q.other ? [OTHER] : [])].map((o) => (
        <label key={o} className={`${s.option} ${selected.includes(o) ? s.on : ''}`}>
          <input type={q.multiple ? 'checkbox' : 'radio'} name={q.id} checked={selected.includes(o)} onChange={() => toggle(o)} />
          <span className={q.multiple ? s.box : s.dot} aria-hidden="true" />
          {o === OTHER ? (
            <span className={s.otherRow}>Other
              <input className={s.otherInput} value={value?.other ?? ''} placeholder="Please specify" maxLength={300}
                onFocus={() => { if (!selected.includes(OTHER)) toggle(OTHER); }}
                onChange={(e) => onChange({ selected: selected.includes(OTHER) ? selected : [...(q.multiple ? selected : []), OTHER], other: e.target.value })} aria-label="Other answer" />
            </span>
          ) : <span>{o}</span>}
        </label>
      ))}
    </div>
  );
}

/** The rating symbols, drawn in one stroke weight. Faces change expression from the lowest level to the highest. */
function Mark({ symbol, on, n, of }: { symbol: Symbol; on: boolean; n: number; of: number }) {
  if (symbol === 'star') {
    return (
      <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">
        <path d="M12 3.2l2.6 5.5 6 .8-4.4 4.1 1.1 5.9L12 16.6l-5.3 2.9 1.1-5.9L3.4 9.5l6-.8z" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
    );
  }
  if (symbol === 'heart') {
    return (
      <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">
        <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
    );
  }
  // Face: the mouth bends from a frown (lowest) to a broad smile (highest).
  const t = of > 1 ? (n - 1) / (of - 1) : 1;
  const curve = 15.5 + (t - 0.5) * 7;
  return (
    <svg viewBox="0 0 24 24" width="38" height="38" aria-hidden="true">
      <circle cx="12" cy="12" r="9.2" fill={on ? 'currentColor' : 'none'} fillOpacity={on ? 0.18 : 0} stroke="currentColor" strokeWidth="1.5" />
      <circle cx="9" cy="10" r="1.15" fill="currentColor" /><circle cx="15" cy="10" r="1.15" fill="currentColor" />
      <path d={`M8 15.5 Q12 ${curve.toFixed(2)} 16 15.5`} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
function Scale({ from, to, value, onChange, low, high, name, symbol, nps }: { from: number; to: number; value?: number; onChange: (a: Answer | undefined) => void; low: string; high: string; name: string; symbol: Symbol; nps?: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const drawn = symbol !== 'number';
  const fills = symbol === 'star' || symbol === 'heart'; // stars and hearts fill up to the chosen level; faces light one at a time
  const shown = hover ?? value;
  return (
    <div className={s.scaleWrap}>
      <div className={`${s.scale} ${drawn ? s.stars : ''} ${symbol === 'face' ? s.faces : ''} ${nps ? s.nps : ''}`} role="radiogroup" aria-label={name} onMouseLeave={() => setHover(null)}>
        {Array.from({ length: to - from + 1 }, (_, i) => from + i).map((n) => {
          const lit = shown != null && (fills ? n <= shown : n === shown);
          return (
            <label key={n} className={`${s.mark} ${value === n ? s.on : ''} ${drawn && lit ? s.lit : ''}`} onMouseEnter={() => drawn && setHover(n)}>
              <input type="radio" name={name} checked={value === n} onChange={() => onChange(n)} aria-label={drawn ? `${n} of ${to}` : String(n)} />
              {drawn ? <Mark symbol={symbol} on={lit} n={n} of={to} /> : <span>{n}</span>}
            </label>
          );
        })}
      </div>
      {(low || high) && <div className={s.ends}><span>{low}</span><span>{high}</span></div>}
    </div>
  );
}

function Ranking({ q, value, onChange }: { q: Question; value?: string[]; onChange: (a: Answer | undefined) => void }) {
  const order = value ?? q.options;
  const move = (i: number, d: number) => {
    const j = i + d; if (j < 0 || j >= order.length) return;
    const n = [...order]; [n[i], n[j]] = [n[j], n[i]]; onChange(n);
  };
  return (
    <div>
      <ol className={s.rank}>
        {order.map((o, i) => (
          <li key={o}>
            <span className={s.place}>{i + 1}</span>
            <span className={s.rankText}>{o}</span>
            <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${o} up`}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg>
            </button>
            <button type="button" onClick={() => move(i, 1)} disabled={i === order.length - 1} aria-label={`Move ${o} down`}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
            </button>
          </li>
        ))}
      </ol>
      {!value && <button type="button" className="link-quiet" onClick={() => onChange([...order])}>This order is right</button>}
    </div>
  );
}

function Likert({ q, value, onChange }: { q: Question; value?: string[]; onChange: (a: Answer | undefined) => void }) {
  const row = value ?? q.statements.map(() => '');
  const pickAt = (si: number, o: string) => { const n = [...row]; n[si] = o; onChange(n); };
  return (
    <div className={s.likert} role="group" style={{ '--cols': q.options.length } as CSSProperties}>
      <div className={s.likertHead} aria-hidden="true"><span />{q.options.map((o) => <span key={o}>{o}</span>)}</div>
      {q.statements.map((st, si) => (
        <div key={st} className={s.likertRow} role="radiogroup" aria-label={st}>
          <span className={s.statement}>{st}</span>
          {q.options.map((o) => (
            <label key={o} className={`${s.cell} ${row[si] === o ? s.on : ''}`}>
              <input type="radio" name={`${q.id}-${si}`} checked={row[si] === o} onChange={() => pickAt(si, o)} aria-label={o} />
              <span className={s.dot} aria-hidden="true" /><span className={s.cellLabel}>{o}</span>
            </label>
          ))}
        </div>
      ))}
    </div>
  );
}

function Upload({ q, value, onChange, preview, access }: { q: Question; value?: FileRef[]; onChange: (a: Answer | undefined) => void; preview?: boolean; access?: Record<string, string> }) {
  const files = value ?? [];
  const [state, setState] = useState('');
  const kind = FILE_KINDS.find((k) => k.value === q.fileKind)!;
  const add = async (list: FileList | null) => {
    if (!list?.length) return;
    const room = q.maxFiles - files.length;
    const chosen = [...list].slice(0, room);
    if (list.length > room) setState(`You can attach up to ${q.maxFiles} ${q.maxFiles === 1 ? 'file' : 'files'}.`);
    const done: FileRef[] = [];
    for (const f of chosen) {
      if (f.size > q.maxSizeMb * 1024 * 1024) { setState(`${f.name} is larger than ${q.maxSizeMb} MB.`); continue; }
      if (preview || !access) { done.push({ key: `preview/${f.name}`, name: f.name, size: f.size }); continue; }
      try {
        setState(`Uploading ${f.name}…`);
        const slot = await api<{ url: string; fields: Record<string, string>; key: string; name: string; size: number }>('survey/upload', 'POST', { ...access, questionId: q.id, name: f.name, type: f.type || 'application/octet-stream', size: f.size });
        const form = new FormData();
        Object.entries(slot.fields).forEach(([k, v]) => form.append(k, v));
        form.append('file', f);
        const res = await fetch(slot.url, { method: 'POST', body: form });
        if (!res.ok) throw new Error('The upload did not finish. Please try again.');
        done.push({ key: slot.key, name: slot.name, size: slot.size });
        setState('');
      } catch (e) { setState((e as Error).message); }
    }
    if (done.length) onChange([...files, ...done]);
  };
  const remove = (i: number) => { const n = files.filter((_, k) => k !== i); onChange(n.length ? n : undefined); };
  return (
    <div className={s.upload}>
      {files.length < q.maxFiles && (
        <label className={s.drop}>
          <input type="file" multiple={q.maxFiles > 1} accept={kind.accept || undefined} onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></svg>
          <span>Upload {q.maxFiles > 1 ? 'files' : 'a file'}</span>
          <small>{kind.label}, up to {q.maxSizeMb} MB{q.maxFiles > 1 ? ` each, ${q.maxFiles} at most` : ''}</small>
        </label>
      )}
      {files.length > 0 && (
        <ul className={s.files}>
          {files.map((f, i) => (
            <li key={f.key}><span>{f.name}</span><small>{(f.size / 1024 / 1024).toFixed(1)} MB</small>
              <button type="button" className="link-quiet" onClick={() => remove(i)} aria-label={`Remove ${f.name}`}>Remove</button></li>
          ))}
        </ul>
      )}
      {preview && <p className={s.hintSmall}>Preview: files are not uploaded.</p>}
      {state && <p className={s.hintSmall} role="status">{state}</p>}
    </div>
  );
}
