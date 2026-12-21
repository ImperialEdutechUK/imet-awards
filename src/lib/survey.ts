/**
 * The survey model, shared by the staff builder, the guest form and the server, so the rules
 * (question types, branching, validation and result summaries) are written once.
 * Modelled on Microsoft Forms: choice, text, rating, date, ranking, Likert, Net Promoter Score,
 * file upload and sections, with required questions, subtitles and branching.
 */

export type QType = 'choice' | 'text' | 'rating' | 'date' | 'ranking' | 'likert' | 'nps' | 'file' | 'section';
export type Restriction = 'none' | 'number' | 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq' | 'between' | 'notBetween';
export type FileKind = 'any' | 'image' | 'document' | 'pdf';

export type Question = {
  id: string;
  type: QType;
  title: string;
  subtitle: string;
  required: boolean;
  // choice, ranking, likert (the Likert columns)
  options: string[];
  // choice
  multiple: boolean; other: boolean; shuffle: boolean; dropdown: boolean;
  /** Branching. Choice (single answer): option text, or '__other', to a section id or 'end'. Section: '__next' to a section id or 'end'. */
  branch: Record<string, string>;
  // text
  long: boolean; restriction: Restriction; min: number | null; max: number | null;
  // rating and NPS
  levels: number; symbol: Symbol; lowLabel: string; highLabel: string;
  // likert rows
  statements: string[];
  // file upload
  maxFiles: number; maxSizeMb: number; fileKind: FileKind;
  /** An optional photo shown with the question (an image reference, see isImageRef). */
  image: string;
  /** Choice only: show the options as picture cards, with one photo per option. */
  pictures: boolean; optionImages: Record<string, string>;
};
export type Symbol = 'star' | 'number' | 'heart' | 'face';

export type Survey = {
  title: string;
  message: string;      // the description, shown on the form and in the email
  thankYou: string;     // shown after submitting
  questions: Question[];
  shuffleQuestions: boolean;
  showProgress: boolean;
  accepting: boolean;   // HR can stop accepting responses at any time
  closesAt: string;     // optional ISO date and time after which responses stop
  /** True: answers are kept without the person's name, email or department. Fixed once the survey opens. */
  anonymous: boolean;
  /** Optional cover photo across the top of the form (an image reference). */
  cover: string;
};

export type FileRef = { key: string; name: string; size: number };
export type ChoiceAnswer = { selected: string[]; other?: string };
export type Answer = string | number | string[] | ChoiceAnswer | FileRef[];
export type Answers = Record<string, Answer>;

export const OTHER = '__other';
export const END = 'end';
export const MAX_QUESTIONS = 100;
export const MAX_OPTIONS = 30;

export const QUESTION_TYPES: { value: QType; label: string; hint: string }[] = [
  { value: 'choice', label: 'Choice', hint: 'Pick one or several options' },
  { value: 'text', label: 'Text', hint: 'Short or long written answer, or a number' },
  { value: 'rating', label: 'Rating', hint: 'Stars or numbers, 2 to 10 levels' },
  { value: 'date', label: 'Date', hint: 'A calendar date' },
  { value: 'ranking', label: 'Ranking', hint: 'Put options in order' },
  { value: 'likert', label: 'Likert', hint: 'Rate several statements on one scale' },
  { value: 'nps', label: 'Net Promoter Score®', hint: 'How likely to recommend, 0 to 10' },
  { value: 'file', label: 'File upload', hint: 'Guests attach photos or documents' },
  { value: 'section', label: 'Section', hint: 'Start a new page, with branching' },
];
export const typeLabel = (t: QType) => QUESTION_TYPES.find((x) => x.value === t)?.label ?? t;

