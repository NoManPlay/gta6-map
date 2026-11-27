/**
 * [INPUT]: 依赖 leaflet 的 GridLayer、../i18n 的 getMessages、../types/map 的 Locale 与 OverlayOptions、../utils/coords 的坐标系常量与 DAY_TILE_RANGES/isDayTileInBounds
 * [OUTPUT]: 导出 getMetricGridStepMeters、tileCoordsToGameBounds、OverlayGridLayer 类型（含 updateOverlays 与 updateLocale）与 createOverlayGridLayer 工厂函数
 * [POS]: src/tiles/ 的实时叠加网格层，负责真实米制坐标网与双语 Z/Y/X 瓦片边界调试框的按需 Canvas 绘制
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import L from 'leaflet';
import { getMessages } from '../i18n';
import type { Locale, OverlayOptions } from '../types/map';
import {
  CRS_BASE_SIZE,
  DAY_TILE_RANGES,
  MAP_WORLD_METERS,
  MAX_MAP_ZOOM,
  MAX_NATIVE_ZOOM,
  MIN_MAP_ZOOM,
  ZERO_OFFSET_METERS,
  isDayTileInBounds,
} from '../utils/coords';
import { TILE_PIXEL_SIZE, WORLD_TILE_BOUNDS } from './GtadbTileLayer';

const LAYER_MAX_ZOOM = Math.ceil(MAX_MAP_ZOOM);
const METERS_PER_CRS_UNIT = MAP_WORLD_METERS / CRS_BASE_SIZE;

/** 单个瓦片在游戏米制坐标系下的四至范围 */
export interface TileGameBounds {
  gxMin: number;
  gxMax: number;
  gyBottom: number;
  gyTop: number;
  tileSpanMeters: number;
}

/** 支持动态切换叠加开关与界面语言的调试网格图层 */
export type OverlayGridLayer = L.GridLayer & {
  updateOverlays: (next: OverlayOptions) => void;
  updateLocale: (next: Locale) => void;
};

/**
 * 依据当前缩放级别返回米制网格步长（单位：米）
 */
export function getMetricGridStepMeters(zoom: number): number {
  if (zoom < 2) return 4000;
  if (zoom < 3.5) return 2000;
  if (zoom < 5) return 1000;
  if (zoom < 6) return 500;
  return 100;
}

/**
 * 严格依据 CRS_BASE_SIZE=1024、MAP_WORLD_METERS=32768、ZERO_OFFSET_METERS=16384
 * 将指定瓦片索引 (z, x, y) 换算为游戏米制范围 [gxMin, gxMax] × [gyBottom, gyTop]
 */
export function tileCoordsToGameBounds(z: number, x: number, y: number): TileGameBounds {
  const scale = Math.pow(2, z);
  const tileSpanMeters = (TILE_PIXEL_SIZE * METERS_PER_CRS_UNIT) / scale;
  const gxMin = x * tileSpanMeters - ZERO_OFFSET_METERS;
  const gxMax = gxMin + tileSpanMeters;
  const gyTop = ZERO_OFFSET_METERS - y * tileSpanMeters;
  const gyBottom = gyTop - tileSpanMeters;
  return { gxMin, gxMax, gyBottom, gyTop, tileSpanMeters };
}

/** 格式化米制标尺读数（整千米优先显示 km） */
function formatGridAxisMeters(meters: number): string {
  const rounded = Math.round(meters);
  if (rounded === 0) return '0m';
  if (Math.abs(rounded) >= 1000 && rounded % 1000 === 0) {
    return `${rounded / 1000}km`;
  }
  return `${rounded}m`;
}

/** 在 Canvas 上绘制带深色描边的清晰标尺文本 */
function drawOutlinedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fillStyle: string,
): void {
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(7, 11, 19, 0.88)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fillStyle;
  ctx.fillText(text, x, y);
}

