/**
 * Where things sit on the personalised invitation card, in the design's pixels (4380 x 6000, top-left
 * origin). Shared by the PDF (server/card.ts) and the card drawn on the invitation page
 * (src/components/InvitationCard.tsx), so the two always match.
 *
 * public/email/invitation-template.jpg is the design with its sample name, seat label, QR, bottom
 * caption and "Imperial EduTech requests the honor of your presence at our" removed, its content
 * spread down the card and its date, time and venue set again (6.00 pm, the Celestine Ballroom).
 * Made by scripts/card-template.py from design/invitation-card-design.jpg.
 */
export const CARD = {
  width: 4380,
  height: 6000,
  template: '/email/invitation-template.jpg',
  logo: '/email/imet-logo-gold.png',
  font: '/email/fonts/cinzel-latin-700-normal.woff',
  /** The design's centre line: its frame runs from 220 to 4207 px. */
  cx: 2214,
  /**
   * The guest's name, in Cinzel and the design's gold, centred with its letters standing on the
   * baseline, under "This invitation is for" in the spread layout. Long names shrink to fit.
   */
  name: { baseline: 2432, size: 318, maxWidth: 3300, color: '#e9bc6b' },
  /**
   * The iMET logo (2025 x 966), small, on the front of the trophy's pedestal at the bottom right, like
   * an engraved plaque. cx is the middle of the pedestal's visible front (3745 to 4185 px).
   */
  logoBox: { width: 330, cx: 3965, top: 5171 },
  /**
   * The white QR plate, 1660 px with rounded corners (the design's square was 807), between the venue
   * (ending at 3831 px) and the inside of the frame (5900 px). The code sits 84 px inside it.
   */
  qr: { size: 1660, top: 4041, inset: 84, radius: 120 },
} as const;

/** The QR code's own settings, the same on the card, the PDF and the full-screen pass. */
export const QR_STYLE = { errorCorrectionLevel: 'M', margin: 2, color: { dark: '#2a1012', light: '#ffffff' } } as const;
