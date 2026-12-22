import { event, type VenuePhoto } from '@/lib/event';
import s from './home.module.css';

const scaled = (src: string, n: number) => src.replace(/\.(\w+)$/, `@${n}x.$1`);

function Photo({ photo, className, sizes }: { photo: VenuePhoto; className: string; sizes: string }) {
  return (
    <figure className={`${s.venuePhoto} ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo.src} srcSet={[1, 2, ...(photo.has3x ? [3] : [])].map((n) => `${n === 1 ? photo.src : scaled(photo.src, n)} ${photo.width * n}w`).join(', ')} sizes={sizes}
        width={photo.width} height={photo.height} alt={photo.alt} loading="lazy" decoding="async" />
      <figcaption>
        <span className="caps">{photo.label}</span>
        <span className={s.venueCaption}>{photo.caption}</span>
      </figcaption>
    </figure>
  );
}

/*
 * "The venue": the Celestine Ballroom large, and beside it the heading, the address and the hotel.
 * Each photo is never shown wider than its file holds sharply (the hotel's is small).
 */
export function VenuePhotos() {
  const photos = event.venuePhotos;
  if (!photos) return null;
  return (
    <section className={`${s.section} ${s.venue}`} id="venue" aria-labelledby="venue-title">
      <div className={`container ${s.venueGrid}`}>
        <Photo photo={photos.ballroom} className={s.venueBallroom} sizes="(max-width: 860px) calc(100vw - 40px), 768px" />
        <div className={s.venueSide}>
          <div>
            <h2 id="venue-title" className={s.heading}>The venue</h2>
            <p className={s.body}>{event.venue}, {event.address}. The {event.ballroom} is on {event.level}.</p>
          </div>
          <Photo photo={photos.hotel} className={s.venueHotel} sizes="(max-width: 860px) calc(100vw - 40px), 392px" />
        </div>
      </div>
    </section>
  );
}
