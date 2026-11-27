/**
 * [INPUT]: 依赖 vitest 与 ./coords 官方坐标系工具函数
 * [OUTPUT]: 验证 gtadb.org 官方坐标与 CRS.Simple 互转、Z0-Z6 瓦片边界校验、比例尺、测距与 Hash 编解码
 * [POS]: 真实坐标系数学单元测试集
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import { describe, expect, it } from 'vitest';
import {
  CRS_BASE_SIZE,
  decodeMapHash,
  encodeMapHash,
  escapeHtml,
  formatMeters,
  gameDistanceMeters,
  gameToLatLng,
  getLodTier,
  isDayTileInBounds,
  latLngToGame,
} from './coords';

describe('official gtadb.org coordinate projection', () => {
  it('maps origin (0, 0) to exact center of 1024x1024 CRS world', () => {
    const [lat, lng] = gameToLatLng({ gx: 0, gy: 0 });
    expect(lat).toBe(-CRS_BASE_SIZE / 2);
    expect(lng).toBe(CRS_BASE_SIZE / 2);
    expect(latLngToGame(lat, lng)).toEqual({ gx: 0, gy: 0 });
  });

  it('round-trips real Vice Regal coordinates accurately', () => {
    const viceRegal = { gx: 1409, gy: 2803 };
    const [lat, lng] = gameToLatLng(viceRegal);
    const roundTrip = latLngToGame(lat, lng);
    expect(roundTrip).toEqual(viceRegal);
  });

  it('validates official day tile pyramid Z0..Z6 bounds', () => {
    expect(isDayTileInBounds(0, 0, 0)).toBe(true);
    expect(isDayTileInBounds(0, 2, 3)).toBe(true);
    expect(isDayTileInBounds(0, 3, 0)).toBe(false);
    expect(isDayTileInBounds(5, 83, 103)).toBe(true);
    expect(isDayTileInBounds(6, 34, 34)).toBe(true);
    expect(isDayTileInBounds(6, 167, 206)).toBe(true);
    expect(isDayTileInBounds(6, 168, 206)).toBe(false);
    expect(isDayTileInBounds(7, 0, 0)).toBe(false);
  });

  it('computes real meters-per-pixel at Z0, Z5, and Z6', () => {
    expect(getLodTier(0).metersPerPixel).toBeCloseTo(32);
    expect(getLodTier(5).metersPerPixel).toBeCloseTo(1);
    expect(getLodTier(6).metersPerPixel).toBeCloseTo(0.5);
    expect(getLodTier(6).tierNameZh).toBe('建筑微距');
  });

  it('computes real game distances in meters and kilometers', () => {
    const dist = gameDistanceMeters({ gx: 0, gy: 0 }, { gx: 3000, gy: 4000 });
    expect(dist).toBe(5000);
    expect(formatMeters(850)).toBe('850 m');
    expect(formatMeters(5000)).toBe('5.00 km');
  });

  it('encodes, decodes, and clamps URL hash parameters', () => {
    const hash = encodeMapHash({
      z: 6,
      gx: 1409,
      gy: 2803,
      mode: 'night',
      poi: 'L1',
      lang: 'en',
    });
    expect(decodeMapHash(hash)).toEqual({
      z: 6,
      gx: 1409,
      gy: 2803,
      mode: 'night',
      poi: 'L1',
      lang: 'en',
    });

    const clamped = decodeMapHash('#z=99&gx=99999&gy=-99999&mode=bad&lang=fr');
    expect(clamped).toEqual({ z: 7.5, gx: 16384, gy: -16384 });
  });

  it('escapes HTML special characters safely', () => {
    expect(escapeHtml('<img src=x onerror=alert(1)>')).toBe(
      '&lt;img src=x onerror=alert(1)&gt;'
    );
  });
});
