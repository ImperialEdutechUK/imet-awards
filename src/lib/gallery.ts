/**
 * Photographs from the Imperial Excellence Awards & Gala 2025, shown on the home page.
 * Files live in public/gallery/2025 as <id>-l.webp (1400 px) and <id>-s.webp (720 px).
 * Photography: Candid Essence.
 */
export type Photo = { id: string; alt: string; caption?: string; portrait?: boolean };

/** The scattered wall: the evening's big moments. */
export const wall: Photo[] = [
  { id: '001', alt: 'The iMET team together in front of the Imperial Excellence 2025 backdrop', caption: 'The whole team, 2025' },
  { id: '036', alt: 'A guest lighting the traditional brass oil lamp to open the evening', caption: 'Lighting the lamp' },
  { id: '092', alt: 'A dancer in an emerald gown performing under bright stage lights', portrait: true },
  { id: '057', alt: 'The Rising Star of the Year award being presented on stage', caption: 'Rising Star of the Year' },
  { id: '095', alt: 'The Employee of the Year winner receiving a trophy and prize cheque', caption: 'Employee of the Year' },
  { id: '145', alt: 'A guest in a red gown dancing in front of the stage lights' },
  { id: '107', alt: 'A group of colleagues striking playful poses on the red carpet' },
  { id: '162', alt: 'A guest dancing through stage smoke', caption: 'On the dance floor' },
  { id: '157', alt: 'Two colleagues sharing a joyful hug on stage' },
  { id: '173', alt: 'Guests dancing under warm yellow lights' },
  { id: '059', alt: 'The Student Support Excellence award being presented on stage', caption: 'Student Support Excellence' },
];

/** The moving ribbon: the room, the tables and the smaller moments. */
export const ribbon: Photo[] = [
  { id: '014', alt: 'A dinner table set with patterned linen and glassware' },
  { id: '101', alt: 'Two colleagues laughing together' },
  { id: '142', alt: 'Colleagues taking a group selfie' },
  { id: '088', alt: "The People's Choice award being presented" },
  { id: '182', alt: 'Imperial Excellence trophies on a table', portrait: true },
  { id: '166', alt: 'Guests celebrating on a crowded dance floor' },
  { id: '128', alt: 'A dish from the evening buffet' },
  { id: '151', alt: 'Guests laughing on stage in front of the backdrop' },
  { id: '179', alt: 'A guest in a red gown at the photo wall', portrait: true },
  { id: '172', alt: 'Guests dancing and cheering' },
  { id: '071', alt: 'Guests smiling at their dinner table' },
  { id: '086', alt: 'A guest speaking into a microphone at a table' },
];

export const src = (p: Photo, size: 'l' | 's') => `/gallery/2025/${p.id}-${size}.webp`;
export const srcSet = (p: Photo) => `${src(p, 's')} 720w, ${src(p, 'l')} 1400w`;
