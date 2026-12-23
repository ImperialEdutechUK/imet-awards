# Imperial Excellence Awards & Gala 2026: event website

The iMET awards website at **https://awards.imet.lk**, built with **Next.js, React and TypeScript** in the event's **Crystal** look (cut crystal on black, gold Jost capitals, the white iMET mark), matching the ballroom's LED wall and printed pieces. It runs entirely on **AWS**: website on S3 + CloudFront, server code on Lambda, guest data in DynamoDB, email through Amazon SES.

**The event:** Saturday, 9 January 2027, 6.00 pm – 11.30 pm (Sri Lanka time, UTC+05:30), Celestine Ballroom, Level 22, Cinnamon Life at City of Dreams, Colombo. Dress code: black, red (burgundy) and gold.

## What is in the website

| Address | What it is |
| --- | --- |
| `/` | Public event page: curtain intro, title, live countdown, the evening, programme, details and theme. After the event, the award winners appear here once HR publishes them |
| `/invite?token=…` | A guest's personal invitation page: their department, their QR pass and invitation card. There is no RSVP: guests are not asked to reply and cannot decline |
| `/ticket?token=…` | Full-screen QR pass for confirmed guests |
| `/scan` | A short note for guests with older invitation cards: HR scans passes at the entrance now |
| `/staff/checkin` | **HR's check-in scanner** (staff password): scan a guest's QR pass, or find their name, to check them in and see their full name and table. Works offline; installable on a phone |
| `/staff` | Password-protected staff dashboard in four sections: **Guests**, **Attendance**, **Survey** and **After the event** (below). `/staff#attendance`, `/staff#survey` and `/staff#after` open a section directly |
| `/survey?token=…` | The post-event survey a guest fills in, once HR has sent it |
| `/api/*` | The server routes, on AWS Lambda. Secrets never reach the browser |

Older links ending in `.html` (for example `/invite.html?token=…`) still work. There is **no public self-registration**: only people HR uploads, with their personal link, can respond.

## How it runs on AWS

```
Browser ──► CloudFront (awards.imet.lk, HTTPS)
              ├─ pages and images ──► S3 bucket (private)
              └─ /api/* ───────────► Lambda (function URL, only CloudFront may call it)
                                       ├─ DynamoDB table (guests, survey answers, settings)
                                       └─ SES: emails from noreply@awards.imet.lk
EventBridge Scheduler ── every hour ──► the same Lambda: countdown reminders, scheduled sends
```

| Part | Service | Cost for an event of a few hundred guests |
| --- | --- | --- |
| Website | S3 + CloudFront | Free tier (1 TB and 10 million requests a month, always free) |
| Server code | Lambda with a function URL (no API Gateway) | Free tier (1 million requests a month) |
| Data | DynamoDB, on-demand | A few cents at most; nothing when idle |
| Survey file uploads | S3, private bucket | A few cents per GB stored |
| Email | Amazon SES | $0.10 per 1,000 emails |
| Hourly job | EventBridge Scheduler | Free tier (14 million a month) |
| Secrets | SSM Parameter Store, standard | Free |
| Certificate, DNS records | ACM, Route 53 (zone `awards.imet.lk`, delegated from `imet.lk` by IT with an NS record) | About $0.50 a month for the zone |

Expect **$0 to $1 a month**. Deliberately left out because they add cost: AWS WAF, API Gateway, Secrets Manager, NAT gateways, provisioned capacity and DynamoDB backups (the table has deletion protection and is kept if the stack is removed).

**The Google Sheet and Apps Script are no longer used.** Guests, attendance, survey answers and winners live in DynamoDB; emails go through SES; the schedule is EventBridge.

