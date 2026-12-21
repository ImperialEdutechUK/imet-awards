'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/clientApi';
import { downloadCsv } from '@/lib/guestFile';
import { formatShort, formatWhen } from '@/lib/staffTime';
import {
  OTHER, formatAnswer, summarise,
  type Answer, type ChoiceAnswer, type FileRef, type Question, type Result, type SurveyOverview, type SurveyResponses,
} from '@/lib/survey';
import { TypeIcon } from './SurveyBuilder';
import staff from './staff.module.css';
import r from './surveyResults.module.css';

const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);

function Bars({ rows }: { rows: { label: string; n: number }[] }) {
  const total = rows.reduce((a, x) => a + x.n, 0);
  const most = Math.max(1, ...rows.map((x) => x.n));
  return (
    <div className={r.bars}>
      {rows.map((x) => (
        <div key={x.label} className={r.bar}>
          <span className={r.barLabel}>{x.label}</span>
          <i><b style={{ width: `${(x.n / most) * 100}%` }} /></i>
          <span className={r.barN}>{x.n}<small> {pct(x.n, total)}%</small></span>
        </div>
      ))}
    </div>
  );
}

function Summary({ res }: { res: Result }) {
  const answers = `${res.count} ${res.count === 1 ? 'response' : 'responses'}`;
  return (
    <li className={r.item}>
      <div className={r.itemHead}>
        <span className={r.icon}><TypeIcon type={res.type} /></span>
        <h4>{res.title}</h4>
        <span className={r.count}>{answers}</span>
      </div>
      {res.type === 'choice' && <Bars rows={res.counts.map((c) => ({ label: c.option, n: c.n }))} />}
      {res.type === 'choice' && res.others.length > 0 && <ul className={r.quotes}>{res.others.map((o, i) => <li key={i}>Other: {o}</li>)}</ul>}
      {res.type === 'rating' && (
        <>
          <p className={r.figure}>{res.average ?? '–'}<small> average out of {res.levels}</small></p>
          <Bars rows={res.spread.map((n, i) => ({ label: String(i + 1), n })).reverse()} />
        </>
      )}
      {res.type === 'nps' && (
        <>
          <p className={r.figure}>{res.score ?? '–'}<small> Net Promoter Score</small></p>
          <div className={r.nps}>
            <span style={{ flex: res.promoters || 0.001 }} className={r.promoters}>Promoters {res.promoters}</span>
            <span style={{ flex: res.passives || 0.001 }} className={r.passives}>Passives {res.passives}</span>
            <span style={{ flex: res.detractors || 0.001 }} className={r.detractors}>Detractors {res.detractors}</span>
          </div>
          <p className={r.muted}>Promoters scored 9 or 10, passives 7 or 8, detractors 0 to 6. The score is the share of promoters minus the share of detractors.</p>
        </>
      )}
      {res.type === 'likert' && (
        <div className={r.likert}>
          <div className={r.likertKey}>{res.columns.map((c, i) => <span key={c}><i className={r[`l${i % 6}`]} />{c}</span>)}</div>
          {res.rows.map((row) => {
            const total = row.counts.reduce((a, b) => a + b, 0);
            return (
              <div key={row.statement} className={r.likertRow}>
                <span>{row.statement}</span>
                <div className={r.stack}>{row.counts.map((n, i) => n > 0 && <b key={i} className={r[`l${i % 6}`]} style={{ flex: n }} title={`${res.columns[i]}: ${n}`}>{pct(n, total)}%</b>)}</div>
              </div>
            );
          })}
        </div>
      )}
      {res.type === 'ranking' && (
        <ol className={r.ranking}>{res.order.map((o) => <li key={o.option}><span>{o.option}</span><small>average place {o.average || '–'}</small></li>)}</ol>
      )}
      {res.type === 'text' && (
        <>
          {res.average != null && <p className={r.figure}>{res.average}<small> average</small></p>}
          {res.samples.length ? <ul className={r.quotes}>{res.samples.map((t, i) => <li key={i}>{t}</li>)}</ul> : <p className={r.muted}>No answers yet.</p>}
        </>
      )}
      {res.type === 'date' && (res.samples.length ? <ul className={r.dates}>{res.samples.map((d, i) => <li key={i}>{d}</li>)}</ul> : <p className={r.muted}>No answers yet.</p>)}
      {res.type === 'file' && <p className={r.figure}>{res.files}<small> {res.files === 1 ? 'file' : 'files'} attached. Download them from each person&apos;s answers below.</small></p>}
    </li>
  );
}

type Row = SurveyResponses['responses'][number];
type SortKey = 'submitted' | 'name' | 'department' | 'via' | `q:${string}`;

