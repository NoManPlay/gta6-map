/**
 * [INPUT]: 依赖 react、lucide-react、../types/map、../utils/coords、../data/categories、../data/landmarksLoader、../i18n、./gtaBlipIcons、./SidebarTabs 与 ../hooks/useMapState 的类型契约
 * [OUTPUT]: 导出 Sidebar 组件，提供双语 GTA VI 暂停菜单风格的 344px 地图图例工作台（含按当前视口近距展开 5 处地点，并组合 AreasTabPanel 与 PinsTabPanel）
 * [POS]: 左侧悬浮图例与导航面板，连接 9 大实机分类、社区建筑档案开关、搜索加载状态、窄屏键盘焦点管理与 MapCanvas 视口飞行
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent, type RefObject } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  PanelLeftOpen,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { LANDMARK_CATEGORIES, LANDMARK_CATEGORY_MAP } from '../data/categories';
import { sortLandmarksByDistance } from '../data/landmarksLoader';
import type { ImportResult, MapViewport } from '../hooks/useMapState';
import {
  getCategoryLabel,
  getLandmarkDisplayName,
  getLandmarkLocationLine,
  useI18n,
} from '../i18n';
import type {
  CustomPin,
  GameCoord,
  LandmarkCategory,
  LandmarksDataset,
  RealLandmark,
} from '../types/map';
import { formatMeters } from '../utils/coords';
import { BlipSvgIcon } from './gtaBlipIcons';
import { AreasTabPanel, PinsTabPanel } from './SidebarTabs';

type SidebarTab = 'legend' | 'areas' | 'pins';

interface SidebarProps {
  open: boolean;
  mobileModal: boolean;
  returnFocusRef: RefObject<HTMLElement | null>;
  onToggleOpen: (next: boolean) => void;
  dataset: LandmarksDataset | null;
  datasetLoadFailed: boolean;
  viewport: MapViewport;
  baseFilteredLandmarks: RealLandmark[];
  filteredLandmarks: RealLandmark[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  searchInputRef: RefObject<HTMLInputElement | null>;
  focusSearchNonce?: number;
  onlyEnterable: boolean;
  onOnlyEnterableChange: (v: boolean) => void;
  hideCollected: boolean;
  onHideCollectedChange: (v: boolean) => void;
  showWorldBuildings: boolean;
  onToggleWorldBuildings: () => void;
  activeCategories: Set<LandmarkCategory>;
  categoryCounts: Record<LandmarkCategory, number>;
  onToggleCategory: (cat: LandmarkCategory) => void;
  onEnsureCategoryEnabled: (cat: LandmarkCategory) => void;
  onSelectCoreCategories: () => void;
  onClearAllCategories: () => void;
  progressStats: {
    collectedCount: number;
    totalCount: number;
    coreCollectedCount: number;
    coreTotalCount: number;
    worldBuildingsCount: number;
    enterableTotalCount: number;
    displayNumerator: number;
    displayDenominator: number;
    percentage: number;
  };
  customPins: CustomPin[];
  onStartPinTool: () => void;
  onRemoveCustomPin: (id: string) => void;
  onFlyToCoord: (coord: GameCoord, zoom?: number) => void;
  onSelectLandmark: (landmark: RealLandmark) => void;
  onExportJson: () => void;
  onImportJson: (jsonText: string) => ImportResult;
}

const CORE_LEGEND_CATEGORIES = LANDMARK_CATEGORIES.filter((cat) => cat.isCoreGameCategory);

const SIDEBAR_TAB_IDS: ReadonlyArray<SidebarTab> = ['legend', 'areas', 'pins'];

function ToggleSwitch({
  checked,
  onChange,
  accentVar = 'var(--accent-primary)',
  ariaLabel,
}: {
  checked: boolean;
  onChange: () => void;
  accentVar?: string;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={onChange}
      className="hud-transition relative inline-flex h-5 w-9 shrink-0 items-center rounded-full"
      style={{ backgroundColor: checked ? accentVar : 'rgba(148, 163, 184, 0.28)' }}
    >
      <span
        className={`hud-transition inline-block h-3.5 w-3.5 rounded-full bg-white ${
          checked ? 'translate-x-[19px]' : 'translate-x-[3px]'
        }`}
      />
    </button>
  );
}

export function Sidebar({
  open,
  mobileModal,
  returnFocusRef,
  onToggleOpen,
  dataset,
  datasetLoadFailed,
  viewport,
  baseFilteredLandmarks,
  filteredLandmarks,
  searchQuery,
  onSearchChange,
  searchInputRef,
  focusSearchNonce = 0,
  onlyEnterable,
  onOnlyEnterableChange,
  hideCollected,
  onHideCollectedChange,
  showWorldBuildings,
  onToggleWorldBuildings,
  activeCategories,
  categoryCounts,
  onToggleCategory,
  onEnsureCategoryEnabled,
  onSelectCoreCategories,
  onClearAllCategories,
  progressStats,
  customPins,
  onStartPinTool,
  onRemoveCustomPin,
  onFlyToCoord,
  onSelectLandmark,
  onExportJson,
  onImportJson,
}: SidebarProps) {
  const { locale, t } = useI18n();
  const [activeTab, setActiveTab] = useState<SidebarTab>('legend');
  const [expandedCategory, setExpandedCategory] = useState<LandmarkCategory | null>(null);
  const [expandedAreaIds, setExpandedAreaIds] = useState<Set<string>>(() => new Set());
  const [importFeedback, setImportFeedback] = useState<ImportResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const wasMobileModal = useRef(false);

  useLayoutEffect(() => {
    if (mobileModal && !wasMobileModal.current) {
      // Focus a control without automatically bringing up the touch keyboard.
      closeButtonRef.current?.focus({ preventScroll: true });
    } else if (!open && wasMobileModal.current) {
      const previous = returnFocusRef.current;
      if (previous?.isConnected && previous.tabIndex >= 0) previous.focus({ preventScroll: true });
      if (document.activeElement !== previous || !previous) openerRef.current?.focus({ preventScroll: true });
      returnFocusRef.current = null;
    } else if (open && !mobileModal) {
      returnFocusRef.current = null;
    }
    wasMobileModal.current = mobileModal;
  }, [mobileModal, open, returnFocusRef]);

  const keepTabInPanel = (event: KeyboardEvent<HTMLElement>) => {
    // In the error state the separate Retry button must remain reachable.
    if (!mobileModal || datasetLoadFailed || event.key !== 'Tab' || event.defaultPrevented) return;
    const stops = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
      'button, a[href], input, select, textarea, [tabindex]',
    )).filter((el) => el.tabIndex >= 0 && !el.matches(':disabled') &&
      !el.closest('[inert]') && el.getClientRects().length > 0 &&
      window.getComputedStyle(el).visibility === 'visible');
    const first = stops[0];
    const last = stops[stops.length - 1];
    if (!first || !last) return;
    if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  };

  const lastFocusSearchNonce = useRef(0);
  useEffect(() => {
    if (!open || focusSearchNonce <= lastFocusSearchNonce.current) return;
    lastFocusSearchNonce.current = focusSearchNonce;
    setActiveTab('legend');
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [focusSearchNonce, open, searchInputRef]);

  const toggleAreaExpand = (areaId: string) => {
    setExpandedAreaIds((prev) => {
      const next = new Set(prev);
      if (next.has(areaId)) next.delete(areaId);
      else next.add(areaId);
      return next;
    });
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setImportFeedback(onImportJson(text));
    };
    reader.onerror = () => {
      setImportFeedback({ ok: false, message: t.app.importFailFallback, locale });
    };
    reader.readAsText(file, 'utf-8');
    event.target.value = '';
  };

  const closeOnMobile = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      onToggleOpen(false);
    }
  };

  const searchPreviewList = useMemo(
    () => (searchQuery.trim() ? filteredLandmarks.slice(0, 25) : []),
    [searchQuery, filteredLandmarks],
  );

  /** 当前展开分类下距视口中心最近的 5 处真实地点（GTA VI 暂停菜单图例按近到远浏览） */
  const expandedNearestFive = useMemo(() => {
    if (!expandedCategory) return [];
    const bucket = baseFilteredLandmarks.filter((item) => item.category === expandedCategory);
    if (bucket.length === 0) return [];
    return sortLandmarksByDistance(bucket, { gx: viewport.gx, gy: viewport.gy }, 5);
  }, [expandedCategory, baseFilteredLandmarks, viewport.gx, viewport.gy]);

  return (
    <>
      {!open && (
        <button
          type="button"
          ref={openerRef}
          onClick={() => onToggleOpen(true)}
          className="hud-panel hud-transition fixed left-3 top-3 z-[520] flex h-10 items-center gap-2 rounded-xl px-3 text-[14px] font-semibold text-[var(--text-primary)] hover:border-white/30"
          aria-label={t.brand.openSidebarAria}
          title={t.brand.openSidebarButton}
        >
          <PanelLeftOpen size={17} className="shrink-0 text-[var(--accent-primary)]" />
          <span className="font-display text-[18px] font-bold tracking-tight">LEONIDA</span>
        </button>
      )}

      {open && (
        <div
          className="fixed inset-0 z-[540] bg-black/50 backdrop-blur-[1px] lg:hidden"
          onClick={() => onToggleOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* 左侧 GTA VI 暂停菜单风格地图图例主面板（344px 桌面宽 / 移动抽屉） */}
      <aside
        className={`hud-panel hud-transition fixed bottom-16 left-3 top-3 z-[550] flex w-[min(calc(100vw-24px),344px)] flex-col overflow-hidden rounded-xl ${
          open
            ? 'translate-x-0 opacity-100'
            : 'pointer-events-none -translate-x-[380px] opacity-0'
        }`}
        role={mobileModal && !datasetLoadFailed ? 'dialog' : undefined}
        aria-modal={mobileModal && !datasetLoadFailed ? true : undefined}
        aria-label={t.brand.title}
        onKeyDown={keepTabInPanel}
        inert={!open}
      >
        <div className="gta-accent-bar shrink-0" aria-hidden="true" />

        {/* 品牌词标头 */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
          <div className="min-w-0">
            <div className="flex min-w-0 items-baseline gap-2">
              <span className="font-display text-[22px] font-bold leading-none text-[var(--text-primary)]">
                LEONIDA
              </span>
              {locale === 'zh' && (
                <span className="truncate text-[14px] font-medium text-[var(--text-secondary)]">
                  {t.brand.title}
                </span>
              )}
            </div>
            <div className="mt-0.5 truncate text-[13px] text-[var(--text-muted)]">
              {t.brand.subtitle}
            </div>
            {dataset && (
              <div className="mt-0.5 text-[13px] text-[var(--text-muted)]">
                {t.brand.datasetTotal(dataset.landmarks.length)}
              </div>
            )}
          </div>
          <button
            type="button"
            ref={closeButtonRef}
            onClick={() => onToggleOpen(false)}
            className="hud-transition flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
            aria-label={t.brand.closeSidebarAria}
          >
            <ChevronLeft size={18} />
          </button>
        </div>

        {/* 3 栏平铺底线标签 */}
        <div className="grid grid-cols-3 border-b border-white/10" role="tablist" aria-label={t.brand.title}>
          {SIDEBAR_TAB_IDS.map((tabId) => {
            const active = activeTab === tabId;
            return (
              <button
                key={tabId}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tabId)}
                className={`hud-transition relative py-2.5 text-center text-[13px] font-semibold ${
                  active
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-secondary)]'
                }`}
              >
                <span>{t.tabs[tabId]}</span>
                {tabId === 'pins' && customPins.length > 0 && (
                  <span className="tabular ml-1 text-[13px] text-[var(--accent-primary)]">
                    {customPins.length}
                  </span>
                )}
                {active && (
                  <span className="absolute bottom-0 left-3 right-3 h-[2px] bg-[var(--accent-primary)]" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>

        {/* 滚动正文区 */}
        <div className="hud-scroll flex-1 overflow-y-auto">
          {activeTab === 'legend' && (
            <div className="divide-y divide-white/10">
              {/* 即时搜索栏与命中预览 */}
              <div className="px-4 py-3">
                <div className="relative">
                  <Search
                    size={15}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
                  />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder={t.sidebar.searchPlaceholder}
                    className="w-full rounded-lg border border-white/15 bg-black/35 py-2 pl-9 pr-8 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => onSearchChange('')}
                      className="hud-transition absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-white/10 hover:text-[var(--text-primary)]"
                      aria-label={t.sidebar.clearSearchAria}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                {searchQuery.trim() && !dataset && (
                  <p role="status" className="mt-2.5 border-t border-white/10 py-2 text-[13px] text-[var(--text-muted)]">
                    {datasetLoadFailed ? t.app.errorHeading : t.app.loadingTitle}
                  </p>
                )}

                {searchQuery.trim() && dataset && (
                  <div className="mt-2.5 border-t border-white/10 pt-2">
                    <div className="mb-1 flex items-center justify-between text-[13px] text-[var(--text-muted)]">
                      <span>{t.sidebar.searchHitsLabel}</span>
                      <span className="tabular text-[var(--text-secondary)]">
                        {t.sidebar.hitCount(filteredLandmarks.length)}
                      </span>
                    </div>
                    {searchPreviewList.length === 0 ? (
                      <p className="py-2 text-[13px] text-[var(--text-muted)]">
                        {t.sidebar.searchEmptyHint}
                      </p>
                    ) : (
                      <ul className="hud-scroll max-h-52 divide-y divide-white/[0.06] overflow-y-auto">
                        {searchPreviewList.map((item) => {
                          const catMeta = LANDMARK_CATEGORY_MAP[item.category];
                          return (
                            <li key={item.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectLandmark(item);
                                  onFlyToCoord(item.coords, 5.5);
                                  closeOnMobile();
                                }}
                                className="hud-transition flex w-full items-center gap-2.5 py-2 text-left hover:bg-[var(--surface-hover)]"
                              >
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center">
                                  <BlipSvgIcon blipType={item.blipType} size={16} color={catMeta?.color ?? '#38bdf8'} />
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                                    {getLandmarkDisplayName(item, locale)}
                                  </div>
                                  <div className="truncate text-[13px] text-[var(--text-muted)]">
                                    {getLandmarkLocationLine(item, locale)}
                                  </div>
                                </div>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              {/* 精简行内显示开关 */}
              <div className="space-y-2.5 px-4 py-3 text-[13px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-primary)]">
                    {t.sidebar.filters.onlyEnterable}
                    <span className="tabular ml-1.5 text-[var(--accent-teal)]">
                      {progressStats.enterableTotalCount.toLocaleString()}
                    </span>
                  </span>
                  <ToggleSwitch
                    checked={onlyEnterable}
                    onChange={() => onOnlyEnterableChange(!onlyEnterable)}
                    accentVar="var(--accent-teal)"
                    ariaLabel={t.sidebar.filters.onlyEnterableAria}
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-primary)]">
                    {t.sidebar.filters.hideCollected}
                  </span>
                  <ToggleSwitch
                    checked={hideCollected}
                    onChange={() => onHideCollectedChange(!hideCollected)}
                    accentVar="var(--accent-primary)"
                    ariaLabel={t.sidebar.filters.hideCollectedAria}
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-primary)]">
                    {t.sidebar.filters.worldBuildings}
                    <span className="tabular ml-1.5 text-[var(--text-muted)]">
                      +{progressStats.worldBuildingsCount.toLocaleString()}
                    </span>
                  </span>
                  <ToggleSwitch
                    checked={showWorldBuildings}
                    onChange={onToggleWorldBuildings}
                    accentVar="var(--accent-sky)"
                    ariaLabel={t.sidebar.filters.worldBuildingsAria}
                  />
                </div>
              </div>

              {/* GTA VI 实机 9 大核心分类图例（点击展开距当前视口最近的 5 处地点） */}
              <div>
                <div className="flex items-center justify-between px-4 py-2.5 text-[13px]">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    {t.sidebar.legendHeading}
                    <span className="tabular ml-1.5 font-normal text-[var(--text-muted)]">
                      {t.sidebar.legendShowingCount(filteredLandmarks.length)}
                    </span>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onSelectCoreCategories}
                      className="hud-transition text-[13px] text-[var(--accent-sky)] hover:underline"
                    >
                      {t.sidebar.selectAll}
                    </button>
                    <span className="text-white/20">/</span>
                    <button
                      type="button"
                      onClick={onClearAllCategories}
                      className="hud-transition text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      {t.sidebar.clearAll}
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-white/[0.07]">
                  {CORE_LEGEND_CATEGORIES.map((cat) => {
                    const active = activeCategories.has(cat.id);
                    const count = categoryCounts[cat.id] ?? 0;
                    const isExpanded = expandedCategory === cat.id;
                    const catLabel = getCategoryLabel(cat.id, locale);

                    return (
                      <div key={cat.id}>
                        <div
                          className={`hud-transition flex items-center gap-2 px-4 py-2 ${
                            isExpanded ? 'bg-white/[0.06]' : 'hover:bg-[var(--surface-hover)]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setExpandedCategory((prev) => (prev === cat.id ? null : cat.id))}
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                            aria-expanded={isExpanded}
                          >
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center">
                              <BlipSvgIcon
                                blipType={cat.blipType}
                                size={18}
                                color={active ? cat.color : '#64748b'}
                              />
                            </span>
                            <span
                              className={`truncate text-[14px] font-medium ${
                                active ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                              }`}
                            >
                              {catLabel}
                            </span>
                            <span className="tabular ml-auto shrink-0 text-[13px] text-[var(--text-muted)]">
                              {count.toLocaleString()}
                            </span>
                            <span className="shrink-0 text-[var(--text-muted)]">
                              {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                            </span>
                          </button>

                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => onToggleCategory(cat.id)}
                            aria-label={t.sidebar.categoryToggleAria(catLabel)}
                            className="h-4 w-4 shrink-0 cursor-pointer accent-[var(--accent-primary)]"
                          />
                        </div>

                        {isExpanded && (
                          <div className="bg-black/25 px-4 py-1.5">
                            {expandedNearestFive.length === 0 ? (
                              <p className="py-2 text-[13px] text-[var(--text-muted)]">
                                {t.sidebar.categoryEmpty}
                              </p>
                            ) : (
                              <>
                                <div className="py-1 text-[13px] text-[var(--text-muted)]">
                                  {t.sidebar.nearestFiveHeading}
                                </div>
                                <ul className="divide-y divide-white/[0.06]">
                                  {expandedNearestFive.map(({ landmark: item, distanceMeters }) => (
                                    <li key={item.id}>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onEnsureCategoryEnabled(item.category);
                                          onSelectLandmark(item);
                                          onFlyToCoord(item.coords, 5.5);
                                          closeOnMobile();
                                        }}
                                        className="hud-transition flex w-full items-center justify-between gap-2 py-2 text-left hover:text-[var(--accent-primary)]"
                                      >
                                        <div className="flex min-w-0 items-center gap-2">
                                          <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                                            <BlipSvgIcon blipType={item.blipType} size={15} color={cat.color} />
                                          </span>
                                          <div className="min-w-0">
                                            <div className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                                              {getLandmarkDisplayName(item, locale)}
                                            </div>
                                            <div className="truncate text-[13px] text-[var(--text-muted)]">
                                              {getLandmarkLocationLine(item, locale)}
                                            </div>
                                          </div>
                                        </div>
                                        <span className="tabular shrink-0 text-[13px] font-medium text-[var(--accent-teal)]">
                                          {formatMeters(distanceMeters)}
                                        </span>
                                      </button>
                                    </li>
                                  ))}
                                </ul>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 底部紧凑探索进度与 JSON 存档 */}
              <div className="space-y-3 px-4 py-3">
                <div>
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-[var(--text-secondary)]">
                      {showWorldBuildings
                        ? t.sidebar.progress.allPoints
                        : t.sidebar.progress.coreLegend}
                    </span>
                    <span className="tabular font-semibold text-[var(--text-primary)]">
                      {progressStats.displayNumerator.toLocaleString()} /{' '}
                      {progressStats.displayDenominator.toLocaleString()} (
                      {progressStats.percentage.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="hud-transition h-full rounded-full bg-gradient-to-r from-[var(--accent-primary)] via-[var(--accent-sunset)] to-[var(--accent-teal)]"
                      style={{ width: `${progressStats.percentage}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onExportJson}
                    className="hud-transition inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/[0.06] px-3 py-2 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                  >
                    <Download size={14} />
                    <span>{t.sidebar.progress.exportJson}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="hud-transition inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/[0.06] px-3 py-2 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                  >
                    <Upload size={14} />
                    <span>{t.sidebar.progress.importJson}</span>
                  </button>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleFileChange}
                  className="hidden"
                />

                {importFeedback && importFeedback.locale === locale && (
                  <p className={`text-[13px] ${importFeedback.ok ? 'text-[var(--accent-teal)]' : 'text-[var(--accent-danger)]'}`}>
                    {importFeedback.message}
                  </p>
                )}
              </div>
            </div>
          )}

          {activeTab === 'areas' && (
            <AreasTabPanel
              dataset={dataset}
              expandedAreaIds={expandedAreaIds}
              onToggleAreaExpand={toggleAreaExpand}
              onFlyToCoord={onFlyToCoord}
              onCloseMobile={closeOnMobile}
            />
          )}

          {activeTab === 'pins' && (
            <PinsTabPanel
              customPins={customPins}
              onStartPinTool={onStartPinTool}
              onRemoveCustomPin={onRemoveCustomPin}
              onFlyToCoord={onFlyToCoord}
              onCloseMobile={closeOnMobile}
            />
          )}
        </div>
      </aside>
    </>
  );
}
