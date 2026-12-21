'use client';

import Link from 'next/link';
import { motion } from 'motion/react';
import { event } from '@/lib/event';
import { Hairlines, Icon, ImetMark, Lockup } from './Brand';
import { CalendarButton } from './CalendarButton';
import { useIntroRevealed } from './CurtainIntro';
import s from './home.module.css';

const ease = [0.16, 1, 0.3, 1] as const;
const group = { hidden: {}, show: { transition: { staggerChildren: 0.11, delayChildren: 0.25 } } };
const rise = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0, transition: { duration: 1, ease } } };
const light = { hidden: { opacity: 0, scale: 1.06 }, show: { opacity: 1, scale: 1, transition: { duration: 2.2, ease } } };

/** The opening screen: the ballroom's main LED wall, set at hand size. */
export function Hero() {
  const revealed = useIntroRevealed(); // waits for the crystal intro

  return (
    <section className={s.hero} aria-labelledby="hero-title">
      <motion.div className={s.crystals} variants={light} initial="hidden" animate={revealed ? 'show' : 'hidden'} aria-hidden="true">
        <picture>
          <source media="(max-width: 860px)" srcSet="/brand/crystals-corner.webp" width={660} height={1120} />
          <img src="/brand/crystals-wall.webp" width={1080} height={1500} alt="" fetchPriority="high" />
        </picture>
        <span className={s.glint} />
      </motion.div>
      <Hairlines className={s.heroLines} />

      <motion.div className={s.heroText} variants={group} initial="hidden" animate={revealed ? 'show' : 'hidden'}>
        <motion.div variants={rise}><ImetMark width={132} className={s.heroMark} /></motion.div>
        <motion.div variants={rise}><Lockup as="h1" id="hero-title" size="clamp(30px, 4.4vw, 72px)" /></motion.div>

        <motion.dl className={s.heroFacts} variants={rise}>
          <div>
            <dt className="visually-hidden">Date and time</dt>
            <dd><span>{event.dayText} {event.dateText}</span><span className={s.dot} aria-hidden="true" /><span>From {event.startText}</span></dd>
          </div>
          <div>
            <dt className="visually-hidden">Venue</dt>
            <dd><span>{event.ballroom}</span><span className={s.diamond} aria-hidden="true" /><span>{event.venue}, {event.city}</span></dd>
          </div>
        </motion.dl>

        <motion.div className={s.heroActions} variants={rise}>
          <Link href="/invite" className="btn btn-gold"><Icon name="invite" size={20} />Open your invitation</Link>
          <CalendarButton />
        </motion.div>
      </motion.div>
    </section>
  );
}
