/**
 * The attendance Excel sheet HR downloads from the staff dashboard: the columns of HR's own staff
 * list, then Status (Present or Absent) and Check-in Time. It is built in the browser from the latest
 * guest list, so it always includes every check-in the scanners have sent.
 */
/** "9 Jan 2027, 6:42 pm", in Sri Lanka time. */
const stamp = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Colombo', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });

export type SheetGuest = {
  firstName: string; lastName: string; department: string; table: string; seat: string; email: string;
  attendance: 'Present' | 'Not arrived' | 'Absent'; checkedInAt: string;
};

const HEADERS = ['First Name', 'Last Name', 'Department', 'Table Number', 'Seat Number', 'Email Address (Office)', 'Status', 'Check-in Time'];
const WIDTHS = [18, 20, 24, 14, 13, 34, 13, 22];

export async function downloadAttendance(guests: SheetGuest[], filename: string) {
  const { default: writeXlsxFile } = await import('write-excel-file/universal-single-thread');
  const head = HEADERS.map((value) => ({ value, fontWeight: 'bold' as const }));
  const rows = guests.map((g) => [
    g.firstName, g.lastName, g.department, g.table, g.seat, g.email,
    // Before the cut-off, a guest who has not arrived yet is neither Present nor Absent.
    g.attendance,
    g.checkedInAt ? stamp.format(new Date(g.checkedInAt)) : '',
  ].map((value) => ({ value: String(value ?? ''), type: String })));
  const blob = await writeXlsxFile([head, ...rows], {
    sheet: 'Attendance', columns: WIDTHS.map((width) => ({ width })), stickyRowsCount: 1,
  }).toBlob();
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
