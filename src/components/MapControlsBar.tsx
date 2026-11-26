/**
 * [INPUT]: 依赖 react、lucide-react 与 ../types/map 中的 TileViewMode、OverlayOptions、ToolMode 类型
 * [OUTPUT]: 导出 MapControlsBar 组件，提供单行 3 视图分段切换、测距/路标/图层工具组及内置自定义瓦片表单的图层弹出面板
 * [POS]: 右上角单行紧凑地图模式与图层控制条，桌面与移动端皆保持不换行并驱动 MapCanvas 视图模式与叠加层
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, Flag, Layers, Ruler } from 'lucide-react';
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

const VIEW_MODE_ITEMS: ReadonlyArray<{
  id: Exclude<TileViewMode, 'custom'>;
  label: string;
  shortLabel: string;
}> = [
  { id: 'day', label: '官方实景', shortLabel: '实景' },
  { id: 'night', label: '暗夜', shortLabel: '暗夜' },
  { id: 'contrast', label: '高对比', shortLabel: '对比' },
];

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
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [draftUrl, setDraftUrl] = useState(customTileUrl);
  const [urlSaved, setUrlSaved] = useState(false);
  const [urlError, setUrlError] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDraftUrl(customTileUrl);
    setUrlError('');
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
      setUrlError('仅支持 https://、http:// 或站内 / 开头路径');
      return;
    }
    setUrlError('');
    onCustomTileUrlChange(cleaned);
    onViewModeChange(cleaned ? 'custom' : 'day');
    setUrlSaved(true);
    window.setTimeout(() => setUrlSaved(false), 1800);
  };

  return (
    <div
      ref={containerRef}
      className="fixed right-3 top-3 z-[530] flex flex-nowrap items-center gap-1.5 sm:gap-2"
    >
      {/* 底图视图模式单行分段条 */}
      <div
        className="hud-panel flex h-10 shrink-0 items-center gap-0.5 rounded-xl p-1"
        role="group"
        aria-label="底图显示模式"
      >
        {VIEW_MODE_ITEMS.map((item) => {
          const active = viewMode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onViewModeChange(item.id)}
              aria-pressed={active}
              className={`hud-transition h-8 rounded-lg px-2 text-[13px] font-medium whitespace-nowrap sm:px-2.5 ${
                active
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span className="sm:hidden">{item.shortLabel}</span>
              <span className="hidden sm:inline">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* 工具与图层按钮组 */}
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
          aria-label="多段真实米制测距"
          title="多段真实米制测距"
        >
          <Ruler size={15} />
          <span className="hidden sm:inline">测距</span>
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
          aria-label="点击地图放置自定义路标"
          title="点击地图放置自定义路标"
        >
          <Flag size={15} />
          <span className="hidden sm:inline">路标</span>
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
          aria-label="图层叠加与自定义瓦片设置"
          title="图层叠加与自定义瓦片设置"
        >
          <Layers size={15} />
          <span className="hidden sm:inline">图层</span>
        </button>
      </div>

      {/* 图层与自定义瓦片弹出面板 */}
      {popoverOpen && (
        <div className="hud-panel absolute right-0 top-12 w-[min(92vw,336px)] overflow-hidden rounded-xl text-[13px]">
          <div className="gta-accent-bar" aria-hidden="true" />

          <div className="divide-y divide-white/10">
            <div className="px-4 py-3">
              <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                叠加图层设置
              </div>

              <div className="mt-2.5 space-y-2.5">
                <label className="flex cursor-pointer items-center justify-between gap-2">
                  <span className="text-[var(--text-primary)]">区域地名标注（核心 16 区）</span>
                  <input
                    type="checkbox"
                    checked={overlays.showLabels}
                    onChange={(e) => onOverlayChange('showLabels', e.target.checked)}
                    className="h-4 w-4 accent-[var(--accent-primary)]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-2">
                  <span className="text-[var(--text-primary)]">真实米制坐标网格 (快捷键 G)</span>
                  <input
                    type="checkbox"
                    checked={overlays.showMetricGrid}
                    onChange={(e) => onOverlayChange('showMetricGrid', e.target.checked)}
                    className="h-4 w-4 accent-[var(--accent-teal)]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-2">
                  <span className="text-[var(--text-primary)]">瓦片调试框 (Z / Y / X)</span>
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
                  自定义瓦片源 URL
                </span>
                {viewMode === 'custom' && (
                  <button
                    type="button"
                    onClick={() => onViewModeChange('day')}
                    className="hud-transition text-[13px] text-[var(--accent-sky)] hover:underline"
                  >
                    恢复官方实景
                  </button>
                )}
              </div>

              <input
                type="text"
                value={draftUrl}
                onChange={(e) => {
                  setDraftUrl(e.target.value);
                  if (urlError) setUrlError('');
                }}
                placeholder="https://example.com/{z}/{x}/{y}.jpg 或 /tiles/day/{z}/{z},{y},{x}.jpg"
                aria-label="自定义外部瓦片模板 URL"
                className="mt-2 w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />

              {urlError && (
                <p className="mt-1.5 text-[13px] text-[var(--accent-danger)]">{urlError}</p>
              )}

              <div className="mt-2.5 flex items-center justify-between gap-2">
                <span className="text-[13px] text-[var(--text-muted)]">
                  留空应用将恢复官方实机瓦片
                </span>
                <button
                  type="submit"
                  className="hud-transition inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-[var(--accent-primary-hover)]"
                >
                  {urlSaved ? <Check size={14} /> : null}
                  <span>{urlSaved ? '已应用' : '应用瓦片'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
