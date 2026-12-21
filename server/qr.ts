import QRCode from 'qrcode';
import { QR_STYLE } from '../src/lib/cardLayout';
import type { EventInfo } from './emails';

/** The QR image holds only the guest's pass link, never a name or email. */
export const passUrl = (ev: EventInfo, token: string) => `${ev.baseUrl}/ticket?token=${encodeURIComponent(token)}`;
export const qrPng = (url: string) => QRCode.toBuffer(url, { ...QR_STYLE, type: 'png', width: 720 });
