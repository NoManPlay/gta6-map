/**
 * [INPUT]: 依赖 lucide-react、../utils/coords（getLodTier 与 formatMeters）与 ./MapCanvas 的 CursorTelemetry 类型
 * [OUTPUT]: 导出 TelemetryFooter 组件，展示实时游戏坐标、最近真实区域街区、Zoom 与 m/px 比例尺、动态刻度条、缩放重置控制与 CC BY 4.0 合规署名
 * [POS]: 底部紧凑制图遥测与缩放控制栏，实时反映光标坐标与当前瓦片精度
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import { Minus, Plus, RotateCcw } from 'lucide-react';
import { formatMeters, getLodTier, MAX_MAP_ZOOM, MIN_MAP_ZOOM } from '../utils/coords';
import type { CursorTelemetry } from './MapCanvas';

interface TelemetryFooterProps {
  cursor: CursorTelemetry;
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetView: () => void;
}

const SCALE_CANDIDATE_METERS = [
  10, 20, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000,
];

/** 根据当前 m/px 选出最接近 52-128px 宽度的整洁比例尺刻度 */
function computeScaleBar(metersPerPixel: number): { label: string; widthPx: number } {
  let chosen = SCALE_CANDIDATE_METERS[0];
  for (const candidate of SCALE_CANDIDATE_METERS) {
    const px = candidate / metersPerPixel;
    if (px >= 52 && px <= 128) {
      chosen = candidate;
      break;
    }
    if (px < 52) {
      chosen = candidate;
    }
  }
  const rawWidth = chosen / metersPerPixel;
  const widthPx = Math.max(44, Math.min(132, Math.round(rawWidth)));
  return {
    label: formatMeters(chosen),
    widthPx,
  };
}

export function TelemetryFooter({
  cursor,
  zoom,
  onZoomIn,
  onZoomOut,
  onResetView,
}: TelemetryFooterProps) {
  const lod = getLodTier(zoom);
  const scaleBar = computeScaleBar(lod.metersPerPixel);
  const mppFormatted =
    lod.metersPerPixel >= 1
      ? `${lod.metersPerPixel.toFixed(1)} m/px`
      : `${lod.metersPerPixel.toFixed(2)} m/px`;

  return (
    <footer className="pointer-events-none fixed bottom-3 left-3 right-3 z-[525] flex items-center justify-between gap-2">
      {/* 左侧坐标、区域与比例尺遥测 */}
      <div className="hud-panel pointer-events-auto flex h-10 min-w-0 items-center gap-3.5 rounded-xl px-3.5 text-[13px]">
        <div className="flex shrink-0 items-center gap-2">
          <span className="text-[var(--text-muted)]">坐标</span>
          <span className="tabular font-semibold text-[var(--text-primary)]">
            X {cursor.coord.gx} · Y {cursor.coord.gy}
          </span>
        </div>

        <div className="hidden min-w-0 items-center border-l border-white/10 pl-3.5 sm:flex">
          <span className="max-w-[200px] truncate font-medium text-[var(--text-primary)]">
            {cursor.areaZh}
            {cursor.districtZh ? ` · ${cursor.districtZh}` : ''}
          </span>
        </div>

        <div className="hidden shrink-0 items-center gap-2 border-l border-white/10 pl-3.5 md:flex">
          <span className="tabular font-semibold text-[var(--accent-sky)]">
            Z{zoom.toFixed(1)}
          </span>
          <span className="text-[var(--text-secondary)]">{lod.tierNameZh}</span>
          <span className="tabular text-[var(--text-muted)]">{mppFormatted}</span>
        </div>

        <div className="hidden shrink-0 items-center gap-2 border-l border-white/10 pl-3.5 lg:flex">
          <div
            className="flex h-3 items-end border-b-2 border-l-2 border-r-2 border-[var(--text-secondary)]"
            style={{ width: `${scaleBar.widthPx}px` }}
            aria-hidden="true"
          />
          <span className="tabular font-medium text-[var(--text-secondary)]">
            {scaleBar.label}
          </span>
        </div>
      </div>

      {/* 右侧缩放控制与 CC BY 4.0 合规署名 */}
      <div className="pointer-events-auto flex shrink-0 items-center gap-2">
        <div className="hud-panel flex h-10 items-center gap-0.5 rounded-xl p-1">
          <button
            type="button"
            onClick={onZoomOut}
            disabled={zoom <= MIN_MAP_ZOOM}
            className="hud-transition flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-primary)] hover:bg-[var(--surface-hover)] disabled:opacity-35"
            aria-label="缩小地图"
            title="缩小 (-)"
          >
            <Minus size={16} />
          </button>
          <button
            type="button"
            onClick={onZoomIn}
            disabled={zoom >= MAX_MAP_ZOOM}
            className="hud-transition flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-primary)] hover:bg-[var(--surface-hover)] disabled:opacity-35"
            aria-label="放大地图"
            title="放大 (+)"
          >
            <Plus size={16} />
          </button>
          <button
            type="button"
            onClick={onResetView}
            className="hud-transition inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[13px] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] sm:px-2.5"
            title="重置列奥尼达全州视角"
          >
            <RotateCcw size={14} />
            <span className="hidden sm:inline">重置全州</span>
          </button>
        </div>

        <a
          href="https://gtadb.org"
          target="_blank"
          rel="noopener noreferrer"
          className="hud-panel hud-transition hidden h-10 items-center rounded-xl px-3 text-[13px] text-[var(--text-muted)] hover:text-[var(--text-primary)] sm:inline-flex"
          title="地图瓦片与地标数据来源：gtadb.org (CC BY 4.0)"
        >
          CC BY 4.0 · gtadb.org
        </a>
      </div>
    </footer>
  );
}