## Run it on your computer

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm run dev        # website on http://localhost:3000, local API alongside it
```

`npm run dev` starts the website and a **local API** with the same routes as the Lambda. Its data is kept in memory (it resets when you stop it) and **emails are never sent**: the terminal notes each one instead. The local staff password is `local-staff` (or set `DEV_ADMIN_PASSWORD`).

| Command | What it does |
| --- | --- |
| `npm run build` | Builds the static website into `out/` |
| `npm run typecheck` | Checks all TypeScript (website, server and infrastructure) |
| `npm run test:server` | Runs the backend tests: upload, invitations, reminders, survey, thank-you, sign-in |
| `npm run deploy` | Builds and deploys everything to AWS (see [docs/AWS-SETUP.md](docs/AWS-SETUP.md)) |

## Deploying

The first deployment needs a one-time setup by your AWS administrator. **[docs/AWS-SETUP.md](docs/AWS-SETUP.md)** has every step: the deploy user, secrets, the first deploy, SES production access, and checks.

After that, any change is published with:

```bash
npm run deploy     # uses the imet-gala AWS profile
```

## Change the event wording

All public wording, dates and the venue live in **`src/lib/event.ts`**. The emails read the same file, so they always agree. Edit it and run `npm run deploy`. Never put guest or HR data in that file; it is public.

| To change | Edit |
| --- | --- |
| Event name, date, time, venue, programme, notes | `src/lib/event.ts` |
| Theme colours | the variables at the top of `src/app/globals.css` |
| Background photograph | `public/wall-wide.webp` and `public/wall-portrait.webp` |
| Curtain on or off | the `curtain` block in `src/lib/event.ts` |
| Home page sections | `src/app/page.tsx` and `src/components/home.module.css` |
| Staff dashboard | `src/components/StaffClient.tsx`, `GuestManager.tsx`, `SurveyManager.tsx`, `AfterEventManager.tsx` |
| Email wording and design | `server/emails.ts` |
| 2025 photos and captions | `public/gallery/2025/`, `src/lib/gallery.ts` |
| Survey question types and rules | `src/lib/survey.ts` (shared by the builder, the guest form and the server) |
| Server rules (who gets what, when) | `server/app.ts` |
| AWS resources | `infra/site-stack.ts`; domain and sender in `infra/settings.ts` |

## 1. Guest list, invitations and reminders

All of this is done from the **Guests** section of `/staff`.

1. **Upload the list.** Choose or drop a **CSV or Excel (.xlsx)** file. The first row must hold headings: **First Name**, **Last Name** and **Email Address (Office)** are required (one **Name** column works too), **Department** and **Table Number** are optional ("E-mail" or "Table" are recognised too). Guests have a **table number only, no seat number**; a Seat column in an older file is ignored. The page shows a preview and lists rows it will leave out (no name, invalid email, an email repeated in the file) before anything is saved. Guests already on the list are matched by email and updated, never added twice. A guest who should not be on the list (for example someone added only to try the system) can be taken off with **Remove** in the guest list; this also deletes their invitation pass and check-in, and uploading them again adds them as a new, not yet invited guest. `public/guest-list-template.csv` is a ready-made template.
2. **Send the invitations.** Click **Send N invitations**, then **Send now**. Each guest gets one email with the event details and their personal invitation card (PDF) with the iMET logo and their own QR pass, which HR scans at the entrance. Guests uploaded later appear as "Not yet invited".
3. **Switch on Automatic emails.** The system then checks every hour. **Every Monday** until the event (from 9 AM Sri Lanka time) it sends a countdown email to every invited guest: the number of days to go in large gold type, a different heading and message each week (clear your Saturday, remember last year, dress to impress, who will take the stage, two Saturdays and counting, yes this Saturday), written in a light, playful voice, and the invitation-card button. These emails deliberately carry **no pictures and no web fonts**: many guests' Outlook blocks every picture from a sender outside the organisation, even pictures inside the email, so the countdown is built from coloured blocks and text that always show. **The day before**, a last reminder carries the QR pass again. It also sends any survey or thank-you email at its scheduled time. **Preview the Monday email** sends this week's email to any address first. The weekly messages are in `server/emails.ts`.
4. **Follow every guest.** The guest list shows each guest's table, invitation status (sent, not sent, or **Email failed** with the reason) and attendance, with a search box.

On the guest's side there is nothing to answer: their invitation page (`/invite`) and `/ticket` show their QR pass and invitation card. They bring the card on the evening, on their phone or printed.

## Attendance on the night

1. **Before the doors open**, on each HR phone, open **`/staff/checkin`** (or **Check-in scanner** on the dashboard) **while connected**, and sign in with the staff password. The phone downloads the guest list (names, departments and tables; never emails or pass codes) and keeps the page for offline use. On iPhone Safari use **Share > Add to Home Screen**; on Android Chrome, **Add to Home screen**.
2. **Scan QR code**: point the camera at the QR code on the guest's invitation card (on their phone or printed). The guest is checked in and the phone shows their **full name** and **table number** in large type, with their department. A second scan shows "Already checked in at 6:42 PM". **Undo: wrong person** reverses a mistake.
3. **Find by name**, when a guest has no QR code with them: type part of their first or last name, tap the right person (department and table are shown to tell people with the same name apart), then **Check in**.
4. **No internet at the hotel?** The scanner carries on from the list on the phone. Each check-in is saved on the phone first and sent automatically once the phone is connected again (the bar at the top says how many are waiting). Several phones can scan at once; if two phones check in the same person while offline, the earliest time is kept. A phone that is offline does not see other phones' check-ins until it reconnects. If a phone must be put away with check-ins still unsent, **Save them to a file** keeps a CSV backup.
5. **The attendance sheet.** In the **Attendance** section of `/staff`, **Download attendance (Excel)** gives every guest with First Name, Last Name, Department, Table Number and Email Address (Office), then **Status** and **Check-in Time**. Guests not checked in by **2:00 AM on 10 January 2027** (`attendanceClosesISO` in `src/lib/event.ts`) are marked **Absent**, in the database by the hourly job and in the sheet; until then they show as "Not arrived". A check-in sent late from a phone that was offline still counts as Present.
6. **After the event**, once every check-in is sent, use **remove the guest list from this phone** on each scanner phone.

Test guests (from **Send a test invitation**) can be scanned to try the scanner; they never appear in the counts or the sheet.

Good to know:

- "Sent" means SES accepted the email; it does not prove delivery or that it was opened. A failed address is shown on the guest list and does not hold up the others.
- Emails come from **noreply@awards.imet.lk** and say that replies are not monitored.
- SES limits how many emails can be sent in 24 hours (200 a day before production access is granted; tens of thousands after). If the limit is reached, the page says how many are waiting.

## 2. Post-event survey

In the **Survey** section of `/staff`, laid out like Microsoft Forms, with **Questions** and **Responses** tabs.

**Question types** (click **Add new**):

| Type | Options |
| --- | --- |
| Choice | Single or multiple answers, an "Other" option with a text box, shuffled options, drop-down list, branching; **Show as pictures** turns the options into photo cards |
| Picture choice | A choice question whose options are pictures (illustrations, or photos HR uploads) |
| Text | Short or long answer; number restrictions (number, greater/less than, equal to, between, not between) |
| Rating | Stars, hearts, faces (from a frown to a smile) or numbers, 2 to 10 levels, labels for the low and high ends |
| Date | A calendar date |
| Ranking | Guests put up to 10 options in order |
| Likert | Several statements rated on one scale (up to 10 columns) |
| Net Promoter Score | 0 to 10, with the score worked out in the results |
| File upload | 1 to 10 files, up to 1, 10 or 100 MB each, any file, images, documents or PDF only |
| Section | Starts a new page, with a title and description; "after this section" can jump to a later section or the end |

Every question can be **required**, have a **subtitle** and a **picture**, be **copied**, **moved** up or down and **deleted**. The form can have a **cover photo**. Questions offer only **illustrations** (gala scenes in which people are anonymous silhouettes, drawn by `scripts/survey-art.py` into `public/survey-art/`) or a photo HR uploads, so no colleague appears in a question by default; the cover may also use the large 2025 team photo. Uploads are JPEG, PNG, WebP or GIF, up to 8 MB, kept in the private uploads bucket under `media/` and shown through `/api/survey/media`. Single-answer choice questions can **branch**: each option can send the guest to a later section or straight to the end of the form.

**Responses: Record names or Anonymous.** HR chooses before the survey opens. *Record names* keeps each guest's name, email and department with their answers. *Anonymous* keeps none of them: answers are filed under a random id from the person's browser, so the same browser can change its answers, and a guest who uses their email link can answer once (only a yes/no "has answered" is kept on the guest, never which answers are theirs). The choice is shown on the form and in the email, and is fixed once the survey opens.

**Settings:** thank-you message, accept responses on or off, show a progress bar, shuffle questions (within each section), and an optional date and time to stop accepting responses.

1. **Build it** and click **Preview** to see it as guests will, including branching. Click **Save survey**.
2. **Send it now or schedule it** (Sri Lanka time). It goes to every guest on the list, once each, with a personal link. A scheduled survey needs **Automatic emails** switched on.
3. **Or share it in Teams.** Under **Share in Teams**, click **Open the survey and get the link** (this emails no one). Copy the link, or the ready-made message, into the Teams chat. On a *Record names* survey, people enter the work email their invitation went to and answer straight away; only emails on the guest list are accepted, and the email is not verified, so someone could enter a colleague's address. On an *Anonymous* survey anyone with the link answers directly. **Make a new one** replaces the link if it spreads too far; email links keep working. Email and Teams link can be used together.
4. **Read the Responses tab:** bar charts for choices and ratings, the Net Promoter Score with promoters, passives and detractors, stacked bars for Likert, average places for rankings, written answers, dates and attached files, then **each person's answers** with **Download as CSV**. **Search** the answers (and names on a named survey), **filter** by an answer (for example everyone who chose "The awards", rated 5, or the detractors), by department or by Email or Teams link, and **sort** by clicking any column heading. While filtered, the charts and the CSV cover only the responses shown. Attached files download from that table.

Once the survey is open (emailed or shared), the questions and the Record names / Anonymous choice are fixed so everyone answers the same thing; the title, description, cover photo and settings (including closing the survey) can still change. A guest who opens their email link again sees their earlier answers and can change them; earlier answers are never shown through the shared link on a named survey. Attached files are kept in a private S3 bucket and are only reachable through short-lived staff download links.

## 3. After the event: thank-you email, photos and winners

In the **After the event** section of `/staff`:

1. **Thank-you email.** Subject, message and an optional link to the photo and video album (for example a shared OneDrive or SharePoint folder that anyone with the link can view). Tick **Leave out guests marked absent** to send it only to guests who attended.
2. **Award winners.** Each award, the winner's name and optionally their department. They are included in the thank-you email. Tick **Show the winners on the website's home page** to publish them; untick it to hide them.
3. **Save, then send or schedule** it, exactly as with the survey. Each guest gets it once.

The home page reads the published winners from `/api/winners`, which CloudFront keeps for at most a minute.

## Last year's gala on the home page

The home page section "Last year, the room lit up" shows 24 photographs from the Imperial Excellence Awards & Gala 2025 (photography by Candid Essence): a wall of tilted, framed prints that drift as visitors scroll, a moving ribbon of smaller photos, and a viewer that opens any photo larger. The photos are in `public/gallery/2025` (two sizes each, WebP), and the captions and descriptions in `src/lib/gallery.ts`. To change the selection, replace the files and edit that list.

Headings use **Playfair Display** (self-hosted); body text uses Apple's San Francisco where available, Inter elsewhere.

## 4. The invitation card

The card (`server/card.ts`) is the designed invitation with the gold iMET logo at the top, the guest's name and their QR pass, 121 pt square. Its background, `public/email/invitation-template.jpg`, is made from `design/invitation-card-design.jpg` by `scripts/card-template.py` (removes the sample name, QR and the old "scan it at /scan" caption, and moves the text down to make room for the logo). The gold logo, `public/email/imet-logo-gold.png`, is made from `design/imet-logo.png` by `scripts/logo.py`. Both need Python with Pillow and numpy.

## 5. Privacy and safeguards

- Guest data stays in a private DynamoDB table. Public pages never receive the guest list or email addresses.
- QR codes hold a random per-guest link, not a name or email; every guest's code is different. Anyone holding a guest's code can see that guest's name, department and table, so ask guests not to share it.
- Only signed-in staff can check guests in. The scanner phones keep the guest list without emails or pass codes (guests are matched by a one-way hash of the code), and HR can remove it after the event.
- The staff dashboard uses a password (stored encrypted in SSM) and a signed, HTTP-only session cookie that lasts 7 days (sign out on shared computers). It shows guests' emails and survey answers, so keep the password to HR. For larger or regulated use, move to single sign-on with per-user access.
- Only CloudFront can call the Lambda: it adds a secret header the function checks.
- Emails are signed with DKIM for awards.imet.lk, with SPF and DMARC records, so Outlook and others can verify them.
- Agree with HR how long attendee data is kept, and delete it afterwards (see "Removing it after the event" in the setup guide).

## 6. Checklist before sending real invitations

1. The home page shows the right name, date, time and venue on a phone and a laptop.
2. `/invite` without a valid link shows guidance, not guest details.
3. `/staff` shows nothing until the password is entered.
4. Upload a file with two test guests (your own addresses). One invitation arrives with its QR code, in the inbox and not junk, and the guest list shows it as sent.
5. A test guest's invitation page shows their QR pass and card, with no way to accept or decline.
6. On an iPhone and an Android phone, `/staff/checkin` checks in a test guest from the QR code on the card, and by name; then, in flight mode, it still checks in, and the check-in appears on the dashboard after reconnecting.
7. With **Automatic emails** on, the panel shows a recent "Last check" within an hour.
8. Save and send a survey to the test guests, answer it, and check **Each person's answers** and the CSV download.
9. Save a thank-you email with one test winner, send it, and tick **Show the winners** to check the home page.
10. SES production access has been granted (see the setup guide), or real guests will not receive anything.

## Notes

- The event name follows the Save the Date announcement. Confirm the name, programme and wording with HR before launch.
