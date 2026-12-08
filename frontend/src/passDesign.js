// Only settings consumed by the installed Flutter pass renderer belong here.
// An invisible, non-whitespace heading suppresses the installed app's fallback
// title when the artwork already includes its own heading. The title row stays.
export const ARTWORK_HEADING = '\u2060';
export const COMMON_DECLARATION = [
  "I will carry a valid government-issued photo ID (Aadhaar/passport) and my college ID at all times while on festival premises.",
  "I confirm that the information provided is accurate. I accept responsibility for any violations arising from incorrect information.",
  "I will comply with all rules and guidelines set by Mood Indigo, and I take full responsibility for my conduct on campus.",
].join("\n");
const commonPoints = COMMON_DECLARATION.split("\n");
export const STAY_DECLARATION = [commonPoints[0],
  "I will comply with accommodation rules, check-in/check-out times and follow staff instructions for safety and conduct.",
  ...commonPoints.slice(1)].join("\n");

// When both admin declarations are blank the installed app uses this copy.
const APP_DECLARATION = [commonPoints[0],
  'This pass is non-transferable and valid only on the date shown. It grants campus entry, not event entry. I will not misuse, duplicate or forward it, and I agree to security checks.',
  'I confirm that the information provided is accurate and accept responsibility for any violations arising from incorrect information.',
  'I will comply with all rules and guidelines set by Mood Indigo and take full responsibility for my conduct on campus.',
].join('\n');

export function declarationPoints(own, common) {
  const lines = (value) => String(value || '').split('\n').map((line) => line.trim()).filter(Boolean);
  const override = lines(own);
  const shared = lines(common);
  return override.length ? override : shared.length ? shared : lines(APP_DECLARATION);
}

export function referenceDesign(kind) {
  const match = /^day-([1-4])$/.exec(kind.key);
  const n = match ? Number(match[1]) : null;
  const date = ["", "21ST", "22ND", "23RD", "24TH"][n];
  return {
    title: kind.key === "iap" ? "INDIGO ART PROJECT" : kind.key === "influencer" ? "INFLUENCER PASS"
      : kind.passType === "accommodation" ? "ACCOMMODATION PASS" : n ? `${date} DEC - DAY ${n}\nVISITOR ENTRY PASS` : `${kind.name.toUpperCase()} PASS`.slice(0, 60),
    textColor: "#111111", topSpace: 24, photoSize: 24, qrSize: 24, mediaSide: "right", qrFirst: false,
    declaration: kind.passType === "accommodation" || kind.key === "iap" ? STAY_DECLARATION : COMMON_DECLARATION,
  };
}

export const defaultDesign = (kind) => ({
  title: kind.key === "iap" || kind.key === "influencer" ? referenceDesign(kind).title : `${kind.name.toUpperCase()} PASS`.slice(0, 60),
  textColor: "#111111", topSpace: 16, photoSize: 32, qrSize: 32,
  mediaSide: "right", qrFirst: false, declaration: "",
});

export const clamp = (value, min, max, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
};

export function cleanDesign(design, kind) {
  const title = String(design.title || "").trim().slice(0, 60) || defaultDesign(kind).title;
  return {
    ...design,
    title: design.headingInArtwork ? ARTWORK_HEADING : title,
    headingInArtwork: Boolean(design.headingInArtwork),
    headingText: title,
    textColor: /^#[0-9a-f]{6}$/i.test(design.textColor) ? design.textColor : "#111111",
    topSpace: clamp(design.topSpace, 0, 40, 16),
    photoSize: clamp(design.photoSize, 20, 45, 32), qrSize: clamp(design.qrSize, 24, 45, 32),
    mediaSide: design.mediaSide === "left" ? "left" : "right", qrFirst: Boolean(design.qrFirst),
    declaration: String(design.declaration || "").trim().slice(0, 3000),
  };
}

export function editableDesign(stored, kind) {
  const design = { ...defaultDesign(kind), ...stored };
  const headingInArtwork = design.headingInArtwork === true || design.title === ARTWORK_HEADING;
  return { ...design, headingInArtwork,
    title: headingInArtwork ? design.headingText || defaultDesign(kind).title : design.title };
}

// Keep declaration text intact and use only layout controls the installed app
// supports. If even zero logo space cannot fit it, the preview keeps warning.
export function readablePassDesign(design, naturalHeight, minScale = .8) {
  const candidate = { ...design, photoSize: Math.min(design.photoSize, 24), qrSize: 24 };
  for (let topSpace = Math.min(24, Math.floor(design.topSpace)); topSpace >= 0; topSpace--) {
    candidate.topSpace = topSpace;
    if (passGeometry(candidate).declarationHeight >= naturalHeight * minScale) return { ...candidate };
  }
  return { ...candidate, topSpace: 0 };
}

// Mirrors festival_pass_card.dart, including its automatic media shrink.
export function passGeometry(design, w = 300) {
  const h = 1.414 * w;
  const rowTop = design.topSpace / 100 * h + .12 * w;
  let photoW = design.photoSize / 100 * w;
  let qrW = design.qrSize / 100 * w;
  const room = h - rowTop - .23 * w;
  const need = photoW * 1.15 + .03 * w + qrW;
  if (need > room && room > 0) {
    const scale = (room - .03 * w) / (need - .03 * w);
    photoW *= scale;
    qrW *= scale;
  }
  const photoH = photoW * 1.15;
  const columnW = Math.max(photoW, qrW);
  const columnX = design.mediaSide === "left" ? .06 * w : .94 * w - columnW;
  const qrTop = design.qrFirst ? rowTop : rowTop + photoH + .03 * w;
  const fieldHeight = (size) => .032 * w * 1.1 + size * w * 1.05 + .025 * w;
  const detailsH = 2 * fieldHeight(.075) + 2 * fieldHeight(.05) + fieldHeight(.04);
  const mediaBottom = rowTop + photoH + .03 * w + qrW;
  const declarationTop = Math.max(rowTop + detailsH, mediaBottom) + .03 * w;
  return { w, h, rowTop, photoW, photoH, qrW, columnW, columnX, qrTop,
    photoTop: design.qrFirst ? rowTop + qrW + .03 * w : rowTop,
    mediaBottom, declarationTop, declarationHeight: Math.max(0, h - .06 * w - declarationTop),
    detailsX: design.mediaSide === "left" ? .06 * w + columnW + .04 * w : .06 * w,
    detailsW: .88 * w - columnW - .04 * w,
  };
}
