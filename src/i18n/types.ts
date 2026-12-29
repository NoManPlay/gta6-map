/**
 * [INPUT]: 依赖 ../types/map 中的 LandmarkCategory 与 Locale 类型契约
 * [OUTPUT]: 导出 LodTierKey、Messages 与 I18nContextValue 完整多语言字典契约
 * [POS]: src/i18n 的类型定义根，约束 zh.ts 与 en.ts 词条结构严格同构
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import type { LandmarkCategory, Locale } from '../types/map';

export type LodTierKey = 'overview' | 'regional' | 'district' | 'street' | 'building';

export interface Messages {
  meta: {
    pageTitle: string;
    htmlLang: string;
  };
  brand: {
    datasetTotal: (count: number) => string;
    title: string;
    subtitle: string;
    closeSidebarAria: string;
    openSidebarAria: string;
    openSidebarButton: string;
  };
  tabs: {
    legend: string;
    areas: string;
    pins: string;
  };
  controls: {
    viewModes: {
      day: string;
      night: string;
      contrast: string;
      custom: string;
    };
    tools: {
      measure: string;
      pin: string;
      layers: string;
      layersAria: string;
    };
    layerPopover: {
      heading: string;
      areaLabels: string;
      metricGrid: string;
      tileDebug: string;
      customTileUrlLabel: string;
      customTileUrlPlaceholder: string;
      applyUrl: string;
      backToOfficial: string;
    };
    langToggleAria: string;
    langToggleTitle: string;
    githubAria: string;
    githubTitle: string;
  };
  sidebar: {
    searchPlaceholder: string;
    clearSearchAria: string;
    searchHitsLabel: string;
    searchEmptyHint: string;
    hitCount: (n: number) => string;
    filters: {
      onlyEnterable: string;
      onlyEnterableAria: string;
      hideCollected: string;
      hideCollectedAria: string;
      worldBuildings: string;
      worldBuildingsAria: string;
    };
    legendHeading: string;
    legendShowingCount: (n: number) => string;
    selectAll: string;
    clearAll: string;
    categoryToggleAria: (name: string) => string;
    categoryEmpty: string;
    nearestFiveHeading: string;
    progress: {
      allPoints: string;
      coreLegend: string;
      exportJson: string;
      importJson: string;
    };
    areasTab: {
      heading: string;
      areaCount: (n: number) => string;
      loading: string;
      toggleExpandAria: (name: string, expanded: boolean) => string;
      pointCount: (n: number) => string;
      enterableCount: (n: number) => string;
      z6Zoom: string;
      z6Title: string;
    };
    pinsTab: {
      addButton: string;
      hint: string;
      emptyTitle: string;
      emptyDesc: string;
      flyToTitle: string;
      flyToAria: (title: string) => string;
      deleteTitle: string;
      deleteAria: (title: string) => string;
    };
  };
  drawer: {
    closeAria: string;
    enterable: string;
    nameUnconfirmed: string;
    realWorldMatchUnconfirmed: string;
    statusCollected: string;
    statusPending: string;
    coordLabel: string;
    zoomViewLabel: string;
    zoomTargetValue: (z: number) => string;
    tagsLabel: string;
    floridaProtoHeading: string;
    floridaProtoHint: string;
    osmView: string;
    nearestHeading: string;
    markCollected: string;
    markUncollected: string;
    copyShareLink: string;
    linkCopied: string;
  };
  footer: {
    coordinates: string;
    region: string;
    unknownArea: string;
    tileZoom: string;
    scale: string;
    zoomInTitle: string;
    zoomOutTitle: string;
    resetTitle: string;
    resetLabel: string;
  };
  overlays: {
    overflowBeforeCount: string;
    overflowAfterCount: string;
    measureHeading: string;
    measurePointCount: (n: number) => string;
    exitMeasureAria: string;
    measureHint: string;
    totalDistance: string;
    lastSegment: string;
    supercarSpeed: string;
    helicopterSpeed: string;
    undoPoint: string;
    clearPoints: string;
    pinPromptHeading: string;
    pinPromptHint: string;
    exitPinAria: string;
    cancel: string;
    pinModal: {
      heading: string;
      closeAria: string;
      nameLabel: string;
      namePlaceholder: string;
      colorLabel: string;
      noteLabel: string;
      notePlaceholder: string;
      cancel: string;
      save: string;
      defaultTitle: (gx: number, gy: number) => string;
    };
  };
  map: {
    unconfirmedTag: string;
    enterableTag: string;
    pinDefaultNote: string;
    pinClickHint: string;
    tileDebug: {
      outOfBounds: string;
      validRange: (minX: number, maxX: number, minY: number, maxY: number) => string;
      noNativeTiles: (z: number) => string;
    };
  };
  app: {
    loadingTitle: string;
    loadingSubtitle: string;
    errorHeading: string;
    errorFallback: string;
    errorHttp: (status: string) => string;
    retry: string;
    importFailFallback: string;
    openPanelAria: string;
  };
  state: {
    importInvalidFormat: string;
    importSuccess: (collected: number, pins: number) => string;
    importSaveError: string;
    importReadError: (msg: string) => string;
    importBadJson: string;
  };
  categories: Record<LandmarkCategory, { name: string; description: string }>;
  unnamedCategories: Record<LandmarkCategory, string>;
  lodTiers: Record<LodTierKey, { name: string; detail: string }>;
  tags: Record<string, string>;
  travel: {
    minutesSeconds: (mins: number, secs: number) => string;
    secondsOnly: (secs: number) => string;
  };
}

export interface I18nContextValue {
  locale: Locale;
  t: Messages;
  setLocale: (next: Locale) => void;
  toggleLocale: () => void;
}
