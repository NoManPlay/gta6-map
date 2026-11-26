/**
 * [INPUT]: 依赖 react、lucide-react、../types/map、../utils/coords 的米制测距函数与 ./gtaBlipIcons 的 CUSTOM_PIN_COLORS 色板
 * [OUTPUT]: 导出 MapToolOverlays 组件，提供测距实时读数与通行耗时估算、路标模式提示、高密叠堆提示与自定义中文路标表单
 * [POS]: MapCanvas 的浮动交互工具子层，解耦工具 HUD 与底层 Leaflet 地图逻辑
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import { useEffect, useState, type FormEvent } from 'react';
import { Car, Flag, Plane, Ruler, Trash2, Undo2, X } from 'lucide-react';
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

/** 格式化按速度估算的通行耗时（km/h 转为秒或分） */
function formatTravelTime(meters: number, speedKmh: number): string {
  if (meters <= 0) return '0 秒';
  const seconds = Math.round(meters / ((speedKmh * 1000) / 3600));
  if (seconds < 60) {
    return `${seconds} 秒`;
  }
  const minutes = Math.floor(seconds / 60);
  const remain = seconds % 60;
  return remain > 0 ? `${minutes} 分 ${remain} 秒` : `${minutes} 分钟`;
}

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
      title: title.trim() || '自定义路标',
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
            当前视野含 <span className="tabular font-semibold text-[var(--text-primary)]">{overflowCount}</span>{' '}
            个点位，已按邻近优先叠堆，放大即可展开全部单体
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
                  <span>多段测距模式</span>
                  <span className="tabular text-[13px] font-normal text-[var(--text-muted)]">
                    ({measurePoints.length} 点)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onExitTool}
                  className="hud-transition flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                  aria-label="退出测距"
                >
                  <X size={16} />
                </button>
              </div>

              {measurePoints.length < 2 ? (
                <p className="mt-2.5 text-[13px] text-[var(--text-secondary)]">
                  在地图上连续点击两个或以上坐标点，计算真实游戏直线距离与载具通行耗时。
                </p>
              ) : (
                <div className="mt-3 divide-y divide-white/10">
                  <div className="flex items-baseline justify-between pb-2.5">
                    <span className="text-[13px] text-[var(--text-secondary)]">累计直线距离</span>
                    <span className="tabular text-[16px] font-bold text-[var(--accent-amber)]">
                      {formatMeters(totalMeters)}
                    </span>
                  </div>

                  {measurePoints.length > 2 && (
                    <div className="flex items-center justify-between py-2 text-[13px] text-[var(--text-muted)]">
                      <span>最新分段距离</span>
                      <span className="tabular text-[var(--text-secondary)]">
                        {formatMeters(lastSegmentMeters)}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 divide-x divide-white/10 pt-2.5">
                    <div className="flex items-center gap-2 pr-3">
                      <Car size={15} className="shrink-0 text-[var(--accent-primary)]" />
                      <div className="min-w-0">
                        <div className="text-[13px] text-[var(--text-muted)]">超跑 260 km/h</div>
                        <div className="tabular text-[13px] font-semibold text-[var(--text-primary)]">
                          {formatTravelTime(totalMeters, 260)}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 pl-3">
                      <Plane size={15} className="shrink-0 text-[var(--accent-teal)]" />
                      <div className="min-w-0">
                        <div className="text-[13px] text-[var(--text-muted)]">直升机 210 km/h</div>
                        <div className="tabular text-[13px] font-semibold text-[var(--text-primary)]">
                          {formatTravelTime(totalMeters, 210)}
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
                  className="hud-transition inline-flex items-center gap-1.5 rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-[13px] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] disabled:opacity-40"
                >
                  <Undo2 size={14} />
                  <span>撤销一点</span>
                </button>
                <button
                  type="button"
                  onClick={onClearMeasure}
                  disabled={measurePoints.length === 0}
                  className="hud-transition inline-flex items-center gap-1.5 rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-[13px] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] disabled:opacity-40"
                >
                  <Trash2 size={14} />
                  <span>清空</span>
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
              点击地图任意位置放置自定义中文路标（或直接右键点击地图）
            </span>
            <button
              type="button"
              onClick={onExitTool}
              className="hud-transition rounded-md px-2 py-1 text-[13px] text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
            >
              取消
            </button>
          </div>
        </div>
      )}

      {/* 新建自定义中文路标弹窗表单 */}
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
                  <span>新建自定义路标</span>
                </div>
                <button
                  type="button"
                  onClick={onCancelPendingPin}
                  className="hud-transition flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                  aria-label="关闭路标表单"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="mt-2.5 flex items-center justify-between border-y border-white/10 py-2 text-[13px]">
                <span className="text-[var(--text-muted)]">坐标位置</span>
                <span className="tabular font-semibold text-[var(--text-primary)]">
                  X {pendingPinCoord.gx} · Y {pendingPinCoord.gy}
                </span>
              </div>

              <label className="mt-3 block">
                <span className="text-[13px] text-[var(--text-secondary)]">路标名称</span>
                <input
                  type="text"
                  autoFocus
                  required
                  maxLength={80}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="例如：海滩安全屋备选点 / 彩蛋观察位"
                  className="mt-1.5 w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </label>

              <label className="mt-3 block">
                <span className="text-[13px] text-[var(--text-secondary)]">备注说明（可选）</span>
                <textarea
                  rows={3}
                  maxLength={300}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="记录建筑入口、线索来源或探索计划..."
                  className="mt-1.5 w-full resize-none rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </label>

              <div className="mt-3">
                <div className="text-[13px] text-[var(--text-secondary)]">路标颜色</div>
                <div className="mt-2 flex items-center gap-2">
                  {CUSTOM_PIN_COLORS.map((swatch) => {
                    const active = color === swatch.hex;
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        onClick={() => setColor(swatch.hex)}
                        title={swatch.labelZh}
                        aria-label={swatch.labelZh}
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
                  className="hud-transition rounded-lg bg-white/[0.06] px-3.5 py-2 text-[14px] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="hud-transition rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-[14px] font-semibold text-white hover:bg-[var(--accent-primary-hover)]"
                >
                  保存路标
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
