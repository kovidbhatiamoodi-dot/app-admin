import test from 'node:test';
import assert from 'node:assert/strict';
import { PREVIEW_ASPECT, previewArtworkUrl, publishLayoutErrors, referencePreviewLayout, restorePreviewLayout, updatePreviewElement } from '../src/passPreviewLayout.js';

const kind = { key: 'day-2', name: 'Day 2', passType: 'day' };

test('publication refuses QR overlap, hidden required media and a non-square QR', () => {
  const layout = referencePreviewLayout(kind);
  assert.deepEqual(publishLayoutErrors(layout), []);
  assert.ok(publishLayoutErrors(updatePreviewElement(layout, 'declaration', { y: 54 })).length);
  assert.ok(publishLayoutErrors(updatePreviewElement(layout, 'photo', { visible: false })).length);
  assert.ok(publishLayoutErrors(updatePreviewElement(layout, 'qr', { square: false, height: 25 })).length);
});

test('local template URLs work through the dev proxy without rewriting external or production images', () => {
  const local = 'http://192.168.29.14:5058/uploads/pass-templates/pass.webp';
  assert.equal(previewArtworkUrl(local, true, '127.0.0.1'), '/uploads/pass-templates/pass.webp');
  assert.equal(previewArtworkUrl(local, false, '127.0.0.1'), local);
  const external = 'https://example.com/uploads/pass-templates/pass.webp';
  assert.equal(previewArtworkUrl(external, true, 'localhost'), external);
  assert.equal(previewArtworkUrl('blob:sample', true, 'localhost'), 'blob:sample');
});

test('declaration resize and position never change identity, photo, QR or heading', () => {
  const original = referencePreviewLayout(kind);
  const changed = updatePreviewElement(original, 'declaration', { fontSize: 2.4, width: 89, height: 24, y: 70 });
  for (const element of original.elements.filter((element) => element.id !== 'declaration')) {
    assert.deepEqual(changed.elements.find((item) => item.id === element.id), element);
  }
  assert.equal(changed.elements.find((item) => item.id === 'declaration').fontSize, 2.4);
});

test('image 3 preset uses printed heading, square media, readable independent declaration and a footer', () => {
  const { elements } = referencePreviewLayout(kind);
  assert.equal(elements.find((element) => element.id === 'heading').visible, false);
  for (const id of ['photo', 'qr']) {
    const element = elements.find((item) => item.id === id);
    assert.equal(element.height * PREVIEW_ASPECT, element.width);
  }
  const declaration = elements.find((element) => element.id === 'declaration');
  assert.equal(declaration.text.split('\n').length, 3);
  assert.ok(declaration.width >= 80);
  assert.ok(declaration.y > 68);
  assert.ok(elements.find((element) => element.id === 'note').y > declaration.y + declaration.height);
});

test('dragging and resizing are clamped to the pass while square media retain their shape', () => {
  const resized = updatePreviewElement(referencePreviewLayout(kind), 'qr', { x: 99, y: 98, width: 45 });
  const qr = resized.elements.find((element) => element.id === 'qr');
  assert.ok(qr.x + qr.width <= 100);
  assert.ok(qr.y + qr.height <= 100);
  assert.equal(qr.height * PREVIEW_ASPECT, qr.width);
});

test('stored drafts restore safely and stay separate from app design settings', () => {
  const original = referencePreviewLayout(kind);
  const saved = updatePreviewElement(original, 'name', { text: 'TEST NAME', x: 15, color: '#abcdef' });
  const loaded = restorePreviewLayout(JSON.parse(JSON.stringify(saved)), kind);
  assert.equal(loaded.elements.find((element) => element.id === 'name').text, 'TEST NAME');
  assert.equal(loaded.elements.find((element) => element.id === 'name').x, 15);
  const bad = restorePreviewLayout({ version: 1, elements: [{ id: 'name', type: 'script', x: -999, font: 'bad', fontSize: Infinity, color: 'red' }] }, kind);
  const name = bad.elements.find((element) => element.id === 'name');
  assert.equal(name.type, 'field');
  assert.equal(name.x, 0);
  assert.equal(name.color, '#111111');
  assert.equal(name.font, 'sans');
  assert.deepEqual(restorePreviewLayout(null, kind), original);
});
