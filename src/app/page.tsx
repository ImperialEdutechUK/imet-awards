import Link from 'next/link';
import { Countdown } from '@/components/Countdown';
import { Agenda } from '@/components/Agenda';
import { AwardsReel } from '@/components/AwardsReel';
import { CurtainIntro } from '@/components/CurtainIntro';
import { EventDetails } from '@/components/EventDetails';
import { Hero } from '@/components/Hero';
import { Hairlines, Icon, ImetMark, Lockup } from '@/components/Brand';
import { PastGala } from '@/components/PastGala';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { VenuePhotos } from '@/components/VenuePhotos';
import { WinnersSection } from '@/components/WinnersSection';
import s from '@/components/home.module.css';
import { event } from '@/lib/event';

export default function HomePage() {
  return (
    <CurtainIntro>
      <SiteHeader />
      <main>
        <Hero />

        <section className={s.count} aria-labelledby="count-title">
          <div className={`container ${s.countInner}`}>
            <div>
              <h2 id="count-title" className="caps">Until the doors open</h2>
              <p className={s.countCaption}>{event.dayText} {event.dateText}, {event.startText} Sri Lanka time</p>
            </div>
            <Countdown />
          </div>
        </section>

        {/* Appears only after HR publishes the winners from the staff dashboard. */}
        <WinnersSection />

        <EventDetails />

        {/* The hotel and the ballroom in photos, once they are added to event.venuePhotos. */}
        <VenuePhotos />

        <section className={s.section} id="route" aria-labelledby="route-title">
          <div className={`container ${s.routeGrid}`}>
            <div className={s.sign} aria-hidden="true">
              <Icon name="arrow" size={120} className={s.signArrow} />
              <p className={s.signName}>{event.ballroom.split(' ').map((w) => <span key={w}>{w}</span>)}</p>
              <p className={s.signLevel}>{event.level}</p>
            </div>
            <div>
              <h2 id="route-title" className={s.heading}>Your way to the ballroom</h2>
              <ol className={s.route}>
                {event.route.map((step) => (
                  <li key={step.heading}>
                    <span className={s.ring}><Icon name={step.icon} size={26} /></span>
                    <div>
                      <h3>{step.heading}</h3>
                      <p>{step.detail}</p>
                    </div>
                  </li>
                ))}
              </ol>
              {event.routeNote && <p className={`caps ${s.routeNote}`}>{event.routeNote}</p>}
            </div>
          </div>
        </section>

        <section className={`${s.section} ${s.awardsSection}`} id="awards" aria-labelledby="awards-title">
          <Hairlines className={s.awardsLines} />
          <div className="container">
            <div className={s.awardsHead}>
              <Lockup size="clamp(18px, 1.9vw, 28px)" className={s.awardsLockup} />
              <div>
                <h2 id="awards-title" className={`caps ${s.awardsTitle}`}>The {event.title.year} awards</h2>
                <p className={s.body}>
                  {event.awards.length} awards will be presented on the night, for the people behind iMET&rsquo;s best work of {event.title.year}.
                  The winners are announced on stage, and listed here after the evening.
                </p>
              </div>
            </div>
            <AwardsReel />
          </div>
        </section>

        <section className={s.section} id="evening" aria-labelledby="evening-title">
          <div className="container">
            <div className={s.eveningHead}>
              <h2 id="evening-title" className={s.heading}>An evening in honour of our people</h2>
              <div>
                <p className={s.lead}>{event.intro}</p>
                <p className={s.body}>{event.closing}</p>
              </div>
            </div>
            <ol className={s.steps}>
              {event.programme.map((item) => (
                <li key={item.heading}>
                  <h3>{item.heading}</h3>
                  <p>{item.detail}</p>
                </li>
              ))}
            </ol>
            <p className={`caps ${s.stepsNote}`}>{event.programmeNote}</p>
          </div>
        </section>

        <Agenda />

        {/* Last year's gala in pictures, to set the scene for this one. */}
        <PastGala />

        <section className={`${s.section} ${s.invite}`} aria-labelledby="invite-title">
          <div className={`container ${s.inviteInner}`}>
            <div>
              <h2 id="invite-title" className={s.heading}>Your invitation</h2>
              <p className={s.body}>
                Each guest receives a personal invitation card with a QR ticket by email from HR. You can also open it here with the email address
                it was sent to. Please bring it on the evening, on your phone or printed: HR will scan it at the reception desk on {event.level} and give
                you your table number.
              </p>
            </div>
            <Link href="/invite" className="btn btn-gold"><Icon name="invite" size={20} />Open your invitation</Link>
          </div>
        </section>

        <section className={s.close} aria-label="Closing">
          <img className={s.closeCrystals} src="/brand/crystals-corner.webp" width={660} height={1120} alt="" loading="lazy" decoding="async" />
          <div className={`container ${s.closeInner}`}>
            <p className={s.closeDay}>{event.dayText}</p>
            <p className={s.closeDate}>{event.dateText}</p>
            <p className={s.closeWhere}><span>From {event.startText}</span> <span className={s.diamond} aria-hidden="true" /> <span>{event.ballroom}, {event.level}</span></p>
            <ImetMark width={150} className={s.closeMark} />
          </div>
        </section>
      </main>
      <SiteFooter />
    </CurtainIntro>
  );
}
