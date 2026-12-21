'use client';

import { useState, type ReactNode } from 'react';
import {
  ART_LIBRARY, END, FILE_KINDS, FILE_SIZES, MAX_OPTIONS, MAX_QUESTIONS, OTHER, QUESTION_TYPES, RESTRICTIONS, SYMBOLS,
  blankQuestion, newId, typeLabel, type QType, type Question, type Survey,
} from '@/lib/survey';
import { fromLocalInput, toLocalInput } from '@/lib/staffTime';
import { ImagePicker } from './ImagePicker';
import b from './surveyBuilder.module.css';

const PictureIcon = () => (
  <svg className={b.icon} viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3.5" y="4.5" width="7.5" height="7.5" rx="2" /><rect x="13" y="4.5" width="7.5" height="7.5" rx="2" /><path d="M4 19.5h6.5M13.5 19.5H20" /><path d="M5.5 10.5l2-2 2 2M15 10.5l2-2 2 2" />
  </svg>
);

/** One small line icon per question type, drawn in the same stroke. */
export function TypeIcon({ type }: { type: QType }) {
  const paths: Record<QType, ReactNode> = {
    choice: <><circle cx="7" cy="8" r="2.5" /><circle cx="7" cy="16" r="2.5" /><path d="M12 8h8M12 16h8" /></>,
    text: <><path d="M5 6h14M12 6v13M9 19h6" /></>,
    rating: <path d="M12 4l2.4 5 5.4.7-4 3.7 1 5.4L12 16.3 7.2 18.8l1-5.4-4-3.7 5.4-.7z" />,
    date: <><rect x="4" y="5.5" width="16" height="14" rx="2.5" /><path d="M4 10h16M9 3.5v4M15 3.5v4" /></>,
    ranking: <><path d="M10 6h10M10 12h10M10 18h10" /><path d="M4 5l1.5-1v5M3.5 13.5c.4-1 2.6-1 2.6.4 0 1-2.6 2.2-2.6 2.2h2.8" /></>,
    likert: <><rect x="3.5" y="5" width="17" height="14" rx="2.5" /><path d="M3.5 10h17M3.5 14.5h17M9 5v14M14.5 5v14" /></>,
    nps: <><path d="M4 18a8 8 0 0 1 16 0" /><path d="M12 18l4-5" /></>,
    file: <><path d="M14 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5z" /><path d="M14 3.5v5h5M12 17v-6M9.5 13.5L12 11l2.5 2.5" /></>,
    section: <><path d="M4 7h16M4 12h10M4 17h16" /></>,
  };
  return <svg className={b.icon} viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[type]}</svg>;
}

const Toggle = ({ label, on, onChange, disabled }: { label: string; on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) => (
  <label className={b.toggle}>
    <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)}><span /></button>
    {label}
  </label>
);

function ListEditor({ label, items, onChange, add, max = MAX_OPTIONS }: { label: string; items: string[]; onChange: (v: string[]) => void; add: string; max?: number }) {
  return (
    <div className={b.list}>
      <p className={b.small}>{label}</p>
      {items.map((it, i) => (
        <div key={i} className={b.listRow}>
          <input value={it} maxLength={200} aria-label={`${label} ${i + 1}`} onChange={(e) => onChange(items.map((x, k) => (k === i ? e.target.value : x)))} />
          <button type="button" className={b.iconBtn} aria-label={`Remove ${it || `item ${i + 1}`}`} onClick={() => onChange(items.filter((_, k) => k !== i))}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
      ))}
      {items.length < max && <button type="button" className="link-quiet" onClick={() => onChange([...items, `${add} ${items.length + 1}`])}>Add {add.toLowerCase()}</button>}
    </div>
  );
}

/** Where to go next: the next section, a later section, or the end of the form. */
function BranchSelect({ value, onChange, sections, label }: { value: string; onChange: (v: string) => void; sections: { id: string; title: string }[]; label: string }) {
  return (
    <select className={b.select} value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      <option value="">Next section</option>
      {sections.map((s) => <option key={s.id} value={s.id}>Go to: {s.title || 'Untitled section'}</option>)}
      <option value={END}>End of the form</option>
    </select>
  );
}

