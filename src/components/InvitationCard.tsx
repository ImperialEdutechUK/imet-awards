'use client';

import Link from 'next/link';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { CARD, QR_STYLE } from '@/lib/cardLayout';
import s from './invitationCard.module.css';

const FAMILY = 'iMET Card Cinzel';
let fontReady: Promise<void> | null = null;

function loadFont() {
  fontReady ??= new FontFace(FAMILY, `url(${CARD.font})`, { weight: '700' }).load()
    .then((face) => { document.fonts.add(face); })
    .catch((e) => { fontReady = null; throw e; });
  return fontReady;
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('The invitation card could not be loaded.'));
    img.src = src;
  });
}

/**
 * Draws the guest's invitation card on the device, exactly as the PDF lays it out (src/lib/cardLayout.ts):
 * the designed card, the iMET logo, their name in Cinzel and their own QR pass. Needs no internet once
 * the card's background, logo and font are kept on the device.
 */
async function drawCard(name: string, token: string): Promise<Blob> {
  const [QR, template, logo] = await Promise.all([import('qrcode'), loadImage(CARD.template), loadImage(CARD.logo), loadFont()]);
  const k = template.naturalWidth / CARD.width; // the background is drawn at its own size
  const canvas = document.createElement('canvas');
  canvas.width = template.naturalWidth; canvas.height = template.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot show the card.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(template, 0, 0);

  const logoW = CARD.logoBox.width * k;
  ctx.drawImage(logo, CARD.logoBox.cx * k - logoW / 2, CARD.logoBox.top * k, logoW, logoW * (logo.naturalHeight / logo.naturalWidth));

  // Long names shrink to stay inside the gold frame, as on the PDF.
  const text = name.trim() || 'Guest';
  let size: number = CARD.name.size;
  const setFont = () => { ctx.font = `700 ${size * k}px "${FAMILY}"`; };
  setFont();
  while (ctx.measureText(text).width > CARD.name.maxWidth * k && size > 120) { size -= 5; setFont(); }
  ctx.fillStyle = CARD.name.color; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, CARD.cx * k, CARD.name.baseline * k);

  const plate = Math.round(CARD.qr.size * k), x = Math.round((CARD.cx - CARD.qr.size / 2) * k), y = Math.round(CARD.qr.top * k);
  const inset = Math.round(CARD.qr.inset * k), code = plate - inset * 2;
  // A rounded white plate, as on the PDF.
  const r = CARD.qr.radius * k;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + plate, y, x + plate, y + plate, r);
  ctx.arcTo(x + plate, y + plate, x, y + plate, r);
  ctx.arcTo(x, y + plate, x, y, r);
  ctx.arcTo(x, y, x + plate, y, r);
  ctx.closePath();
  ctx.fill();
  const qr = await loadImage(await QR.toDataURL(`${location.origin}/ticket?token=${encodeURIComponent(token)}`, { ...QR_STYLE, width: code }));
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qr, x + inset, y + inset, code, code);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The card could not be drawn.'))), 'image/jpeg', 0.92));
}

export type CardImage = { src: string; failed: boolean };

/** The guest's card as a picture (an object URL), drawn once per name and pass. */
export function useCardImage(name: string, token: string, onDrawn?: () => void): CardImage {
  const [image, setImage] = useState<CardImage>({ src: '', failed: false });
  const drawn = useRef(onDrawn);
  drawn.current = onDrawn;
  useEffect(() => {
    let live = true, url = '';
    setImage({ src: '', failed: false });
    drawCard(name, token)
      .then((blob) => { url = URL.createObjectURL(blob); if (live) setImage({ src: url, failed: false }); })
      .catch(() => { if (live) setImage({ src: '', failed: true }); })
      .finally(() => { if (live) drawn.current?.(); });
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [name, token]);
  return image;
}

const cardUrl = (token: string) => `/api/card?token=${encodeURIComponent(token)}`;
const fileName = (name: string) => `Invitation - ${name.replace(/[^\w .-]+/g, '').trim() || 'Guest'}.pdf`;

/** Downloads the invitation card PDF, from the copy kept on the device when there is no internet. */
export function useCardDownload(token: string, name: string) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const download = async () => {
    if (busy) return;
    setBusy(true); setNote('');
    try {
      const res = await fetch(cardUrl(token));
      if (!res.ok) throw new Error(String(res.status));
      const href = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = href; a.download = fileName(name);
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(href), 60_000);
    } catch {
      // Online but the download was stopped (a download manager can do this): let the browser fetch it itself.
      if (navigator.onLine) window.location.assign(cardUrl(token));
      else setNote('You are offline. Connect to the internet once to download your card.');
    } finally { setBusy(false); }
  };
  return { busy, note, download };
}

function DownloadIcon() {
  return (
    <svg className={s.icon} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14" />
    </svg>
  );
}

function QrIcon() {
  return (
    <svg className={s.icon} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.5v2.5H14zM17.5 17.5H20V20h-2.5zM14 19v1M20 14v1" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg className={s.icon} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

/** The card itself: a picture once drawn, a velvet placeholder of the same shape while it draws. */
function CardPicture({ image, name, className }: { image: CardImage; name: string; className?: string }) {
  if (image.src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className={`${s.card} ${className ?? ''}`} src={image.src} width={CARD.width / 2} height={CARD.height / 2}
      alt={`Invitation card for ${name}, with your QR pass`} />;
  }
  return (
    <div className={`${s.card} ${s.placeholder} ${className ?? ''}`} role="status">
      {image.failed ? <span>Your card could not be shown here. You can still download it or open your pass.</span> : <><span className={s.spinner} /><span>Preparing your card…</span></>}
    </div>
  );
}

/** The card on the invitation page; a tap opens it full screen. */
export function InlineCard({ image, name, onOpen }: { image: CardImage; name: string; onOpen: () => void }) {
  return (
    <button type="button" className={s.inline} onClick={onOpen} aria-label="View your invitation card full screen">
      <CardPicture image={image} name={name} />
      <span className={s.hint}>Tap to view full screen</span>
    </button>
  );
}

export type CardViewerHandle = { open: () => void };

/**
 * The card full screen, over the page, with its Download button. A native modal dialog: it keeps focus
 * inside, closes with Escape (and Android's back gesture) and returns focus to the page.
 */
export const CardViewer = forwardRef<CardViewerHandle, {
  image: CardImage; name: string; token: string; onPass: () => void;
}>(function CardViewer({ image, name, token, onPass }, ref) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { busy, note, download } = useCardDownload(token, name);
  useImperativeHandle(ref, () => ({ open: () => { if (!dialog.current?.open) dialog.current?.showModal(); } }), []);
  const close = () => dialog.current?.close();

  return (
    <dialog ref={dialog} className={s.viewer} aria-label="Your invitation card"
      onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className={s.frame}>
        <header className={s.bar}>
          <p className={s.label}>Your invitation card</p>
          <button type="button" className={s.close} onClick={close} aria-label="Close">
            <CloseIcon />
          </button>
        </header>
        <div className={s.stage} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
          <CardPicture image={image} name={name} className={s.full} />
        </div>
        <footer className={s.tools}>
          <button type="button" className="btn btn-gold" onClick={download} disabled={busy}>
            <DownloadIcon />{busy ? 'Preparing…' : 'Download card'}
          </button>
          <Link className="btn btn-ghost" href={`/ticket?token=${encodeURIComponent(token)}`} onClick={onPass}>
            <QrIcon />Full-screen pass
          </Link>
          {note && <p className={s.note} role="status">{note}</p>}
        </footer>
      </div>
    </dialog>
  );
});
