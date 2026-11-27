/**
 * [INPUT]: 依赖 react、lucide-react、../types/map 与 ../i18n 中的 useI18n、getAreaName、getDistrictName
 * [OUTPUT]: 导出 AreasTabPanel（真实区域与街区下钻树）与 PinsTabPanel（自定义路标档案）两个侧栏子面板组件
 * [POS]: Sidebar 的双语标签页子视图模块，承载区域导航（含 Z6 微距）与本地路标管理，控制 Sidebar.tsx 体积
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import { ChevronDown, ChevronRight, Crosshair, Flag, MapPin, Trash2 } from 'lucide-react';
import { getAreaName, getDistrictName, useI18n } from '../i18n';
import type { CustomPin, GameCoord, LandmarksDataset } from '../types/map';

export interface AreasTabPanelProps {
  dataset: LandmarksDataset | null;
  expandedAreaIds: Set<string>;
  onToggleAreaExpand: (areaId: string) => void;
  onFlyToCoord: (coord: GameCoord, zoom?: number) => void;
  onCloseMobile: () => void;
}

export function AreasTabPanel({
  dataset,
  expandedAreaIds,
  onToggleAreaExpand,
  onFlyToCoord,
  onCloseMobile,
}: AreasTabPanelProps) {
  const { locale, t } = useI18n();

  return (
    <div>
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 text-[13px] text-[var(--text-muted)]">
        <span>{t.sidebar.areasTab.heading}</span>
        <span className="tabular">{t.sidebar.areasTab.areaCount(dataset?.areas.length ?? 0)}</span>
      </div>

      {!dataset || dataset.areas.length === 0 ? (
        <div className="px-4 py-6 text-[13px] text-[var(--text-muted)]">
          {t.sidebar.areasTab.loading}
        </div>
      ) : (
        <div className="divide-y divide-white/10">
          {dataset.areas.map((area) => {
            const isExpanded = expandedAreaIds.has(area.id);
            const hasDistricts = area.districts.length > 0;
            const areaName = getAreaName(area, locale);

            return (
              <div key={area.id}>
                <div className="hud-transition flex items-center gap-1.5 px-3 py-2.5 hover:bg-[var(--surface-hover)]">
                  <button
                    type="button"
                    onClick={() => hasDistricts && onToggleAreaExpand(area.id)}
                    disabled={!hasDistricts}
                    className="hud-transition flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-white/10 hover:text-[var(--text-primary)] disabled:opacity-25"
                    aria-label={t.sidebar.areasTab.toggleExpandAria(areaName, isExpanded)}
                  >
                    {isExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onFlyToCoord(area.center, 3.5);
                      onCloseMobile();
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
                      {areaName}
                    </div>
                    <div className="truncate text-[13px] text-[var(--text-muted)]">
                      {locale === 'zh' && <>{area.nameEn} · </>}
                      <span className="tabular">{t.sidebar.areasTab.pointCount(area.count)}</span>
                      {area.enterableCount > 0 && (
                        <>
                          {' '}·{' '}
                          <span className="tabular text-[var(--accent-teal)]">
                            {t.sidebar.areasTab.enterableCount(area.enterableCount)}
                          </span>
                        </>
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onFlyToCoord(area.center, 6);
                      onCloseMobile();
                    }}
                    className="hud-transition shrink-0 rounded-md bg-white/[0.06] px-2.5 py-1 text-[13px] font-medium text-[var(--accent-sky)] hover:bg-white/[0.12]"
                    title={t.sidebar.areasTab.z6Title}
                  >
                    {t.sidebar.areasTab.z6Zoom}
                  </button>
                </div>

                {isExpanded && hasDistricts && (
                  <ul className="divide-y divide-white/[0.06] bg-black/25 pl-10 pr-3">
                    {area.districts.map((dist) => {
                      const distName = getDistrictName(dist, locale);
                      return (
                        <li key={dist.id} className="flex items-center justify-between gap-2 py-2">
                          <button
                            type="button"
                            onClick={() => {
                              onFlyToCoord(dist.center, 5);
                              onCloseMobile();
                            }}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                              {distName}
                            </div>
                            <div className="truncate text-[13px] text-[var(--text-muted)]">
                              {locale === 'zh' && <>{dist.nameEn} · </>}
                              <span className="tabular">{t.sidebar.areasTab.pointCount(dist.count)}</span>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onFlyToCoord(dist.center, 6);
                              onCloseMobile();
                            }}
                            className="hud-transition shrink-0 rounded-md px-2 py-1 text-[13px] text-[var(--text-secondary)] hover:bg-white/[0.08] hover:text-[var(--accent-sky)]"
                            title={t.sidebar.areasTab.z6Title}
                          >
                            {t.sidebar.areasTab.z6Zoom}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export interface PinsTabPanelProps {
  customPins: CustomPin[];
  onStartPinTool: () => void;
  onRemoveCustomPin: (id: string) => void;
  onFlyToCoord: (coord: GameCoord, zoom?: number) => void;
  onCloseMobile: () => void;
}

export function PinsTabPanel({
  customPins,
  onStartPinTool,
  onRemoveCustomPin,
  onFlyToCoord,
  onCloseMobile,
}: PinsTabPanelProps) {
  const { t } = useI18n();

  return (
    <div className="divide-y divide-white/10">
      <div className="space-y-2.5 px-4 py-3.5">
        <button
          type="button"
          onClick={() => {
            onStartPinTool();
            onCloseMobile();
          }}
          className="hud-transition flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent-primary)] px-3.5 py-2.5 text-[14px] font-semibold text-white hover:bg-[var(--accent-primary-hover)]"
        >
          <Flag size={16} />
          <span>{t.sidebar.pinsTab.addButton}</span>
        </button>
        <p className="text-[13px] text-[var(--text-muted)]">{t.sidebar.pinsTab.hint}</p>
      </div>

      {customPins.length === 0 ? (
        <div className="px-4 py-10 text-center">
          <div className="text-[14px] font-medium text-[var(--text-secondary)]">
            {t.sidebar.pinsTab.emptyTitle}
          </div>
          <p className="mt-1 text-[13px] text-[var(--text-muted)]">
            {t.sidebar.pinsTab.emptyDesc}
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
                      onCloseMobile();
                    }}
                    className="hud-transition flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--accent-sky)]"
                    title={t.sidebar.pinsTab.flyToTitle}
                    aria-label={t.sidebar.pinsTab.flyToAria(pin.title)}
                  >
                    <Crosshair size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveCustomPin(pin.id)}
                    className="hud-transition flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-red-500/15 hover:text-[var(--accent-danger)]"
                    title={t.sidebar.pinsTab.deleteTitle}
                    aria-label={t.sidebar.pinsTab.deleteAria(pin.title)}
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
  );
}