/** Values a response can be filtered by, for the questions where that makes sense. */
function filterValues(q: Question): { value: string; label: string }[] {
  if (q.type === 'choice') return [...q.options.map((o) => ({ value: o, label: o })), ...(q.other ? [{ value: OTHER, label: 'Other' }] : [])];
  if (q.type === 'rating') return Array.from({ length: q.levels }, (_, i) => ({ value: String(i + 1), label: `${i + 1} of ${q.levels}` }));
  if (q.type === 'nps') return [{ value: 'promoter', label: 'Promoters (9 to 10)' }, { value: 'passive', label: 'Passives (7 to 8)' }, { value: 'detractor', label: 'Detractors (0 to 6)' }];
  return [];
}
function matches(q: Question, a: Answer | undefined, value: string) {
  if (a === undefined) return false;
  if (q.type === 'choice') return (a as ChoiceAnswer).selected?.includes(value);
  if (q.type === 'rating') return Number(a) === Number(value);
  if (q.type === 'nps') { const n = Number(a); return value === 'promoter' ? n >= 9 : value === 'passive' ? n === 7 || n === 8 : n <= 6; }
  return false;
}
/** Sort value for one cell: numbers sort as numbers, everything else as text. */
function sortValue(q: Question, a: Answer | undefined): string | number {
  if (a === undefined) return '';
  if (q.type === 'rating' || q.type === 'nps') return Number(a);
  if (q.type === 'text' && q.restriction !== 'none') { const n = Number(String(a).replace(/,/g, '')); return Number.isFinite(n) ? n : String(a); }
  return formatAnswer(q, a).toLowerCase();
}

