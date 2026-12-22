'use client';

import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { awardArt, splitAwardName } from '@/lib/awardArt';
import { event } from '@/lib/event';
import r from './awardsReel.module.css';

const HOLD_MS = 5200; // how long each award stays on the wall
const ease = [0.16, 1, 0.3, 1] as const;

/**
 * Shrinks the award's name only if its longest word is wider than the wall, so a long word such as
 * TRANSFORMATION is never cut off on a phone (or under a larger text setting). Names that fit keep
 * their size from the stylesheet.
 */
function fitName(el: HTMLElement) {
  el.style.fontSize = '';
  const room = el.clientWidth;
  let widest = 0;
  el.querySelectorAll<HTMLElement>(`.${r.wordInner}`).forEach((w) => { widest = Math.max(widest, w.offsetWidth); });
  if (room > 0 && widest > room) el.style.fontSize = `${(parseFloat(getComputedStyle(el).fontSize) * room / widest) * 0.97}px`;
}

/**
 * The awards reel: the nineteen 2026 awards cycle across the section like the ballroom's LED wall,
 * each name set in big gold capitals over a photograph that suits it, across the full width of the
 * section. Hovering holds it; it runs only while on screen. Under reduced motion the
 * names change by a fade with no movement. Screen readers get the whole list at once instead.
 */
export function AwardsReel() {
  const awards = event.awards;
  const total = awards.length;
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const [inView, setInView] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  const reel = useRef<HTMLDivElement>(null);
  const nameEl = useRef<HTMLElement | null>(null);

  // Fit again when the width changes or the web font arrives, since either changes the words' widths.
  useEffect(() => {
    const refit = () => { if (nameEl.current) fitName(nameEl.current); };
    window.addEventListener('resize', refit);
    document.fonts?.ready.then(refit);
    document.fonts?.addEventListener('loadingdone', refit);
    return () => { window.removeEventListener('resize', refit); document.fonts?.removeEventListener('loadingdone', refit); };
  }, []);

  useEffect(() => {
    const el = reel.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    const onVis = () => setPageVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVis);
    return () => { io.disconnect(); document.removeEventListener('visibilitychange', onVis); };
  }, []);

  // Warm the next photograph so the change never waits on the network.
  useEffect(() => {
    const next = awardArt(awards[(index + 1) % total]);
    const img = new Image();
    img.srcset = next.srcSet;
    img.sizes = '(max-width: 1240px) 100vw, 1200px';
    img.src = next.src;
  }, [index, awards, total]);

  const go = useCallback((to: number) => setIndex(((to % total) + total) % total), [total]);
  const running = !held && inView && pageVisible;

  // The clock: each award holds for HOLD_MS of running time. Pausing keeps the time already spent,
  // so a hover or a scroll away resumes where it stopped; a new award starts afresh.
  const spent = useRef(0);
  useEffect(() => { spent.current = 0; }, [index]);
  useEffect(() => {
    if (!running) return;
    const start = performance.now() - spent.current;
    const id = window.setTimeout(() => go(index + 1), Math.max(0, HOLD_MS - spent.current));
    return () => { window.clearTimeout(id); spent.current = performance.now() - start; };
  }, [running, index, go]);

  const name = awards[index];
  const [main, tail] = splitAwardName(name);
  const art = awardArt(name);
  const long = main.length > 24;

  return (
    <div
      ref={reel}
      className={r.reel}
      role="region"
      aria-label={`The ${event.title.year} awards`}
    >
      <ul className="visually-hidden">
        {awards.map((award) => <li key={award}>{award}</li>)}
      </ul>
      <div
        className={r.stage}
        aria-hidden="true"
        onPointerEnter={(e) => e.pointerType === 'mouse' && setHeld(true)}
        onPointerLeave={() => setHeld(false)}
      >
        <div className={r.photos}>
          <AnimatePresence initial={false}>
            <motion.div
              key={name}
              className={r.photo}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: reduce ? 0.3 : 0.9, ease: 'easeOut' } }}
              transition={{ duration: reduce ? 0.3 : 1.1, ease: 'easeOut' }}
            >
              <motion.img
                src={art.src}
                srcSet={art.srcSet}
                sizes="(max-width: 1240px) 100vw, 1200px"
                alt=""
                decoding="async"
                style={{ objectPosition: art.focus }}
                initial={reduce ? false : { scale: 1.12 }}
                animate={{ scale: 1 }}
                transition={{ duration: (HOLD_MS + 1600) / 1000, ease: [0.2, 0.6, 0.35, 1] }}
              />
              {!reduce && <span className={r.glint} />}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className={r.caption}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.p
              key={name}
              ref={(el: HTMLParagraphElement | null) => { if (el) { nameEl.current = el; fitName(el); } }}
              className={`${r.name} ${long ? r.long : ''}`}
              initial="hidden"
              animate="show"
              exit="gone"
              variants={{
                hidden: {},
                show: { transition: { staggerChildren: reduce ? 0 : 0.07, delayChildren: reduce ? 0 : 0.15 } },
                gone: { opacity: 0, y: reduce ? 0 : -14, transition: { duration: 0.28, ease: 'easeIn' } },
              }}
            >
              {main.split(' ').map((word, i) => (
                <Fragment key={`${word}-${i}`}>
                {i > 0 && ' '}
                <span className={r.word}>
                  <motion.span
                    className={r.wordInner}
                    variants={{
                      hidden: reduce ? { opacity: 0 } : { y: '108%' },
                      show: reduce ? { opacity: 1, transition: { duration: 0.3 } } : { y: '0%', transition: { duration: 0.95, ease } },
                    }}
                  >
                    {word}
                  </motion.span>
                </span>
                </Fragment>
              ))}
              {tail && (
                <motion.span
                  className={r.tail}
                  variants={{
                    hidden: { opacity: 0, letterSpacing: reduce ? '0.42em' : '0.7em' },
                    show: { opacity: 1, letterSpacing: '0.42em', transition: { duration: 1.1, ease, delay: reduce ? 0 : 0.35 } },
                  }}
                >
                  {tail}
                </motion.span>
              )}
            </motion.p>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
