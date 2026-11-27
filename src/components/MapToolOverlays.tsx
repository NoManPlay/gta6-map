/**
 * [INPUT]: 依赖 react、lucide-react、../i18n（useI18n 与 formatTravelDuration）、../types/map、../utils/coords 的米制测距函数与 ./gtaBlipIcons 的 CUSTOM_PIN_COLORS 色板
 * [OUTPUT]: 导出 MapToolOverlays 组件，提供双语测距实时读数与通行耗时估算、路标模式提示、高密叠堆提示与自定义路标表单
 * [POS]: MapCanvas 的浮动交互工具子层，解耦工具 HUD 与底层 Leaflet 地图逻辑并严格响应 zh/en 语言切换
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import { useEffect, useState, type FormEvent } from 'react';
import { Car, Flag, Plane, Ruler, Trash2, Undo2, X } from 'lucide-react';
import { formatTravelDuration, useI18n } from '../i18n';
import type { GameCoord, ToolMode } from '../types/map';
import { formatMeters, gameDistanceMeters } from '../utils/coords';
import { CUSTOM_PIN_COLORS } from './gtaBlipIcons';

interface MapToolOverlaysProps {
  toolMode: ToolMode;
  measurePoints: GameCoord[];
  overflowCount: number | null;
  pendingPinCoord: GameCoord | null;
  onUndoMeasure: () => void;
  onClearMeasure: () => void;
  onExitTool: () => void;
  onCancelPendingPin: () => void;
  onSavePendingPin: (input: {
    title: string;
    note: string;
    color: string;
    coords: GameCoord;
  }) => void;
}

const PIN_COLOR_EN_LABELS: Record<string, string> = {
  '#ff3b8d': 'Vice Pink',
  '#2dd4bf': 'Bay Teal',
  '#fbbf24': 'Sunset Gold',
  '#38bdf8': 'Sky Blue',
  '#e879f9': 'Neon Violet',
  '#fb7185': 'Coral Red',
};

export function MapToolOverlays({
  toolMode,
  measurePoints,
  overflowCount,
  pendingPinCoord,
  onUndoMeasure,
  onClearMeasure,
  onExitTool,
  onCancelPendingPin,
  onSavePendingPin,
}: MapToolOverlaysProps) {
  const { locale, t } = useI18n();
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [color, setColor] = useState(CUSTOM_PIN_COLORS[0].hex);

  useEffect(() => {
    if (!pendingPinCoord) return;
    const handleCaptureKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCancelPendingPin();
      }
    };
    window.addEventListener('keydown', handleCaptureKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleCaptureKeyDown, true);
    };
  }, [pendingPinCoord, onCancelPendingPin]);

  let totalMeters = 0;
  let lastSegmentMeters = 0;
  for (let i = 1; i < measurePoints.length; i += 1) {
    const seg = gameDistanceMeters(measurePoints[i - 1], measurePoints[i]);
    totalMeters += seg;
    lastSegmentMeters = seg;
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!pendingPinCoord) return;
    onSavePendingPin({
      title:
        title.trim() ||
        t.overlays.pinModal.defaultTitle(pendingPinCoord.gx, pendingPinCoord.gy),
      note: note.trim(),
      color,
      coords: pendingPinCoord,
    });
    setTitle('');
    setNote('');
  };

  return (
    <>
      {/* 高密视口自动叠堆提示 */}
      {overflowCount !== null && (
        <div className="pointer-events-none fixed left-1/2 top-16 z-[520] -translate-x-1/2">
          <div className="hud-panel rounded-lg px-3.5 py-2 text-[13px] text-[var(--text-secondary)]">
            {t.overlays.overflowBeforeCount}
            <span className="tabular font-semibold text-[var(--text-primary)]">
              {overflowCount}
            </span>
            {t.overlays.overflowAfterCount}
          </div>
        </div>
      )}

      {/* 测距工具浮动面板 */}
      {toolMode === 'measure' && (
        <div className="fixed left-1/2 top-16 z-[540] w-[min(92vw,420px)] -translate-x-1/2">
          <div className="hud-panel overflow-hidden rounded-xl text-[13px] text-[var(--text-primary)]">
            <div className="gta-accent-bar" aria-hidden="true" />
            <div className="p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[14px] font-semibold">
                  <Ruler size={16} className="text-[var(--accent-amber)]" />
                  <span>{t.overlays.measureHeading}</span>
                  <span className="tabular text-[13px] font-normal text-[var(--text-muted)]">
                    {t.overlays.measurePointCount(measurePoints.length)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onExitTool}
                  className="hud-transition flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                  aria-label={t.overlays.exitMeasureAria}
                >
                  <X size={16} />
                </button>
              </div>

              {measurePoints.length < 2 ? (
                <p className="mt-2.5 text-[13px] text-[var(--text-secondary)]">
                  {t.overlays.measureHint}
                </p>
              ) : (
                <div className="mt-3 divide-y divide-white/10">
                  <div className="flex items-baseline justify-between pb-2.5">
                    <span className="text-[13px] text-[var(--text-secondary)]">
                      {t.overlays.totalDistance}
                    </span>
                    <span className="tabular text-[16px] font-bold text-[var(--accent-amber)]">
                      {formatMeters(totalMeters)}
                    </span>
                  </div>

                  {measurePoints.length > 2 && (
                    <div className="flex items-center justify-between py-2 text-[13px] text-[var(--text-muted)]">
                      <span>{t.overlays.lastSegment}</span>
                      <span className="tabular text-[var(--text-secondary)]">
                        {formatMeters(lastSegmentMeters)}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 divide-x divide-white/10 pt-2.5">
                    <div className="flex items-center gap-2 pr-3">
                      <Car size={15} className="shrink-0 text-[var(--accent-primary)]" />
                      <div className="min-w-0">
                        <div className="text-[13px] text-[var(--text-muted)]">
                          {t.overlays.supercarSpeed}
                        </div>
                        <div className="tabular text-[13px] font-semibold text-[var(--text-primary)]">
                          {formatTravelDuration(totalMeters, 260, locale)}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 pl-3">
                      <Plane size={15} className="shrink-0 text-[var(--accent-teal)]" />
                      <div className="min-w-0">
                        <div className="text-[13px] text-[var(--text-muted)]">
                          {t.overlays.helicopterSpeed}
                        </div>
                        <div className="tabular text-[13px] font-semibold text-[var(--text-primary)]">
                          {formatTravelDuration(totalMeters, 210, locale)}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="mt-3 flex items-center justify-end gap-2 border-t border-white/10 pt-3">
                <button
                  type="button"
                  onClick={onUndoMeasure}
                  disabled={measurePoints.length === 0}
                  className="hud-transition inline-flex items-center gap-1.5 rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-[13px] whitespace-nowrap text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] disabled:opacity-40"
                >
                  <Undo2 size={14} />
                  <span>{t.overlays.undoPoint}</span>
                </button>
                <button
                  type="button"
                  onClick={onClearMeasure}
                  disabled={measurePoints.length === 0}
                  className="hud-transition inline-flex items-center gap-1.5 rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-[13px] whitespace-nowrap text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] disabled:opacity-40"
                >
                  <Trash2 size={14} />
                  <span>{t.overlays.clearPoints}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 路标放置模式提示条 */}
      {toolMode === 'pin' && !pendingPinCoord && (
        <div className="fixed left-1/2 top-16 z-[540] -translate-x-1/2">
          <div className="hud-panel flex items-center gap-3 rounded-xl px-4 py-2.5 text-[13px]">
            <Flag size={15} className="shrink-0 text-[var(--accent-primary)]" />
            <span className="text-[var(--text-primary)]">
              <strong className="font-semibold">{t.overlays.pinPromptHeading}</strong>
              {' · '}
              {t.overlays.pinPromptHint}
            </span>
            <button
              type="button"
              onClick={onExitTool}
              aria-label={t.overlays.exitPinAria}
              className="hud-transition rounded-md px-2 py-1 text-[13px] whitespace-nowrap text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
            >
              {t.overlays.cancel}
            </button>
          </div>
        </div>
      )}

      {/* 新建自定义路标弹窗表单 */}
      {pendingPinCoord && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              onCancelPendingPin();
            }
          }}
          className="fixed inset-0 z-[700] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
        >
          <form
            onSubmit={handleSubmit}
            className="hud-panel w-full max-w-[380px] overflow-hidden rounded-xl text-[14px]"
          >
            <div className="gta-accent-bar" aria-hidden="true" />

            <div className="p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[16px] font-semibold text-[var(--text-primary)]">
                  <Flag size={17} className="text-[var(--accent-primary)]" />
                  <span>{t.overlays.pinModal.heading}</span>
                </div>
                <button
                  type="button"
                  onClick={onCancelPendingPin}
                  className="hud-transition flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                  aria-label={t.overlays.pinModal.closeAria}
                >
                  <X size={16} />
                </button>
              </div>

              <div className="mt-2.5 flex items-center justify-between border-y border-white/10 py-2 text-[13px]">
                <span className="text-[var(--text-muted)]">{t.footer.coordinates}</span>
                <span className="tabular font-semibold text-[var(--text-primary)]">
                  X {pendingPinCoord.gx} · Y {pendingPinCoord.gy}
                </span>
              </div>

              <label className="mt-3 block">
                <span className="text-[13px] text-[var(--text-secondary)]">
                  {t.overlays.pinModal.nameLabel}
                </span>
                <input
                  type="text"
                  autoFocus
                  required
                  maxLength={80}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t.overlays.pinModal.namePlaceholder}
                  className="mt-1.5 w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </label>

              <label className="mt-3 block">
                <span className="text-[13px] text-[var(--text-secondary)]">
                  {t.overlays.pinModal.noteLabel}
                </span>
                <textarea
                  rows={3}
                  maxLength={300}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t.overlays.pinModal.notePlaceholder}
                  className="mt-1.5 w-full resize-none rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </label>

              <div className="mt-3">
                <div className="text-[13px] text-[var(--text-secondary)]">
                  {t.overlays.pinModal.colorLabel}
                </div>
                <div className="mt-2 flex items-center gap-2">
                  {CUSTOM_PIN_COLORS.map((swatch) => {
                    const active = color === swatch.hex;
                    const swatchLabel =
                      locale === 'en'
                        ? (PIN_COLOR_EN_LABELS[swatch.hex] ?? swatch.hex)
                        : swatch.labelZh;
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        onClick={() => setColor(swatch.hex)}
                        title={swatchLabel}
                        aria-label={swatchLabel}
                        className="hud-transition h-7 w-7 rounded-full border-2"
                        style={{
                          backgroundColor: swatch.hex,
                          borderColor: active ? '#ffffff' : 'rgba(255,255,255,0.2)',
                          transform: active ? 'scale(1.12)' : 'scale(1)',
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onCancelPendingPin}
                  className="hud-transition rounded-lg bg-white/[0.06] px-3.5 py-2 text-[14px] whitespace-nowrap text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
                >
                  {t.overlays.pinModal.cancel}
                </button>
                <button
                  type="submit"
                  className="hud-transition rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-[14px] font-semibold whitespace-nowrap text-white hover:bg-[var(--accent-primary-hover)]"
                >
                  {t.overlays.pinModal.save}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
