'use client';

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { event } from '@/lib/event';
import { ImetMark, Lockup } from './Brand';
import s from './curtain.module.css';

/** True once the intro has opened enough for the page behind it to start its own entrance. */
const IntroContext = createContext(true);
export const useIntroRevealed = () => useContext(IntroContext);

const KEY = 'imet-curtain';
type Stage = 'pending' | 'closed' | 'opening' | 'gone';

// Milliseconds after the click: the page starts its entrance, then the intro is removed.
const REVEAL_AT = 650, DONE_AT = 1500;

/**
 * The opening, as the welcome pillar at the ballroom door: the iMET mark and the title in gold on
 * black, the crystal cluster lit in the corner, and one button to enter. On entering, the light
 * flares across the crystals, the title lifts away and the black opens onto the site.
 */
export function CurtainIntro({ children }: { children: ReactNode }) {
  const enabled = event.curtain.enabled;
  const [stage, setStage] = useState<Stage>(enabled ? 'pending' : 'gone');
  const [revealed, setRevealed] = useState(!enabled);
  const timers = useRef<number[]>([]);

  // Decide once, in the browser, whether this visitor sees the intro.
  useEffect(() => {
    if (!enabled) return;
    let seen = false;
    try { seen = event.curtain.oncePerSession && window.sessionStorage.getItem(KEY) === '1'; } catch { /* storage unavailable */ }
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (seen || reducedMotion) { setStage('gone'); setRevealed(true); } else { setStage('closed'); }
  }, [enabled]);

  // Tell the page which state the intro is in (used for scroll lock and paused entrances).
  useEffect(() => {
    if (stage === 'pending') return;
    document.documentElement.dataset.curtain = stage === 'gone' ? 'open' : stage;
  }, [stage]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const active = stage === 'closed' || stage === 'opening';
  const open = () => {
    if (stage !== 'closed') return;
    setStage('opening');
    timers.current.push(
      window.setTimeout(() => setRevealed(true), REVEAL_AT),
      window.setTimeout(() => {
        if (event.curtain.oncePerSession) { try { window.sessionStorage.setItem(KEY, '1'); } catch { /* storage unavailable */ } }
        setStage('gone');
      }, DONE_AT),
    );
  };

  return (
    <IntroContext.Provider value={revealed}>
      <div inert={active}>{children}</div>
      {stage !== 'gone' && (
        <button
          type="button"
          data-intro-curtain=""
          className={`${s.intro} ${stage === 'opening' ? s.opening : ''}`}
          onClick={open}
          aria-label={`${event.curtain.hint} the ${event.name} website`}
        >
          <span className={s.crystals} aria-hidden="true">
            <img src="/brand/crystals-corner.webp" width={660} height={1120} alt="" />
            <span className={s.flare} />
          </span>
          <span className={s.content} aria-hidden="true">
            <ImetMark width={118} decorative className={s.mark} />
            <span className={s.welcome}>Welcome to</span>
            <Lockup as="span" size="clamp(24px, 4vw, 52px)" className={s.lockup} />
            <span className={s.when}>{event.dayText} {event.dateText}</span>
            <span className={s.where}>{event.ballroom}</span>
            <span className={s.venue}><span>{event.level}</span><span className={s.sep}> ◆ </span><span>{event.venue}</span></span>
            <span className={s.hint}>{event.curtain.hint}</span>
          </span>
        </button>
      )}
    </IntroContext.Provider>
  );
}
