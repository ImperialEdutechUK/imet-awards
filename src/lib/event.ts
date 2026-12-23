/**
 * Public event information. Edit this file to change what the website says.
 * Never put guest, HR or secret data here: everything in this file is public.
 * All times are Sri Lanka Standard Time (Asia/Colombo, UTC+05:30).
 */
export const event = {
  organisation: 'iMET',
  organisationFull: 'Imperial EduTech',
  name: 'Imperial Excellence Awards & Gala 2026',
  title: { top: 'Imperial', main: 'Excellence', sub: 'Awards & Gala', year: '2026' },
  shortName: 'Imperial Excellence',

  startISO: '2027-01-09T18:00:00+05:30',
  endISO: '2027-01-10T00:00:00+05:30',
  // Guests not checked in at the entrance by this time are marked Absent.
  attendanceClosesISO: '2027-01-10T02:00:00+05:30',
  dayText: 'Saturday',
  dateText: '9 January 2027',
  timeText: '6.00 pm – 12.00 am',
  startText: '6.00 pm',
  timezoneText: 'Sri Lanka time (UTC+05:30)',

  ballroom: 'Celestine Ballroom',
  level: 'Level 22',
  venue: 'Cinnamon Life at City of Dreams',
  address: 'No. 01, Justice Akbar Mawatha, Colombo 02',
  city: 'Colombo',
  location: 'Colombo, Sri Lanka',

  tagline: 'Celebrating excellence. Recognising achievement. Inspiring the future.',
  intro:
    'An evening dedicated to honouring the outstanding achievements, dedication and contributions of our people throughout 2026.',
  closing:
    'Join us for an elegant evening of recognition, celebration and unforgettable memories as we honour the people who make iMET exceptional.',
  notes: ['Attendance is mandatory.', 'Please bring your QR ticket for check in.'],
  checkInNote: 'Please bring your QR ticket for check in',

  programme: [
    { heading: 'Arrival and welcome', detail: 'Check in at the reception desk, then the photo wall, as the doors open at 6.00 pm.' },
    { heading: 'Recognition and awards', detail: 'The presentation of the Imperial Excellence Awards 2026.' },
    { heading: 'Dinner and celebration', detail: 'Dinner, good company and a toast to the year.' },
  ],
  programmeNote: 'Full timings will be in the agenda, coming soon.',

  /** The dress code is the evening's colours, announced with the first invitations. */
  dressCode: 'Black, red (burgundy) and gold',
  themeLabel: 'Dress code',
  theme: [
    { name: 'Black', colour: '#000000' },
    { name: 'Red (Burgundy)', colour: '#7d1a26' },
    { name: 'Gold', colour: '#c9a55f' },
  ],

  /**
   * Photos of the hotel and the ballroom, shown below "The details" (made by scripts/venue-photos.py
   * from the hotel's photos in design/venue/; each has a 2x file beside it). Set to null to hide.
   */
  venuePhotos: {
    ballroom: { src: '/venue/ballroom.webp', width: 768, height: 512, alt: 'The Celestine Ballroom dressed for the gala: crystal chandeliers under gold-lit ceiling beams, black-draped tables with burgundy and white flowers, and an Imperial Excellence screen above the stage', label: 'The ballroom', caption: `Celestine Ballroom, Level 22` },
    hotel: { src: '/venue/hotel.webp', width: 392, height: 392, has3x: true, alt: 'Cinnamon Life at City of Dreams on the water in Colombo at dusk', label: 'The hotel', caption: 'Cinnamon Life at City of Dreams' },
  } as { ballroom: VenuePhoto; hotel: VenuePhoto } | null,

  /** The agenda: published closer to the night. Until then the section says it is coming soon. */
  agenda: [] as { time: string; item: string }[],

  /** "Your way to the ballroom", as confirmed with the hotel. */
  route: [
    { icon: 'pin', heading: 'Arrive at Cinnamon Life at City of Dreams', detail: 'Use the main entrance on Level 2. No.\u00a001, Justice Akbar Mawatha, Colombo\u00a002' }, // \u00a0 keeps "No. 01" and "Colombo 02" on one line
    { icon: 'lift', heading: 'Take the lift to Level 22', detail: 'Use Lift Lobby A or Lift Lobby C. Front office staff will help guide you' },
    { icon: 'qr', heading: 'Check in outside the ballroom', detail: 'HR will scan your QR ticket at the entrance and give you your table number' },
    { icon: 'camera', heading: 'Photo wall, then the ballroom', detail: 'Doors to the Celestine Ballroom open at 6.00 pm' },
  ],
  routeNote: '' as string, // optional small note under the route, for example while it is still to be confirmed

  /** The 2026 awards, in the order they appear on the awards pillar. */
  awards: [
    'Star of the Year',
    'Outstanding Leadership Award',
    'Employee of the Year',
    'Rising Star of the Year',
    'Student Support Excellence Award',
    'Academic Instructor of the Year',
    'Academic Excellence Award',
    'Long Service Excellence Award',
    'Digital Transformation Award',
    'Innovation and Technology Excellence Award',
    'Creative Excellence Award',
    'Strategic Impact Award',
    'People’s Choice Award',
    'Team Player of the Year',
    'Outstanding Contribution Award',
    'Team Coordination & Delivery Excellence Award',
    'Culture Champion Award',
    'Emerging Leader Award',
    'Adaptability & Resilience Award',
  ],

  // The crystal opening that guests click through before they see the site.
  curtain: {
    enabled: true,
    oncePerSession: true, // show it once per browser session; set to false to show it on every visit
    hint: 'Enter',
  },

  contactEmail: '', // optional: approved HR or event team address shown in the footer
  seatingPlanUrl: '', // optional: HTTPS link to the approved seating plan, shown to confirmed guests
} as const;

export type EventConfig = typeof event;
export type VenuePhoto = { src: string; width: number; height: number; alt: string; label: string; caption: string; has3x?: boolean };

/** "Celestine Ballroom, Level 22, Cinnamon Life at City of Dreams, Colombo" */
export const venueFull = `${event.ballroom}, ${event.level}, ${event.venue}, ${event.city}`;