function Editor({ q, index, later, set }: { q: Question; index: number; later: { id: string; title: string }[]; set: (patch: Partial<Question>) => void }) {
  const [showSub, setShowSub] = useState(Boolean(q.subtitle));
  const [showBranch, setShowBranch] = useState(Object.keys(q.branch).length > 0);
  const setBranch = (key: string, v: string) => { const n = { ...q.branch }; if (v) n[key] = v; else delete n[key]; set({ branch: n }); };
  /** Options changed: keep each option's photo with it (by text, or by position while the list keeps its length). */
  const setOptions = (options: string[]) => {
    const images: Record<string, string> = {};
    options.forEach((o, i) => {
      const ref = q.optionImages[o] ?? (options.length === q.options.length ? q.optionImages[q.options[i]] : undefined);
      if (ref) images[o] = ref;
    });
    set({ options, optionImages: images });
  };
  const need = RESTRICTIONS.find((r) => r.value === q.restriction)?.needs ?? 0;
  return (
    <div className={b.editor}>
      <input className={b.titleInput} value={q.title} maxLength={300} placeholder={q.type === 'section' ? 'Section title' : 'Question'} aria-label={`Question ${index} title`} onChange={(e) => set({ title: e.target.value })} autoFocus={!q.title} />
      {(showSub || q.type === 'section') ? (
        <textarea className={b.subInput} rows={2} maxLength={600} value={q.subtitle} placeholder={q.type === 'section' ? 'Description (optional)' : 'Subtitle'} aria-label="Subtitle" onChange={(e) => set({ subtitle: e.target.value })} />
      ) : <button type="button" className="link-quiet" onClick={() => setShowSub(true)}>Add subtitle</button>}
      {q.type !== 'section' && <ImagePicker value={q.image} onChange={(image) => set({ image })} label="Add a picture to this question" compact />}

      {q.type === 'choice' && (
        <>
          <ListEditor label="Options" items={q.options} onChange={setOptions} add="Option" />
          {q.pictures && (
            <div className={b.optionPhotos}>
              <p className={b.small}>A picture for each option</p>
              <div className={b.optionPhotoGrid}>
                {q.options.map((o) => (
                  <div key={o} className={b.optionPhoto}>
                    <ImagePicker value={q.optionImages[o] ?? ''} onChange={(ref) => { const n = { ...q.optionImages }; if (ref) n[o] = ref; else delete n[o]; set({ optionImages: n }); }} label={`Photo for "${o}"`} compact />
                    <span>{o}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className={b.toggles}>
            <Toggle label="Show as pictures" on={q.pictures} onChange={(pictures) => set({ pictures, ...(pictures ? { dropdown: false } : {}) })} />
            <Toggle label='"Other" option' on={q.other} onChange={(other) => set({ other })} />
            <Toggle label="Multiple answers" on={q.multiple} onChange={(multiple) => set({ multiple, ...(multiple ? { dropdown: false, branch: {} } : {}) })} />
            <Toggle label="Shuffle options" on={q.shuffle} onChange={(shuffle) => set({ shuffle })} />
            {!q.multiple && !q.pictures && <Toggle label="Drop-down list" on={q.dropdown} onChange={(dropdown) => set({ dropdown, ...(dropdown ? { other: false } : {}) })} />}
          </div>
          {!q.multiple && (later.length > 0 ? (
            <div className={b.branch}>
              <Toggle label="Branching" on={showBranch} onChange={(v) => { setShowBranch(v); if (!v) set({ branch: {} }); }} />
              {showBranch && (
                <div className={b.branchRows}>
                  {[...q.options, ...(q.other ? [OTHER] : [])].map((o) => (
                    <div key={o} className={b.branchRow}><span>{o === OTHER ? 'Other' : o}</span>
                      <BranchSelect value={q.branch[o] ?? ''} onChange={(v) => setBranch(o, v)} sections={later} label={`After "${o}"`} /></div>
                  ))}
                </div>
              )}
            </div>
          ) : <p className={b.small}>Add a section after this question to send guests to different pages depending on their answer.</p>)}
        </>
      )}

      {q.type === 'text' && (
        <div className={b.grid}>
          <Toggle label="Long answer" on={q.long} onChange={(long) => set({ long })} disabled={q.restriction !== 'none'} />
          <label className={b.field}>Restrictions
            <select className={b.select} value={q.restriction} onChange={(e) => set({ restriction: e.target.value as Question['restriction'], ...(e.target.value !== 'none' ? { long: false } : {}) })}>
              {RESTRICTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </label>
          {need >= 1 && <label className={b.field}>{need === 2 ? 'From' : 'Value'}<input type="number" value={q.min ?? ''} onChange={(e) => set({ min: e.target.value === '' ? null : Number(e.target.value) })} /></label>}
          {need === 2 && <label className={b.field}>To<input type="number" value={q.max ?? ''} onChange={(e) => set({ max: e.target.value === '' ? null : Number(e.target.value) })} /></label>}
        </div>
      )}

      {(q.type === 'rating' || q.type === 'nps') && (
        <div className={b.grid}>
          {q.type === 'rating' && (
            <>
              <label className={b.field}>Levels
                <select className={b.select} value={q.levels} onChange={(e) => set({ levels: Number(e.target.value) })}>
                  {Array.from({ length: 9 }, (_, i) => i + 2).map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <label className={b.field}>Symbol
                <select className={b.select} value={q.symbol} onChange={(e) => set({ symbol: e.target.value as Question['symbol'] })}>
                  {SYMBOLS.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
                </select>
              </label>
            </>
          )}
          <label className={b.field}>Low label<input value={q.lowLabel} maxLength={60} placeholder={q.type === 'nps' ? 'Not at all likely' : 'Optional'} onChange={(e) => set({ lowLabel: e.target.value })} /></label>
          <label className={b.field}>High label<input value={q.highLabel} maxLength={60} placeholder={q.type === 'nps' ? 'Extremely likely' : 'Optional'} onChange={(e) => set({ highLabel: e.target.value })} /></label>
        </div>
      )}

      {q.type === 'ranking' && <ListEditor label="Options to rank" items={q.options} onChange={(options) => set({ options })} add="Option" max={10} />}

      {q.type === 'likert' && (
        <div className={b.twoLists}>
          <ListEditor label="Scale (columns)" items={q.options} onChange={(options) => set({ options })} add="Option" max={10} />
          <ListEditor label="Statements (rows)" items={q.statements} onChange={(statements) => set({ statements })} add="Statement" />
        </div>
      )}

      {q.type === 'file' && (
        <div className={b.grid}>
          <label className={b.field}>Number of files
            <select className={b.select} value={q.maxFiles} onChange={(e) => set({ maxFiles: Number(e.target.value) })}>
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <label className={b.field}>Largest file
            <select className={b.select} value={q.maxSizeMb} onChange={(e) => set({ maxSizeMb: Number(e.target.value) })}>
              {FILE_SIZES.map((n) => <option key={n} value={n}>{n} MB</option>)}
            </select>
          </label>
          <label className={b.field}>File types
            <select className={b.select} value={q.fileKind} onChange={(e) => set({ fileKind: e.target.value as Question['fileKind'] })}>
              {FILE_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
            </select>
          </label>
        </div>
      )}

      {q.type === 'section' && (
        <div className={b.branch}>
          <p className={b.small}>After this section</p>
          <BranchSelect value={q.branch.__next ?? ''} onChange={(v) => setBranch('__next', v)} sections={later} label="After this section" />
        </div>
      )}
    </div>
  );
}

/** The question editor: Microsoft Forms-style cards, one open at a time. */
export function SurveyBuilder({ draft, onChange, locked }: { draft: Survey; onChange: (s: Survey) => void; locked: boolean }) {
  const [active, setActive] = useState<string | null>(draft.questions[0]?.id ?? null);
  const [adding, setAdding] = useState(false);
  const qs = draft.questions;
  const setQs = (questions: Question[]) => onChange({ ...draft, questions });
  const update = (id: string, patch: Partial<Question>) => setQs(qs.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  const add = (type: QType, patch: Partial<Question> = {}) => {
    const q = { ...blankQuestion(type), ...patch };
    const at = active ? qs.findIndex((x) => x.id === active) + 1 : qs.length;
    setQs([...qs.slice(0, at), q, ...qs.slice(at)]); setActive(q.id); setAdding(false);
  };
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= qs.length) return; const n = [...qs]; [n[i], n[j]] = [n[j], n[i]]; setQs(n); };
  const copy = (i: number) => { const c = { ...structuredClone(qs[i]), id: newId() }; setQs([...qs.slice(0, i + 1), c, ...qs.slice(i + 1)]); setActive(c.id); };
  let n = 0;

  return (
    <div className={b.builder}>
      <div className={b.header}>
        <input className={b.formTitle} value={draft.title} maxLength={160} aria-label="Survey title" placeholder="Untitled survey" onChange={(e) => onChange({ ...draft, title: e.target.value })} />
        <textarea className={b.formDesc} rows={2} maxLength={1200} value={draft.message} aria-label="Survey description" placeholder="Description, shown on the form and in the email" onChange={(e) => onChange({ ...draft, message: e.target.value })} />
        <div className={b.headerRow}>
          <div className={b.field}>Cover photo
            <ImagePicker value={draft.cover} onChange={(cover) => onChange({ ...draft, cover })} label="Choose a cover photo" cover />
          </div>
          <div className={b.field}>
            <span id="identity-label">Responses</span>
            <div className={b.segmented} role="radiogroup" aria-labelledby="identity-label">
              <button type="button" role="radio" aria-checked={!draft.anonymous} disabled={locked} onClick={() => onChange({ ...draft, anonymous: false })}>
                <strong>Record names</strong><small>HR sees who gave each answer</small>
              </button>
              <button type="button" role="radio" aria-checked={draft.anonymous} disabled={locked} onClick={() => onChange({ ...draft, anonymous: true })}>
                <strong>Anonymous</strong><small>No name, email or department is kept</small>
              </button>
            </div>
            {locked && <span className={b.small}>Fixed now the survey is open, so people know how their answers are kept.</span>}
          </div>
        </div>
      </div>

      {locked && <p className={b.lockNote}>The survey is open, so its questions are fixed. You can still change the title, description, cover photo and settings.</p>}

      <ol className={b.questions}>
        {qs.map((q, i) => {
          const isSection = q.type === 'section';
          if (!isSection) n++;
          const open = !locked && active === q.id;
          const later = qs.slice(i + 1).filter((x) => x.type === 'section').map((x) => ({ id: x.id, title: x.title }));
          return (
            <li key={q.id} className={`${b.card} ${open ? b.open : ''} ${isSection ? b.sectionCard : ''}`}>
              {open ? (
                <>
                  <div className={b.cardTop}>
                    <span className={b.typeTag}><TypeIcon type={q.type} />{typeLabel(q.type)}</span>
                    <span className={b.num}>{isSection ? 'Section' : `Question ${n}`}</span>
                  </div>
                  <Editor q={q} index={n} later={later} set={(patch) => update(q.id, patch)} />
                  <div className={b.cardFoot}>
                    {!isSection && <Toggle label="Required" on={q.required} onChange={(required) => update(q.id, { required })} />}
                    <div className={b.actions}>
                      <button type="button" className={b.iconBtn} onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg></button>
                      <button type="button" className={b.iconBtn} onClick={() => move(i, 1)} disabled={i === qs.length - 1} aria-label="Move down"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg></button>
                      <button type="button" className={b.iconBtn} onClick={() => copy(i)} disabled={qs.length >= MAX_QUESTIONS} aria-label="Copy question"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2.5" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></svg></button>
                      <button type="button" className={b.iconBtn} onClick={() => { setQs(qs.filter((x) => x.id !== q.id)); setActive(null); }} aria-label="Delete question"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13" /></svg></button>
                    </div>
                  </div>
                </>
              ) : (
                <button type="button" className={b.summary} onClick={() => !locked && setActive(q.id)} disabled={locked}>
                  <span className={b.typeIconWrap}><TypeIcon type={q.type} /></span>
                  <span className={b.sumText}>
                    <strong>{isSection ? '' : `${n}. `}{q.title || <em>Untitled</em>}{q.required && <span className={b.req}> *</span>}</strong>
                    <small>{q.pictures ? 'Picture choice' : typeLabel(q.type)}{q.type === 'choice' && ` · ${q.options.length} options${q.multiple ? ', multiple answers' : ''}`}{q.type === 'rating' && ` · ${q.levels} ${SYMBOLS.find((x) => x.value === q.symbol)?.label.toLowerCase()}`}{q.image && ' · photo'}{Object.keys(q.branch).length > 0 && ' · branching'}</small>
                  </span>
                </button>
              )}
            </li>
          );
        })}
      </ol>

      {!locked && (
        <div className={b.addBar}>
          {adding || qs.length === 0 ? (
            <div className={b.typeGrid} role="group" aria-label="Choose a question type">
              {QUESTION_TYPES.map((t) => (
                <button key={t.value} type="button" className={b.typeBtn} onClick={() => add(t.value)} disabled={qs.length >= MAX_QUESTIONS}>
                  <TypeIcon type={t.value} /><span>{t.label}</span><small>{t.hint}</small>
                </button>
              ))}
              <button type="button" className={b.typeBtn} disabled={qs.length >= MAX_QUESTIONS}
                onClick={() => add('choice', { pictures: true, title: 'Which was your favourite moment?', options: ['The awards', 'The dance floor'], optionImages: { 'The awards': ART_LIBRARY[0].ref, 'The dance floor': ART_LIBRARY[1].ref } })}>
                <PictureIcon /><span>Picture choice</span><small>Guests pick from photos</small>
              </button>
            </div>
          ) : (
            <button type="button" className="btn btn-ghost" onClick={() => setAdding(true)}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
              Add new
            </button>
          )}
        </div>
      )}

      <details className={b.settings}>
        <summary>Settings</summary>
        <div className={b.settingsBody}>
          <label className={b.field}>Thank-you message
            <textarea rows={2} maxLength={600} value={draft.thankYou} placeholder="Shown after a guest submits" onChange={(e) => onChange({ ...draft, thankYou: e.target.value })} />
          </label>
          <div className={b.toggles}>
            <Toggle label="Accept responses" on={draft.accepting} onChange={(accepting) => onChange({ ...draft, accepting })} />
            <Toggle label="Show progress bar" on={draft.showProgress} onChange={(showProgress) => onChange({ ...draft, showProgress })} />
            <Toggle label="Shuffle questions" on={draft.shuffleQuestions} onChange={(shuffleQuestions) => onChange({ ...draft, shuffleQuestions })} disabled={locked} />
          </div>
          <label className={b.field}>Stop accepting responses on (optional, Sri Lanka time)
            <input type="datetime-local" value={toLocalInput(draft.closesAt)} onChange={(e) => onChange({ ...draft, closesAt: fromLocalInput(e.target.value) })} />
          </label>
          <p className={b.small}>{draft.anonymous
            ? 'Anonymous: anyone with the share link can answer, and answering again from the same browser replaces their earlier answers. Guests who use their email link can answer once.'
            : 'Each guest answers once, by their email link or by giving their work email on the share link; answering again replaces their earlier answers.'} Shuffled questions stay within their section.</p>
        </div>
      </details>
    </div>
  );
}
