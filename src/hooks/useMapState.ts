/**
 * [INPUT]: 依赖 ../types/map 的全站类型、../utils/coords 的 Hash 编解码与边界常量、../data/categories 的 9+1 实机分类、../data/landmarksLoader 的异步加载与检索函数及 ../i18n 的浏览器/URL 语言检测与消息词库
 * [OUTPUT]: 导出 useMapState Hook、importUserStateJson、INITIAL_VIEWPORT、STORAGE_KEY 及 MapViewport、ImportResult 等状态接口
 * [POS]: 全图状态中枢，负责异步加载社区地标、9 大实机核心分类默认筛选、社区建筑档案开关、分离式 URL/手动/浏览器自动双语 locale 响应（不冻结自动检测结果）、按操作更新并跨标签页同步的 localStorage v3 存档（兼容 v2 迁移）、先校验文件再替换探索进度、JSON 导出与 URL Hash 双向同步
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CORE_GAME_CATEGORIES } from '../data/categories';
import { loadLandmarksDataset, searchLandmarks } from '../data/landmarksLoader';
import { detectBrowserLocale, getMessages, parseUrlLocale } from '../i18n';
import type {
  CustomPin,
  GameCoord,
  LandmarkCategory,
  LandmarksDataset,
  Locale,
  OverlayOptions,
  PersistedUserState,
  RealLandmark,
  TileViewMode,
  ToolMode,
} from '../types/map';
import {
  decodeMapHash,
  encodeMapHash,
  MAX_MAP_ZOOM,
  MIN_MAP_ZOOM,
  ZERO_OFFSET_METERS,
} from '../utils/coords';

export const STORAGE_KEY = 'gta6-leonida-real-v3';
const LEGACY_STORAGE_KEY_V2 = 'gta6-leonida-real-v2';

export interface MapViewport {
  gx: number;
  gy: number;
  z: number;
}

export interface ImportResult {
  ok: boolean;
  message: string;
  locale: Locale;
}

/** 默认初始视口：居中在列奥尼达核心区（罪恶城与中南部主陆） */
export const INITIAL_VIEWPORT: MapViewport = {
  gx: -1800,
  gy: 1200,
  z: 1.5,
};

const DEFAULT_OVERLAYS: OverlayOptions = {
  showLabels: true,
  showMetricGrid: false,
  showTileDebug: false,
};

const VALID_VIEW_MODES: ReadonlySet<TileViewMode> = new Set([
  'day',
  'night',
  'contrast',
  'custom',
]);

const CORE_CATEGORY_SET: ReadonlySet<LandmarkCategory> = new Set(CORE_GAME_CATEGORIES);

function createEmptyCategoryCounts(): Record<LandmarkCategory, number> {
  return {
    personal: 0,
    weapons_crime: 0,
    vehicle_services: 0,
    shops_style: 0,
    food_nightlife: 0,
    activities: 0,
    transport: 0,
    emergency_gov: 0,
    landmarks_events: 0,
    world_buildings: 0,
  };
}

function isFiniteInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function sanitizeCustomPin(raw: unknown): CustomPin | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !obj.id.trim()) return null;
  if (typeof obj.title !== 'string' || !obj.title.trim()) return null;
  const coords = obj.coords as Record<string, unknown> | undefined;
  if (
    !coords ||
    !isFiniteInRange(coords.gx, -ZERO_OFFSET_METERS, ZERO_OFFSET_METERS) ||
    !isFiniteInRange(coords.gy, -ZERO_OFFSET_METERS, ZERO_OFFSET_METERS)
  ) {
    return null;
  }
  const colorRaw =
    typeof obj.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(obj.color)
      ? obj.color
      : '#ff3b8d';
  const noteRaw = typeof obj.note === 'string' ? obj.note.slice(0, 300) : '';
  const createdAtRaw =
    typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt)
      ? obj.createdAt
      : Date.now();

  return {
    id: obj.id.slice(0, 80),
    title: obj.title.trim().slice(0, 80),
    note: noteRaw,
    color: colorRaw,
    coords: {
      gx: Math.round(coords.gx),
      gy: Math.round(coords.gy),
    },
    createdAt: createdAtRaw,
  };
}