export const RESTRICTIONS: { value: Restriction; label: string; needs: 0 | 1 | 2 }[] = [
  { value: 'none', label: 'No restriction', needs: 0 },
  { value: 'number', label: 'Number', needs: 0 },
  { value: 'gt', label: 'Greater than', needs: 1 },
  { value: 'gte', label: 'Greater than or equal to', needs: 1 },
  { value: 'lt', label: 'Less than', needs: 1 },
  { value: 'lte', label: 'Less than or equal to', needs: 1 },
  { value: 'eq', label: 'Equal to', needs: 1 },
  { value: 'neq', label: 'Not equal to', needs: 1 },
  { value: 'between', label: 'Between', needs: 2 },
  { value: 'notBetween', label: 'Not between', needs: 2 },
];
export const FILE_KINDS: { value: FileKind; label: string; accept: string; exts: string[] }[] = [
  { value: 'any', label: 'Any file', accept: '', exts: [] },
  { value: 'image', label: 'Images', accept: 'image/*', exts: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'heif'] },
  { value: 'document', label: 'Documents', accept: '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt', exts: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt'] },
  { value: 'pdf', label: 'PDF only', accept: '.pdf', exts: ['pdf'] },
];
export const FILE_SIZES = [1, 10, 100]; // MB, as in Microsoft Forms
export const LIKERT_DEFAULT = ['Strongly disagree', 'Disagree', 'Neutral', 'Agree', 'Strongly agree'];

/* ------------------------------------------------------------------ images */
/**
 * An image reference is one of the site's illustrations (`/survey-art/awards.svg`), a picture HR
 * uploaded (`media/<16 hex>.jpg`, loaded through /api/survey/media), or, for the cover only, the
 * large team photo from the 2025 gala. Questions never show real people: illustrations draw
 * people only as anonymous silhouettes.
 */
export const SURVEY_ART: { name: string; alt: string }[] = [
  { name: 'awards', alt: 'An illustrated trophy on a stage under two spotlights' },
  { name: 'dance', alt: 'Illustrated figures dancing under stage lights' },
  { name: 'dinner', alt: 'An illustrated dinner table with candles, glasses and guests' },
  { name: 'photowall', alt: 'Illustrated guests posing at a photo wall as a camera flashes' },
  { name: 'speech', alt: 'An illustrated speaker at a podium in a spotlight' },
  { name: 'cheers', alt: 'Two illustrated champagne glasses raised in a toast' },
  { name: 'dresscode', alt: 'An illustrated gown and suit in black, burgundy and gold' },
  { name: 'team', alt: 'An illustrated group of colleagues standing together' },
  { name: 'calendar', alt: 'An illustrated calendar card for Saturday 9 January' },
];
export const GROUP_PHOTO = '/gallery/2025/001-l.webp';
const GROUP_ALT = 'The iMET team together at the 2025 gala';
const artRef = (name: string) => `/survey-art/${name}.svg`;
const ART_REF = new RegExp(`^/survey-art/(${SURVEY_ART.map((a) => a.name).join('|')})\\.svg$`);
const MEDIA_REF = /^media\/[a-f0-9]{16}\.(jpg|jpeg|png|webp|gif)$/;
/** Valid for a question or option; with `cover`, the team photo is allowed too. */
export const isImageRef = (v: unknown, cover = false): v is string =>
  typeof v === 'string' && (ART_REF.test(v) || MEDIA_REF.test(v) || (cover && v === GROUP_PHOTO));
export const isMediaRef = (v: unknown): v is string => typeof v === 'string' && MEDIA_REF.test(v);
/** The address to show an image at; the team photo also comes in a 720 px size for thumbnails. */
export const imageSrc = (ref: string, size: 'l' | 's' = 'l') =>
  ref.startsWith('media/') ? `/api/survey/media?key=${encodeURIComponent(ref)}` : size === 's' ? ref.replace(/-l\.webp$/, '-s.webp') : ref;
/** Pictures HR can pick without uploading anything: the illustrations (and, for the cover, the team photo). */
export const ART_LIBRARY: { ref: string; alt: string }[] = SURVEY_ART.map((a) => ({ ref: artRef(a.name), alt: a.alt }));
export const COVER_LIBRARY: { ref: string; alt: string }[] = [{ ref: GROUP_PHOTO, alt: GROUP_ALT }, ...ART_LIBRARY];
/** Alt text for an image reference, or empty for an uploaded photo (decorative unless captioned). */
export const imageAlt = (ref: string) => COVER_LIBRARY.find((x) => x.ref === ref)?.alt ?? '';
export const MEDIA_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
export const MEDIA_MAX_MB = 8;
const cleanImage = (v: unknown, cover = false) => (isImageRef(v, cover) ? v : '');

