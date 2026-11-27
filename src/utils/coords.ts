/**
 * [INPUT]: 依赖 ../types/map 中的 GameCoord、Locale、TileViewMode、LODTierInfo、MapHashState 类型
 * [OUTPUT]: 导出严格对齐 gtadb.org 官方坐标系的转换函数、Z0-Z6 有效瓦片边界、测距、LOD 分级、Hash 编解码与 XSS 转义函数
 * [POS]: 真实坐标系数学核，保证 Leaflet L.CRS.Simple 与 official day 瓦片金字塔像素级对齐
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import type {
  GameCoord,
  LODTierInfo,
  Locale,
  MapHashState,
  TileViewMode,
} from '../types/map';

/** 官方实机全图跨度（米）：[-16384, +16384] 共 32,768 米 */
export const MAP_WORLD_METERS = 32768;
export const ZERO_OFFSET_METERS = 16384;

/** Z0 基础画布像素尺寸（4×4 张 256px 瓦片 = 1024×1024 px） */
export const CRS_BASE_SIZE = 1024;
export const METERS_PER_CRS_UNIT = MAP_WORLD_METERS / CRS_BASE_SIZE; // 32

/** 支持的缩放层级：Z0..Z6 为原生真实瓦片（Z6 达 2 px/m），Z7.5 为超采放大 */
export const MIN_MAP_ZOOM = 0;
export const MAX_NATIVE_ZOOM = 6;
export const MAX_MAP_ZOOM = 7.5;

export interface TileRange {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** gtadb.org 官方 `day` 瓦片金字塔各缩放层有效瓦片索引范围（闭区间） */
export const DAY_TILE_RANGES: Record<number, TileRange> = {
  0: { minX: 0, maxX: 2, minY: 0, maxY: 3 },
  1: { minX: 1, maxX: 5, minY: 1, maxY: 6 },
  2: { minX: 2, maxX: 10, minY: 2, maxY: 12 },
  3: { minX: 4, maxX: 20, minY: 4, maxY: 25 },
  4: { minX: 8, maxX: 41, minY: 8, maxY: 51 },
  5: { minX: 17, maxX: 83, minY: 17, maxY: 103 },
  6: { minX: 34, maxX: 167, minY: 34, maxY: 206 },
};

/** 校验指定 (z, x, y) 是否存在真实 `day` 瓦片文件，避免越界请求产生 404 */
export function isDayTileInBounds(z: number, x: number, y: number): boolean {
  if (!Number.isInteger(z) || !Number.isInteger(x) || !Number.isInteger(y)) {
    return false;
  }
  const range = DAY_TILE_RANGES[z];
  if (!range) return false;
  return (
    x >= range.minX &&
    x <= range.maxX &&
    y >= range.minY &&
    y <= range.maxY
  );
}

/** 将游戏米制坐标 { gx, gy } 转为 Leaflet CRS.Simple [lat, lng] */
export function gameToLatLng(coord: GameCoord): [number, number] {
  const lng = (coord.gx + ZERO_OFFSET_METERS) / METERS_PER_CRS_UNIT;
  const lat = (coord.gy - ZERO_OFFSET_METERS) / METERS_PER_CRS_UNIT;
  return [lat, lng];
}

/** 将 Leaflet CRS.Simple (lat, lng) 反算为游戏米制坐标 { gx, gy } */
export function latLngToGame(lat: number, lng: number): GameCoord {
  return {
    gx: Math.round(lng * METERS_PER_CRS_UNIT - ZERO_OFFSET_METERS),
    gy: Math.round(lat * METERS_PER_CRS_UNIT + ZERO_OFFSET_METERS),
  };
}

/** 计算两个游戏坐标之间的欧氏直线距离（米） */
export function gameDistanceMeters(a: GameCoord, b: GameCoord): number {
  return Math.hypot(b.gx - a.gx, b.gy - a.gy);
}

/** 格式化米制距离读数 */
export function formatMeters(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(2)} km`;
}

/** 计算指定缩放级别下的真实比例尺（米/像素）与中文下钻阶段描述 */
export function getLodTier(zoom: number): LODTierInfo {
  const clamped = Math.max(MIN_MAP_ZOOM, Math.min(MAX_MAP_ZOOM, zoom));
  const totalPixels = CRS_BASE_SIZE * Math.pow(2, clamped);
  const metersPerPixel = MAP_WORLD_METERS / totalPixels;

  if (clamped < 1.5) {
    return {
      zoom: clamped,
      tierNameZh: '全州总览',
      detailDescZh: '列奥尼达全州海岸、跨州高速与区域聚合',
      metersPerPixel,
    };
  }
  if (clamped < 3) {
    return {
      zoom: clamped,
      tierNameZh: '郡县大区',
      detailDescZh: '主要城镇分布、港口机场与干线桥梁',
      metersPerPixel,
    };
  }
  if (clamped < 4.5) {
    return {
      zoom: clamped,
      tierNameZh: '城区主干',
      detailDescZh: '城区街区划分、水系与立交枢纽',
      metersPerPixel,
    };
  }
  if (clamped < 5.8) {
    return {
      zoom: clamped,
      tierNameZh: '街道高清',
      detailDescZh: '街巷路网（1 px/m）、单点地标展开',
      metersPerPixel,
    };
  }
  return {
    zoom: clamped,
    tierNameZh: '建筑微距',
    detailDescZh: '单体建筑轮廓与地形微距（最高 2 px/m）',
    metersPerPixel,
  };
}

const VALID_MODES: ReadonlySet<string> = new Set([
  'day',
  'night',
  'contrast',
  'custom',
]);

const VALID_LOCALES: ReadonlySet<string> = new Set(['zh', 'en']);

/** 编码视口状态与选中地标到 URL Hash */
export function encodeMapHash(state: MapHashState): string {
  const params = new URLSearchParams();
  if (typeof state.z === 'number' && Number.isFinite(state.z)) {
    params.set('z', state.z.toFixed(1));
  }
  if (typeof state.gx === 'number' && Number.isFinite(state.gx)) {
    params.set('gx', Math.round(state.gx).toString());
  }
  if (typeof state.gy === 'number' && Number.isFinite(state.gy)) {
    params.set('gy', Math.round(state.gy).toString());
  }
  if (state.mode && VALID_MODES.has(state.mode)) {
    params.set('mode', state.mode);
  }
  if (state.poi) {
    params.set('poi', state.poi);
  }
  if (state.lang && VALID_LOCALES.has(state.lang)) {
    params.set('lang', state.lang);
  }
  const str = params.toString();
  return str ? `#${str}` : '';
}

