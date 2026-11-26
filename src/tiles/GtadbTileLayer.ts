/// <reference types="vite/client" />
/**
 * [INPUT]: 依赖 leaflet 的 GridLayer/TileLayer 基础设施、../utils/coords 的官方坐标系常量与 Z0-Z6 边界校验函数，以及 Vite 环境变量 BASE_URL / VITE_TILE_BASE_URL
 * [OUTPUT]: 导出 resolveDayTileBase、formatDayTileUrl、isSafeTileUrlTemplate、normalizeCustomTileUrl、DEFAULT_DAY_TILE_TEMPLATE、createGtadbDayTileLayer 与 createCustomUrlTileLayer
 * [POS]: src/tiles/ 底图瓦片封装核心，负责真实 gtadb.org 官方实机瓦片零 404 加载、子路径/外部 CDN 基准解析、零抖动连续缩放配置与自定义外部瓦片源接入
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import L from 'leaflet';
import {
  CRS_BASE_SIZE,
  MAX_MAP_ZOOM,
  MAX_NATIVE_ZOOM,
  MIN_MAP_ZOOM,
  isDayTileInBounds,
} from '../utils/coords';

/** 官方静态瓦片逻辑像素边长 */
export const TILE_PIXEL_SIZE = 256;

/** Leaflet L.CRS.Simple 下完整 32,768m 世界对应的坐标边界 */
export const WORLD_TILE_BOUNDS = L.latLngBounds(
  [-CRS_BASE_SIZE, 0],
  [0, CRS_BASE_SIZE],
);

/**
 * Leaflet GridLayer._setView 使用 Math.round(zoom) 与 options.maxZoom 比较。
 * 当地图缩放至 7.5 时 Math.round(7.5) === 8，因此图层 maxZoom 需取 ceil(MAX_MAP_ZOOM)=8，
 * 再由 maxNativeZoom=6 将请求自动归约至 Z6 原生瓦片并平滑 CSS 放大，防止 7.5 级消失。
 */
const LAYER_MAX_ZOOM = Math.ceil(MAX_MAP_ZOOM);

/**
 * 校验自定义瓦片 URL 模板协议白名单：仅允许 https://、http:// 或单斜杠站内相对路径 /
 */
export function isSafeTileUrlTemplate(urlTemplate: string): boolean {
  const trimmed = urlTemplate.trim();
  if (!trimmed) return false;
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.startsWith('/\\')) {
    return true;
  }
  return false;
}

/**
 * 解析官方 day 瓦片根路径：
 * 1. 优先读取显式传入的 tileBaseUrl 或 Vite 环境变量 VITE_TILE_BASE_URL（须通过协议白名单），去除末尾斜杠返回；
 * 2. 否则回退至显式传入的 baseUrl 或 Vite 环境变量 BASE_URL（默认 '/'），规范化尾部斜杠后拼接 tiles/day。
 */
export function resolveDayTileBase(baseUrl?: string, tileBaseUrl?: string): string {
  const rawTileBase =
    tileBaseUrl !== undefined ? tileBaseUrl : import.meta.env?.VITE_TILE_BASE_URL;
  const trimmedTileBase = typeof rawTileBase === 'string' ? rawTileBase.trim() : '';
  if (trimmedTileBase && isSafeTileUrlTemplate(trimmedTileBase)) {
    const stripped = trimmedTileBase.replace(/\/+$/, '');
    if (stripped) {
      return stripped;
    }
  }

  const rawBase = baseUrl !== undefined ? baseUrl : import.meta.env?.BASE_URL || '/';
  const trimmedBase = typeof rawBase === 'string' ? rawBase.trim() : '/';
  const safeBase = trimmedBase && isSafeTileUrlTemplate(trimmedBase) ? trimmedBase : '/';
  const normalizedBase = `${safeBase.replace(/\/+$/, '')}/`;
  return `${normalizedBase}tiles/day`;
}

/** 官方 day 瓦片默认模板（文件名按 {z},{y},{x}.jpg 组织） */
export const DEFAULT_DAY_TILE_TEMPLATE = `${resolveDayTileBase()}/{z}/{z},{y},{x}.jpg`;

/**
 * 生成真实 gtadb.org 官方 day 瓦片路径
 * 注意磁盘目录命名顺序为 `{z},{y},{x}.jpg`（先 y 后 x）
 */
