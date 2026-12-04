/**
 * [INPUT]: 依赖 react、lucide-react、../i18n 的 useI18n、../tiles/GtadbTileLayer 的 isSafeTileUrlTemplate 与 ../types/map 的 TileViewMode、OverlayOptions、ToolMode
 * [OUTPUT]: 导出 MapControlsBar 组件，提供双语单行视图分段切换、测距/路标/图层工具组、中/EN 语言切换按钮、GitHub 仓库快捷入口及自定义瓦片弹出面板
 * [POS]: 右上角单行紧凑地图模式与图层控制条，桌面与移动端皆保持不换行并驱动 MapCanvas 视图模式、叠加层与全站语言
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, Flag, Layers, Ruler } from 'lucide-react';
import { useI18n } from '../i18n';
import { isSafeTileUrlTemplate } from '../tiles/GtadbTileLayer';
import type { OverlayOptions, TileViewMode, ToolMode } from '../types/map';

interface MapControlsBarProps {
  viewMode: TileViewMode;
  onViewModeChange: (mode: TileViewMode) => void;
  customTileUrl: string;
  onCustomTileUrlChange: (url: string) => void;
  overlays: OverlayOptions;
  onOverlayChange: <K extends keyof OverlayOptions>(key: K, value: OverlayOptions[K]) => void;
  toolMode: ToolMode;
  onToolModeChange: (mode: ToolMode) => void;
}

const VIEW_MODE_IDS: ReadonlyArray<Exclude<TileViewMode, 'custom'>> = [
  'day',
  'night',
  'contrast',
];

const ZH_SHORT_VIEW_LABELS: Record<Exclude<TileViewMode, 'custom'>, string> = {
  day: '实景',
  night: '暗夜',
  contrast: '对比',
};

const GITHUB_REPO_URL = 'https://github.com/NoManPlay/gta6-map';

export function MapControlsBar({
  viewMode,
  onViewModeChange,
  customTileUrl,
  onCustomTileUrlChange,
  overlays,
  onOverlayChange,
  toolMode,
  onToolModeChange,
}: MapControlsBarProps) {
  const { locale, t, toggleLocale } = useI18n();
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [draftUrl, setDraftUrl] = useState(customTileUrl);
  const [urlSaved, setUrlSaved] = useState(false);
  const [urlInvalid, setUrlInvalid] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDraftUrl(customTileUrl);
    setUrlInvalid(false);
  }, [customTileUrl]);

  useEffect(() => {
    if (!popoverOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setPopoverOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPopoverOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [popoverOpen]);

  const handleApplyCustomUrl = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = draftUrl.trim();
    if (cleaned && !isSafeTileUrlTemplate(cleaned)) {
      setUrlInvalid(true);
      return;
    }
    setUrlInvalid(false);
    onCustomTileUrlChange(cleaned);
    onViewModeChange(cleaned ? 'custom' : 'day');
    setUrlSaved(true);
    window.setTimeout(() => setUrlSaved(false), 1800);
  };

  const urlErrorText =
    locale === 'en'
      ? 'Only https://, http://, or site-relative / paths are supported'
      : '仅支持 https://、http:// 或站内 / 开头路径';
  const emptyUrlHint =
    locale === 'en'
      ? 'Leave empty and apply to restore official Day tiles'
      : '留空应用将恢复官方实机瓦片';
  const appliedLabel = locale === 'en' ? 'Applied' : '已应用';
  const viewModeGroupAria = locale === 'en' ? 'Map view mode' : '底图显示模式';
  const metricGridShortcut = locale === 'en' ? '(G)' : '(快捷键 G)';

  return (
    <div
      ref={containerRef}
      className="fixed left-3 right-3 top-16 z-[530] flex flex-wrap items-center justify-end gap-1.5 sm:left-auto sm:top-3 sm:flex-nowrap sm:gap-2"
    >
      {/* 底图视图模式分段条 */}
      <div
        className="hud-panel flex h-10 shrink-0 items-center gap-0.5 rounded-xl p-1"
        role="group"
        aria-label={viewModeGroupAria}
      >
        {VIEW_MODE_IDS.map((modeId) => {
          const active = viewMode === modeId;
          const fullLabel = t.controls.viewModes[modeId];
          const shortLabel = locale === 'zh' ? ZH_SHORT_VIEW_LABELS[modeId] : fullLabel;
          return (
            <button
              key={modeId}
              type="button"
              onClick={() => onViewModeChange(modeId)}
              aria-pressed={active}
              className={`hud-transition h-8 rounded-lg px-2 text-[13px] font-medium whitespace-nowrap sm:px-2.5 ${
                active
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span className="sm:hidden">{shortLabel}</span>
              <span className="hidden sm:inline">{fullLabel}</span>
            </button>
          );
        })}
      </div>

      {/* 工具、图层与双语切换按钮组 */}
      <div className="hud-panel flex h-10 shrink-0 items-center gap-0.5 rounded-xl p-1">
        <button
          type="button"
          onClick={() => onToolModeChange('measure')}
          className={`hud-transition inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-2 text-[13px] font-medium whitespace-nowrap sm:px-2.5 ${
            toolMode === 'measure'
              ? 'bg-[var(--accent-amber)]/20 text-[var(--accent-amber)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
          }`}
          aria-pressed={toolMode === 'measure'}
          aria-label={t.overlays.measureHeading}
          title={t.overlays.measureHeading}
        >
          <Ruler size={15} />
          <span className="hidden sm:inline">{t.controls.tools.measure}</span>
        </button>

        <button
          type="button"
          onClick={() => onToolModeChange('pin')}
          className={`hud-transition inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-2 text-[13px] font-medium whitespace-nowrap sm:px-2.5 ${
            toolMode === 'pin'
              ? 'bg-[var(--surface-active)] text-[var(--accent-primary)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
          }`}
          aria-pressed={toolMode === 'pin'}
          aria-label={t.overlays.pinPromptHeading}
          title={t.overlays.pinPromptHeading}
        >
          <Flag size={15} />
          <span className="hidden sm:inline">{t.controls.tools.pin}</span>
        </button>

        <button
          type="button"
          onClick={() => setPopoverOpen((prev) => !prev)}
          className={`hud-transition inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-2 text-[13px] font-medium whitespace-nowrap sm:px-2.5 ${
            popoverOpen
              ? 'bg-white/15 text-[var(--text-primary)]'
              : viewMode === 'custom'
                ? 'bg-sky-400/15 text-[var(--accent-sky)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
          }`}
          aria-expanded={popoverOpen}
          aria-label={t.controls.tools.layersAria}
          title={t.controls.tools.layersAria}
        >
          <Layers size={15} />
          <span className="hidden sm:inline">
            {viewMode === 'custom' ? t.controls.viewModes.custom : t.controls.tools.layers}
          </span>
        </button>

        <span className="mx-0.5 h-4 w-px bg-white/10" aria-hidden="true" />

        <button
          type="button"
          onClick={toggleLocale}
          className="hud-transition inline-flex h-8 shrink-0 items-center justify-center rounded-lg px-2 text-[13px] font-medium whitespace-nowrap text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
          aria-label={t.controls.langToggleAria}
          title={t.controls.langToggleTitle}
        >
          <span
            className={
              locale === 'zh'
                ? 'font-semibold text-[var(--text-primary)]'
                : 'text-[var(--text-muted)]'
            }
          >
            中
          </span>
          <span className="mx-1 text-[var(--text-muted)]">/</span>
          <span
            className={
              locale === 'en'
                ? 'font-semibold text-[var(--text-primary)]'
                : 'text-[var(--text-muted)]'
            }
          >
            EN
          </span>
        </button>

        <span className="mx-0.5 h-4 w-px bg-white/10" aria-hidden="true" />

        <a
          href={GITHUB_REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="hud-transition inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
          aria-label={t.controls.githubAria}
          title={t.controls.githubTitle}
        >
          <svg
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M12 1.27a11 11 0 0 0-3.48 21.46c.55.09.73-.24.73-.53v-1.85c-3.03.66-3.67-1.45-3.67-1.45-.5-1.26-1.21-1.6-1.21-1.6-.99-.68.07-.67.07-.67 1.09.08 1.67 1.12 1.67 1.12.97 1.66 2.54 1.18 3.16.9.1-.7.38-1.18.69-1.45-2.42-.27-4.96-1.21-4.96-5.38 0-1.19.42-2.16 1.12-2.92-.11-.28-.49-1.39.11-2.89 0 0 .91-.29 2.99 1.12a10.4 10.4 0 0 1 5.44 0c2.08-1.41 2.99-1.12 2.99-1.12.6 1.5.22 2.61.11 2.89.7.76 1.12 1.73 1.12 2.92 0 4.18-2.55 5.1-4.98 5.37.39.34.74 1.01.74 2.03v3.01c0 .29.19.63.74.53A11 11 0 0 0 12 1.27Z" />
          </svg>
        </a>
      </div>

      {/* 图层与自定义瓦片弹出面板 */}
      {popoverOpen && (
        <div className="hud-panel absolute right-0 top-full mt-2 w-[min(92vw,336px)] overflow-hidden rounded-xl text-[13px]">
          <div className="gta-accent-bar" aria-hidden="true" />

          <div className="divide-y divide-white/10">
            <div className="px-4 py-3">
              <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                {t.controls.layerPopover.heading}
              </div>

              <div className="mt-2.5 space-y-2.5">
                <label className="flex cursor-pointer items-center justify-between gap-2">
                  <span className="text-[var(--text-primary)]">
                    {t.controls.layerPopover.areaLabels}
                  </span>
                  <input
                    type="checkbox"
                    checked={overlays.showLabels}
                    onChange={(e) => onOverlayChange('showLabels', e.target.checked)}
                    className="h-4 w-4 accent-[var(--accent-primary)]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-2">
                  <span className="text-[var(--text-primary)]">
                    {t.controls.layerPopover.metricGrid} {metricGridShortcut}
                  </span>
                  <input
                    type="checkbox"
                    checked={overlays.showMetricGrid}
                    onChange={(e) => onOverlayChange('showMetricGrid', e.target.checked)}
                    className="h-4 w-4 accent-[var(--accent-teal)]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-2">
                  <span className="text-[var(--text-primary)]">
                    {t.controls.layerPopover.tileDebug}
                  </span>
                  <input
                    type="checkbox"
                    checked={overlays.showTileDebug}
                    onChange={(e) => onOverlayChange('showTileDebug', e.target.checked)}
                    className="h-4 w-4 accent-[var(--accent-amber)]"
                  />
                </label>
              </div>
            </div>

            <form onSubmit={handleApplyCustomUrl} className="px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[14px] font-semibold text-[var(--text-primary)]">
                  {t.controls.layerPopover.customTileUrlLabel}
                </span>
                {viewMode === 'custom' && (
                  <button
                    type="button"
                    onClick={() => onViewModeChange('day')}
                    className="hud-transition text-[13px] whitespace-nowrap text-[var(--accent-sky)] hover:underline"
                  >
                    {t.controls.layerPopover.backToOfficial}
                  </button>
                )}
              </div>

              <input
                type="text"
                value={draftUrl}
                onChange={(e) => {
                  setDraftUrl(e.target.value);
                  if (urlInvalid) setUrlInvalid(false);
                }}
                placeholder={t.controls.layerPopover.customTileUrlPlaceholder}
                aria-label={t.controls.layerPopover.customTileUrlLabel}
                className="mt-2 w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />

              {urlInvalid && (
                <p className="mt-1.5 text-[13px] text-[var(--accent-danger)]">{urlErrorText}</p>
              )}

              <div className="mt-2.5 flex items-center justify-between gap-2">
                <span className="text-[13px] text-[var(--text-muted)]">{emptyUrlHint}</span>
                <button
                  type="submit"
                  className="hud-transition inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap text-white hover:bg-[var(--accent-primary-hover)]"
                >
                  {urlSaved ? <Check size={14} /> : null}
                  <span>{urlSaved ? appliedLabel : t.controls.layerPopover.applyUrl}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
