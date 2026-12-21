/**
 * The personalised invitation card, as a PDF: the designed card (burgundy velvet, gold frame,
 * confetti and trophy) with the iMET logo, the guest's name and their own QR pass drawn on it.
 * Positions are in src/lib/cardLayout.ts, shared with the card shown on the invitation page. The
 * design is 4380 x 6000 px and the page is 438 x 600 pt, so 1 px = 0.1 pt.
 * The name is real text in Cinzel, the design's typeface, so it is sharp at any size; the logo is a
 * full-resolution picture (scripts/logo.py), so it is sharp too.
 */
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, PDFName, PDFString, rgb, type PDFPage } from 'pdf-lib';
import { CARD } from '../src/lib/cardLayout';
import { asset } from './assets';
import type { EventInfo } from './emails';
import { passUrl, qrPng } from './qr';
import type { Guest } from './store';

const W = CARD.width / 10, H = CARD.height / 10; // points
const px = (v: number) => v / 10; // design pixels to points
const hex = (c: string) => rgb(parseInt(c.slice(1, 3), 16) / 255, parseInt(c.slice(3, 5), 16) / 255, parseInt(c.slice(5, 7), 16) / 255);
const GOLD = hex(CARD.name.color);
const NAME = { cx: px(CARD.cx), baseline: H - px(CARD.name.baseline), size: px(CARD.name.size), maxWidth: px(CARD.name.maxWidth) };
const QR = { x: px(CARD.cx - CARD.qr.size / 2), y: H - px(CARD.qr.top + CARD.qr.size), size: px(CARD.qr.size) };
const WHITE = rgb(1, 1, 1);

function link(doc: PDFDocument, page: PDFPage, url: string, x: number, y: number, w: number, h: number) {
  const annot = doc.context.obj({
    Type: 'Annot', Subtype: 'Link', Rect: [x, y, x + w, y + h], Border: [0, 0, 0],
    A: { Type: 'Action', S: 'URI', URI: PDFString.of(url) },
  });
  const ref = doc.context.register(annot);
  const annots = page.node.lookup(PDFName.of('Annots'));
  if (annots && 'push' in annots) (annots as unknown as { push: (r: unknown) => void }).push(ref);
  else page.node.set(PDFName.of('Annots'), doc.context.obj([ref]));
}

export async function invitationCard(ev: EventInfo, g: Guest): Promise<Buffer> {
  const [template, cinzel, logo, qr] = await Promise.all([
    asset(CARD.template.slice(1), ev.baseUrl),
    asset(CARD.font.slice(1), ev.baseUrl),
    asset(CARD.logo.slice(1), ev.baseUrl),
    qrPng(passUrl(ev, g.token)),
  ]);
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(`Invitation | ${ev.title}`); doc.setAuthor('iMET Imperial EduTech'); doc.setSubject(`Personal invitation for ${g.name}`);
  const font = await doc.embedFont(cinzel, { subset: true });
  const page = doc.addPage([W, H]);
  page.drawImage(await doc.embedJpg(template), { x: 0, y: 0, width: W, height: H });

  // The iMET logo in the card's gold, small, on the trophy's pedestal at the bottom right.
  const mark = await doc.embedPng(logo);
  const logoW = px(CARD.logoBox.width), logoH = logoW * (mark.height / mark.width);
  page.drawImage(mark, { x: px(CARD.logoBox.cx) - logoW / 2, y: H - px(CARD.logoBox.top) - logoH, width: logoW, height: logoH });

  // The guest's name, as in the design: Cinzel sets the first letters as capitals and the rest as
  // small capitals. Long names shrink to stay inside the gold frame.
  const name = g.name.trim() || 'Guest';
  let size = NAME.size;
  while (font.widthOfTextAtSize(name, size) > NAME.maxWidth && size > 12) size -= 0.5;
  const width = font.widthOfTextAtSize(name, size);
  page.drawText(name, { x: NAME.cx - width / 2, y: NAME.baseline, size, font, color: GOLD });

  // Their own QR pass on a white plate, which HR scans at the entrance; the plate also links to
  // their invitation page.
  // A rounded white plate: the SVG path is drawn from its top-left corner, with y running down.
  const r = px(CARD.qr.radius), q = QR.size;
  page.drawSvgPath(`M ${r} 0 H ${q - r} A ${r} ${r} 0 0 1 ${q} ${r} V ${q - r} A ${r} ${r} 0 0 1 ${q - r} ${q} H ${r} A ${r} ${r} 0 0 1 0 ${q - r} V ${r} A ${r} ${r} 0 0 1 ${r} 0 Z`,
    { x: QR.x, y: QR.y + q, color: WHITE });
  const inset = px(CARD.qr.inset);
  page.drawImage(await doc.embedPng(qr), { x: QR.x + inset, y: QR.y + inset, width: QR.size - inset * 2, height: QR.size - inset * 2 });
  link(doc, page, `${ev.baseUrl}/invite?token=${encodeURIComponent(g.token)}`, QR.x, QR.y, QR.size, QR.size);

  return Buffer.from(await doc.save());
}

export const cardFilename = (g: Guest) => `Invitation - ${g.name.replace(/[^\w .-]+/g, '').trim() || 'Guest'}.pdf`;