export function formatDayTileUrl(
  z: number,
  x: number,
  y: number,
  baseOverride?: string,
): string {
  const candidate = baseOverride !== undefined ? baseOverride.trim() : undefined;
  const resolvedBase =
    candidate && isSafeTileUrlTemplate(candidate) ? candidate : resolveDayTileBase();
  const cleanBase = resolvedBase.replace(/\/+$/, '');
  return `${cleanBase}/${z}/${z},${y},${x}.jpg`;
}

/**
 * 规整自定义瓦片 URL 模板，兼容标准 `{z}/{x}/{y}` 与 `{z}/{z},{y},{x}` 占位符（不区分大小写）
 * 对非法协议（如 javascript: 或 // 协议相对路径）安全回退至官方默认瓦片模板
 */
export function normalizeCustomTileUrl(urlTemplate: string): string {
  const trimmed = urlTemplate.trim();
  if (!isSafeTileUrlTemplate(trimmed)) {
    return DEFAULT_DAY_TILE_TEMPLATE;
  }
  return trimmed.replace(/\{(z|x|y|s|r|-y)\}/gi, (_, key: string) => `{${key.toLowerCase()}}`);
}

/**
 * 基于真实 gtadb.org Z0-Z6 官方实机瓦片的零 404 图层实现。
 * 越界瓦片直接返回空透明 <div>，不创建 <img>、不发 HTTP 请求。
 */
class GtadbDayTileLayer extends L.GridLayer {
  constructor(options?: L.GridLayerOptions) {
    super({
      tileSize: TILE_PIXEL_SIZE,
      minZoom: MIN_MAP_ZOOM,
      maxNativeZoom: MAX_NATIVE_ZOOM,
      maxZoom: LAYER_MAX_ZOOM,
      noWrap: true,
      bounds: WORLD_TILE_BOUNDS,
      updateWhenZooming: false,
      updateWhenIdle: false,
      keepBuffer: 4,
      zIndex: 1,
      ...options,
    });

    this.on('tileunload', this.handleTileUnload);
  }

  private handleTileUnload = (event: L.TileEvent): void => {
    const el = event.tile;
    if (el && el.tagName === 'IMG') {
      const img = el as HTMLImageElement;
      img.onload = null;
      img.onerror = null;
    }
  };

  override createTile(coords: L.Coords, done: L.DoneCallback): HTMLElement {
    // 越界瓦片直接短路为空透明占位，彻底杜绝 404 请求
    if (!isDayTileInBounds(coords.z, coords.x, coords.y)) {
      const empty = document.createElement('div');
      empty.className = 'gtadb-tile-empty';
      empty.style.pointerEvents = 'none';
      empty.style.background = 'transparent';
      // 必须异步回调 done，确保 Leaflet 先将 tile 注册到 _tiles 缓存再标记 loaded
      queueMicrotask(() => done(undefined, empty));
      return empty;
    }

    const url = formatDayTileUrl(coords.z, coords.x, coords.y);
    const img = document.createElement('img');
    img.alt = '';
    img.decoding = 'async';
    img.draggable = false;
    img.className = 'gtadb-tile-img';

    img.onload = () => {
      img.onload = null;
      img.onerror = null;
      done(undefined, img);
    };

    img.onerror = () => {
      img.onload = null;
      img.onerror = null;
      img.style.visibility = 'hidden';
      done(new Error(`瓦片加载失败: ${url}`), img);
    };

    img.src = url;
    return img;
  }
}

/** 创建真实 gtadb.org 官方实机 day 瓦片图层（支持 Z0-Z6 原生与 Z7.5 平滑超采） */
export function createGtadbDayTileLayer(): L.GridLayer {
  return new GtadbDayTileLayer();
}

/**
 * 创建自定义外部瓦片图层
 * 同时支持 `{z}/{x}/{y}` 与 `{z}/{z},{y},{x}` 占位符模板
 */
export function createCustomUrlTileLayer(urlTemplate: string): L.TileLayer {
  const normalizedUrl = normalizeCustomTileUrl(urlTemplate);
  return L.tileLayer(normalizedUrl, {
    tileSize: TILE_PIXEL_SIZE,
    minZoom: MIN_MAP_ZOOM,
    maxNativeZoom: MAX_NATIVE_ZOOM,
    maxZoom: LAYER_MAX_ZOOM,
    noWrap: true,
    bounds: WORLD_TILE_BOUNDS,
    updateWhenZooming: false,
    updateWhenIdle: false,
    keepBuffer: 4,
    zIndex: 1,
  });
}