/** 校验并归一化 v3 状态，同时兼容读取旧版 v2 存档结构 */
function sanitizePersistedState(raw: unknown): PersistedUserState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.version !== 3 && obj.version !== 2) return null;

  const collectedIds = Array.isArray(obj.collectedIds)
    ? Array.from(
        new Set(
          obj.collectedIds
            .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
            .slice(0, 10000),
        ),
      )
    : [];

  const customPins = Array.isArray(obj.customPins)
    ? obj.customPins
        .map(sanitizeCustomPin)
        .filter((pin): pin is CustomPin => pin !== null)
        .slice(0, 500)
    : [];

  const viewMode: TileViewMode =
    typeof obj.viewMode === 'string' && VALID_VIEW_MODES.has(obj.viewMode as TileViewMode)
      ? (obj.viewMode as TileViewMode)
      : 'day';

  const rawCustomUrl =
    typeof obj.customTileUrl === 'string' ? obj.customTileUrl.trim().slice(0, 500) : '';
  const customTileUrl =
    /^https?:\/\//i.test(rawCustomUrl) || (rawCustomUrl.startsWith('/') && !rawCustomUrl.startsWith('//'))
      ? rawCustomUrl
      : '';

  const rawOverlays = obj.overlays as Record<string, unknown> | undefined;
  const overlays: OverlayOptions = {
    showLabels:
      typeof rawOverlays?.showLabels === 'boolean'
        ? rawOverlays.showLabels
        : DEFAULT_OVERLAYS.showLabels,
    showMetricGrid:
      typeof rawOverlays?.showMetricGrid === 'boolean'
        ? rawOverlays.showMetricGrid
        : DEFAULT_OVERLAYS.showMetricGrid,
    showTileDebug:
      typeof rawOverlays?.showTileDebug === 'boolean'
        ? rawOverlays.showTileDebug
        : DEFAULT_OVERLAYS.showTileDebug,
  };

  const locale: Locale | undefined =
    obj.locale === 'zh' || obj.locale === 'en' ? obj.locale : undefined;

  return {
    version: 3,
    collectedIds,
    customPins,
    viewMode,
    customTileUrl,
    overlays,
    ...(locale ? { locale } : {}),
  };
}

/** 校验并解析导入的探索进度 JSON（按当前语言返回本地化提示） */
export function importUserStateJson(
  rawText: string,
  locale: Locale = 'zh',
): ({ ok: true; state: PersistedUserState } | { ok: false }) & ImportResult {
  const msg = getMessages(locale).state;
  try {
    const parsed: unknown = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, message: msg.importInvalidFormat, locale };
    }
    const obj = parsed as Record<string, unknown>;
    // File imports replace existing progress, so distinguish an explicit empty
    // backup from a malformed one. Keep migration of browser storage permissive.
    const { collectedIds, customPins } = obj;
    if (
      (!Array.isArray(collectedIds) && !Array.isArray(customPins)) ||
      (collectedIds !== undefined &&
        (!Array.isArray(collectedIds) ||
          collectedIds.some((id) => typeof id !== 'string' || !id.trim()))) ||
      (customPins !== undefined &&
        (!Array.isArray(customPins) || customPins.some((pin) => !sanitizeCustomPin(pin))))
    ) {
      return { ok: false, message: msg.importInvalidFormat, locale };
    }
    const valid = sanitizePersistedState({ ...obj, version: 3 });
    if (!valid) {
      return { ok: false, message: msg.importInvalidFormat, locale };
    }
    const resultLocale = valid.locale ?? locale;
    const resultMsg = getMessages(resultLocale).state;
    return {
      ok: true,
      state: valid,
      message: resultMsg.importSuccess(valid.collectedIds.length, valid.customPins.length),
      locale: resultLocale,
    };
  } catch (err: unknown) {
    const reason = err instanceof Error && err.message ? err.message : msg.importBadJson;
    return {
      ok: false,
      message: msg.importReadError(reason),
      locale,
    };
  }
}

