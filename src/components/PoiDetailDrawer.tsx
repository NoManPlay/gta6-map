/**
 * [INPUT]: 依赖 react、lucide-react、../types/map、../utils/coords、../data/categories、../data/landmarksLoader、../i18n 与 ./gtaBlipIcons
 * [OUTPUT]: 导出 PoiDetailDrawer 组件，以无胶囊墙的双语 GTA VI 地点情报卡展示键值属性、探索切换、Z6 微距、名称及现实原型待确认标签、佛罗里达原型对照与附近 3 处真实地标
 * [POS]: 右侧/底部悬浮地点情报抽屉，承担单体地标双语查验、现实地理对照与邻近跳转交互；复制反馈绑定当前地标和请求
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Circle,
  ExternalLink,
  Link2,
  X,
  ZoomIn,
} from 'lucide-react';
import { LANDMARK_CATEGORY_MAP } from '../data/categories';
import { findNearestLandmarks, getLandmarkUncertainty } from '../data/landmarksLoader';
import {
  formatLocalizedTag,
  getCategoryLabel,
  getLandmarkDisplayName,
  getLandmarkLocationLine,
  getLandmarkSubtitle,
  useI18n,
} from '../i18n';
import type { GameCoord, RealLandmark } from '../types/map';
import { formatMeters } from '../utils/coords';
import { BlipSvgIcon } from './gtaBlipIcons';

interface PoiDetailDrawerProps {
  landmark: RealLandmark | null;
  allLandmarks: RealLandmark[];
  isCollected: boolean;
  onClose: () => void;
  onToggleCollected: (id: string) => void;
  onFlyToCoord: (coord: GameCoord, zoom?: number) => void;
  onSelectLandmark: (landmark: RealLandmark) => void;
  onBuildShareUrl: (landmark: RealLandmark) => string;
}

/** 构造安全的 OpenStreetMap 现实坐标外链，校验经纬度范围防非法协议或畸形参数 */
function buildSafeOsmUrl(
  latLng?: [number, number],
  address?: string,
): string | null {
  if (
    latLng &&
    Number.isFinite(latLng[0]) &&
    Number.isFinite(latLng[1]) &&
    latLng[0] >= -90 &&
    latLng[0] <= 90 &&
    latLng[1] >= -180 &&
    latLng[1] <= 180
  ) {
    const lat = latLng[0].toFixed(6);
    const lng = latLng[1].toFixed(6);
    return `https://www.openstreetmap.org/?mlat=${encodeURIComponent(lat)}&mlon=${encodeURIComponent(lng)}#map=17/${encodeURIComponent(lat)}/${encodeURIComponent(lng)}`;
  }
  if (address && address.trim().length > 0) {
    return `https://www.openstreetmap.org/search?query=${encodeURIComponent(address.trim())}`;
  }
  return null;
}