export const SYMBOLS: { value: Symbol; label: string }[] = [
  { value: 'star', label: 'Stars' }, { value: 'heart', label: 'Hearts' }, { value: 'face', label: 'Faces' }, { value: 'number', label: 'Numbers' },
];

export const newId = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0');

export function blankQuestion(type: QType): Question {
  const q: Question = {
    id: newId(), type, title: '', subtitle: '', required: false,
    options: [], multiple: false, other: false, shuffle: false, dropdown: false, branch: {},
    long: false, restriction: 'none', min: null, max: null,
    levels: 5, symbol: 'star', lowLabel: '', highLabel: '',
    statements: [], maxFiles: 1, maxSizeMb: 10, fileKind: 'any',
    image: '', pictures: false, optionImages: {},
  };
  if (type === 'choice') q.options = ['Option 1', 'Option 2'];
  if (type === 'ranking') q.options = ['Option 1', 'Option 2', 'Option 3'];
  if (type === 'likert') { q.options = [...LIKERT_DEFAULT]; q.statements = ['Statement 1', 'Statement 2']; }
  if (type === 'nps') { q.lowLabel = 'Not at all likely'; q.highLabel = 'Extremely likely'; q.title = 'How likely are you to recommend this event to a colleague?'; }
  if (type === 'section') q.title = 'New section';
  return q;
}

/** A starting point HR can edit. */
export function starterSurvey(eventName: string): Survey {
  const q = (type: QType, patch: Partial<Question>): Question => ({ ...blankQuestion(type), ...patch });
  return {
    title: `${eventName}: your feedback`,
    message: 'Thank you for joining us. We would be grateful for a few minutes of your time to tell us how the evening went.',
    thankYou: 'Thank you. Your answers have been recorded, and they will help us make next year even better.',
    shuffleQuestions: false, showProgress: true, accepting: true, closesAt: '', anonymous: false, cover: GROUP_PHOTO,
    questions: [
      q('rating', { title: 'How would you rate the evening overall?', required: true, symbol: 'face' }),
      q('likert', { title: 'How much do you agree with these statements?', statements: ['The venue and dinner were excellent', 'The awards were well organised', 'The evening ran to time'] }),
      q('choice', { title: 'What did you enjoy most?', multiple: true, options: ['The awards ceremony', 'Dinner', 'The performances', 'Dancing', 'Time with colleagues'], other: true }),
      q('nps', { required: true }),
      q('text', { title: 'What could we improve next time?', long: true }),
    ],
  };
}

/* ------------------------------------------------------------------ cleaning (untrusted input) */
const str = (v: unknown, n: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const longStr = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n);
const num = (v: unknown) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n)));
const uniqueList = (v: unknown, n: number, len: number) => {
  const seen = new Set<string>();
  return (Array.isArray(v) ? v : []).map((x) => str(x, len)).filter((x) => x && !seen.has(x) && seen.add(x)).slice(0, n);
};

export class SurveyError extends Error {}

