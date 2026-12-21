'use client';

import { useRef, useState } from 'react';
import { api } from '@/lib/clientApi';
import { ART_LIBRARY, COVER_LIBRARY, MEDIA_MAX_MB, MEDIA_TYPES, imageAlt, imageSrc } from '@/lib/survey';
import b from './surveyBuilder.module.css';

/**
 * Staff: choose a picture for the survey, from the illustrations or by uploading one. The cover may
 * also use the large team photo; questions only offer illustrations, so no colleague appears in one.
 * Shows the current picture as a thumbnail with Change and Remove.
 */
export function ImagePicker({ value, onChange, label, compact = false, disabled = false, cover = false }: {
  value: string; onChange: (ref: string) => void; label: string; compact?: boolean; disabled?: boolean; cover?: boolean;
}) {
  const library = cover ? COVER_LIBRARY : ART_LIBRARY;
  const sheet = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState('');
  const open = () => { setState(''); sheet.current?.showModal(); };
  const choose = (ref: string) => { onChange(ref); sheet.current?.close(); };

  const upload = async (file: File | undefined) => {
    if (!file) return;
    if (!MEDIA_TYPES[file.type]) { setState('Choose a JPEG, PNG, WebP or GIF photo.'); return; }
    if (file.size > MEDIA_MAX_MB * 1024 * 1024) { setState(`Photos can be at most ${MEDIA_MAX_MB} MB.`); return; }
    try {
      setState(`Uploading ${file.name}…`);
      const slot = await api<{ key: string; url: string; fields: Record<string, string> }>('survey/manage', 'POST', { action: 'media', type: file.type, size: file.size });
      const form = new FormData();
      Object.entries(slot.fields).forEach(([k, v]) => form.append(k, v));
      form.append('file', file);
      const res = await fetch(slot.url, { method: 'POST', body: form });
      if (!res.ok) throw new Error('The upload did not finish. Please try again.');
      choose(slot.key);
    } catch (e) { setState((e as Error).message); }
  };

  return (
    <div className={`${b.picker} ${compact ? b.pickerCompact : ''}`}>
      {value ? (
        <div className={b.pickerChosen}>
          <img src={imageSrc(value, 's')} alt={imageAlt(value)} />
          {!disabled && (
            <div className={b.pickerActions}>
              <button type="button" className="link-quiet" onClick={open}>Change</button>
              <button type="button" className="link-quiet" onClick={() => onChange('')}>Remove</button>
            </div>
          )}
        </div>
      ) : (
        <button type="button" className={b.pickerAdd} onClick={open} disabled={disabled}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2.5" /><circle cx="9" cy="10" r="1.6" /><path d="M20.5 15.5l-4.5-4.5-8 8" /></svg>
          {label}
        </button>
      )}

      <dialog ref={sheet} className={b.sheet} aria-label={label} onClick={(e) => { if (e.target === sheet.current) sheet.current?.close(); }}>
        <div className={b.sheetBar}>
          <strong>{label}</strong>
          <button type="button" className="btn btn-ghost" onClick={() => sheet.current?.close()}>Close</button>
        </div>
        <div className={b.sheetBody}>
          <label className={b.uploadBtn}>
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} />
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5" /><path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></svg>
            Upload a photo <small>JPEG, PNG, WebP or GIF, up to {MEDIA_MAX_MB} MB</small>
          </label>
          {state && <p className={b.small} role="status">{state}</p>}
          <p className={b.small}>{cover ? 'Or pick the 2025 team photo or an illustration' : 'Or pick an illustration'}</p>
          <div className={b.library}>
            {library.map((ph) => (
              <button key={ph.ref} type="button" className={`${b.libraryItem} ${value === ph.ref ? b.libraryOn : ''}`} onClick={() => choose(ph.ref)} aria-label={ph.alt} aria-pressed={value === ph.ref}>
                <img src={imageSrc(ph.ref, 's')} alt="" loading="lazy" decoding="async" />
              </button>
            ))}
          </div>
        </div>
      </dialog>
    </div>
  );
}
