/**
 * [INPUT]: 依赖 react、lucide-react、../types/map、../utils/coords、../data/categories、../data/landmarksLoader、./gtaBlipIcons 与 ../hooks/useMapState 的类型契约
 * [OUTPUT]: 导出 Sidebar 组件，提供 GTA VI 暂停菜单风格的 344px 地图图例工作台（含按当前视口近距展开 5 处地点、区域下钻树与路标档案）
 * [POS]: 左侧悬浮图例与导航面板，连接 9 大实机分类、社区建筑档案开关与 MapCanvas 视口飞行
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type RefObject } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Download,
  Flag,
  MapPin,
  PanelLeftOpen,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { LANDMARK_CATEGORIES, LANDMARK_CATEGORY_MAP } from '../data/categories';
import { sortLandmarksByDistance } from '../data/landmarksLoader';
import type { ImportResult, MapViewport } from '../hooks/useMapState';
import type {
  CustomPin,
  GameCoord,
  LandmarkCategory,
  LandmarksDataset,
  RealLandmark,
} from '../types/map';
import { formatMeters } from '../utils/coords';
import { BlipSvgIcon } from './gtaBlipIcons';

type SidebarTab = 'legend' | 'areas' | 'pins';

interface SidebarProps {
  open: boolean;
  onToggleOpen: (next: boolean) => void;
  dataset: LandmarksDataset | null;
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

const SIDEBAR_TABS: ReadonlyArray<{ id: SidebarTab; label: string }> = [
  { id: 'legend', label: '地图图例' },
  { id: 'areas', label: '区域下钻' },
  { id: 'pins', label: '路标档案' },
];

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
  onToggleOpen,
  dataset,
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
  const [activeTab, setActiveTab] = useState<SidebarTab>('legend');
  const [expandedCategory, setExpandedCategory] = useState<LandmarkCategory | null>(null);
  const [expandedAreaIds, setExpandedAreaIds] = useState<Set<string>>(() => new Set());
  const [importFeedback, setImportFeedback] = useState<ImportResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (focusSearchNonce <= 0) return;
    setActiveTab('legend');
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [focusSearchNonce, searchInputRef]);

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
      setImportFeedback({ ok: false, message: '读取本地文件失败，请重试。' });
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
          onClick={() => onToggleOpen(true)}
          className="hud-panel hud-transition fixed left-3 top-3 z-[520] flex h-10 items-center gap-2 rounded-xl px-3 text-[14px] font-semibold text-[var(--text-primary)] hover:border-white/30"
          aria-label="展开列奥尼达地图图例"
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
        aria-label="列奥尼达地图图例与区域导航"
      >
        <div className="gta-accent-bar shrink-0" aria-hidden="true" />

        {/* 品牌词标头 */}
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex min-w-0 items-baseline gap-2">
            <span className="font-display text-[22px] font-bold leading-none text-[var(--text-primary)]">
              LEONIDA
            </span>
            <span className="truncate text-[14px] font-medium text-[var(--text-secondary)]">
              列奥尼达图例
            </span>
          </div>
          <button
            type="button"
            onClick={() => onToggleOpen(false)}
            className="hud-transition flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
            aria-label="折叠侧边栏"
          >
            <ChevronLeft size={18} />
          </button>
        </div>

        {/* 3 栏平铺底线标签 */}
        <div className="grid grid-cols-3 border-b border-white/10" role="tablist" aria-label="地图功能视图">
          {SIDEBAR_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`hud-transition relative py-2.5 text-center text-[13px] font-semibold ${
                  active
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-secondary)]'
                }`}
              >
                <span>{tab.label}</span>
                {tab.id === 'pins' && customPins.length > 0 && (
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
                    placeholder="搜索中英文地标、街区或佛州地址 ( / )"
                    className="w-full rounded-lg border border-white/15 bg-black/35 py-2 pl-9 pr-8 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => onSearchChange('')}
                      className="hud-transition absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-white/10 hover:text-[var(--text-primary)]"
                      aria-label="清空搜索词"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                {searchQuery.trim() && (
                  <div className="mt-2.5 border-t border-white/10 pt-2">
                    <div className="mb-1 flex items-center justify-between text-[13px] text-[var(--text-muted)]">
                      <span>搜索命中</span>
                      <span className="tabular text-[var(--text-secondary)]">
                        {filteredLandmarks.length.toLocaleString()} 条
                      </span>
                    </div>
                    {searchPreviewList.length === 0 ? (
                      <p className="py-2 text-[13px] text-[var(--text-muted)]">
                        未找到匹配地点，可开启「社区建筑档案」或更换关键词。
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
                                    {item.nameZh}
                                  </div>
                                  <div className="truncate text-[13px] text-[var(--text-muted)]">
                                    {item.areaZh}
                                    {item.districtZh ? ` · ${item.districtZh}` : ''}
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
                    仅可进入建筑
                    <span className="tabular ml-1.5 text-[var(--accent-teal)]">
                      {progressStats.enterableTotalCount.toLocaleString()}
                    </span>
                  </span>
                  <ToggleSwitch
                    checked={onlyEnterable}
                    onChange={() => onOnlyEnterableChange(!onlyEnterable)}
                    accentVar="var(--accent-teal)"
                    ariaLabel="仅显示可进入建筑"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-primary)]">隐藏已探索</span>
                  <ToggleSwitch
                    checked={hideCollected}
                    onChange={() => onHideCollectedChange(!hideCollected)}
                    accentVar="var(--accent-primary)"
                    ariaLabel="隐藏已探索地标"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-primary)]">
                    社区建筑档案
                    <span className="tabular ml-1.5 text-[var(--text-muted)]">
                      +{progressStats.worldBuildingsCount.toLocaleString()}
                    </span>
                  </span>
                  <ToggleSwitch
                    checked={showWorldBuildings}
                    onChange={onToggleWorldBuildings}
                    accentVar="var(--accent-sky)"
                    ariaLabel="显示全部社区测绘建筑档案"
                  />
                </div>
              </div>

              {/* GTA VI 实机 9 大核心分类图例（点击展开距当前视口最近的 5 处地点） */}
              <div>
                <div className="flex items-center justify-between px-4 py-2.5 text-[13px]">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    实机图例
                    <span className="tabular ml-1.5 font-normal text-[var(--text-muted)]">
                      {filteredLandmarks.length.toLocaleString()} 项显示
                    </span>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onSelectCoreCategories}
                      className="hud-transition text-[13px] text-[var(--accent-sky)] hover:underline"
                    >
                      全开
                    </button>
                    <span className="text-white/20">/</span>
                    <button
                      type="button"
                      onClick={onClearAllCategories}
                      className="hud-transition text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      清空
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-white/[0.07]">
                  {CORE_LEGEND_CATEGORIES.map((cat) => {
                    const active = activeCategories.has(cat.id);
                    const count = categoryCounts[cat.id] ?? 0;
                    const isExpanded = expandedCategory === cat.id;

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
                              {cat.nameZh}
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
                            aria-label={`在地图上显示${cat.nameZh}`}
                            className="h-4 w-4 shrink-0 cursor-pointer accent-[var(--accent-primary)]"
                          />
                        </div>

                        {isExpanded && (
                          <div className="bg-black/25 px-4 py-1.5">
                            {expandedNearestFive.length === 0 ? (
                              <p className="py-2 text-[13px] text-[var(--text-muted)]">
                                当前筛选条件下该分类暂无匹配地点。
                              </p>
                            ) : (
                              <>
                                <div className="py-1 text-[13px] text-[var(--text-muted)]">
                                  距当前视口中心最近 5 处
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
                                              {item.nameZh}
                                            </div>
                                            <div className="truncate text-[13px] text-[var(--text-muted)]">
                                              {item.districtZh || item.areaZh}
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
                      {showWorldBuildings ? '全量点位探索' : '核心图例探索'}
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
                    <span>导出 JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="hud-transition inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/[0.06] px-3 py-2 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                  >
                    <Upload size={14} />
                    <span>导入 JSON</span>
                  </button>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleFileChange}
                  className="hidden"
                />

                {importFeedback && (
                  <p className={`text-[13px] ${importFeedback.ok ? 'text-[var(--accent-teal)]' : 'text-[var(--accent-danger)]'}`}>
                    {importFeedback.message}
                  </p>
                )}
              </div>
            </div>
          )}

          {activeTab === 'areas' && (
            <div>
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 text-[13px] text-[var(--text-muted)]">
                <span>真实区域与街区树</span>
                <span className="tabular">{dataset?.areas.length ?? 0} 个区域</span>
              </div>

              {!dataset || dataset.areas.length === 0 ? (
                <div className="px-4 py-6 text-[13px] text-[var(--text-muted)]">
                  正在加载真实区域数据...
                </div>
              ) : (
                <div className="divide-y divide-white/10">
                  {dataset.areas.map((area) => {
                    const isExpanded = expandedAreaIds.has(area.id);
                    const hasDistricts = area.districts.length > 0;
                    return (
                      <div key={area.id}>
                        <div className="hud-transition flex items-center gap-1.5 px-3 py-2.5 hover:bg-[var(--surface-hover)]">
                          <button
                            type="button"
                            onClick={() => hasDistricts && toggleAreaExpand(area.id)}
                            disabled={!hasDistricts}
                            className="hud-transition flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-white/10 hover:text-[var(--text-primary)] disabled:opacity-25"
                            aria-label={isExpanded ? `收起${area.nameZh}街区` : `展开${area.nameZh}街区`}
                          >
                            {isExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              onFlyToCoord(area.center, 3.5);
                              closeOnMobile();
                            }}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
                              {area.nameZh}
                            </div>
                            <div className="truncate text-[13px] text-[var(--text-muted)]">
                              {area.nameEn} · <span className="tabular">{area.count}</span> 点
                              {area.enterableCount > 0 && (
                                <>
                                  {' '}·{' '}
                                  <span className="tabular text-[var(--accent-teal)]">
                                    {area.enterableCount} 可进
                                  </span>
                                </>
                              )}
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              onFlyToCoord(area.center, 6);
                              closeOnMobile();
                            }}
                            className="hud-transition shrink-0 rounded-md bg-white/[0.06] px-2.5 py-1 text-[13px] font-medium text-[var(--accent-sky)] hover:bg-white/[0.12]"
                            title="直达 Z6 微距视图 (2 px/m)"
                          >
                            Z6 微距
                          </button>
                        </div>

                        {isExpanded && hasDistricts && (
                          <ul className="divide-y divide-white/[0.06] bg-black/25 pl-10 pr-3">
                            {area.districts.map((dist) => (
                              <li key={dist.id} className="flex items-center justify-between gap-2 py-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onFlyToCoord(dist.center, 5);
                                    closeOnMobile();
                                  }}
                                  className="min-w-0 flex-1 text-left"
                                >
                                  <div className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                                    {dist.nameZh}
                                  </div>
                                  <div className="truncate text-[13px] text-[var(--text-muted)]">
                                    {dist.nameEn} · <span className="tabular">{dist.count}</span> 点
                                  </div>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onFlyToCoord(dist.center, 6);
                                    closeOnMobile();
                                  }}
                                  className="hud-transition shrink-0 rounded-md px-2 py-1 text-[13px] text-[var(--text-secondary)] hover:bg-white/[0.08] hover:text-[var(--accent-sky)]"
                                >
                                  Z6 微距
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'pins' && (
            <div className="divide-y divide-white/10">
              <div className="space-y-2.5 px-4 py-3.5">
                <button
                  type="button"
                  onClick={() => {
                    onStartPinTool();
                    closeOnMobile();
                  }}
                  className="hud-transition flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2.5 text-[14px] font-semibold text-white hover:bg-[var(--accent-primary-hover)]"
                >
                  <Flag size={16} />
                  <span>在地图上放置新路标</span>
                </button>
                <p className="text-[13px] text-[var(--text-muted)]">
                  右键点击地图任意位置也可快速添加自定义中文路标，数据自动保存在本地浏览器。
                </p>
              </div>

              {customPins.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <div className="text-[14px] font-medium text-[var(--text-secondary)]">
                    暂无自定义路标
                  </div>
                  <p className="mt-1 text-[13px] text-[var(--text-muted)]">
                    点击上方按钮或右键地图记录你的路线备忘点。
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-white/10">
                  {customPins.map((pin) => (
                    <li key={pin.id} className="px-4 py-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <MapPin size={16} className="mt-0.5 shrink-0" style={{ color: pin.color }} />
                          <div className="min-w-0">
                            <div className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
                              {pin.title}
                            </div>
                            {pin.note && (
                              <p className="mt-0.5 break-words text-[13px] text-[var(--text-secondary)]">
                                {pin.note}
                              </p>
                            )}
                            <div className="tabular mt-1 text-[13px] text-[var(--text-muted)]">
                              X {pin.coords.gx} · Y {pin.coords.gy}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onFlyToCoord(pin.coords, 5.5);
                              closeOnMobile();
                            }}
                            className="hud-transition flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--accent-sky)]"
                            title="飞往此路标"
                            aria-label={`飞往${pin.title}`}
                          >
                            <Crosshair size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveCustomPin(pin.id)}
                            className="hud-transition flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-red-500/15 hover:text-[var(--accent-danger)]"
                            title="删除路标"
                            aria-label={`删除${pin.title}`}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