/** Turns whatever the browser sent into a valid survey, or throws a SurveyError with a message for HR. */
export function cleanSurvey(input: unknown): Survey {
  const s = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const title = str(s.title, 160);
  if (!title) throw new SurveyError('Give the survey a title.');
  const ids = new Set<string>();
  const questions: Question[] = (Array.isArray(s.questions) ? s.questions : []).slice(0, MAX_QUESTIONS).map((raw) => {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const type = pick(r.type, QUESTION_TYPES.map((t) => t.value), 'text');
    const base = blankQuestion(type);
    let id = /^[a-z0-9]{4,16}$/.test(String(r.id)) ? String(r.id) : newId();
    while (ids.has(id)) id = newId();
    ids.add(id);
    const q: Question = {
      ...base, id, type,
      title: str(r.title, 300), subtitle: longStr(r.subtitle, 600), required: type !== 'section' && Boolean(r.required),
      options: uniqueList(r.options, MAX_OPTIONS, 200),
      multiple: Boolean(r.multiple), other: Boolean(r.other), shuffle: Boolean(r.shuffle), dropdown: Boolean(r.dropdown),
      branch: {},
      long: Boolean(r.long), restriction: pick(r.restriction, RESTRICTIONS.map((x) => x.value), 'none'), min: num(r.min), max: num(r.max),
      levels: clamp(num(r.levels) ?? 5, 2, 10), symbol: pick(r.symbol, SYMBOLS.map((x) => x.value), 'star'),
      lowLabel: str(r.lowLabel, 60), highLabel: str(r.highLabel, 60),
      statements: uniqueList(r.statements, MAX_OPTIONS, 200),
      maxFiles: clamp(num(r.maxFiles) ?? 1, 1, 10), maxSizeMb: FILE_SIZES.includes(Number(r.maxSizeMb)) ? Number(r.maxSizeMb) : 10,
      fileKind: pick(r.fileKind, FILE_KINDS.map((k) => k.value), 'any'),
      image: cleanImage(r.image), pictures: type === 'choice' && Boolean(r.pictures), optionImages: {},
    };
    if (q.pictures) {
      const given = (r.optionImages && typeof r.optionImages === 'object' ? r.optionImages : {}) as Record<string, unknown>;
      q.optionImages = Object.fromEntries(q.options.filter((o) => isImageRef(given[o])).map((o) => [o, given[o] as string]));
      q.dropdown = false; // pictures are cards, never a drop-down
    }
    q.branch = r.branch && typeof r.branch === 'object' ? Object.fromEntries(Object.entries(r.branch as Record<string, unknown>).map(([k, v]) => [str(k, 200), String(v ?? '')])) : {};
    return q;
  });
  if (!questions.some((q) => q.type !== 'section')) throw new SurveyError('Add at least one question.');
  questions.forEach((q, i) => {
    const n = i + 1;
    if (!q.title) throw new SurveyError(`Question ${n} needs a title.`);
    if ((q.type === 'choice' || q.type === 'ranking') && q.options.length < 2) throw new SurveyError(`"${q.title}" needs at least two options.`);
    if (q.pictures && q.options.some((o) => !q.optionImages[o])) throw new SurveyError(`"${q.title}" shows pictures, so every option needs a photo.`);
    if (q.type === 'likert' && (q.options.length < 2 || q.statements.length < 1)) throw new SurveyError(`"${q.title}" needs at least two scale options and one statement.`);
    const need = RESTRICTIONS.find((x) => x.value === q.restriction)?.needs ?? 0;
    if (q.type === 'text' && need >= 1 && q.min == null) throw new SurveyError(`"${q.title}" needs a number for its restriction.`);
    if (q.type === 'text' && need === 2 && (q.max == null || (q.min ?? 0) > q.max)) throw new SurveyError(`"${q.title}" needs a valid range for its restriction.`);
  });
  // Branches may only point forward, to a section later in the form, or to the end.
  const sectionAt = new Map(questions.map((q, i) => [q.id, q.type === 'section' ? i : -1]));
  questions.forEach((q, i) => {
    const allowedKeys = q.type === 'section' ? ['__next'] : q.type === 'choice' && !q.multiple ? [...q.options, OTHER] : [];
    q.branch = Object.fromEntries(Object.entries(q.branch).filter(([k, v]) =>
      allowedKeys.includes(k) && (v === END || ((sectionAt.get(v) ?? -1) > i))));
  });
  return {
    title, message: longStr(s.message, 1200), thankYou: longStr(s.thankYou, 600),
    questions, shuffleQuestions: Boolean(s.shuffleQuestions), showProgress: s.showProgress !== false,
    accepting: s.accepting !== false, closesAt: typeof s.closesAt === 'string' && !Number.isNaN(Date.parse(s.closesAt)) ? new Date(s.closesAt).toISOString() : '',
    anonymous: Boolean(s.anonymous), cover: cleanImage(s.cover, true),
  };
}