export function PoiDetailDrawer({
  landmark,
  allLandmarks,
  isCollected,
  onClose,
  onToggleCollected,
  onFlyToCoord,
  onSelectLandmark,
  onBuildShareUrl,
}: PoiDetailDrawerProps) {
  const { locale, t } = useI18n();
  const [copied, setCopied] = useState(false);
  const copyAttempt = useRef(0);
  const copyTimer = useRef<number | undefined>(undefined);

  // A selection change (including closing the drawer) invalidates in-flight feedback.
  useLayoutEffect(() => {
    setCopied(false);
    return () => {
      copyAttempt.current += 1;
      window.clearTimeout(copyTimer.current);
      copyTimer.current = undefined;
    };
  }, [landmark?.id]);

  const nearestList = useMemo(() => {
    if (!landmark || allLandmarks.length === 0) return [];
    return findNearestLandmarks(allLandmarks, landmark, 3, landmark.id);
  }, [landmark, allLandmarks]);

  const attributeLabels = useMemo(() => {
    if (!landmark) return [];
    const seen = new Set<string>();
    const list: string[] = [];
    for (const rawTag of landmark.tags) {
      const norm = rawTag.trim().toLowerCase();
      if (!norm || norm === 'enterable' || norm === 'unconfirmed' || norm === 'uncomfirmed') continue;
      const localized = formatLocalizedTag(rawTag, locale).trim();
      if (!localized || seen.has(localized)) continue;
      seen.add(localized);
      list.push(localized);
      if (list.length >= 5) break;
    }
    return list;
  }, [landmark, locale]);

  if (!landmark) return null;

  const categoryMeta = LANDMARK_CATEGORY_MAP[landmark.category];
  const accentColor = categoryMeta?.color ?? '#38bdf8';
  const displayName = getLandmarkDisplayName(landmark, locale);
  const subtitle = getLandmarkSubtitle(landmark, locale);
  const locationLine = getLandmarkLocationLine(landmark, locale);
  const categoryLabel = getCategoryLabel(landmark.category, locale);
  const osmUrl = buildSafeOsmUrl(landmark.realWorldLatLng, landmark.realWorldAddress);
  const hasRealWorldInfo = Boolean(landmark.realWorldAddress || landmark.realWorldLatLng);
  const uncertainty = getLandmarkUncertainty(landmark);

  const handleCopyLink = async () => {
    const url = onBuildShareUrl(landmark);
    const attempt = ++copyAttempt.current;
    window.clearTimeout(copyTimer.current);
    copyTimer.current = undefined;
    setCopied(false);
    try {
      await navigator.clipboard.writeText(url);
      if (attempt !== copyAttempt.current) return;
      setCopied(true);
      copyTimer.current = window.setTimeout(() => {
        if (attempt === copyAttempt.current) {
          setCopied(false);
          copyTimer.current = undefined;
        }
      }, 1800);
    } catch {
      if (attempt === copyAttempt.current) {
        window.prompt(`${t.drawer.copyShareLink}:`, url);
      }
    }
  };

  return (
    <section
      className="hud-panel fixed bottom-16 right-3 z-[545] flex max-h-[min(68dvh,calc(100dvh-144px))] w-[min(calc(100vw-24px),368px)] flex-col overflow-hidden rounded-xl lg:bottom-auto lg:top-16 lg:max-h-[calc(100dvh-144px)]"
      aria-label={displayName}
    >
      <div className="gta-accent-bar shrink-0" aria-hidden="true" />

      {/* 头部标题与雷达剪影 */}
      <div className="flex items-start justify-between gap-3 border-b border-white/10 px-4 py-3.5">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/[0.06]">
            <BlipSvgIcon blipType={landmark.blipType} size={22} color={accentColor} />
          </span>
          <div className="min-w-0">
            <h2 className="break-words text-[16px] font-bold leading-snug text-[var(--text-primary)]">
              {displayName}
            </h2>
            {subtitle && (
              <div className="mt-0.5 break-words text-[13px] text-[var(--text-secondary)]">
                {subtitle}
              </div>
            )}
            <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[13px] text-[var(--text-muted)]">
              <span className={isCollected ? 'font-medium text-[var(--accent-teal)]' : undefined}>
                {isCollected ? t.drawer.statusCollected : t.drawer.statusPending}
              </span>
              {landmark.isEnterable && (
                <>
                  <span>·</span>
                  <span className="font-semibold text-[var(--accent-teal)]">
                    {t.drawer.enterable}
                  </span>
                </>
              )}
              {uncertainty.name && (
                <>
                  <span>·</span>
                  <span className="text-[var(--accent-amber)]">{t.drawer.nameUnconfirmed}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="hud-transition flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
          aria-label={t.drawer.closeAria}
        >
          <X size={17} />
        </button>
      </div>

      {/* 滚动情报正文 */}
      <div className="hud-scroll flex-1 space-y-4 overflow-y-auto px-4 py-3.5">
        {/* 键值情报行（无装饰胶囊墙，纯文字分隔） */}
        <dl className="divide-y divide-white/[0.08] text-[13px]">
          <div className="flex items-baseline justify-between gap-4 py-2 first:pt-0">
            <dt className="shrink-0 text-[var(--text-muted)]">{t.footer.region}</dt>
            <dd className="min-w-0 truncate text-right font-medium text-[var(--text-primary)]">
              {locationLine}
            </dd>
          </div>

          <div className="flex items-baseline justify-between gap-4 py-2">
            <dt className="shrink-0 text-[var(--text-muted)]">{t.drawer.coordLabel}</dt>
            <dd className="tabular text-right font-semibold text-[var(--text-primary)]">
              X {landmark.coords.gx} · Y {landmark.coords.gy}
            </dd>
          </div>

          <div className="flex items-baseline justify-between gap-4 py-2">
            <dt className="shrink-0 text-[var(--text-muted)]">{t.sidebar.legendHeading}</dt>
            <dd className="text-right font-semibold" style={{ color: accentColor }}>
              {categoryLabel}
            </dd>
          </div>

          <div className="flex items-baseline justify-between gap-4 py-2">
            <dt className="shrink-0 text-[var(--text-muted)]">{t.drawer.zoomViewLabel}</dt>
            <dd className="tabular text-right text-[var(--text-secondary)]">
              {t.drawer.zoomTargetValue(6)}
            </dd>
          </div>

          {attributeLabels.length > 0 && (
            <div className="flex items-baseline justify-between gap-4 py-2 last:pb-0">
              <dt className="shrink-0 text-[var(--text-muted)]">{t.drawer.tagsLabel}</dt>
              <dd className="min-w-0 break-words text-right text-[var(--text-secondary)]">
                {attributeLabels.join(' · ')}
              </dd>
            </div>
          )}
        </dl>

        {/* 操作区：1 个主按钮 + 2 个次级操作 */}
        <div className="space-y-2 border-t border-white/10 pt-3.5">
          <button
            type="button"
            onClick={() => onToggleCollected(landmark.id)}
            className={`hud-transition flex w-full items-center justify-center gap-2 rounded-lg px-3.5 py-2.5 text-[14px] font-semibold ${
              isCollected
                ? 'bg-teal-500/20 text-[var(--accent-teal)] hover:bg-teal-500/30'
                : 'bg-[var(--accent-primary)] text-white hover:bg-[var(--accent-primary-hover)]'
            }`}
          >
            {isCollected ? <CheckCircle2 size={17} /> : <Circle size={17} />}
            <span>{isCollected ? t.drawer.markUncollected : t.drawer.markCollected}</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onFlyToCoord(landmark.coords, 6)}
              className="hud-transition inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/[0.06] px-2.5 py-2 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
              title={t.sidebar.areasTab.z6Title}
            >
              <ZoomIn size={15} className="text-[var(--accent-sky)]" />
              <span>{t.sidebar.areasTab.z6Zoom}</span>
            </button>

            <button
              type="button"
              onClick={handleCopyLink}
              className="hud-transition inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/[0.06] px-2.5 py-2 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
            >
              {copied ? (
                <Check size={15} className="text-[var(--accent-teal)]" />
              ) : (
                <Link2 size={15} className="text-[var(--text-secondary)]" />
              )}
              <span>{copied ? t.drawer.linkCopied : t.drawer.copyShareLink}</span>
            </button>
          </div>
        </div>

        {/* 现实佛罗里达原型对照（左侧 2px 天蓝竖线 + 柔和浅底面，无嵌套边框盒） */}
        {hasRealWorldInfo && (
          <div className="border-l-2 border-[var(--accent-sky)] bg-sky-400/[0.07] py-2.5 pl-3.5 pr-3 text-[13px]">
            <div className="text-[14px] font-semibold text-[var(--text-primary)]">
              {t.drawer.floridaProtoHeading}
            </div>
            <p className="mt-1 text-[13px] text-[var(--text-muted)]">
              {t.drawer.floridaProtoHint}
            </p>
            {uncertainty.realWorldMatch && (
              <p className="mt-1 font-medium text-[var(--accent-amber)]">
                {t.drawer.realWorldMatchUnconfirmed}
              </p>
            )}

            {landmark.realWorldAddress && (
              <p className="mt-1.5 break-words leading-relaxed text-[var(--text-secondary)]">
                {landmark.realWorldAddress}
              </p>
            )}

            {landmark.realWorldLatLng && (
              <div className="mt-2 flex items-center justify-between gap-2 text-[13px]">
                <span className="text-[var(--text-muted)]">GPS</span>
                <span className="tabular font-medium text-[var(--text-primary)]">
                  {landmark.realWorldLatLng[0].toFixed(5)}, {landmark.realWorldLatLng[1].toFixed(5)}
                </span>
              </div>
            )}

            {osmUrl && (
              <a
                href={osmUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hud-transition mt-2 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--accent-sky)] hover:underline"
              >
                <span>{t.drawer.osmView}</span>
                <ExternalLink size={14} />
              </a>
            )}
          </div>
        )}

        {/* 附近真实地标（3 个） */}
        {nearestList.length > 0 && (
          <div className="border-t border-white/10 pt-3">
            <div className="mb-1.5 text-[13px] font-semibold text-[var(--text-secondary)]">
              {t.drawer.nearestHeading}
            </div>
            <ul className="divide-y divide-white/[0.07]">
              {nearestList.map(({ landmark: near, distanceMeters }) => {
                const nearCat = LANDMARK_CATEGORY_MAP[near.category];
                return (
                  <li key={near.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectLandmark(near);
                        onFlyToCoord(near.coords, 5.5);
                      }}
                      className="hud-transition flex w-full items-center justify-between gap-2 py-2 text-left hover:bg-[var(--surface-hover)]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center">
                          <BlipSvgIcon
                            blipType={near.blipType}
                            size={16}
                            color={nearCat?.color ?? '#38bdf8'}
                          />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                            {getLandmarkDisplayName(near, locale)}
                          </div>
                          <div className="truncate text-[13px] text-[var(--text-muted)]">
                            {getLandmarkLocationLine(near, locale)}
                          </div>
                        </div>
                      </div>
                      <span className="tabular shrink-0 text-[13px] font-semibold text-[var(--accent-teal)]">
                        {formatMeters(distanceMeters)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