/** 绘制真实米制坐标网与刻度读数 */
function drawMetricGrid(
  ctx: CanvasRenderingContext2D,
  coords: L.Coords,
  hasTileDebugBadge: boolean,
): void {
  const { gxMin, gxMax, gyBottom, gyTop, tileSpanMeters } = tileCoordsToGameBounds(
    coords.z,
    coords.x,
    coords.y,
  );
  const step = getMetricGridStepMeters(coords.z);
  const pxPerMeter = TILE_PIXEL_SIZE / tileSpanMeters;

  const worldLeftPx = Math.max(0, (-ZERO_OFFSET_METERS - gxMin) * pxPerMeter);
  const worldRightPx = Math.min(TILE_PIXEL_SIZE, (ZERO_OFFSET_METERS - gxMin) * pxPerMeter);
  const worldTopPx = Math.max(0, (gyTop - ZERO_OFFSET_METERS) * pxPerMeter);
  const worldBottomPx = Math.min(TILE_PIXEL_SIZE, (gyTop + ZERO_OFFSET_METERS) * pxPerMeter);

  if (worldRightPx <= worldLeftPx || worldBottomPx <= worldTopPx) {
    return;
  }

  ctx.save();
  ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.textBaseline = 'top';

  const xLabelY = hasTileDebugBadge ? 26 : 6;
  const firstGx = Math.ceil(Math.max(gxMin, -ZERO_OFFSET_METERS) / step) * step;
  const lastGx = Math.min(gxMax, ZERO_OFFSET_METERS);

  for (let gx = firstGx; gx <= lastGx + 1e-6; gx += step) {
    const px = (gx - gxMin) * pxPerMeter;
    if (px < -0.5 || px > TILE_PIXEL_SIZE + 0.5) continue;

    const lineX = Math.round(px) + 0.5;
    const isOrigin = Math.abs(gx) < 1e-6;
    const isMajor = Math.abs(gx % (step * 2)) < 1e-6 || Math.abs(gx % 1000) < 1e-6;

    ctx.beginPath();
    ctx.lineWidth = isOrigin ? 1.5 : 1;
    ctx.strokeStyle = isOrigin
      ? 'rgba(251, 191, 36, 0.65)'
      : isMajor
        ? 'rgba(56, 189, 248, 0.42)'
        : 'rgba(56, 189, 248, 0.24)';
    ctx.moveTo(lineX, worldTopPx);
    ctx.lineTo(lineX, worldBottomPx);
    ctx.stroke();

    if (px >= 2 && px <= TILE_PIXEL_SIZE - 48) {
      drawOutlinedText(
        ctx,
        `X ${formatGridAxisMeters(gx)}`,
        px + 4,
        xLabelY,
        isOrigin ? 'rgba(253, 224, 71, 0.95)' : 'rgba(186, 230, 253, 0.92)',
      );
    }
  }

  const firstGy = Math.ceil(Math.max(gyBottom, -ZERO_OFFSET_METERS) / step) * step;
  const lastGy = Math.min(gyTop, ZERO_OFFSET_METERS);

  for (let gy = firstGy; gy <= lastGy + 1e-6; gy += step) {
    const py = (gyTop - gy) * pxPerMeter;
    if (py < -0.5 || py > TILE_PIXEL_SIZE + 0.5) continue;

    const lineY = Math.round(py) + 0.5;
    const isOrigin = Math.abs(gy) < 1e-6;
    const isMajor = Math.abs(gy % (step * 2)) < 1e-6 || Math.abs(gy % 1000) < 1e-6;

    ctx.beginPath();
    ctx.lineWidth = isOrigin ? 1.5 : 1;
    ctx.strokeStyle = isOrigin
      ? 'rgba(251, 191, 36, 0.65)'
      : isMajor
        ? 'rgba(56, 189, 248, 0.42)'
        : 'rgba(56, 189, 248, 0.24)';
    ctx.moveTo(worldLeftPx, lineY);
    ctx.lineTo(worldRightPx, lineY);
    ctx.stroke();

    if (py >= (hasTileDebugBadge ? 28 : 12) && py <= TILE_PIXEL_SIZE - 16) {
      drawOutlinedText(
        ctx,
        `Y ${formatGridAxisMeters(gy)}`,
        6,
        py + 3,
        isOrigin ? 'rgba(253, 224, 71, 0.95)' : 'rgba(186, 230, 253, 0.92)',
      );
    }
  }

  ctx.restore();
}