/** The responses tab: a summary per question, then everyone's answers, with search, filters, sorting and CSV download. */
export function SurveyResults({ overview, onRefresh }: { overview: SurveyOverview; onRefresh: () => void }) {
  const [answers, setAnswers] = useState<SurveyResponses | null>(null);
  const [note, setNote] = useState('');
  const [search, setSearch] = useState('');
  const [dept, setDept] = useState('');
  const [via, setVia] = useState('');
  const [byQ, setByQ] = useState('');
  const [byValue, setByValue] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'submitted', dir: -1 });
  const load = useCallback(async () => {
    try { setAnswers(await api<SurveyResponses>('survey/manage?view=responses')); setNote(''); }
    catch (e) { setNote((e as Error).message); }
  }, []);
  useEffect(() => { if (overview.stats.responses > 0) load(); }, [overview.stats.responses, load]);

  const anonymous = Boolean(answers?.anonymous ?? overview.survey?.anonymous);
  const questions = useMemo(() => (answers?.questions ?? []).filter((q) => q.type !== 'section'), [answers]);
  const filterable = questions.filter((q) => filterValues(q).length > 0);
  const filterQ = questions.find((q) => q.id === byQ);
  const departments = useMemo(() => [...new Set((answers?.responses ?? []).map((r) => r.department).filter(Boolean))].sort(), [answers]);

  const rows = useMemo(() => {
    const all = answers?.responses ?? [];
    const needle = search.trim().toLowerCase();
    const out = all.filter((r) => {
      if (dept && r.department !== dept) return false;
      if (via && r.via !== via) return false;
      if (filterQ && byValue && !matches(filterQ, r.answers[filterQ.id], byValue)) return false;
      if (needle) {
        const text = [r.name, r.email, r.department, ...questions.map((q) => formatAnswer(q, r.answers[q.id]))].join(' ').toLowerCase();
        if (!text.includes(needle)) return false;
      }
      return true;
    });
    const key = (r: Row): string | number => {
      if (sort.key === 'submitted') return r.submittedAt;
      if (sort.key === 'name') return r.name.toLowerCase();
      if (sort.key === 'department') return r.department.toLowerCase();
      if (sort.key === 'via') return r.via;
      const q = questions.find((x) => `q:${x.id}` === sort.key);
      return q ? sortValue(q, r.answers[q.id]) : '';
    };
    return [...out].sort((a, b) => {
      const x = key(a), y = key(b);
      if (x === '' && y !== '') return 1; // unanswered always last
      if (y === '' && x !== '') return -1;
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
    });
  }, [answers, search, dept, via, filterQ, byValue, sort, questions]);

  const total = answers?.responses.length ?? overview.stats.responses;
  const filtered = Boolean(search.trim() || dept || via || (filterQ && byValue));
  const results: Result[] = useMemo(
    () => (filtered && overview.survey ? summarise(overview.survey, rows.map((r) => r.answers)) : overview.results),
    [filtered, overview.survey, overview.results, rows],
  );
  const clear = () => { setSearch(''); setDept(''); setVia(''); setByQ(''); setByValue(''); };
  const sortBy = (key: SortKey) => setSort((cur) => (cur.key === key ? { key, dir: cur.dir === 1 ? -1 : 1 } : { key, dir: key === 'submitted' ? -1 : 1 }));
  const ariaSort = (key: SortKey) => (sort.key === key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none');
  const Th = ({ k, children, title }: { k: SortKey; children: React.ReactNode; title?: string }) => (
    <th aria-sort={ariaSort(k)} title={title}>
      <button type="button" className={r.sortBtn} onClick={() => sortBy(k)}>
        {children}
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={sort.key === k ? r.sortOn : r.sortIdle}>
          <path d={sort.key === k && sort.dir === 1 ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} />
        </svg>
      </button>
    </th>
  );

  const exportCsv = () => {
    if (!answers) return;
    const who = anonymous ? [] : ['Name', 'Email', 'Department'];
    downloadCsv(filtered ? 'survey-responses-filtered.csv' : 'survey-responses.csv', [
      ['Submitted', ...who, 'Answered by', ...questions.map((q) => q.title)],
      ...rows.map((row) => [formatWhen(row.submittedAt), ...(anonymous ? [] : [row.name, row.email, row.department]),
        row.via === 'link' ? 'Teams link' : 'Email link', ...questions.map((q) => formatAnswer(q, row.answers[q.id]))]),
    ]);
  };

  if (overview.stats.responses < 1) {
    return <p className={r.muted}>No responses yet. {overview.locked ? 'Answers appear here as people submit them.' : 'Send the survey or open the share link to start collecting answers.'}</p>;
  }
  return (
    <div className={r.results}>
      <div className={r.head}>
        <p>
          <strong>{overview.stats.responses}</strong> {overview.stats.responses === 1 ? 'response' : 'responses'}
          {overview.stats.viaLink > 0 && <>, {overview.stats.viaLink} through the Teams link</>}
          {anonymous && <span className={r.anon}>Anonymous</span>}
        </p>
        <button type="button" className="link-quiet" onClick={() => { onRefresh(); load(); }}>Refresh</button>
      </div>

      {answers && (
        <div className={r.filters} role="search" aria-label="Filter responses">
          <label className={r.searchBox}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4 4" /></svg>
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={anonymous ? 'Search the answers' : 'Search names, departments or answers'} aria-label="Search responses" />
          </label>
          {filterable.length > 0 && (
            <>
              <select className={r.select} value={byQ} onChange={(e) => { setByQ(e.target.value); setByValue(''); }} aria-label="Filter by a question">
                <option value="">Any answer</option>
                {filterable.map((q) => <option key={q.id} value={q.id}>{q.title}</option>)}
              </select>
              {filterQ && (
                <select className={r.select} value={byValue} onChange={(e) => setByValue(e.target.value)} aria-label={`Answer to ${filterQ.title}`}>
                  <option value="">Choose an answer</option>
                  {filterValues(filterQ).map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
                </select>
              )}
            </>
          )}
          {!anonymous && departments.length > 1 && (
            <select className={r.select} value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Filter by department">
              <option value="">All departments</option>
              {departments.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          )}
          <select className={r.select} value={via} onChange={(e) => setVia(e.target.value)} aria-label="Filter by how they answered">
            <option value="">Email and Teams link</option>
            <option value="email">Email link only</option>
            <option value="link">Teams link only</option>
          </select>
          {filtered && <button type="button" className="link-quiet" onClick={clear}>Clear filters</button>}
        </div>
      )}
      {filtered && <p className={r.showing} role="status">Showing {rows.length} of {total} responses. The summary below covers these {rows.length}.</p>}

      <ol className={r.list}>{results.map((res) => <Summary key={res.id} res={res} />)}</ol>

      <div className={r.people}>
        <div className={r.head}>
          <h3>{anonymous ? 'Each response' : 'Each person’s answers'}</h3>
          {answers && <button type="button" className="btn btn-ghost" onClick={exportCsv}>{filtered ? `Download these ${rows.length} as CSV` : 'Download as CSV'}</button>}
        </div>
        {note && <p className={r.muted}>{note}</p>}
        {answers && (rows.length === 0 ? <p className={r.muted}>No responses match these filters.</p> : (
          <div className={staff.tableWrap}>
            <table className={staff.table}>
              <thead><tr>
                {anonymous ? <th>Response</th> : <Th k="name">Guest</Th>}
                <Th k="submitted">Submitted</Th>
                <Th k="via">By</Th>
                {questions.map((q) => <Th key={q.id} k={`q:${q.id}`} title={q.title}>{q.title}</Th>)}
              </tr></thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={row.id}>
                    <td>{anonymous ? <strong>#{rows.length - i}</strong> : <><strong>{row.name}</strong><small>{row.department || row.email}</small></>}</td>
                    <td>{formatShort(row.submittedAt)}</td>
                    <td><span className={row.via === 'link' ? r.viaLink : r.viaEmail}>{row.via === 'link' ? 'Teams link' : 'Email'}</span></td>
                    {questions.map((q) => (
                      <td key={q.id} className={q.type === 'text' || q.type === 'likert' ? staff.wide : ''}>
                        {q.type === 'file' && Array.isArray(row.answers[q.id])
                          ? (row.answers[q.id] as FileRef[]).map((f) => <a key={f.key} className={r.file} href={`/api/survey/file?key=${encodeURIComponent(f.key)}`}>{f.name}</a>)
                          : formatAnswer(q, row.answers[q.id]) || '–'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </div>
  );
}