function emptyStoredState(): PersistedUserState {
  return {
    version: 3,
    collectedIds: [],
    customPins: [],
    viewMode: 'day',
    customTileUrl: '',
    overlays: { ...DEFAULT_OVERLAYS },
  };
}

/** null means storage is inaccessible, not that the user cleared progress. */
export function readStoredState(
  storage: Pick<Storage, 'getItem'>,
): PersistedUserState | null {
  try {
    for (const key of [STORAGE_KEY, LEGACY_STORAGE_KEY_V2]) {
      const raw = storage.getItem(key);
      if (!raw) continue;
      try {
        const state = sanitizePersistedState(JSON.parse(raw));
        if (state) return state;
      } catch {
        // A damaged current record must not hide an intact legacy backup.
      }
    }
    return emptyStoredState();
  } catch {
    return null;
  }
}

function getLocalStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

type StateEdit = (latest: PersistedUserState) => PersistedUserState;

function useStoredProgress() {
  const [state, setState] = useState(() => {
    const storage = getLocalStorage();
    return (storage && readStoredState(storage)) ?? emptyStoredState();
  });
  const lastStored = useRef(state);
  const pending = useRef<StateEdit[]>([]);

  const getLatest = useCallback(() => {
    const storage = getLocalStorage();
    const read = storage && readStoredState(storage);
    if (read) lastStored.current = read;
    return {
      storage: read ? storage : null,
      state: pending.current.reduce((current, edit) => edit(current), lastStored.current),
    };
  }, []);

  const editState = useCallback(
    (edit: StateEdit, requireSaved = false): boolean => {
      const { storage, state: latest } = getLatest();
      const next = edit(latest);
      if (storage) {
        try {
          storage.setItem(STORAGE_KEY, JSON.stringify(next));
          lastStored.current = next;
          pending.current = [];
          setState(next);
          return true;
        } catch {
          // Keep the map usable when storage is full or disabled.
        }
      }
      // A failed import leaves the existing session intact and reports failure.
      if (!requireSaved) {
        pending.current.push(edit);
        setState(next);
      }
      return false;
    },
    [getLatest],
  );

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (
        event.storageArea === getLocalStorage() &&
        (event.key === STORAGE_KEY || event.key === LEGACY_STORAGE_KEY_V2 || event.key === null)
      ) {
        // Read current storage, not the possibly superseded event.newValue.
        setState(getLatest().state);
      }
    };
    window.addEventListener('storage', sync);
    setState(getLatest().state);
    return () => window.removeEventListener('storage', sync);
  }, [getLatest]);

  return { state, editState, getLatest };
}

function getInitialSidebarOpen(): boolean {
  if (typeof window === 'undefined') return true;
  return window.innerWidth >= 1024;
}

