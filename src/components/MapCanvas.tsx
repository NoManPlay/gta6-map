/**
 * [INPUT]: 依赖 react、leaflet、../i18n（useI18n、getAreaName、getDistrictName、getMessages）、../types/map、../utils/coords、../tiles/GtadbTileLayer、../tiles/GridDebugLayer、../data/landmarksLoader、./mapMarkers 与 ./MapToolOverlays
 * [OUTPUT]: 导出 MapCanvas 组件与 MapCanvasHandle、CursorTelemetry 接口
 * [POS]: 全屏 Leaflet L.CRS.Simple 实景瓦片地图画布核心，提供零抖动连续缩放、增量标记协调、无闪烁视图切换、zh/en 双语区域字标与遥测联动
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import L from 'leaflet';
import { findNearestAreaAt } from '../data/landmarksLoader';
import {
  getAreaName,
  getDistrictName,
  getMessages,
  useI18n,
} from '../i18n';
import {
  createOverlayGridLayer,
  type OverlayGridLayer,
} from '../tiles/GridDebugLayer';
import {
  createCustomUrlTileLayer,
  createGtadbDayTileLayer,
} from '../tiles/GtadbTileLayer';
import type {
  CustomPin,
  GameCoord,
  LandmarksDataset,
  OverlayOptions,
  RealLandmark,
  TileViewMode,
  ToolMode,
} from '../types/map';
import {
  gameToLatLng,
  latLngToGame,
  MAX_MAP_ZOOM,
  MIN_MAP_ZOOM,
} from '../utils/coords';
import type { MapViewport } from '../hooks/useMapState';
import {
  bindBlipTooltip,
  bindCustomPinTooltip,
  bindMeasureVertexTooltip,
  buildBlipSignature,
  buildMarkerRenderPlan,
  createAreaLabelDivIcon,
  createCustomPinDivIcon,
  createGtaBlipDivIcon,
  createMeasureVertexDivIcon,
  STACK_EXPAND_MAX_ZOOM,
  type StackedBlip,
} from './mapMarkers';
import { MapToolOverlays } from './MapToolOverlays';

export interface CursorTelemetry {
  coord: GameCoord;
  areaZh: string;
  districtZh: string;
  areaEn?: string;
  districtEn?: string;
}

export interface MapCanvasHandle {
  applyLinkedViewport: (coord: GameCoord, zoom: number) => void;
  flyToCoord: (coord: GameCoord, zoom?: number) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetView: () => void;
}

interface MapCanvasProps {
  dataset: LandmarksDataset | null;
  filteredLandmarks: RealLandmark[];
  initialViewport: MapViewport;
  viewMode: TileViewMode;
  customTileUrl: string;
  overlays: OverlayOptions;
  selectedPoiId: string | null;
  collectedIds: Set<string>;
  customPins: CustomPin[];
  toolMode: ToolMode;
  measurePoints: GameCoord[];
  onViewportChange: (next: MapViewport) => void;
  onCursorMove: (telemetry: CursorTelemetry) => void;
  onSelectPoi: (id: string | null) => void;
  onAddMeasurePoint: (coord: GameCoord) => void;
  onUndoMeasurePoint: () => void;
  onClearMeasurePoints: () => void;
  onExitToolMode: () => void;
  onSaveCustomPin: (input: {
    title: string;
    note: string;
    color: string;
    coords: GameCoord;
  }) => void;
}

interface RenderedBlipRecord {
  marker: L.Marker;
  signature: string;
  blip: StackedBlip;
}

const MAX_MAP_BOUNDS = L.latLngBounds([-1220, -220], [220, 1220]);
const DEFAULT_RESET_COORD: GameCoord = { gx: -1800, gy: 1200 };
const DEFAULT_RESET_ZOOM = 1.5;

/** 计算标记层级权重：选中最顶层 -> 叠堆/核心据点 -> 可进入 -> 普通点 -> 建筑微标 */
function computeBlipZIndex(blip: StackedBlip, isSelected: boolean): number {
  if (isSelected) return 700;
  if (blip.isMicroBuilding) return 120;
  if (blip.stackCount > 0) return 420;
  if (blip.landmark.lodPriority === 1) return 380;
  if (blip.landmark.isEnterable) return 340;
  return 260;
}