/* ------------------------------------------------------------------ pages and branching */
/** Splits the form into pages: questions before the first section, then one page per section. */
export function pages(survey: Survey): { section: Question | null; questions: Question[] }[] {
  const out: { section: Question | null; questions: Question[] }[] = [];
  let current: { section: Question | null; questions: Question[] } = { section: null, questions: [] };
  survey.questions.forEach((q) => {
    if (q.type === 'section') {
      if (current.section || current.questions.length) out.push(current);
      current = { section: q, questions: [] };
    } else current.questions.push(q);
  });
  if (current.section || current.questions.length) out.push(current);
  return out;
}

/** Where a guest goes after a page: a branch from an answer wins, then the section's own rule, then the next page. */
export function nextPage(survey: Survey, list: ReturnType<typeof pages>, at: number, answers: Answers): number | null {
  const page = list[at];
  let target: string | undefined;
  for (const q of page.questions) {
    if (q.type !== 'choice' || q.multiple) continue;
    const a = answers[q.id] as ChoiceAnswer | undefined;
    const chosen = a?.selected?.[0];
    if (!chosen) continue;
    const rule = q.branch[chosen === OTHER ? OTHER : chosen];
    if (rule) target = rule;
  }
  target ??= page.section?.branch.__next;
  if (target === END) return null;
  if (target) {
    const idx = list.findIndex((p) => p.section?.id === target);
    if (idx > at) return idx;
  }
  return at + 1 < list.length ? at + 1 : null;
}

/** The pages a guest actually sees, given their answers. */
export function visitedPages(survey: Survey, answers: Answers): number[] {
  const list = pages(survey);
  const out: number[] = [];
  for (let at: number | null = 0; at != null && out.length <= list.length; at = nextPage(survey, list, at, answers)) out.push(at);
  return out;
}

/* ------------------------------------------------------------------ validating one answer */
const isEmpty = (q: Question, a: Answer | undefined) => {
  if (a == null || a === '') return true;
  if (q.type === 'choice') { const c = a as ChoiceAnswer; return !c.selected?.length; }
  if (q.type === 'likert') return !(a as string[]).some(Boolean);
  if (Array.isArray(a)) return a.length === 0;
  return false;
};

function checkNumber(q: Question, raw: string): string | null {
  if (q.restriction === 'none') return null;
  const n = Number(raw.replace(/,/g, ''));
  if (raw.trim() === '' || !Number.isFinite(n)) return 'Enter a number.';
  const { min, max } = q;
  const fail: Record<Restriction, boolean> = {
    none: false, number: false,
    gt: !(n > (min ?? 0)), gte: !(n >= (min ?? 0)), lt: !(n < (min ?? 0)), lte: !(n <= (min ?? 0)),
    eq: n !== min, neq: n === min,
    between: !(n >= (min ?? 0) && n <= (max ?? 0)), notBetween: n >= (min ?? 0) && n <= (max ?? 0),
  };
  if (!fail[q.restriction]) return null;
  const label = RESTRICTIONS.find((r) => r.value === q.restriction)!.label.toLowerCase();
  return q.restriction === 'between' || q.restriction === 'notBetween' ? `Enter a number ${label} ${min} and ${max}.` : `Enter a number ${label} ${min}.`;
}

/** Returns an error message for HR's rules, or null. `a` is already the cleaned value. */
export function answerError(q: Question, a: Answer | undefined): string | null {
  if (isEmpty(q, a)) return q.required ? 'This question is required.' : null;
  if (q.type === 'text') return checkNumber(q, String(a));
  return null;
}