/** 绘制瓦片边框、Z/Y/X 调试标签与越界空白告警 */
function drawTileDebugOverlay(
  ctx: CanvasRenderingContext2D,
  coords: L.Coords,
  locale: Locale,
): void {
  const inBounds = isDayTileInBounds(coords.z, coords.x, coords.y);
  const tileDebugMsg = getMessages(locale).map.tileDebug;

  ctx.save();

  if (!inBounds) {
    ctx.fillStyle = 'rgba(239, 68, 68, 0.08)';
    ctx.fillRect(0, 0, TILE_PIXEL_SIZE, TILE_PIXEL_SIZE);
  }

  // 1px 虚线瓦片边框
  ctx.beginPath();
  ctx.setLineDash(inBounds ? [4, 4] : [6, 3]);
  ctx.lineWidth = 1;
  ctx.strokeStyle = inBounds ? 'rgba(251, 191, 36, 0.52)' : 'rgba(248, 113, 113, 0.65)';
  ctx.strokeRect(0.5, 0.5, TILE_PIXEL_SIZE - 1, TILE_PIXEL_SIZE - 1);
  ctx.setLineDash([]);

  // 左上角 Z{z} · Y{y} · X{x} 标签胶囊
  const coordLabel = `Z${coords.z} · Y${coords.y} · X${coords.x}`;
  ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.textBaseline = 'middle';
  const textWidth = ctx.measureText(coordLabel).width;
  const badgeW = Math.ceil(textWidth) + 12;
  const badgeH = 18;

  ctx.fillStyle = inBounds ? 'rgba(9, 13, 22, 0.78)' : 'rgba(69, 10, 10, 0.84)';
  ctx.fillRect(4, 4, badgeW, badgeH);
  ctx.strokeStyle = inBounds ? 'rgba(251, 191, 36, 0.45)' : 'rgba(248, 113, 113, 0.55)';
  ctx.strokeRect(4.5, 4.5, badgeW - 1, badgeH - 1);

  ctx.fillStyle = inBounds ? 'rgba(253, 230, 138, 0.96)' : 'rgba(254, 202, 202, 0.96)';
  ctx.fillText(coordLabel, 10, 4 + badgeH / 2);

  // 超出 DAY_TILE_RANGES[z] 时在中央清晰标注越界告警
  if (!inBounds) {
    const centerText = tileDebugMsg.outOfBounds;
    const centerFont =
      '600 12px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
    const subFont =
      '500 9px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

    const range = DAY_TILE_RANGES[coords.z];
    const subText = range
      ? tileDebugMsg.validRange(range.minX, range.maxX, range.minY, range.maxY)
      : tileDebugMsg.noNativeTiles(coords.z);

    ctx.font = centerFont;
    const centerW = ctx.measureText(centerText).width;
    ctx.font = subFont;
    const subW = ctx.measureText(subText).width;

    const pillW = Math.min(TILE_PIXEL_SIZE - 16, Math.max(152, Math.ceil(Math.max(centerW, subW)) + 16));
    const pillH = 36;
    const pillX = (TILE_PIXEL_SIZE - pillW) / 2;
    const pillY = (TILE_PIXEL_SIZE - pillH) / 2;

    ctx.fillStyle = 'rgba(24, 10, 14, 0.8)';
    ctx.fillRect(pillX, pillY, pillW, pillH);
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.5)';
    ctx.strokeRect(pillX + 0.5, pillY + 0.5, pillW - 1, pillH - 1);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = centerFont;
    ctx.fillStyle = 'rgba(252, 165, 165, 0.96)';
    ctx.fillText(centerText, TILE_PIXEL_SIZE / 2, pillY + 13);

    ctx.font = subFont;
    ctx.fillStyle = 'rgba(254, 202, 202, 0.78)';
    ctx.fillText(subText, TILE_PIXEL_SIZE / 2, pillY + 27);
  }

  ctx.restore();
}

class MetricAndDebugGridLayer extends L.GridLayer {
  private overlays: OverlayOptions;
  private locale: Locale;

  constructor(initialOverlays: OverlayOptions, initialLocale: Locale = 'zh') {
    super({
      tileSize: TILE_PIXEL_SIZE,
      minZoom: MIN_MAP_ZOOM,
      maxNativeZoom: MAX_NATIVE_ZOOM,
      maxZoom: LAYER_MAX_ZOOM,
      noWrap: true,
      bounds: WORLD_TILE_BOUNDS,
      updateWhenZooming: false,
      updateWhenIdle: false,
      keepBuffer: 2,
      zIndex: 20,
    });
    this.overlays = { ...initialOverlays };
    this.locale = initialLocale;
  }

  updateOverlays(next: OverlayOptions): void {
    const prev = this.overlays;
    const visualChanged =
      prev.showMetricGrid !== next.showMetricGrid ||
      prev.showTileDebug !== next.showTileDebug;
    this.overlays = { ...next };

    if (visualChanged) {
      this.redraw();
    }
  }

  updateLocale(next: Locale): void {
    if (this.locale === next) return;
    this.locale = next;
    if (this.overlays.showTileDebug || this.overlays.showMetricGrid) {
      this.redraw();
    }
  }

  override createTile(coords: L.Coords): HTMLElement {
    const { showMetricGrid, showTileDebug } = this.overlays;

    // 双开关均关闭时直接返回空透明占位，零 Canvas 创建与绘制开销
    if (!showMetricGrid && !showTileDebug) {
      const empty = document.createElement('div');
      empty.className = 'gtadb-overlay-empty';
      empty.style.pointerEvents = 'none';
      return empty;
    }

    const canvas = document.createElement('canvas');
    const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
    canvas.width = TILE_PIXEL_SIZE * dpr;
    canvas.height = TILE_PIXEL_SIZE * dpr;
    canvas.style.width = `${TILE_PIXEL_SIZE}px`;
    canvas.style.height = `${TILE_PIXEL_SIZE}px`;
    canvas.style.pointerEvents = 'none';

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return canvas;
    }

    ctx.scale(dpr, dpr);

    if (showMetricGrid) {
      drawMetricGrid(ctx, coords, showTileDebug);
    }

    if (showTileDebug) {
      drawTileDebugOverlay(ctx, coords, this.locale);
    }

    return canvas;
  }
}

/**
 * 创建米制坐标网与 Z/Y/X 瓦片调试叠加层，支持通过 updateOverlays 与 updateLocale 动态刷新
 */
export function createOverlayGridLayer(
  initialOverlays: OverlayOptions,
  initialLocale: Locale = 'zh',
): OverlayGridLayer {
  return new MetricAndDebugGridLayer(initialOverlays, initialLocale);
}