export const MapCanvas = forwardRef<MapCanvasHandle, MapCanvasProps>(function MapCanvas(
  {
    dataset,
    filteredLandmarks,
    initialViewport,
    viewMode,
    customTileUrl,
    overlays,
    selectedPoiId,
    collectedIds,
    customPins,
    toolMode,
    measurePoints,
    onViewportChange,
    onCursorMove,
    onSelectPoi,
    onAddMeasurePoint,
    onUndoMeasurePoint,
    onClearMeasurePoints,
    onExitToolMode,
    onSaveCustomPin,
  },
  ref,
) {
  const { locale, t } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const applyingLinkedViewport = useRef(false);
  const mapRef = useRef<L.Map | null>(null);
  const baseTileLayerRef = useRef<L.GridLayer | null>(null);
  const activeSourceKeyRef = useRef<string | null>(null);
  const overlayGridLayerRef = useRef<OverlayGridLayer | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const renderedMarkersRef = useRef<Map<string, RenderedBlipRecord>>(new Map());
  const areaLabelLayerRef = useRef<L.LayerGroup | null>(null);
  const customPinLayerRef = useRef<L.LayerGroup | null>(null);
  const measureLayerRef = useRef<L.LayerGroup | null>(null);
  const lastCursorCoordRef = useRef<GameCoord | null>(null);

  const [pendingPinCoord, setPendingPinCoord] = useState<GameCoord | null>(null);
  const [overflowCount, setOverflowCount] = useState<number | null>(null);
  const [mapReady, setMapReady] = useState<boolean>(false);

  /* 保持最新回调与状态给 Leaflet 原生事件监听器 */
  const latestRef = useRef({
    locale,
    t,
    dataset,
    filteredLandmarks,
    selectedPoiId,
    collectedIds,
    toolMode,
    onViewportChange,
    onCursorMove,
    onSelectPoi,
    onAddMeasurePoint,
  });
  latestRef.current = {
    locale,
    t,
    dataset,
    filteredLandmarks,
    selectedPoiId,
    collectedIds,
    toolMode,
    onViewportChange,
    onCursorMove,
    onSelectPoi,
    onAddMeasurePoint,
  };

  /* -------------------------------------------------------------------------- */
  /* 增量标记协调：仅增删离屏点或更新状态签名变化的图标，实现平移缩放零闪烁        */
  /* -------------------------------------------------------------------------- */
  const reconcileMarkersInViewport = useCallback(() => {
    const map = mapRef.current;
    const layer = markerLayerRef.current;
    if (!map || !layer) return;

    const rendered = renderedMarkersRef.current;
    const {
      locale: currentLocale,
      dataset: currentDataset,
      filteredLandmarks: list,
      selectedPoiId: currentSelectedId,
      collectedIds: collected,
    } = latestRef.current;

    let effectiveList = list;
    if (currentSelectedId && currentDataset) {
      const alreadyInList = list.some((item) => item.id === currentSelectedId);
      if (!alreadyInList) {
        const selectedItem = currentDataset.landmarks.find((item) => item.id === currentSelectedId);
        if (selectedItem) {
          effectiveList = [...list, selectedItem];
        }
      }
    }

    if (effectiveList.length === 0) {
      if (rendered.size > 0) {
        for (const record of rendered.values()) {
          layer.removeLayer(record.marker);
        }
        rendered.clear();
      }
      setOverflowCount((prev) => (prev === null ? prev : null));
      return;
    }

    const plan = buildMarkerRenderPlan(effectiveList, map, currentSelectedId);
    const currentZoom = map.getZoom();
    const canExpandStack = currentZoom < STACK_EXPAND_MAX_ZOOM;
    setOverflowCount((prev) => (prev === plan.overflowCount ? prev : plan.overflowCount));

    const nextIds = new Set<string>();

    for (let i = 0; i < plan.blips.length; i += 1) {
      const blip = plan.blips[i];
      const { landmark } = blip;
      const id = landmark.id;
      nextIds.add(id);

      const isSelected = id === currentSelectedId;
      const isCollected = collected.has(id);
      const nextSignature = buildBlipSignature(
        blip,
        isSelected,
        isCollected,
        canExpandStack,
        currentLocale,
      );
      const existing = rendered.get(id);

      if (existing) {
        existing.blip = blip;
        if (existing.signature !== nextSignature) {
          existing.marker.setIcon(
            createGtaBlipDivIcon(blip, isCollected, isSelected, currentLocale),
          );
          existing.marker.setZIndexOffset(computeBlipZIndex(blip, isSelected));
          bindBlipTooltip(existing.marker, blip, currentZoom, currentLocale);
          existing.signature = nextSignature;
        }
        continue;
      }

      const [lat, lng] = gameToLatLng(landmark.coords);
      const marker = L.marker([lat, lng], {
        icon: createGtaBlipDivIcon(blip, isCollected, isSelected, currentLocale),
        keyboard: true,
        zIndexOffset: computeBlipZIndex(blip, isSelected),
      });

      bindBlipTooltip(marker, blip, currentZoom, currentLocale);

      marker.on('click', (event) => {
        L.DomEvent.stopPropagation(event);
        const liveRecord = renderedMarkersRef.current.get(id);
        const liveStackCount = liveRecord?.blip.stackCount ?? 0;
        const zoomNow = map.getZoom();
        if (liveStackCount > 0 && zoomNow < STACK_EXPAND_MAX_ZOOM) {
          const targetZoom = Math.min(MAX_MAP_ZOOM, zoomNow + 1.5);
          map.flyTo([lat, lng], targetZoom, { duration: 0.45 });
          return;
        }
        latestRef.current.onSelectPoi(id);
      });

      marker.addTo(layer);
      rendered.set(id, {
        marker,
        signature: nextSignature,
        blip,
      });
    }

    for (const [id, record] of rendered.entries()) {
      if (!nextIds.has(id)) {
        layer.removeLayer(record.marker);
        rendered.delete(id);
      }
    }
  }, []);

  /* -------------------------------------------------------------------------- */
  /* 初始化 Leaflet 地图实例（连续缩放防抖动 + rAF 光标/缩放遥测）               */
  /* -------------------------------------------------------------------------- */
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const map = L.map(container, {
      crs: L.CRS.Simple,
      minZoom: MIN_MAP_ZOOM,
      maxZoom: MAX_MAP_ZOOM,
      zoomSnap: 0,
      zoomDelta: 0.75,
      wheelPxPerZoomLevel: 120,
      wheelDebounceTime: 40,
      bounceAtZoomLimits: false,
      zoomAnimation: true,
      markerZoomAnimation: true,
      attributionControl: false,
      zoomControl: false,
      maxBounds: MAX_MAP_BOUNDS,
      maxBoundsViscosity: 0.45,
      preferCanvas: true,
    });

    const [initLat, initLng] = gameToLatLng({
      gx: initialViewport.gx,
      gy: initialViewport.gy,
    });
    map.setView([initLat, initLng], initialViewport.z);

    const overlayLayer = createOverlayGridLayer(overlays, latestRef.current.locale);
    overlayLayer.addTo(map);
    overlayGridLayerRef.current = overlayLayer;

    const areaLayer = L.layerGroup().addTo(map);
    const markerLayer = L.layerGroup().addTo(map);
    const pinLayer = L.layerGroup().addTo(map);
    const measureLayer = L.layerGroup().addTo(map);

    areaLabelLayerRef.current = areaLayer;
    markerLayerRef.current = markerLayer;
    customPinLayerRef.current = pinLayer;
    measureLayerRef.current = measureLayer;
    mapRef.current = map;

    let cursorRafId: number | null = null;
    let zoomRafId: number | null = null;
    let pendingLatLng: L.LatLng | null = null;

    const flushCursorTelemetry = () => {
      cursorRafId = null;
      if (!pendingLatLng) return;
      const coord = latLngToGame(pendingLatLng.lat, pendingLatLng.lng);
      lastCursorCoordRef.current = coord;
      const areas = latestRef.current.dataset?.areas ?? [];
      const nearest = areas.length > 0 ? findNearestAreaAt(areas, coord) : null;
      const currentLocale = latestRef.current.locale;
      const fallbackUnknown = latestRef.current.t.footer.unknownArea;
      const areaZh = nearest
        ? getAreaName(nearest.area, 'zh')
        : getMessages('zh').footer.unknownArea;
      const areaEn = nearest
        ? getAreaName(nearest.area, 'en')
        : getMessages('en').footer.unknownArea;
      const districtZh = nearest?.district ? getDistrictName(nearest.district, 'zh') : '';
      const districtEn = nearest?.district ? getDistrictName(nearest.district, 'en') : '';
      latestRef.current.onCursorMove({
        coord,
        areaZh: currentLocale === 'zh' ? areaZh || fallbackUnknown : areaZh,
        districtZh,
        areaEn: currentLocale === 'en' ? areaEn || fallbackUnknown : areaEn,
        districtEn,
      });
    };

    const handleMouseMove = (event: L.LeafletMouseEvent) => {
      pendingLatLng = event.latlng;
      if (cursorRafId === null) {
        cursorRafId = window.requestAnimationFrame(flushCursorTelemetry);
      }
    };

    /* 轻量缩放 rAF：仅同步底部遥测 zoom 读数，绝不在缩放动画期间操作 Leaflet 标记 */
    const flushZoomTelemetry = () => {
      zoomRafId = null;
      const center = map.getCenter();
      const coord = latLngToGame(center.lat, center.lng);
      latestRef.current.onViewportChange({
        gx: coord.gx,
        gy: coord.gy,
        z: map.getZoom(),
      });
    };

    const handleZoomProgress = () => {
      if (zoomRafId === null) {
        zoomRafId = window.requestAnimationFrame(flushZoomTelemetry);
      }
    };

    /* 严禁同时绑定 zoomend：Leaflet 缩放结束后必发 moveend，单事件触发视口同步与增量标记协调 */
    const handleMoveEnd = () => {
      if (applyingLinkedViewport.current) return;
      if (zoomRafId !== null) {
        window.cancelAnimationFrame(zoomRafId);
        zoomRafId = null;
      }
      const center = map.getCenter();
      const coord = latLngToGame(center.lat, center.lng);
      latestRef.current.onViewportChange({
        gx: coord.gx,
        gy: coord.gy,
        z: map.getZoom(),
      });
      reconcileMarkersInViewport();
    };

    const handleMapClick = (event: L.LeafletMouseEvent) => {
      const coord = latLngToGame(event.latlng.lat, event.latlng.lng);
      const mode = latestRef.current.toolMode;
      if (mode === 'measure') {
        latestRef.current.onAddMeasurePoint(coord);
        return;
      }
      if (mode === 'pin') {
        setPendingPinCoord(coord);
        return;
      }
      latestRef.current.onSelectPoi(null);
    };

    const handleContextMenu = (event: L.LeafletMouseEvent) => {
      event.originalEvent.preventDefault();
      const coord = latLngToGame(event.latlng.lat, event.latlng.lng);
      setPendingPinCoord(coord);
    };

    map.on('mousemove', handleMouseMove);
    map.on('zoom', handleZoomProgress);
    map.on('moveend', handleMoveEnd);
    map.on('click', handleMapClick);
    map.on('contextmenu', handleContextMenu);

    setMapReady(true);

    return () => {
      if (cursorRafId !== null) {
        window.cancelAnimationFrame(cursorRafId);
      }
      if (zoomRafId !== null) {
        window.cancelAnimationFrame(zoomRafId);
      }
      map.off('mousemove', handleMouseMove);
      map.off('zoom', handleZoomProgress);
      map.off('moveend', handleMoveEnd);
      map.off('click', handleMapClick);
      map.off('contextmenu', handleContextMenu);
      renderedMarkersRef.current.clear();
      areaLayer.clearLayers();
      markerLayer.clearLayers();
      pinLayer.clearLayers();
      measureLayer.clearLayers();
      if (baseTileLayerRef.current) {
        map.removeLayer(baseTileLayerRef.current);
        baseTileLayerRef.current = null;
      }
      activeSourceKeyRef.current = null;
      if (overlayGridLayerRef.current) {
        map.removeLayer(overlayGridLayerRef.current);
        overlayGridLayerRef.current = null;
      }
      map.remove();
      mapRef.current = null;
      areaLabelLayerRef.current = null;
      markerLayerRef.current = null;
      customPinLayerRef.current = null;
      measureLayerRef.current = null;
      setMapReady(false);
    };
    // 仅在首次挂载时创建 Leaflet 实例
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* -------------------------------------------------------------------------- */
  /* 无闪烁切换底图视图模式：day/night/contrast 仅切容器 CSS 类，不重建瓦片图层   */
  /* -------------------------------------------------------------------------- */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const el = map.getContainer();
    el.classList.toggle('map-mode-night', viewMode === 'night');
    el.classList.toggle('map-mode-contrast', viewMode === 'contrast');

    const trimmedCustom = customTileUrl.trim();
    const nextSourceKey =
      viewMode === 'custom' && trimmedCustom.length > 0
        ? `custom:${trimmedCustom}`
        : 'day';

    if (activeSourceKeyRef.current === nextSourceKey && baseTileLayerRef.current) {
      return;
    }

    if (baseTileLayerRef.current) {
      map.removeLayer(baseTileLayerRef.current);
      baseTileLayerRef.current = null;
    }

    const nextLayer: L.GridLayer =
      nextSourceKey === 'day'
        ? createGtadbDayTileLayer()
        : createCustomUrlTileLayer(trimmedCustom);

    nextLayer.addTo(map);
    nextLayer.bringToBack();
    baseTileLayerRef.current = nextLayer;
    activeSourceKeyRef.current = nextSourceKey;
  }, [viewMode, customTileUrl, mapReady]);

  /* -------------------------------------------------------------------------- */
  /* 同步叠加层选项与语言（米制网格 / 瓦片调试框）                                */
  /* -------------------------------------------------------------------------- */
  useEffect(() => {
    if (!mapReady || !overlayGridLayerRef.current) return;
    overlayGridLayerRef.current.updateOverlays(overlays);
  }, [overlays, mapReady]);

  useEffect(() => {
    if (!mapReady || !overlayGridLayerRef.current) return;
    overlayGridLayerRef.current.updateLocale(locale);
  }, [locale, mapReady]);

  /* 语言或数据集变化时刷新最近一次光标所在位置的双语遥测 */
  useEffect(() => {
    const coord = lastCursorCoordRef.current;
    if (!coord || !dataset) return;
    const nearest = dataset.areas.length > 0 ? findNearestAreaAt(dataset.areas, coord) : null;
    onCursorMove({
      coord,
      areaZh: nearest ? getAreaName(nearest.area, 'zh') : getMessages('zh').footer.unknownArea,
      districtZh: nearest?.district ? getDistrictName(nearest.district, 'zh') : '',
      areaEn: nearest ? getAreaName(nearest.area, 'en') : getMessages('en').footer.unknownArea,
      districtEn: nearest?.district ? getDistrictName(nearest.district, 'en') : '',
    });
  }, [locale, dataset, onCursorMove]);

  /* -------------------------------------------------------------------------- */
  /* 更新光标样式                                                                */
  /* -------------------------------------------------------------------------- */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const el = map.getContainer();
    el.style.cursor = toolMode === 'browse' ? '' : 'crosshair';
  }, [toolMode, mapReady]);

  /* -------------------------------------------------------------------------- */
  /* 筛选/收藏/选中/语言变化时执行增量标记协调                                    */
  /* -------------------------------------------------------------------------- */
  useEffect(() => {
    if (!mapReady) return;
    reconcileMarkersInViewport();
  }, [filteredLandmarks, collectedIds, selectedPoiId, locale, mapReady, reconcileMarkersInViewport]);

  /* -------------------------------------------------------------------------- */
  /* 渲染前 16 核心真实区域无边框 GTA VI 制图字标                                 */
  /* -------------------------------------------------------------------------- */
  useEffect(() => {
    const map = mapRef.current;
    const layer = areaLabelLayerRef.current;
    if (!map || !layer || !mapReady) return;

    layer.clearLayers();
    if (!overlays.showLabels || !dataset) return;

    const coreAreas = dataset.areas.slice(0, 16);
    for (const area of coreAreas) {
      const [lat, lng] = gameToLatLng(area.center);
      const labelMarker = L.marker([lat, lng], {
        icon: createAreaLabelDivIcon(area, locale),
        zIndexOffset: 90,
      });

      labelMarker.on('click', (event) => {
        L.DomEvent.stopPropagation(event);
        map.flyTo([lat, lng], 3.5, { duration: 0.6 });
      });

      labelMarker.addTo(layer);
    }
  }, [dataset, overlays.showLabels, locale, mapReady]);

  /* -------------------------------------------------------------------------- */
  /* 渲染用户自定义路标                                                          */
  /* -------------------------------------------------------------------------- */
  useEffect(() => {
    const layer = customPinLayerRef.current;
    if (!layer || !mapReady) return;

    layer.clearLayers();
    for (const pin of customPins) {
      const [lat, lng] = gameToLatLng(pin.coords);
      const marker = L.marker([lat, lng], {
        icon: createCustomPinDivIcon(pin, locale),
        zIndexOffset: 480,
      });

      bindCustomPinTooltip(marker, pin, locale);

      marker.on('click', (event) => {
        L.DomEvent.stopPropagation(event);
      });

      marker.addTo(layer);
    }
  }, [customPins, locale, mapReady]);

  /* -------------------------------------------------------------------------- */
  /* 渲染多段测距折线与顶点                                                      */
  /* -------------------------------------------------------------------------- */
  useEffect(() => {
    const layer = measureLayerRef.current;
    if (!layer || !mapReady) return;

    layer.clearLayers();
    if (measurePoints.length === 0) return;

    const latLngs = measurePoints.map((pt) => gameToLatLng(pt));
    if (latLngs.length >= 2) {
      L.polyline(latLngs, {
        color: '#fbbf24',
        weight: 3,
        dashArray: '8 6',
        opacity: 0.95,
      }).addTo(layer);
    }

    measurePoints.forEach((pt, idx) => {
      const [lat, lng] = gameToLatLng(pt);
      const marker = L.marker([lat, lng], {
        icon: createMeasureVertexDivIcon(idx),
        interactive: true,
        bubblingMouseEvents: true,
        zIndexOffset: 520,
      });
      bindMeasureVertexTooltip(marker, idx, pt, locale);
      marker.addTo(layer);
    });
  }, [measurePoints, locale, mapReady]);

  /* -------------------------------------------------------------------------- */
  /* 向父组件暴露命令式飞行与缩放方法                                             */
  /* -------------------------------------------------------------------------- */
  useImperativeHandle(
    ref,
    () => ({
      applyLinkedViewport(coord: GameCoord, zoom: number) {
        const map = mapRef.current;
        if (!map) return;
        const [lat, lng] = gameToLatLng(coord);
        applyingLinkedViewport.current = true;
        try {
          map.stop();
        } finally {
          applyingLinkedViewport.current = false;
        }
        map.setView([lat, lng], zoom, { animate: false });
      },
      flyToCoord(coord: GameCoord, zoom = 5) {
        const map = mapRef.current;
        if (!map) return;
        const [lat, lng] = gameToLatLng(coord);
        const targetZoom = Math.max(MIN_MAP_ZOOM, Math.min(MAX_MAP_ZOOM, zoom));
        map.flyTo([lat, lng], targetZoom, { duration: 0.65 });
      },
      zoomIn() {
        const map = mapRef.current;
        if (!map) return;
        map.zoomIn(0.75);
      },
      zoomOut() {
        const map = mapRef.current;
        if (!map) return;
        map.zoomOut(0.75);
      },
      resetView() {
        const map = mapRef.current;
        if (!map) return;
        const [lat, lng] = gameToLatLng(DEFAULT_RESET_COORD);
        map.flyTo([lat, lng], DEFAULT_RESET_ZOOM, { duration: 0.7 });
      },
    }),
    [],
  );

  const handleSavePin = useCallback(
    (input: { title: string; note: string; color: string; coords: GameCoord }) => {
      onSaveCustomPin(input);
      setPendingPinCoord(null);
      if (toolMode === 'pin') {
        onExitToolMode();
      }
    },
    [onSaveCustomPin, toolMode, onExitToolMode],
  );

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div
        ref={containerRef}
        className="h-full w-full"
        role="application"
        aria-label={t.meta.pageTitle}
      />
      <MapToolOverlays
        toolMode={toolMode}
        measurePoints={measurePoints}
        overflowCount={overflowCount}
        pendingPinCoord={pendingPinCoord}
        onUndoMeasure={onUndoMeasurePoint}
        onClearMeasure={onClearMeasurePoints}
        onExitTool={onExitToolMode}
        onCancelPendingPin={() => setPendingPinCoord(null)}
        onSavePendingPin={handleSavePin}
      />
    </div>
  );
});
