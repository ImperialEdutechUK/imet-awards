/**
 * Reads HR's guest list from a CSV or Excel file in the browser, before anything is saved.
 * The first row must hold column headings. Required: an email, and a name, either as First Name and
 * Last Name columns or as one Name column. Department, Table Number and Seat Number are optional.
 */
export type UploadGuest = { name: string; firstName: string; lastName: string; email: string; department: string; table: string; seat: string };
export type FileProblem = { row: number; text: string };
export type GuestFile = { guests: UploadGuest[]; problems: FileProblem[]; columns: string[] };

const FIELDS: Record<keyof UploadGuest, string[]> = {
  name: ['name', 'full name', 'guest name', 'employee name', 'staff name', 'first and last name'],
  firstName: ['first name', 'firstname', 'given name', 'first'],
  lastName: ['last name', 'lastname', 'surname', 'family name', 'last'],
  email: ['email', 'e-mail', 'email address', 'e-mail address', 'email adress', 'work email', 'office email',
    'office email address', 'email office', 'email address office', 'email adress office', 'mail'],
  department: ['department', 'dept', 'team', 'division', 'unit'],
  table: ['table', 'table number', 'table no', 'table num'],
  seat: ['seat', 'seat number', 'seat no', 'seat num'],
};
const LABELS: Record<keyof UploadGuest, string> = {
  name: 'Name', firstName: 'First name', lastName: 'Last name', email: 'Email', department: 'Department', table: 'Table', seat: 'Seat',
};
const EMAIL_RE = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;

const clean = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? '')).replace(/\s+/g, ' ').trim();
/** A heading, simplified: "Email Adress (Office)" and "email_address_office:" both become "email adress office". */
const key = (v: unknown) => clean(v).toLowerCase().replace(/[._()#]/g, ' ').replace(/[:*]/g, '').replace(/\s+/g, ' ').trim();

/** Splits CSV text into rows, handling quoted cells, commas and line breaks inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  const src = text.replace(/^﻿/, '');
  const sep = (src.split('\n', 1)[0].match(/;/g)?.length ?? 0) > (src.split('\n', 1)[0].match(/,/g)?.length ?? 0) ? ';' : ',';
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

async function readRows(file: File): Promise<unknown[][]> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.xlsx')) {
    const { readSheet } = await import('read-excel-file/web-worker');
    return (await readSheet(file)) as unknown[][];
  }
  if (name.endsWith('.xls')) throw new Error('This is an old Excel file (.xls). In Excel, choose File > Save As > Excel Workbook (.xlsx), then upload that.');
  if (name.endsWith('.csv') || name.endsWith('.txt') || file.type === 'text/csv') return parseCsv(await file.text());
  throw new Error('Choose a CSV or Excel (.xlsx) file.');
}

export async function readGuestFile(file: File): Promise<GuestFile> {
  if (file.size > 5 * 1024 * 1024) throw new Error('The file is larger than 5 MB. Upload only the guest list.');
  const rows = (await readRows(file)).filter((r) => r.some((c) => clean(c)));
  if (!rows.length) throw new Error('The file is empty.');

  // The heading row is the first row (of the first ten) that names a name column and an Email column.
  const headAt = rows.slice(0, 10).findIndex((r) => {
    const keys = r.map(key);
    const has = (f: keyof UploadGuest) => FIELDS[f].some((n) => keys.includes(n));
    return (has('name') || has('firstName') || has('lastName')) && has('email');
  });
  if (headAt < 0) throw new Error('The first row needs column headings: First Name and Last Name (or one Name column), and an Email column.');
  const head = rows[headAt].map(key);
  const at = Object.fromEntries(
    (Object.keys(FIELDS) as (keyof UploadGuest)[]).map((f) => [f, head.findIndex((h) => FIELDS[f].includes(h))]),
  ) as Record<keyof UploadGuest, number>;

  const guests: UploadGuest[] = [], problems: FileProblem[] = [];
  const seen = new Map<string, number>();
  rows.slice(headAt + 1).forEach((r, i) => {
    const line = headAt + i + 2; // the row number HR sees in their spreadsheet
    const get = (f: keyof UploadGuest) => (at[f] >= 0 ? clean(r[at[f]]) : '');
    const firstName = get('firstName'), lastName = get('lastName');
    const g: UploadGuest = {
      name: get('name') || `${firstName} ${lastName}`.trim(), firstName, lastName,
      email: get('email').toLowerCase(), department: get('department'), table: get('table'), seat: get('seat'),
    };
    if (!g.name && !g.email) return;
    if (!g.name) return problems.push({ row: line, text: `No name for ${g.email}` });
    if (!g.email) return problems.push({ row: line, text: `No email for ${g.name}` });
    if (!EMAIL_RE.test(g.email)) return problems.push({ row: line, text: `"${g.email}" is not a valid email address` });
    if (seen.has(g.email)) return problems.push({ row: line, text: `${g.email} is already on row ${seen.get(g.email)}` });
    seen.set(g.email, line);
    guests.push(g);
  });
  const columns = (Object.keys(at) as (keyof UploadGuest)[]).filter((f) => at[f] >= 0).map((f) => LABELS[f]);
  return { guests, problems, columns };
}

/** Builds a CSV that opens cleanly in Excel (UTF-8 with a byte-order mark) and starts the download. */
export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const cell = (v: string | number) => {
    let text = String(v ?? '');
    if (/^[=+\-@]/.test(text)) text = `'${text}`; // never let a cell run as a formula when opened
    return /[",\n\r;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const csv = '﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
