/**
 * The photograph behind each award in the home page's awards reel, keyed by the award's name in
 * src/lib/event.ts. Files live in public/awards/<slug>-l.webp (1600px) and -s.webp (820px) and are
 * built by scripts/award-photos.mjs. `focus` is the CSS object-position that keeps the subject in frame.
 */
type Art = { slug: string; focus?: string };

const art: Record<string, Art> = {
  'Star of the Year': { slug: 'star-of-the-year', focus: '50% 70%' },
  'Outstanding Leadership Award': { slug: 'outstanding-leadership', focus: '62% 50%' },
  'Employee of the Year': { slug: 'employee-of-the-year', focus: '60% 40%' },
  'Rising Star of the Year': { slug: 'rising-star', focus: '70% 35%' },
  'Student Support Excellence Award': { slug: 'student-support', focus: '55% 45%' },
  'Academic Instructor of the Year': { slug: 'academic-instructor', focus: '60% 50%' },
  'Academic Excellence Award': { slug: 'academic-excellence', focus: '50% 35%' },
  'Long Service Excellence Award': { slug: 'long-service', focus: '50% 55%' },
  'Digital Transformation Award': { slug: 'digital-transformation' },
  'Innovation and Technology Excellence Award': { slug: 'innovation-technology' },
  'Creative Excellence Award': { slug: 'creative-excellence', focus: '62% 45%' },
  'Strategic Impact Award': { slug: 'strategic-impact', focus: '45% 60%' },
  'People’s Choice Award': { slug: 'peoples-choice' },
  'Team Player of the Year': { slug: 'team-player' },
  'Outstanding Contribution Award': { slug: 'outstanding-contribution', focus: '55% 60%' },
  'Team Coordination & Delivery Excellence Award': { slug: 'team-coordination-delivery', focus: '60% 45%' },
  'Culture Champion Award': { slug: 'culture-champion', focus: '55% 35%' },
  'Emerging Leader Award': { slug: 'emerging-leader', focus: '45% 30%' },
  'Adaptability & Resilience Award': { slug: 'adaptability-resilience', focus: '75% 50%' },
};

export function awardArt(name: string) {
  const a = art[name] ?? art['Star of the Year'];
  return {
    src: `/awards/${a.slug}-l.webp`,
    srcSet: `/awards/${a.slug}-s.webp 820w, /awards/${a.slug}-l.webp 1600w`,
    focus: a.focus ?? '50% 50%',
  };
}

/** "Outstanding Leadership Award" → ["Outstanding Leadership", "Award"]; "Star of the Year" → ["Star", "of the Year"]. */
export function splitAwardName(name: string): [string, string] {
  const ofYear = name.match(/^(.*) (of the Year)$/);
  if (ofYear) return [ofYear[1], ofYear[2]];
  const award = name.match(/^(.*) (Award)$/);
  if (award) return [award[1], award[2]];
  return [name, ''];
}
