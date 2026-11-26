/**
 * [INPUT]: 依赖 vitest 测试框架、./GtadbTileLayer、./GridDebugLayer 与 ../utils/coords 的边界常量
 * [OUTPUT]: 提供官方瓦片 URL 格式、子路径与 VITE_TILE_BASE_URL 基准解析、零 404 越界拦截、自定义瓦片模板、Z0-Z6 有效边界与米制网格步长阶梯的单元测试
 * [POS]: src/tiles/ 的核心回归测试套件，保障零 404 越界裁剪、子路径/CDN 兼容与坐标网格换算正确性
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

const { tileLayerSpy } = vi.hoisted(() => ({
  tileLayerSpy: vi.fn((url: string, options: Record<string, unknown>) => ({
    url,
    options,
  })),
}));

vi.mock('leaflet', () => {
  class MockGridLayer {
    options: Record<string, unknown>;
    private listeners = new Map<string, Array<(event: unknown) => void>>();
    redraw = vi.fn();

    constructor(options: Record<string, unknown> = {}) {
      this.options = options;
    }

    on(event: string, fn: (event: unknown) => void) {
      const list = this.listeners.get(event) ?? [];
      list.push(fn);
      this.listeners.set(event, list);
      return this;
    }
  }

  return {
    default: {
      GridLayer: MockGridLayer,
      latLngBounds: (sw: [number, number], ne: [number, number]) => ({ sw, ne }),
      tileLayer: tileLayerSpy,
    },
  };
});

import type L from 'leaflet';
import {
  DAY_TILE_RANGES,
  MAP_WORLD_METERS,
  ZERO_OFFSET_METERS,
  isDayTileInBounds,
} from '../utils/coords';
import {
  DEFAULT_DAY_TILE_TEMPLATE,
  createCustomUrlTileLayer,
  createGtadbDayTileLayer,
  formatDayTileUrl,
  isSafeTileUrlTemplate,
  normalizeCustomTileUrl,
  resolveDayTileBase,
} from './GtadbTileLayer';
import {
  createOverlayGridLayer,
  getMetricGridStepMeters,
  tileCoordsToGameBounds,
} from './GridDebugLayer';

interface StubElement {
  tagName: string;
  className: string;
  alt: string;
  decoding: string;
  draggable: boolean;
  src: string;
  style: Record<string, string>;
  onload: (() => void) | null;
  onerror: (() => void) | null;
}

function installMinimalDocumentStub(): StubElement[] {
  const created: StubElement[] = [];
  vi.stubGlobal('document', {
    createElement(tag: string): StubElement {
      const el: StubElement = {
        tagName: tag.toUpperCase(),
        className: '',
        alt: '',
        decoding: '',
        draggable: false,
        src: '',
        style: {},
        onload: null,
        onerror: null,
      };
      created.push(el);
      return el;
    },
  });
  return created;
}

afterEach(() => {
  vi.unstubAllGlobals();
  tileLayerSpy.mockClear();
});

describe('GtadbTileLayer URL 格式化与零 404 越界拦截', () => {
  it('按 {z}/{z},{y},{x}.jpg 规则输出官方 day 瓦片路径', () => {
    expect(formatDayTileUrl(6, 100, 120)).toBe('/tiles/day/6/6,120,100.jpg');
    expect(formatDayTileUrl(0, 2, 3)).toBe('/tiles/day/0/0,3,2.jpg');
    expect(formatDayTileUrl(3, 15, 19)).toBe('/tiles/day/3/3,19,15.jpg');
  });

  it('兼容标准 {z}/{x}/{y} 与 {z}/{z},{y},{x} 自定义模板规整', () => {
    expect(normalizeCustomTileUrl(' https://cdn.example.com/{Z}/{X}/{Y}.webp ')).toBe(
      'https://cdn.example.com/{z}/{x}/{y}.webp',
    );
    expect(normalizeCustomTileUrl('/tiles/day/{Z}/{Z},{Y},{X}.jpg')).toBe(
      '/tiles/day/{z}/{z},{y},{x}.jpg',
    );
    expect(normalizeCustomTileUrl('   ')).toBe('/tiles/day/{z}/{z},{y},{x}.jpg');

    createCustomUrlTileLayer('https://cdn.example.com/leonida/{Z}/{X}/{Y}.webp');
    expect(tileLayerSpy).toHaveBeenCalledWith(
      'https://cdn.example.com/leonida/{z}/{x}/{y}.webp',
      expect.objectContaining({
        tileSize: 256,
        minZoom: 0,
        maxNativeZoom: 6,
        maxZoom: 8,
        noWrap: true,
        updateWhenZooming: false,
        updateWhenIdle: false,
        keepBuffer: 4,
      }),
    );
  });

  it('官方瓦片层启用防抖动缩放参数且不向 img 写入 CSS transition', () => {
    installMinimalDocumentStub();
    const layer = createGtadbDayTileLayer() as unknown as {
      options: Record<string, unknown>;
      createTile: (coords: L.Coords, done: L.DoneCallback) => StubElement;
    };

    expect(layer.options).toEqual(
      expect.objectContaining({
        updateWhenZooming: false,
        updateWhenIdle: false,
        keepBuffer: 4,
      }),
    );

    const img = layer.createTile({ z: 2, x: 5, y: 5 } as L.Coords, vi.fn());
    expect(img.tagName).toBe('IMG');
    expect(img.style.transition).toBeUndefined();
  });

  it('越界瓦片返回空透明 div 且不创建 img、不发起任何图片请求', async () => {
    const created = installMinimalDocumentStub();
    const layer = createGtadbDayTileLayer() as unknown as {
      createTile: (coords: L.Coords, done: L.DoneCallback) => StubElement;
    };

    const done = vi.fn();
    // Z0 有效 X=[0..2]，X=3 为越界空白
    const el = layer.createTile({ z: 0, x: 3, y: 0 } as L.Coords, done);

    expect(el.tagName).toBe('DIV');
    expect(el.className).toBe('gtadb-tile-empty');
    expect(created.filter((item) => item.tagName === 'IMG')).toHaveLength(0);
    // done 通过 queueMicrotask 异步触发，防止 Leaflet _tiles 未就绪
    expect(done).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(done).toHaveBeenCalledWith(undefined, el);
  });

  it('有效范围内瓦片创建 img 并加载真实 {z},{y},{x}.jpg 路径', () => {
    installMinimalDocumentStub();
    const layer = createGtadbDayTileLayer() as unknown as {
      createTile: (coords: L.Coords, done: L.DoneCallback) => StubElement;
    };

    const done = vi.fn();
    const img = layer.createTile({ z: 6, x: 100, y: 120 } as L.Coords, done);

    expect(img.tagName).toBe('IMG');
    expect(img.src).toBe('/tiles/day/6/6,120,100.jpg');
    expect(img.onload).toBeTypeOf('function');

    img.onload?.();
    expect(done).toHaveBeenCalledWith(undefined, img);
    expect(img.onload).toBeNull();
    expect(img.onerror).toBeNull();
  });
});

describe('isDayTileInBounds 与 DAY_TILE_RANGES 边界一致性', () => {
  it('Z0-Z6 四角边界全部通过，外扩 1 格全部被拦截', () => {
    for (let z = 0; z <= 6; z++) {
      const range = DAY_TILE_RANGES[z];
      expect(range).toBeDefined();

      expect(isDayTileInBounds(z, range.minX, range.minY)).toBe(true);
      expect(isDayTileInBounds(z, range.maxX, range.minY)).toBe(true);
      expect(isDayTileInBounds(z, range.minX, range.maxY)).toBe(true);
      expect(isDayTileInBounds(z, range.maxX, range.maxY)).toBe(true);

      expect(isDayTileInBounds(z, range.minX - 1, range.minY)).toBe(false);
      expect(isDayTileInBounds(z, range.maxX + 1, range.minY)).toBe(false);
      expect(isDayTileInBounds(z, range.minX, range.minY - 1)).toBe(false);
      expect(isDayTileInBounds(z, range.minX, range.maxY + 1)).toBe(false);
    }
  });

  it('拒绝非法层级与非整数瓦片坐标', () => {
    expect(isDayTileInBounds(-1, 0, 0)).toBe(false);
    expect(isDayTileInBounds(7, 100, 100)).toBe(false);
    expect(isDayTileInBounds(2.5, 5, 5)).toBe(false);
    expect(isDayTileInBounds(2, 5.5, 5)).toBe(false);
  });
});

describe('GridDebugLayer 米制网格步长、范围换算与零开销空闲态', () => {
  it('getMetricGridStepMeters 按缩放层级阶梯变化', () => {
    expect(getMetricGridStepMeters(0)).toBe(4000);
    expect(getMetricGridStepMeters(1.99)).toBe(4000);
    expect(getMetricGridStepMeters(2)).toBe(2000);
    expect(getMetricGridStepMeters(3.49)).toBe(2000);
    expect(getMetricGridStepMeters(3.5)).toBe(1000);
    expect(getMetricGridStepMeters(4.99)).toBe(1000);
    expect(getMetricGridStepMeters(5)).toBe(500);
    expect(getMetricGridStepMeters(5.99)).toBe(500);
    expect(getMetricGridStepMeters(6)).toBe(100);
    expect(getMetricGridStepMeters(7.5)).toBe(100);
  });

  it('tileCoordsToGameBounds 严格对齐 32,768m 游戏世界与零点偏移', () => {
    const nw = tileCoordsToGameBounds(0, 0, 0);
    expect(nw.tileSpanMeters).toBe(MAP_WORLD_METERS / 4);
    expect(nw.gxMin).toBe(-ZERO_OFFSET_METERS);
    expect(nw.gxMax).toBe(-ZERO_OFFSET_METERS + 8192);
    expect(nw.gyTop).toBe(ZERO_OFFSET_METERS);
    expect(nw.gyBottom).toBe(ZERO_OFFSET_METERS - 8192);

    const centerSe = tileCoordsToGameBounds(0, 2, 2);
    expect(centerSe.gxMin).toBe(0);
    expect(centerSe.gyTop).toBe(0);

    const z6 = tileCoordsToGameBounds(6, 128, 128);
    expect(z6.tileSpanMeters).toBe(128);
    expect(z6.gxMin).toBe(0);
    expect(z6.gyTop).toBe(0);
  });

  it('双开关关闭时返回空透明 div，仅在网格/调试状态变化时触发 redraw', () => {
    const created = installMinimalDocumentStub();
    const layer = createOverlayGridLayer({
      showLabels: true,
      showMetricGrid: false,
      showTileDebug: false,
    }) as unknown as {
      createTile: (coords: L.Coords) => StubElement;
      updateOverlays: (next: { showLabels: boolean; showMetricGrid: boolean; showTileDebug: boolean }) => void;
      redraw: ReturnType<typeof vi.fn>;
    };

    const tile = layer.createTile({ z: 2, x: 5, y: 5 } as L.Coords);
    expect(tile.tagName).toBe('DIV');
    expect(created.filter((item) => item.tagName === 'CANVAS')).toHaveLength(0);

    // 仅切换 showLabels 不应触发重绘
    layer.updateOverlays({ showLabels: false, showMetricGrid: false, showTileDebug: false });
    expect(layer.redraw).not.toHaveBeenCalled();

    // 开启米制网格时触发重绘
    layer.updateOverlays({ showLabels: false, showMetricGrid: true, showTileDebug: false });
    expect(layer.redraw).toHaveBeenCalledTimes(1);
  });

  it('自定义瓦片 URL 协议白名单放行 https/http/站内路径并拦截危险协议', () => {
    expect(isSafeTileUrlTemplate('/tiles/day/{z}/{z},{y},{x}.jpg')).toBe(true);
    expect(isSafeTileUrlTemplate('https://cdn.example.com/{z}/{x}/{y}.webp')).toBe(true);
    expect(isSafeTileUrlTemplate('javascript:alert(1)')).toBe(false);
    expect(isSafeTileUrlTemplate('//evil.example.com/{z}/{x}/{y}.png')).toBe(false);
    expect(normalizeCustomTileUrl('javascript:alert(1)')).toBe(DEFAULT_DAY_TILE_TEMPLATE);
  });
});

describe('resolveDayTileBase 与 formatDayTileUrl 子路径/CDN 兼容', () => {
  it('默认根路径 "/" 输出 "/tiles/day" 且默认模板保持 "/tiles/day/{z}/{z},{y},{x}.jpg"', () => {
    expect(resolveDayTileBase()).toBe('/tiles/day');
    expect(resolveDayTileBase('/')).toBe('/tiles/day');
    expect(DEFAULT_DAY_TILE_TEMPLATE).toBe('/tiles/day/{z}/{z},{y},{x}.jpg');
  });

  it('兼容 GitHub Pages 子路径（有无尾部斜杠）并拼接正确瓦片 URL', () => {
    const withSlash = resolveDayTileBase('/gta6-map/');
    const withoutSlash = resolveDayTileBase('/gta6-map');
    expect(withSlash).toBe('/gta6-map/tiles/day');
    expect(withoutSlash).toBe('/gta6-map/tiles/day');
    expect(formatDayTileUrl(6, 100, 120, withSlash)).toBe(
      '/gta6-map/tiles/day/6/6,120,100.jpg',
    );
    expect(formatDayTileUrl(6, 100, 120, '/gta6-map/tiles/day/')).toBe(
      '/gta6-map/tiles/day/6/6,120,100.jpg',
    );
  });

  it('优先使用自定义 VITE_TILE_BASE_URL 并去除末尾多余斜杠', () => {
    const cdnBase = resolveDayTileBase('/gta6-map/', 'https://r2.example.com/day/');
    expect(cdnBase).toBe('https://r2.example.com/day');
    expect(formatDayTileUrl(6, 100, 120, cdnBase)).toBe(
      'https://r2.example.com/day/6/6,120,100.jpg',
    );
    expect(formatDayTileUrl(6, 100, 120, 'https://r2.example.com/day///')).toBe(
      'https://r2.example.com/day/6/6,120,100.jpg',
    );
  });

  it('非法协议 "javascript:alert(1)" 安全回退至基准路径', () => {
    expect(resolveDayTileBase('/gta6-map/', 'javascript:alert(1)')).toBe(
      '/gta6-map/tiles/day',
    );
    expect(resolveDayTileBase('/', 'javascript:alert(1)')).toBe('/tiles/day');
    expect(resolveDayTileBase('javascript:alert(1)')).toBe('/tiles/day');
    expect(formatDayTileUrl(6, 100, 120, 'javascript:alert(1)')).toBe(
      '/tiles/day/6/6,120,100.jpg',
    );
  });
});
