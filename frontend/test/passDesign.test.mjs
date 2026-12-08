import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanDesign, declarationPoints, defaultDesign, passGeometry, referenceDesign } from '../src/passDesign.js';

// Categories are supplied by the backend, including arbitrary admin additions.
const PASS_KINDS = Object.fromEntries([
  ...[1, 2, 3, 4].map((n) => ({ key: `day-${n}`, name: `Day ${n}`, passType: 'day' })),
  { key: 'acco-external', name: 'External accommodation', passType: 'accommodation' },
  { key: 'acco-internal', name: 'Internal accommodation', passType: 'accommodation' },
  { key: 'iap', name: 'Indigo Art Project', passType: 'day' },
  { key: 'influencer', name: 'Influencer', passType: 'day' },
  { key: 'pro-night', name: 'Pro Night', passType: 'day' },
  { key: 'custom-stay', name: 'Guest stay', passType: 'accommodation' },
].map((kind) => [kind.key, kind]));

test('admin-created categories work without fixed tabs or invalid day headings', () => {
  assert.equal(referenceDesign(PASS_KINDS['pro-night']).title, 'PRO NIGHT PASS');
  assert.equal(defaultDesign(PASS_KINDS['custom-stay']).title, 'GUEST STAY PASS');
});

test('blank declarations fall back exactly as the installed app does', () => {
  assert.deepEqual(declarationPoints(' Own point\n\n', 'Common point'), ['Own point']);
  assert.deepEqual(declarationPoints(' \n', 'Common point'), ['Common point']);
  assert.equal(declarationPoints('', '').length, 4);
  assert.match(declarationPoints('', '')[1], /non-transferable/);
});

test('reference presets fit the existing renderer contract for every category', () => {
  for (const kind of Object.values(PASS_KINDS)) {
    const design = referenceDesign(kind);
    assert.deepEqual(cleanDesign(design, kind), design);
    assert.ok(design.title.length <= 60);
    assert.ok(design.declaration.includes('government-issued photo ID'));
  }
  assert.equal(referenceDesign(PASS_KINDS.iap).title, 'INDIGO ART PROJECT');
  assert.equal(referenceDesign(PASS_KINDS['day-2']).title, '22ND DEC - DAY 2\nVISITOR ENTRY PASS');
});

test('preview follows app media shrinking, side, ordering and declaration reservation', () => {
  for (const topSpace of [0, 24, 40]) for (const photoSize of [20, 32, 45]) for (const qrSize of [24, 45]) {
    for (const mediaSide of ['left', 'right']) for (const qrFirst of [false, true]) {
      const g = passGeometry({ topSpace, photoSize, qrSize, mediaSide, qrFirst });
      assert.ok(g.qrW > 0 && g.photoW > 0);
      assert.ok(g.mediaBottom <= g.h - .23 * g.w + .0001);
      assert.ok(g.columnX >= .06 * g.w - .0001);
      assert.ok(g.columnX + g.columnW <= .94 * g.w + .0001);
      assert.equal(g.qrTop < g.photoTop, qrFirst);
      assert.ok(g.detailsW > 0);
    }
  }
  const changed = cleanDesign({ qrSize: -20, photoSize: 100, textColor: 'red', topSpace: NaN }, PASS_KINDS.iap);
  assert.equal(changed.qrSize, 24);
  assert.equal(changed.photoSize, 45);
  assert.equal(changed.topSpace, 16);
});
