'use client';

import { motion, useScroll, useTransform, type MotionValue } from 'motion/react';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { event } from '@/lib/event';
import { ribbon, src, srcSet, wall, type Photo } from '@/lib/gallery';
import s from './gallery.module.css';

/*
 * Where each print sits on the wall (desktop), as percentages of the stage, with its tilt,
 * how fast it drifts against the scroll, and the colour of its mat.
 */
type Spot = { x: number; y: number; w: number; tilt: number; drift: number; mat: 'gold' | 'wine' | 'champagne' | 'crimson' | 'night'; z: number };
const SPOTS: Spot[] = [
  { x: 2, y: 2, w: 31, tilt: -4, drift: 0.5, mat: 'gold', z: 3 },        // the whole team
  { x: 36, y: 0, w: 24, tilt: 3, drift: 1.1, mat: 'wine', z: 2 },        // lamp
  { x: 63, y: 3, w: 13, tilt: -3, drift: 0.35, mat: 'champagne', z: 4 }, // dancer (portrait)
  { x: 79, y: 7, w: 19, tilt: 5, drift: 0.8, mat: 'crimson', z: 3 },     // rising star
  { x: 21, y: 31, w: 29, tilt: 2, drift: 0.9, mat: 'champagne', z: 5 },  // employee of the year
  { x: 53, y: 33, w: 25, tilt: -5, drift: 0.45, mat: 'gold', z: 4 },     // dancing in red
  { x: 0, y: 41, w: 20, tilt: 6, drift: 1.2, mat: 'crimson', z: 2 },     // red carpet group
  { x: 57, y: 65, w: 24, tilt: 4, drift: 0.7, mat: 'wine', z: 3 },       // smoke dance
  { x: 31, y: 63, w: 23, tilt: -3, drift: 1, mat: 'gold', z: 4 },        // hug
  { x: 80, y: 40, w: 18, tilt: -7, drift: 0.55, mat: 'night', z: 5 },    // yellow lights
  { x: 5, y: 67, w: 23, tilt: -2, drift: 0.8, mat: 'champagne', z: 3 },  // student support
];

const ALL = [...wall, ...ribbon];

function Print({ photo, spot, index, progress, still, onOpen }: {
  photo: Photo; spot: Spot; index: number; progress: MotionValue<number>; still: boolean; onOpen: (i: number) => void;
}) {
  // Each print drifts at its own speed as the section scrolls past, and straightens slightly on the way.
  const y = useTransform(progress, [0, 1], still ? [0, 0] : [spot.drift * 90, spot.drift * -90]);
  const rotate = useTransform(progress, [0, 0.5, 1], still ? [spot.tilt, spot.tilt, spot.tilt] : [spot.tilt * 1.7, spot.tilt, spot.tilt * 0.6]);
  return (
    <motion.figure
      className={`${s.spot} ${photo.portrait ? s.tall : ''}`}
      style={{ '--x': `${spot.x}%`, '--y': `${spot.y}%`, '--w': `${spot.w}%`, '--tilt': `${spot.tilt}deg`, zIndex: spot.z, y, rotate } as unknown as CSSProperties}
    >
      <button type="button" className={`${s.print} ${s[spot.mat]}`} onClick={() => onOpen(index)} aria-label={`Enlarge: ${photo.alt}`}>
        <img src={src(photo, 's')} srcSet={srcSet(photo)} sizes="(max-width: 760px) 46vw, 34vw"
          width={photo.portrait ? 480 : 720} height={photo.portrait ? 720 : 480} alt={photo.alt} loading="lazy" decoding="async" />
      </button>
      {photo.caption && <figcaption className={s.label}>{photo.caption}</figcaption>}
    </motion.figure>
  );
}

/** "2025, in pictures": last year's gala as a wall of tilted, framed prints and a moving ribbon. */
export function PastGala() {
  const stage = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  // On phones the wall is a simple two-column grid, so the prints stay put rather than drift into each other;
  // visitors who ask for less motion get a still wall too. Decided after mount, so the server's HTML and the
  // first client render match (reading the motion preference during render caused a hydration error).
  const [still, setStill] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 760px), (prefers-reduced-motion: reduce)');
    const update = () => setStill(mq.matches);
    update(); mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  const { scrollYProgress } = useScroll({ target: stage, offset: ['start end', 'end start'] });
  const [open, setOpen] = useState<number | null>(null);

  const show = useCallback((i: number) => { setOpen(i); dialog.current?.showModal(); }, []);
  const step = useCallback((d: number) => setOpen((i) => (i == null ? i : (i + d + ALL.length) % ALL.length)), []);
  useEffect(() => {
    const el = dialog.current; if (!el) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); };
    const closed = () => setOpen(null);
    el.addEventListener('keydown', key); el.addEventListener('close', closed);
    return () => { el.removeEventListener('keydown', key); el.removeEventListener('close', closed); };
  }, [step]);

  const current = open == null ? null : ALL[open];
  const loop = [...ribbon, ...ribbon]; // doubled so the ribbon scrolls without a seam

  return (
    <section className={s.past} id="last-year" aria-labelledby="past-title">
      <div className={`container ${s.head}`}>
        <h2 id="past-title" className={s.title}>
          <span>Last year,</span> <em>the room lit up.</em>
        </h2>
        <p className={s.intro}>
          The Imperial Excellence Awards &amp; Gala 2025 in pictures: the lamp lighting, the winners, the dancing.
          On {event.dateText}, the doors open again.
        </p>
      </div>

      <div ref={stage} className={s.stage}>
        {wall.map((photo, i) => (
          <Print key={photo.id} photo={photo} spot={SPOTS[i % SPOTS.length]} index={i} progress={scrollYProgress} still={still} onOpen={show} />
        ))}
      </div>

      <div className={s.ribbonBand} aria-label="More photographs from 2025">
        <ul className={`${s.ribbon} ${still ? s.ribbonStill : ''}`}>
          {loop.map((photo, i) => {
            const real = i < ribbon.length;
            return (
              <li key={`${photo.id}-${i}`} aria-hidden={real ? undefined : true} className={photo.portrait ? s.tall : ''}>
                <button type="button" tabIndex={real ? 0 : -1} onClick={() => show(wall.length + (i % ribbon.length))} aria-label={`Enlarge: ${photo.alt}`}>
                  <img src={src(photo, 's')} width={photo.portrait ? 240 : 360} height={photo.portrait ? 360 : 240} alt={real ? photo.alt : ''} loading="lazy" decoding="async" />
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <p className={`container ${s.credit}`}>Photography by Candid Essence. Tap any photo to see it larger.</p>

      <dialog ref={dialog} className={s.viewer} aria-label="Photo viewer" onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}>
        {current && (
          <figure>
            <img src={src(current, 'l')} alt={current.alt} />
            <figcaption>
              <span>{current.caption ?? current.alt}</span>
              <span className={s.count}>{(open ?? 0) + 1} of {ALL.length}</span>
            </figcaption>
          </figure>
        )}
        <div className={s.viewerControls}>
          <button type="button" onClick={() => step(-1)} aria-label="Previous photo">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          </button>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
          <button type="button" onClick={() => step(1)} aria-label="Next photo">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
          </button>
        </div>
      </dialog>
    </section>
  );
}
