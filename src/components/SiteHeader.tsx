'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { event } from '@/lib/event';
import { Icon, ImetMark } from './Brand';
import s from './chrome.module.css';

type Props = { variant?: 'home' | 'portal'; label?: string };

export function SiteHeader({ variant = 'home', label }: Props) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > (variant === 'home' ? window.innerHeight * 0.6 : 16));
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [variant]);

  return (
    <header className={`${s.header} ${scrolled || variant === 'portal' ? s.solid : ''}`}>
      <div className={`container ${s.bar}`}>
        <Link href="/" className={`${s.brand} ${variant === 'home' && !scrolled ? s.brandHidden : ''}`} aria-label={`${event.name} home`}>
          <ImetMark width={68} decorative />
          <span className={s.brandText}>
            <strong>{event.shortName}</strong>
            <small>{label ?? `${event.title.sub} ${event.title.year}`}</small>
          </span>
        </Link>
        {variant === 'home' ? (
          <>
            <nav className={s.nav} aria-label="Main menu">
              <a href="#details">Details</a>
              <a href="#route">Getting there</a>
              <a href="#awards">Awards</a>
              <a href="#agenda">Agenda</a>
              <a href="#last-year">Last year</a>
            </nav>
            <Link className={`btn btn-ghost btn-sm ${s.cta}`} href="/invite"><Icon name="invite" size={16} />Your invitation</Link>
          </>
        ) : (
          <Link className={`btn btn-ghost btn-sm ${s.cta}`} href="/"><Icon name="back" size={16} />Event website</Link>
        )}
      </div>
    </header>
  );
}