export function useMapState() {
  const initialHash = useMemo(() => {
    if (typeof window === 'undefined') return {};
    return decodeMapHash(window.location.hash);
  }, []);

  const { state: persisted, editState, getLatest } = useStoredProgress();

  const initialViewport = useMemo<MapViewport>(() => {
    return {
      gx: initialHash.gx ?? INITIAL_VIEWPORT.gx,
      gy: initialHash.gy ?? INITIAL_VIEWPORT.gy,
      z: initialHash.z ?? INITIAL_VIEWPORT.z,
    };
  }, [initialHash]);

  const [dataset, setDataset] = useState<LandmarksDataset | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState<number>(0);

  const [urlLocale, setUrlLocale] = useState<Locale | undefined>(() =>
    typeof window === 'undefined' ? undefined : parseUrlLocale(window.location.search, window.location.hash),
  );
  const manualLocale = persisted.locale ?? null;
  const [browserLocale, setBrowserLocale] = useState<Locale>(() => detectBrowserLocale());
  const locale: Locale = urlLocale ?? manualLocale ?? browserLocale;
  const localeRef = useRef<Locale>(locale);
  localeRef.current = locale;
  const handleSetLocale = useCallback((next: Locale) => {
    setUrlLocale(undefined);
    setFragmentLocale(next);
    editState((latest) => ({ ...latest, locale: next }));
  }, [editState]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onLanguageChange = () => setBrowserLocale(detectBrowserLocale());
    window.addEventListener('languagechange', onLanguageChange);
    return () => window.removeEventListener('languagechange', onLanguageChange);
  }, []);

  const [linkedMode, setLinkedMode] = useState<TileViewMode | undefined>(initialHash.mode);
  const viewMode = linkedMode ?? persisted.viewMode;
  const { customTileUrl, overlays, customPins } = persisted;
  const setViewMode = useCallback((next: TileViewMode) => {
    setLinkedMode(undefined);
    editState((latest) => ({ ...latest, viewMode: next }));
  }, [editState]);
  const setCustomTileUrl = useCallback((next: string) => {
    editState((latest) => ({ ...latest, customTileUrl: next }));
  }, [editState]);

  // 默认仅勾选 GTA VI 实机 9 大核心分类，world_buildings 默认关闭
  const [activeCategories, setActiveCategories] = useState<Set<LandmarkCategory>>(
    () => new Set<LandmarkCategory>(CORE_GAME_CATEGORIES),
  );
  const [onlyEnterable, setOnlyEnterable] = useState<boolean>(false);
  const [hideCollected, setHideCollected] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [selectedPoiId, setSelection] = useState<string | null>(initialHash.poi ?? null);
  const [navigation, setNavigation] = useState(() => ({
    viewport: initialViewport, poi: initialHash.poi ?? null,
    poiZoom: initialHash.z ?? Math.max(initialViewport.z, 5),
  }));
  const pendingLinkPoi = useRef<string | null>(initialHash.poi ?? null);
  const setSelectedPoiId = useCallback((id: string | null) => {
    pendingLinkPoi.current = null;
    setSelection(id);
  }, []);
  const collectedIds = useMemo(() => new Set(persisted.collectedIds), [persisted.collectedIds]);

  const [toolMode, setToolMode] = useState<ToolMode>('browse');
  const [measurePoints, setMeasurePoints] = useState<GameCoord[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(getInitialSidebarOpen);

  const [viewport, setViewport] = useState<MapViewport>(initialViewport);
  const hashTimerRef = useRef<number | null>(null);
  const urlRef = useRef(typeof window === 'undefined' ? '' : window.location.href);
  const [fragmentLocale, setFragmentLocale] = useState(initialHash.lang);

  useEffect(() => {
    const applyLocation = () => {
      if (urlRef.current === window.location.href) return;
      urlRef.current = window.location.href;
      if (hashTimerRef.current !== null) window.clearTimeout(hashTimerRef.current);
      const { gx, gy, z, mode, poi, lang } = decodeMapHash(window.location.hash);
      const target = { gx: gx ?? INITIAL_VIEWPORT.gx, gy: gy ?? INITIAL_VIEWPORT.gy, z: z ?? INITIAL_VIEWPORT.z };
      pendingLinkPoi.current = poi ?? null;
      setNavigation({ viewport: target, poi: poi ?? null, poiZoom: z ?? Math.max(target.z, 5) });
      setViewport(target);
      setSelection(poi ?? null);
      setLinkedMode(mode);
      setFragmentLocale(lang);
      setUrlLocale(parseUrlLocale(window.location.search, window.location.hash));
    };
    window.addEventListener('popstate', applyLocation);
    window.addEventListener('hashchange', applyLocation);
    return () => {
      window.removeEventListener('popstate', applyLocation);
      window.removeEventListener('hashchange', applyLocation);
    };
  }, []);

  const consumeLinkPoi = useCallback((id: string) => {
    if (pendingLinkPoi.current !== id) return false;
    pendingLinkPoi.current = null;
    return true;
  }, []);

  const showWorldBuildings = activeCategories.has('world_buildings');

  /* -------------------------------------------------------------------------- */
  /* 异步加载真实中文地标数据集                                                   */
  /* -------------------------------------------------------------------------- */
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    loadLandmarksDataset()
      .then((data) => {
        if (!active) return;
        setDataset(data);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        const message =
          err instanceof Error ? err.message : getMessages(localeRef.current).app.errorFallback;
        setError(message);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadToken]);

  const retryLoad = useCallback(() => {
    setReloadToken((n) => n + 1);
  }, []);

  /* -------------------------------------------------------------------------- */
  /* 防抖同步视口、模式、显式语言与选中地标到 URL Hash                            */
  /* -------------------------------------------------------------------------- */
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (hashTimerRef.current !== null) {
      window.clearTimeout(hashTimerRef.current);
    }
    const sourceUrl = urlRef.current;
    hashTimerRef.current = window.setTimeout(() => {
      if (window.location.href !== sourceUrl) return;
      const nextHash = encodeMapHash({
        z: Math.max(MIN_MAP_ZOOM, Math.min(MAX_MAP_ZOOM, viewport.z)),
        gx: viewport.gx,
        gy: viewport.gy,
        mode: linkedMode,
        poi: selectedPoiId ?? undefined,
        lang: fragmentLocale,
      });
      if (nextHash && window.location.hash !== nextHash) {
        window.history.replaceState(window.history.state, '', nextHash);
        urlRef.current = window.location.href;
      }
    }, 240);

    return () => {
      if (hashTimerRef.current !== null) {
        window.clearTimeout(hashTimerRef.current);
      }
    };
  }, [viewport, linkedMode, selectedPoiId, fragmentLocale, navigation]);

  /* -------------------------------------------------------------------------- */
  /* 索引与多维实时筛选                                                          */
  /* -------------------------------------------------------------------------- */
  const landmarkById = useMemo(() => {
    const map = new Map<string, RealLandmark>();
    if (!dataset) return map;
    for (const item of dataset.landmarks) {
      map.set(item.id, item);
    }
    return map;
  }, [dataset]);

  const selectedLandmark = useMemo(() => {
    if (!selectedPoiId) return null;
    return landmarkById.get(selectedPoiId) ?? null;
  }, [landmarkById, selectedPoiId]);

  /** 不含分类开关的基准筛选集合，供 9+1 分类计数与近距展开使用 */
  const baseFilteredLandmarks = useMemo(() => {
    if (!dataset) return [];
    const trimmed = searchQuery.trim();
    const candidates = trimmed
      ? searchLandmarks(dataset.landmarks, trimmed, dataset.landmarks.length)
      : dataset.landmarks;

    return candidates.filter((item) => {
      if (onlyEnterable && !item.isEnterable) return false;
      if (hideCollected && collectedIds.has(item.id)) return false;
      return true;
    });
  }, [dataset, searchQuery, onlyEnterable, hideCollected, collectedIds]);

  const categoryCounts = useMemo(() => {
    const counts = createEmptyCategoryCounts();
    for (const item of baseFilteredLandmarks) {
      counts[item.category] = (counts[item.category] ?? 0) + 1;
    }
    return counts;
  }, [baseFilteredLandmarks]);

  const filteredLandmarks = useMemo(() => {
    return baseFilteredLandmarks.filter((item) => activeCategories.has(item.category));
  }, [baseFilteredLandmarks, activeCategories]);

  const progressStats = useMemo(() => {
    const totalCount = dataset?.meta.totalCount ?? 0;
    const enterableTotalCount = dataset?.meta.enterableCount ?? 0;
    let coreTotalCount = 0;
    let worldBuildingsCount = 0;
    let collectedCount = 0;
    let coreCollectedCount = 0;

    if (dataset) {
      for (const item of dataset.landmarks) {
        if (CORE_CATEGORY_SET.has(item.category)) {
          coreTotalCount += 1;
        } else {
          worldBuildingsCount += 1;
        }
      }

      for (const id of collectedIds) {
        const item = landmarkById.get(id);
        if (!item) continue;
        collectedCount += 1;
        if (CORE_CATEGORY_SET.has(item.category)) {
          coreCollectedCount += 1;
        }
      }
    }

    const denominator = showWorldBuildings ? totalCount : coreTotalCount;
    const numerator = showWorldBuildings ? collectedCount : coreCollectedCount;
    const percentage = denominator > 0 ? Math.min(100, (numerator / denominator) * 100) : 0;

    return {
      collectedCount,
      totalCount,
      coreCollectedCount,
      coreTotalCount,
      worldBuildingsCount,
      enterableTotalCount,
      displayNumerator: numerator,
      displayDenominator: denominator,
      percentage,
    };
  }, [dataset, collectedIds, landmarkById, showWorldBuildings]);

  /* -------------------------------------------------------------------------- */
  /* 状态操作动作                                                                */
  /* -------------------------------------------------------------------------- */
  const toggleCategory = useCallback((category: LandmarkCategory) => {
    setActiveCategories((prev) => {
      const next = new Set(prev);
      if (next.has(category)) {
        next.delete(category);
      } else {
        next.add(category);
      }
      return next;
    });
  }, []);

  const ensureCategoryEnabled = useCallback((category: LandmarkCategory) => {
    setActiveCategories((prev) => {
      if (prev.has(category)) return prev;
      const next = new Set(prev);
      next.add(category);
      return next;
    });
  }, []);

  const onToggleWorldBuildings = useCallback(() => {
    setActiveCategories((prev) => {
      const next = new Set(prev);
      if (next.has('world_buildings')) {
        next.delete('world_buildings');
      } else {
        next.add('world_buildings');
      }
      return next;
    });
  }, []);

  const selectCoreCategories = useCallback(() => {
    setActiveCategories((prev) => {
      const next = new Set<LandmarkCategory>(CORE_GAME_CATEGORIES);
      if (prev.has('world_buildings')) {
        next.add('world_buildings');
      }
      return next;
    });
  }, []);

  const clearAllCategories = useCallback(() => {
    setActiveCategories(new Set());
  }, []);

  const toggleCollected = useCallback((landmarkId: string) => {
    const collect = !collectedIds.has(landmarkId);
    editState((latest) => ({
      ...latest,
      collectedIds: collect
        ? [landmarkId, ...latest.collectedIds.filter((id) => id !== landmarkId)].slice(0, 10000)
        : latest.collectedIds.filter((id) => id !== landmarkId),
    }));
  }, [collectedIds, editState]);

  const updateOverlay = useCallback(
    <K extends keyof OverlayOptions>(key: K, value: OverlayOptions[K]) => {
      editState((latest) => ({ ...latest, overlays: { ...latest.overlays, [key]: value } }));
    },
    [editState],
  );

  const toggleMetricGrid = useCallback(() => {
    updateOverlay('showMetricGrid', !overlays.showMetricGrid);
  }, [overlays.showMetricGrid, updateOverlay]);

  const addCustomPin = useCallback(
    (input: { title: string; note: string; color: string; coords: GameCoord }): CustomPin => {
      const gx = Math.round(input.coords.gx);
      const gy = Math.round(input.coords.gy);
      const pin: CustomPin = {
        id: `pin-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        title:
          input.title.trim().slice(0, 80) ||
          getMessages(locale).overlays.pinModal.defaultTitle(gx, gy),
        note: input.note.trim().slice(0, 300),
        color: /^#[0-9a-fA-F]{6}$/.test(input.color) ? input.color : '#ff3b8d',
        coords: { gx, gy },
        createdAt: Date.now(),
      };
      editState((latest) => ({ ...latest, customPins: [pin, ...latest.customPins].slice(0, 500) }));
      return pin;
    },
    [locale, editState],
  );

  const removeCustomPin = useCallback((pinId: string) => {
    editState((latest) => ({ ...latest, customPins: latest.customPins.filter((pin) => pin.id !== pinId) }));
  }, [editState]);

  const addMeasurePoint = useCallback((coord: GameCoord) => {
    setMeasurePoints((prev) => [...prev, { gx: Math.round(coord.gx), gy: Math.round(coord.gy) }]);
  }, []);

  const undoMeasurePoint = useCallback(() => {
    setMeasurePoints((prev) => prev.slice(0, -1));
  }, []);

  const clearMeasurePoints = useCallback(() => {
    setMeasurePoints([]);
  }, []);

  const handleSetToolMode = useCallback((mode: ToolMode) => {
    setToolMode((prev) => {
      const next = prev === mode ? 'browse' : mode;
      if (next !== 'measure') {
        setMeasurePoints([]);
      }
      return next;
    });
  }, []);

  const resetToolMode = useCallback(() => {
    setToolMode('browse');
    setMeasurePoints([]);
  }, []);

  /* -------------------------------------------------------------------------- */
  /* JSON 导入 / 导出与分享链接生成                                               */
  /* -------------------------------------------------------------------------- */
  const exportProgressJson = useCallback(() => {
    const { state: payload } = getLatest();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'gta6-leonida-progress-v3.json';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }, [getLatest]);

  const importProgressJson = useCallback(
    (jsonText: string): ImportResult => {
      const parsed = importUserStateJson(jsonText, locale);
      if (!parsed.ok) {
        return { ok: false, message: parsed.message, locale: parsed.locale };
      }
      const valid = parsed.state;
      const saved = editState(
        (latest) => ({ ...valid, locale: valid.locale ?? latest.locale }),
        true,
      );
      if (!saved) {
        return { ok: false, message: getMessages(locale).state.importSaveError, locale };
      }
      setLinkedMode(undefined);
      if (valid.locale) setUrlLocale(undefined);
      return {
        ok: true,
        message: parsed.message,
        locale: parsed.locale,
      };
    },
    [locale, editState],
  );

  const buildShareUrl = useCallback(
    (target?: RealLandmark | null): string => {
      const base = `${window.location.origin}${window.location.pathname}`;
      const explicitLang = urlLocale ?? manualLocale ?? undefined;
      const hash = encodeMapHash(
        target
          ? {
              z: Math.max(5.5, viewport.z),
              gx: target.coords.gx,
              gy: target.coords.gy,
              mode: viewMode,
              poi: target.id,
              ...(explicitLang ? { lang: explicitLang } : {}),
            }
          : {
              z: viewport.z,
              gx: viewport.gx,
              gy: viewport.gy,
              mode: viewMode,
              poi: selectedPoiId ?? undefined,
              ...(explicitLang ? { lang: explicitLang } : {}),
            },
      );
      return `${base}${hash}`;
    },
    [viewport, viewMode, selectedPoiId, manualLocale, urlLocale],
  );

  return {
    dataset,
    loading,
    error,
    retryLoad,
    locale,
    setLocale: handleSetLocale,
    initialViewport,
    navigation,
    consumeLinkPoi,
    viewport,
    setViewport,
    viewMode,
    setViewMode,
    customTileUrl,
    setCustomTileUrl,
    overlays,
    updateOverlay,
    toggleMetricGrid,
    activeCategories,
    toggleCategory,
    ensureCategoryEnabled,
    selectCoreCategories,
    clearAllCategories,
    showWorldBuildings,
    onToggleWorldBuildings,
    onlyEnterable,
    setOnlyEnterable,
    hideCollected,
    setHideCollected,
    searchQuery,
    setSearchQuery,
    selectedPoiId,
    setSelectedPoiId,
    selectedLandmark,
    collectedIds,
    toggleCollected,
    customPins,
    addCustomPin,
    removeCustomPin,
    toolMode,
    setToolMode: handleSetToolMode,
    resetToolMode,
    measurePoints,
    addMeasurePoint,
    undoMeasurePoint,
    clearMeasurePoints,
    sidebarOpen,
    setSidebarOpen,
    baseFilteredLandmarks,
    filteredLandmarks,
    categoryCounts,
    progressStats,
    exportProgressJson,
    importProgressJson,
    buildShareUrl,
  };
}
