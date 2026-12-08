import { referenceDesign } from './passDesign.js';

export const PREVIEW_ASPECT = 1.414;
export const PREVIEW_DRAFT_VERSION = 1;
// Keep existing layout keys compatible while matching the app's Anton typography.
export const PREVIEW_FONTS = { display: 'PassAnton, sans-serif', sans: 'PassAnton, sans-serif', serif: 'PassAnton, sans-serif' };
const number = (value, fallback, min, max) => Number.isFinite(Number(value)) ? Math.min(max, Math.max(min, Number(value))) : fallback;
const color = (value, fallback) => /^#[a-f0-9]{6}$/i.test(value || '') ? value : fallback;
const box = (id, type, name, x, y, width, height, extra = {}) => ({
  id, type, name, x, y, width, height, visible: true, color: '#111111', font: 'display', fontSize: 4,
  labelSize: 2.2, label: '', text: '', lineHeight: 1.15, align: 'left', bold: true, ...extra,
});

// Percent coordinates refer to the canvas, never to another element. Changing
// declaration size therefore cannot move the details, photo, QR or header.
export function referencePreviewLayout(kind) {
  const reference = referenceDesign(kind);
  return { version: PREVIEW_DRAFT_VERSION, elements: [
    box('heading', 'text', 'Heading', 12, 22, 76, 10, { text: reference.title, fontSize: 6.5, align: 'center', visible: false }),
    box('mi', 'field', 'MI number', 10.4, 36.0, 51, 5.5, { label: 'MI NUMBER', text: 'MI-ABC-XXXX', fontSize: 4.0 }),
    box('name', 'field', 'Name', 10.4, 43.4, 51, 5.5, { label: 'NAME', text: 'YOG SONAWANE', fontSize: 4.1 }),
    box('gender', 'field', 'Gender', 10.4, 50.8, 22, 5.5, { label: 'GENDER', text: 'MALE', fontSize: 3.8 }),
    box('phone', 'field', 'Phone', 35, 50.8, 26, 5.5, { label: 'PHONE', text: '9999999999', fontSize: 3.8 }),
    box('college', 'field', 'College', 10.4, 57.1, 51, 5.5, { label: 'COLLEGE', text: 'IIT BOMBAY', fontSize: 3.8 }),
    box('email', 'field', 'Email', 10.4, 63, 51, 5, { label: 'EMAIL', text: 'yogsonawane@moodi.org', fontSize: 3.2 }),
    box('photo', 'photo', 'Photo', 64.8, 34.2, 24, 24 / PREVIEW_ASPECT, { background: '#d9d9d9', square: true }),
    box('qr', 'qr', 'QR', 64.8, 51.8, 24, 24 / PREVIEW_ASPECT, { background: '#d9d9d9', square: true, placeholder: true }),
    box('declaration', 'declaration', 'Declaration', 8, 69.2, 84, 16.8, { label: 'DECLARATION:', text: reference.declaration,
      font: 'sans', fontSize: 1.7, labelSize: 2.7, lineHeight: 1.18 }),
    box('note', 'text', 'Footer note', 15, 89, 70, 3, { text: '*POSSESSION OF THIS PASS IMPLIES ACCEPTANCE OF THE ABOVE DECLARATION',
      font: 'sans', fontSize: 1.05, align: 'center', bold: false }),
  ] };
}

export function updatePreviewElement(layout, id, patch) {
  return { ...layout, elements: layout.elements.map((element) => {
    if (element.id !== id) return element;
    const next = { ...element, ...patch };
    next.width = number(next.width, element.width, 2, 100);
    next.height = next.square ? next.width / PREVIEW_ASPECT : number(next.height, element.height, 1, 100);
    next.x = number(next.x, element.x, 0, 100 - next.width);
    next.y = number(next.y, element.y, 0, 100 - next.height);
    next.fontSize = number(next.fontSize, element.fontSize, .8, 14);
    next.labelSize = number(next.labelSize, element.labelSize, .8, 10);
    next.lineHeight = number(next.lineHeight, element.lineHeight, 1, 2);
    next.color = color(next.color, element.color);
    next.background = color(next.background, element.background || '#d9d9d9');
    next.text = String(next.text ?? '').slice(0, 3000);
    next.label = String(next.label ?? '').slice(0, 80);
    next.font = Object.hasOwn(PREVIEW_FONTS, next.font) ? next.font : 'sans';
    next.align = ['left', 'center', 'right'].includes(next.align) ? next.align : 'left';
    return next;
  }) };
}

export function restorePreviewLayout(raw, kind) {
  const fallback = referencePreviewLayout(kind);
  if (raw?.version !== PREVIEW_DRAFT_VERSION || !Array.isArray(raw.elements)) return fallback;
  // Only known elements can be restored; never use saved markup or CSS.
  return fallback.elements.reduce((layout, element) => {
    const saved = raw.elements.find((item) => item?.id === element.id);
    return saved ? updatePreviewElement(layout, element.id, { ...saved, id: element.id, type: element.type, name: element.name }) : layout;
  }, fallback);
}

export const previewDraftKey = (kind) => `moodi.pass-preview.v1.${kind.key}`;

export function publishLayoutErrors(layout) {
  const qr = layout.elements.find((e) => e.id === 'qr');
  const photo = layout.elements.find((e) => e.id === 'photo');
  const errors = [];
  if (!qr?.visible || !photo?.visible) errors.push('Show both the photo and QR on issued passes.');
  if (layout.elements.some((e) => e.id === 'declaration' && e.visible && !e.text.trim())) errors.push('Enter the declaration text or hide its area.');
  if (qr && (qr.width < 20 || Math.abs(qr.width - qr.height * PREVIEW_ASPECT) > .05)) errors.push('Keep the QR square and at least 20% of the pass width.');
  if (qr && layout.elements.some((e) => e.visible && e.id !== 'qr' && e.x < qr.x + qr.width - .01 && e.x + e.width > qr.x + .01 && e.y < qr.y + qr.height - .01 && e.y + e.height > qr.y + .01)) errors.push('Move overlapping areas away from the QR box.');
  return errors;
}

// Local templates can retain the previous machine's LAN address. In dev,
// load only our local template upload path through the same-origin proxy.
export function previewArtworkUrl(url, development, pageHost) {
  if (!url || !development || !['localhost', '127.0.0.1', '[::1]'].includes(pageHost)) return url;
  try {
    const parsed = new URL(url);
    const localHost = /^(localhost|127\.0\.0\.1|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(parsed.hostname);
    return localHost && parsed.pathname.startsWith('/uploads/pass-templates/') ? parsed.pathname + parsed.search : url;
  } catch { return url; }
}