/** 解析 URL Hash 并执行边界裁剪 */
export function decodeMapHash(hash: string): MapHashState {
  const cleaned = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!cleaned) return {};
  const params = new URLSearchParams(cleaned);
  const result: MapHashState = {};

  const zRaw = Number(params.get('z'));
  if (params.has('z') && Number.isFinite(zRaw)) {
    result.z = Math.max(MIN_MAP_ZOOM, Math.min(MAX_MAP_ZOOM, zRaw));
  }

  const gxRaw = Number(params.get('gx'));
  if (params.has('gx') && Number.isFinite(gxRaw)) {
    result.gx = Math.max(-ZERO_OFFSET_METERS, Math.min(ZERO_OFFSET_METERS, gxRaw));
  }

  const gyRaw = Number(params.get('gy'));
  if (params.has('gy') && Number.isFinite(gyRaw)) {
    result.gy = Math.max(-ZERO_OFFSET_METERS, Math.min(ZERO_OFFSET_METERS, gyRaw));
  }

  const modeRaw = params.get('mode');
  if (modeRaw && VALID_MODES.has(modeRaw)) {
    result.mode = modeRaw as TileViewMode;
  }

  const poiRaw = params.get('poi');
  if (poiRaw) {
    result.poi = poiRaw;
  }

  const langRaw = params.get('lang');
  if (langRaw && VALID_LOCALES.has(langRaw)) {
    result.lang = langRaw as Locale;
  }

  return result;
}

/** 对注入 Leaflet HTML Tooltip / DivIcon 的动态文本执行严格 HTML 转义，防止 XSS */
export function escapeHtml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