/** Normalises one untrusted answer to the question's shape, dropping anything that does not fit. */
export function cleanAnswer(q: Question, raw: unknown): Answer | undefined {
  if (raw == null) return undefined;
  switch (q.type) {
    case 'choice': {
      const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<ChoiceAnswer>;
      const allowed = new Set([...q.options, ...(q.other ? [OTHER] : [])]);
      let selected = (Array.isArray(r.selected) ? r.selected : []).map(String).filter((v) => allowed.has(v));
      selected = [...new Set(selected)];
      if (!q.multiple) selected = selected.slice(0, 1);
      const other = selected.includes(OTHER) ? str(r.other, 300) : undefined;
      return { selected, ...(other !== undefined ? { other } : {}) };
    }
    case 'text': return longStr(raw, q.long ? 4000 : 500);
    case 'rating': { const n = Math.round(Number(raw)); return n >= 1 && n <= q.levels ? n : undefined; }
    case 'nps': { const n = Math.round(Number(raw)); return raw !== '' && n >= 0 && n <= 10 ? n : undefined; }
    case 'date': return /^\d{4}-\d{2}-\d{2}$/.test(String(raw)) && !Number.isNaN(Date.parse(String(raw))) ? String(raw) : undefined;
    case 'ranking': {
      const list = Array.isArray(raw) ? raw.map(String) : [];
      const ok = list.length === q.options.length && q.options.every((o) => list.includes(o));
      return ok ? list : undefined;
    }
    case 'likert': {
      const list = Array.isArray(raw) ? raw : [];
      return q.statements.map((_, i) => (q.options.includes(String(list[i] ?? '')) ? String(list[i]) : ''));
    }
    case 'file': {
      const list = Array.isArray(raw) ? raw : [];
      return list.slice(0, q.maxFiles).map((f) => {
        const r = (f && typeof f === 'object' ? f : {}) as Partial<FileRef>;
        return { key: String(r.key ?? '').slice(0, 300), name: str(r.name, 200), size: Math.max(0, Number(r.size) || 0) };
      }).filter((f) => f.key && f.name);
    }
    default: return undefined;
  }
}

/** Checks a whole submission against the form, keeping only answers on the pages the guest saw. */
export function cleanSubmission(survey: Survey, raw: unknown): { answers: Answers; errors: Record<string, string> } {
  const given = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  const draft: Answers = {};
  survey.questions.forEach((q) => { const a = cleanAnswer(q, given[q.id]); if (a !== undefined) draft[q.id] = a; });
  const list = pages(survey);
  const seen = new Set(visitedPages(survey, draft).flatMap((i) => list[i].questions.map((q) => q.id)));
  const answers: Answers = {};
  const errors: Record<string, string> = {};
  survey.questions.forEach((q) => {
    if (!seen.has(q.id) || q.type === 'section') return;
    const err = answerError(q, draft[q.id]);
    if (err) errors[q.id] = err;
    else if (draft[q.id] !== undefined && !isEmpty(q, draft[q.id])) answers[q.id] = draft[q.id];
  });
  return { answers, errors };
}

/* ------------------------------------------------------------------ results */
export type Result =
  | { id: string; type: 'choice'; title: string; count: number; counts: { option: string; n: number }[]; others: string[] }
  | { id: string; type: 'text'; title: string; count: number; average: number | null; samples: string[] }
  | { id: string; type: 'rating'; title: string; count: number; average: number | null; levels: number; spread: number[] }
  | { id: string; type: 'nps'; title: string; count: number; score: number | null; promoters: number; passives: number; detractors: number; spread: number[] }
  | { id: string; type: 'date'; title: string; count: number; samples: string[] }
  | { id: string; type: 'ranking'; title: string; count: number; order: { option: string; average: number }[] }
  | { id: string; type: 'likert'; title: string; count: number; columns: string[]; rows: { statement: string; counts: number[] }[] }
  | { id: string; type: 'file'; title: string; count: number; files: number };

