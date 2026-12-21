/**
 * Builds the photographs for the awards reel on the home page (public/awards/*).
 *
 * Every photo comes from Pexels (free for commercial use, no attribution required:
 * https://www.pexels.com/license/). Each one is graded the same way so the nineteen read as one set
 * on the black page: colour pulled back, blacks deepened, a warm gold cast in the shadows.
 *
 *   node scripts/award-photos.mjs          download, grade and write every photo
 *   node scripts/award-photos.mjs --force  rebuild photos that already exist
 *
 * To change a photo, change its Pexels id below and in src/lib/awardArt.ts, then run the script again.
 */
import { mkdir, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const photos = [
  ['star-of-the-year', 262580, 'Gold trophy cup against warm stage lights'],
  ['outstanding-leadership', 7433898, 'Senior leader presenting to colleagues at a meeting table'],
  ['employee-of-the-year', 8112172, 'Handshake across an office desk with a framed certificate'],
  ['rising-star', 8204406, 'Smiling young professional in a bright office'],
  ['student-support', 5940707, 'Tutor helping a student on a laptop in a library'],
  ['academic-instructor', 8199166, 'Lecturer teaching a class with students raising their hands'],
  ['academic-excellence', 267885, 'Graduates throwing their caps into the sky'],
  ['long-service', 33795954, 'Hourglass of gold sand on a dark surface'],
  ['digital-transformation', 30547618, 'Abstract digital cubes lit in deep red and gold'],
  ['innovation-technology', 6754853, 'Close-up of a circuit board and chip'],
  ['creative-excellence', 36731440, 'Designer sketching in a creative studio'],
  ['strategic-impact', 16222424, 'Two chess kings facing each other on a board'],
  ['peoples-choice', 18238117, 'A full auditorium of people'],
  ['team-player', 6146706, 'A team joining hands over a work table, seen from above'],
  ['outstanding-contribution', 18015265, 'A person with arms raised on a mountain summit'],
  ['team-coordination-delivery', 4623462, 'Colleagues planning a project on a board of sticky notes'],
  ['culture-champion', 8555430, 'Colleagues raising a toast together in the office'],
  ['emerging-leader', 15141536, 'Young professional presenting to a meeting'],
  ['adaptability-resilience', 3077882, 'Climber silhouetted on a cliff against the setting sun'],
];

const outDir = path.join(process.cwd(), 'public', 'awards');
const force = process.argv.includes('--force');
const sizes = [['l', 1600], ['s', 820]];

const exists = (p) => access(p).then(() => true, () => false);

async function fetchPhoto(id) {
  const url = `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=srgb&w=2000`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (award-photos build script)' } });
  if (!res.ok) throw new Error(`Pexels ${id}: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/** The reel's grade: quieter colour, deeper blacks, a warm gold cast. */
async function grade(input, width) {
  const { data, info } = await sharp(input).rotate().resize({ width, withoutEnlargement: true }).toBuffer({ resolveWithObject: true });
  const warm = await sharp({ create: { width: info.width, height: info.height, channels: 3, background: '#6b4a17' } }).png().toBuffer();
  // High-key photographs (white offices, bright skies) are brought down to the set's low key, so
  // every frame sits on the black page like the rest; dark ones are left as they are.
  const { channels } = await sharp(data).greyscale().stats();
  const mean = channels[0].mean / 255;
  const brightness = Math.min(0.92, Math.max(0.5, 0.3 / mean));
  return sharp(data)
    .modulate({ saturation: 0.62, brightness })
    .linear(1.08, -12)
    .composite([{ input: warm, blend: 'soft-light' }])
    .webp({ quality: 74, effort: 6 })
    .toBuffer();
}

await mkdir(outDir, { recursive: true });
for (const [slug, id, subject] of photos) {
  const targets = sizes.map(([suffix]) => path.join(outDir, `${slug}-${suffix}.webp`));
  if (!force && (await Promise.all(targets.map(exists))).every(Boolean)) { console.log(`skip  ${slug}`); continue; }
  const source = await fetchPhoto(id);
  for (const [suffix, width] of sizes) {
    const file = path.join(outDir, `${slug}-${suffix}.webp`);
    await writeFile(file, await grade(source, width));
    await writeFile(`${file}.json`, JSON.stringify({
      prompt: `Origin: Pexels photo ${id} (https://www.pexels.com/photo/${id}/), "${subject}". Pexels licence: free for commercial use, no attribution required. Resized to ${width}px and colour graded by scripts/award-photos.mjs. Not generated.`,
      createdAt: new Date().toISOString(),
    }, null, 2) + '\n');
  }
  console.log(`done  ${slug}`);
}
