'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/clientApi';
import { event } from '@/lib/event';
import { formatWhen } from '@/lib/staffTime';
import { isClosed, starterSurvey, type Survey, type SurveyOverview } from '@/lib/survey';
import { ScheduleControl, sendInBatches } from './staffKit';
import { SurveyBuilder } from './SurveyBuilder';
import { SurveyCover } from './SurveyClient';
import { SurveyForm } from './SurveyForm';
import { SurveyResults } from './SurveyResults';
import staff from './staff.module.css';
import s from './survey.module.css';

/**
 * Staff tool for the post-event survey, modelled on Microsoft Forms: build the form, preview it,
 * email it to every guest now or at a set time, open a link to share in Teams, and read the
 * results and each person's answers.
 */
export function SurveyManager({ automationOn }: { automationOn: boolean | null }) {
  const [overview, setOverview] = useState<SurveyOverview | null>(null);
  const [draft, setDraft] = useState<Survey>(() => starterSurvey(event.name));
  const [dirty, setDirty] = useState(false);
  const [view, setView] = useState<'questions' | 'responses'>('questions');
  const [busy, setBusy] = useState<'' | 'save' | 'send'>('');
  const [confirming, setConfirming] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmNewLink, setConfirmNewLink] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean }>({ text: '' });
  const [previewKey, setPreviewKey] = useState(0);
  const preview = useRef<HTMLDialogElement>(null);

  const load = useCallback(async () => {
    try {
      const data = await api<SurveyOverview>('survey/manage');
      setOverview(data);
      if (data.survey) { setDraft(data.survey); setDirty(false); }
    } catch (e) {
      setNote({ text: (e as Error).message, bad: true });
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const change = (next: Survey) => { setDraft(next); setDirty(true); setConfirming(false); };

  const save = async () => {
    setBusy('save'); setNote({ text: 'Saving…' });
    try {
      const data = await api<SurveyOverview>('survey/manage', 'POST', { action: 'save', survey: draft });
      setOverview(data); if (data.survey) setDraft(data.survey);
      setDirty(false); setNote({ text: data.locked ? 'Settings saved.' : 'Survey saved. It has not been sent yet.' });
    } catch (e) {
      setNote({ text: (e as Error).message, bad: true });
    } finally { setBusy(''); }
  };

  const send = async () => {
    setConfirming(false); setBusy('send');
    await sendInBatches<SurveyOverview>('survey/manage', { action: 'send' }, 'guest', setNote, setOverview);
    setBusy('');
  };

  const schedule = async (at: string) => {
    try {
      const data = await api<SurveyOverview>('survey/manage', 'POST', { action: 'schedule', at });
      setOverview(data);
      setNote({ text: at ? `The survey will be emailed on ${formatWhen(at)}.` : 'Schedule cancelled. The survey will not go out until you send it.' });
    } catch (e) {
      setNote({ text: (e as Error).message, bad: true });
    }
  };

  const manage = async (action: 'open' | 'newLink', done: string) => {
    setConfirmOpen(false); setConfirmNewLink(false);
    try {
      const data = await api<SurveyOverview>('survey/manage', 'POST', { action });
      setOverview(data); if (data.survey) setDraft(data.survey);
      setNote({ text: done });
    } catch (e) {
      setNote({ text: (e as Error).message, bad: true });
    }
  };
  const copy = async (text: string, what: string) => {
    try { await navigator.clipboard.writeText(text); setNote({ text: `${what} copied. Paste it into the Teams chat.` }); }
    catch { setNote({ text: 'Copying is blocked in this browser. Select the text and copy it instead.', bad: true }); }
  };

  const openPreview = () => { setPreviewKey((k) => k + 1); preview.current?.showModal(); };

  const stats = overview?.stats;
  const waiting = stats ? stats.invited - stats.sent : 0;
  const locked = Boolean(overview?.locked);
  const questionCount = draft.questions.filter((q) => q.type !== 'section').length;
  const status = !overview?.survey ? 'Not saved' : !locked ? (overview.scheduledAt ? 'Scheduled' : 'Draft') : isClosed(draft) ? 'Closed' : 'Accepting answers';
  const shareUrl = overview?.shareCode && typeof window !== 'undefined' ? `${window.location.origin}/survey?link=${overview.shareCode}` : '';
  const teamsMessage = [
    draft.title,
    draft.message,
    `Please take a few minutes to answer: ${shareUrl}`,
    draft.anonymous ? 'Your answers are anonymous: HR sees them without your name.' : 'You will be asked for the work email your invitation was sent to.',
  ].filter(Boolean).join('\n\n');

  return (
    <section className={`${staff.card} ${s.manager}`} aria-labelledby="survey-title">
      <div className={s.top}>
        <div>
          <h2 id="survey-title">Post-event survey</h2>
          <p>Build the form and preview it. Then email it to every guest, now or at a set time, or open it and post the link in a Teams chat. Both can be used together.</p>
        </div>
        <div className={s.views} role="tablist" aria-label="Survey views">
          <button type="button" role="tab" aria-selected={view === 'questions'} onClick={() => setView('questions')}>Questions</button>
          <button type="button" role="tab" aria-selected={view === 'responses'} onClick={() => setView('responses')}>
            Responses{stats?.responses ? <span className={s.badge}>{stats.responses}</span> : null}
          </button>
        </div>
      </div>

      {!overview ? (
        <p className={s.muted}>{note.bad ? note.text : 'Loading the survey…'}</p>
      ) : (
        <>
          <dl className={s.stats}>
            <div><dt>Invited</dt><dd>{stats!.invited}</dd></div>
            <div><dt>Survey sent</dt><dd>{stats!.sent}</dd></div>
            <div><dt>Answered</dt><dd>{stats!.responses}{stats!.viaLink > 0 && <small className={s.statNote}>{stats!.viaLink} by link</small>}</dd></div>
            <div><dt>Status</dt><dd className={s.status}>{status}</dd></div>
          </dl>

          {view === 'questions' ? (
            <>
              <SurveyBuilder draft={draft} onChange={change} locked={locked} />

              <div className={s.toolbar}>
                <button type="button" className="btn btn-ghost" onClick={openPreview} disabled={questionCount < 1}>Preview</button>
                <button type="button" className="btn btn-wine" disabled={busy !== '' || (!dirty && Boolean(overview.survey))} onClick={save}>
                  {!dirty && overview.survey ? 'Saved' : locked ? 'Save settings' : 'Save survey'}
                </button>
              </div>

              {overview.survey && !dirty && (
                <div className={s.share} aria-labelledby="share-title">
                  <h3 id="share-title">Share in Teams</h3>
                  {!overview.openedAt ? (
                    confirmOpen ? (
                      <>
                        <p>Open the survey now? Anyone with the link can then answer{draft.anonymous ? ' anonymously' : ', after giving the work email their invitation went to'}. The questions{draft.anonymous ? ' and the anonymous setting' : ' and the "Record names" setting'} cannot be changed afterwards.</p>
                        <div className={s.row}>
                          <button type="button" className="btn btn-gold" onClick={() => manage('open', 'The survey is open. Copy the link below and post it in Teams.')}>Open the survey</button>
                          <button type="button" className="btn btn-ghost" onClick={() => setConfirmOpen(false)}>Cancel</button>
                        </div>
                      </>
                    ) : (
                      <>
                        <p className={s.muted}>Get a link to post in a Teams chat, so people can answer without waiting for an email. Opening the survey does not email anyone.</p>
                        <div className={s.row}><button type="button" className="btn btn-wine" onClick={() => setConfirmOpen(true)}>Open the survey and get the link</button></div>
                      </>
                    )
                  ) : (
                    <>
                      <div className={s.linkRow}>
                        <input readOnly value={shareUrl} aria-label="Survey link" onFocus={(e) => e.target.select()} />
                        <button type="button" className="btn btn-gold" onClick={() => copy(shareUrl, 'Link')}>Copy link</button>
                      </div>
                      <p className={s.muted}>{draft.anonymous
                        ? 'Anyone with this link can answer anonymously. The same browser can change its answers; we cannot stop one person answering from two devices.'
                        : 'People enter the work email their invitation was sent to; only guests on the list can answer. Their name is recorded with their answers.'}</p>
                      <div className={s.teams}>
                        <label htmlFor="teams-message">Message for the Teams chat</label>
                        <textarea id="teams-message" readOnly rows={6} value={teamsMessage} />
                        <div className={s.row}>
                          <button type="button" className="btn btn-ghost" onClick={() => copy(teamsMessage, 'Message')}>Copy message</button>
                          <a className="btn btn-ghost" href={shareUrl} target="_blank" rel="noreferrer">Open the link</a>
                        </div>
                      </div>
                      {confirmNewLink ? (
                        <div className={s.row}>
                          <p>Make a new link? The current link stops working at once. Email links keep working.</p>
                          <button type="button" className="btn btn-wine" onClick={() => manage('newLink', 'New link ready. The old one no longer works.')}>Make a new link</button>
                          <button type="button" className="btn btn-ghost" onClick={() => setConfirmNewLink(false)}>Cancel</button>
                        </div>
                      ) : (
                        <button type="button" className="link-quiet" onClick={() => setConfirmNewLink(true)}>Link shared too widely? Make a new one</button>
                      )}
                    </>
                  )}
                </div>
              )}

              <div className={s.send}>
                {!locked && overview.survey && !dirty && (
                  <ScheduleControl key={overview.scheduledAt} id="survey-at" scheduledAt={overview.scheduledAt} automationOn={automationOn} disabled={busy !== ''} onSave={schedule} />
                )}
                {confirming ? (
                  <>
                    <p>Email the survey to {waiting} {waiting === 1 ? 'guest' : 'guests'}?{!locked && ' After it is sent, the questions cannot be changed.'}</p>
                    <div className={s.row}>
                      <button type="button" className="btn btn-gold" onClick={send}>Send now</button>
                      <button type="button" className="btn btn-ghost" onClick={() => setConfirming(false)}>Cancel</button>
                    </div>
                  </>
                ) : (
                  <>
                    {(!locked || waiting > 0) && (
                      <button type="button" className="btn btn-gold" disabled={busy !== '' || !overview.survey || dirty || waiting < 1} onClick={() => setConfirming(true)}>
                        {locked ? `Send to ${waiting} more ${waiting === 1 ? 'guest' : 'guests'}` : `Send to ${waiting} ${waiting === 1 ? 'guest' : 'guests'} now`}
                      </button>
                    )}
                    <p className={s.muted}>
                      {!overview.survey || dirty ? 'Save the survey before sending it.'
                        : stats!.invited < 1 ? 'The guest list is empty, so there is no one to send it to.'
                        : waiting < 1 ? 'Every guest has been sent the survey. Guests added to the list later can be sent it from here.'
                        : 'Each guest is emailed once, with a link that is personal to them.'}
                    </p>
                  </>
                )}
              </div>
            </>
          ) : (
            <SurveyResults overview={overview} onRefresh={load} />
          )}
          <p className={`${s.note} ${note.bad ? s.noteBad : ''}`} role="status" aria-live="polite">{note.text}</p>
        </>
      )}

      <dialog ref={preview} className={s.preview} aria-label="Survey preview" onClick={(e) => { if (e.target === preview.current) preview.current?.close(); }}>
        <div className={s.previewBar}>
          <span>Preview: what guests see. Nothing is saved.</span>
          <button type="button" className="btn btn-ghost" onClick={() => preview.current?.close()}>Close preview</button>
        </div>
        <div className={s.previewBody}>
          <SurveyCover survey={{ ...draft, title: draft.title || 'Untitled survey' }} name={draft.anonymous ? undefined : 'Guest name'} />
          <SurveyForm key={previewKey} survey={draft} seed={`preview-${previewKey}`} preview
            onSubmit={async () => { setNote({ text: `Preview finished. Guests would see: "${draft.thankYou || 'Thank you'}".` }); preview.current?.close(); }} />
        </div>
      </dialog>
    </section>
  );
}