export function summarise(survey: Survey, responses: Answers[]): Result[] {
  return survey.questions.filter((q) => q.type !== 'section').map((q): Result => {
    const given = responses.map((r) => r[q.id]).filter((a) => a !== undefined && !isEmpty(q, a));
    const base = { id: q.id, title: q.title, count: given.length };
    switch (q.type) {
      case 'choice': {
        const counts = [...q.options, ...(q.other ? [OTHER] : [])].map((option) => ({ option: option === OTHER ? 'Other' : option, n: 0 }));
        const others: string[] = [];
        given.forEach((a) => (a as ChoiceAnswer).selected.forEach((sel) => {
          const i = sel === OTHER ? counts.length - 1 : q.options.indexOf(sel);
          if (i >= 0) counts[i].n++;
          if (sel === OTHER && (a as ChoiceAnswer).other) others.push((a as ChoiceAnswer).other!);
        }));
        return { ...base, type: 'choice', counts, others: others.slice(-40) };
      }
      case 'text': {
        const nums = q.restriction !== 'none' ? given.map((a) => Number(String(a).replace(/,/g, ''))).filter(Number.isFinite) : [];
        return { ...base, type: 'text', average: nums.length ? Math.round((nums.reduce((x, y) => x + y, 0) / nums.length) * 100) / 100 : null, samples: given.map(String).slice(-40) };
      }
      case 'rating': {
        const marks = given.map(Number);
        return { ...base, type: 'rating', levels: q.levels, average: marks.length ? Math.round((marks.reduce((x, y) => x + y, 0) / marks.length) * 10) / 10 : null,
          spread: Array.from({ length: q.levels }, (_, i) => marks.filter((m) => m === i + 1).length) };
      }
      case 'nps': {
        const marks = given.map(Number);
        const promoters = marks.filter((m) => m >= 9).length, passives = marks.filter((m) => m === 7 || m === 8).length, detractors = marks.filter((m) => m <= 6).length;
        return { ...base, type: 'nps', promoters, passives, detractors, spread: Array.from({ length: 11 }, (_, i) => marks.filter((m) => m === i).length),
          score: marks.length ? Math.round(((promoters - detractors) / marks.length) * 100) : null };
      }
      case 'date': return { ...base, type: 'date', samples: given.map(String).sort().slice(-40) };
      case 'ranking': {
        const order = q.options.map((option) => {
          const places = given.map((a) => (a as string[]).indexOf(option) + 1).filter((n) => n > 0);
          return { option, average: places.length ? Math.round((places.reduce((x, y) => x + y, 0) / places.length) * 10) / 10 : 0 };
        }).sort((a, b) => a.average - b.average);
        return { ...base, type: 'ranking', order };
      }
      case 'likert': return { ...base, type: 'likert', columns: q.options,
        rows: q.statements.map((statement, si) => ({ statement, counts: q.options.map((o) => given.filter((a) => (a as string[])[si] === o).length) })) };
      case 'file': return { ...base, type: 'file', files: given.reduce<number>((n, a) => n + (a as FileRef[]).length, 0) };
      default: return { ...base, type: 'date', samples: [] };
    }
  });
}

/** One answer as plain text, for the responses table and CSV. */
export function formatAnswer(q: Question, a: Answer | undefined): string {
  if (a === undefined || isEmpty(q, a)) return '';
  switch (q.type) {
    case 'choice': { const c = a as ChoiceAnswer; return c.selected.map((s) => (s === OTHER ? `Other: ${c.other ?? ''}` : s)).join('; '); }
    case 'ranking': return (a as string[]).map((o, i) => `${i + 1}. ${o}`).join('; ');
    case 'likert': return q.statements.map((st, i) => `${st}: ${(a as string[])[i] || '-'}`).join('; ');
    case 'file': return (a as FileRef[]).map((f) => f.name).join('; ');
    default: return String(a);
  }
}

/* ------------------------------------------------------------------ shapes the staff dashboard reads */
export type SurveyOverview = {
  survey: Survey | null;
  locked: boolean;      // true once open (emailed or shared): questions can no longer change (settings still can)
  sentAt: string;
  openedAt: string;     // when it first opened, by email or by the share link
  scheduledAt: string;
  /** The code in the share link (/survey?link=…), for posting in a Teams chat. Empty until the survey is saved. */
  shareCode: string;
  stats: { invited: number; sent: number; responses: number; viaLink: number };
  results: Result[];
  sent?: number; failed?: number; remaining?: number; quotaLeft?: number;
};
export type Via = 'email' | 'link';
export type SurveyResponses = {
  questions: Question[];
  anonymous: boolean;
  responses: { id: string; submittedAt: string; name: string; email: string; department: string; via: Via; answers: Answers }[];
};

/** A small seeded shuffle, so a guest sees the same order each time they open the form. */
export function seededShuffle<T>(list: T[], seed: string): T[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16;
    const j = (h >>> 0) % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export const isClosed = (s: Survey, now = Date.now()) => !s.accepting || (Boolean(s.closesAt) && now > Date.parse(s.closesAt));
