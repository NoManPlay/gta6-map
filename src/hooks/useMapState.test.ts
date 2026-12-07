import { describe, expect, it } from 'vitest';
import { importUserStateJson } from './useMapState';

const pin = {
  id: 'pin-test',
  title: 'Test pin',
  coords: { gx: 100, gy: 200 },
  color: '#ff3b8d',
  note: 'Test note',
  createdAt: 1,
};

describe('progress file import', () => {
  it.each([
    { version: 2 },
    { version: 3, viewMode: 'night' },
    { version: 3, collectedIds: null, customPins: {} },
    { version: 3, collectedIds: [], customPins: null },
    { version: 3, collectedIds: ['L104'], customPins: [{ id: 'broken' }] },
    { version: 3, collectedIds: [' ', 'L104'], customPins: [] },
  ])('rejects malformed progress before it can replace local data: %j', (file) => {
    expect(importUserStateJson(JSON.stringify(file), 'en')).toMatchObject({ ok: false, locale: 'en' });
  });

  it('restores a v3 export with both progress arrays and settings', () => {
    const file = {
      version: 3,
      collectedIds: ['L104'],
      customPins: [pin],
      viewMode: 'night',
      customTileUrl: '',
      overlays: { showLabels: false, showMetricGrid: true, showTileDebug: false },
      locale: 'zh',
    };
    expect(importUserStateJson(JSON.stringify(file), 'en')).toMatchObject({
      ok: true, locale: 'zh', state: file,
    });
  });

  it('accepts an intentionally empty export', () => {
    expect(importUserStateJson('{"version":3,"collectedIds":[],"customPins":[]}')).toMatchObject({
      ok: true, state: { collectedIds: [], customPins: [] },
    });
  });

  it('keeps v2 and versionless one-array imports compatible', () => {
    expect(importUserStateJson('{"version":2,"collectedIds":["L104"]}')).toMatchObject({
      ok: true, state: { version: 3, collectedIds: ['L104'], customPins: [] },
    });
    expect(importUserStateJson(JSON.stringify({ customPins: [pin] }))).toMatchObject({
      ok: true, state: { version: 3, collectedIds: [], customPins: [pin] },
    });
  });
});
