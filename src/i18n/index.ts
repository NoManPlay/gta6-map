/**
 * [INPUT]: 依赖 react、../types/map、./types、./zh 与 ./en
 * [OUTPUT]: 导出 I18nProvider、useI18n、getMessages、detectBrowserLocale、parseUrlLocale、detectInitialLocale 与双语数据格式化辅助函数
 * [POS]: src/i18n 统一出口，供全站组件、地图 Canvas/Tooltip 渲染器与状态 Hook 读取当前语言词库并执行浏览器/URL 语言识别
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import { createContext, createElement, useContext, useMemo, type ReactNode } from 'react';
import type {
  LandmarkCategory,
  Locale,
  RealAreaSummary,
  RealDistrictSummary,
  RealLandmark,
} from '../types/map';
import { EN_MESSAGES } from './en';
import type { I18nContextValue, LodTierKey, Messages } from './types';
import { ZH_MESSAGES } from './zh';

export type { I18nContextValue, LodTierKey, Messages } from './types';

export function getMessages(locale: Locale): Messages {
  return locale === 'en' ? EN_MESSAGES : ZH_MESSAGES;
}

function normalizeExplicitLocale(raw: string | null): Locale | undefined {
  if (!raw) return undefined;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'zh' || normalized === 'en') {
    return normalized;
  }
  return undefined;
}

/**
 * 解析浏览器语言偏好：按 navigatorLangs 顺序匹配，缺失时回退至 Intl 区域，最终默认 'en'
 */
export function detectBrowserLocale(
  navigatorLangs?: readonly string[],
  intlLocale?: string,
): Locale {
  const navCandidates: readonly string[] =
    navigatorLangs !== undefined
      ? navigatorLangs
      : typeof navigator !== 'undefined'
        ? [...(navigator.languages ?? []), navigator.language].filter(Boolean)
        : [];

  let resolvedIntl = intlLocale;
  if (resolvedIntl === undefined && navigatorLangs === undefined && typeof Intl !== 'undefined') {
    try {
      resolvedIntl = Intl.DateTimeFormat().resolvedOptions().locale;
    } catch {
      resolvedIntl = undefined;
    }
  }

  const candidates = resolvedIntl ? [...navCandidates, resolvedIntl] : navCandidates;
  for (const lang of candidates) {
    const normalized = lang.trim().toLowerCase();
    if (!normalized) continue;
    if (normalized === 'zh' || normalized.startsWith('zh-') || normalized.startsWith('zh_')) {
      return 'zh';
    }
    return 'en';
  }

  return 'en';
}

/**
 * 解析 URL 语言参数，优先级：Hash `#lang=` > Query `?lang=`，忽略非法值
 */
export function parseUrlLocale(search: string, hash: string): Locale | undefined {
  const cleanedHash = hash.startsWith('#') ? hash.slice(1) : hash;
  if (cleanedHash) {
    const hashLocale = normalizeExplicitLocale(new URLSearchParams(cleanedHash).get('lang'));
    if (hashLocale) return hashLocale;
  }

  const cleanedSearch = search.startsWith('?') ? search.slice(1) : search;
  if (cleanedSearch) {
    const searchLocale = normalizeExplicitLocale(new URLSearchParams(cleanedSearch).get('lang'));
    if (searchLocale) return searchLocale;
  }

  return undefined;
}

/**
 * 解析初始界面语言，优先级：URL `lang` > localStorage 持久化 > 浏览器/Intl 语言偏好
 */
export function detectInitialLocale(
  urlLocale?: Locale,
  storedLocale?: Locale,
  navigatorLangs?: readonly string[],
  intlLocale?: string,
): Locale {
  if (urlLocale === 'zh' || urlLocale === 'en') {
    return urlLocale;
  }
  if (storedLocale === 'zh' || storedLocale === 'en') {
    return storedLocale;
  }
  return detectBrowserLocale(navigatorLangs, intlLocale);
}

const I18nContext = createContext<I18nContextValue | null>(null);

interface I18nProviderProps {
  locale: Locale;
  onChangeLocale: (next: Locale) => void;
  children: ReactNode;
}

export function I18nProvider({ locale, onChangeLocale, children }: I18nProviderProps) {
  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      t: getMessages(locale),
      setLocale: onChangeLocale,
      toggleLocale: () => onChangeLocale(locale === 'zh' ? 'en' : 'zh'),
    }),
    [locale, onChangeLocale],
  );

  return createElement(I18nContext.Provider, { value }, children);
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    return {
      locale: 'zh',
      t: ZH_MESSAGES,
      setLocale: () => {},
      toggleLocale: () => {},
    };
  }
  return ctx;
}

export function getAreaName(
  area: Pick<RealAreaSummary, 'nameEn' | 'nameZh'>,
  locale: Locale,
): string {
  if (locale === 'en') {
    return area.nameEn || area.nameZh;
  }
  return area.nameZh || area.nameEn;
}

export function getDistrictName(
  district: Pick<RealDistrictSummary, 'nameEn' | 'nameZh'>,
  locale: Locale,
): string {
  if (locale === 'en') {
    return district.nameEn || district.nameZh;
  }
  return district.nameZh || district.nameEn;
}

/**
 * 获取地标展示名：
 * - 中文模式优先返回 nameZh
 * - 英文模式对未命名建筑生成纯英文分类+街区标签，防止回退显示中文
 */
export function getLandmarkDisplayName(lm: RealLandmark, locale: Locale): string {
  if (locale === 'zh') {
    return lm.nameZh || lm.nameEn;
  }
  if (lm.nameEn.trim()) {
    return lm.nameEn;
  }
  const msg = EN_MESSAGES;
  const fallbackCategory = msg.unnamedCategories[lm.category] ?? msg.unnamedCategories.world_buildings;
  const place = lm.districtEn || (lm.areaEn && lm.areaEn !== 'Unknown' ? lm.areaEn : '');
  return place ? `${place} · ${fallbackCategory}` : fallbackCategory;
}

/** 获取详情抽屉与 Tooltip 的次级名称（仅中文模式保留英文原名对照） */
export function getLandmarkSubtitle(lm: RealLandmark, locale: Locale): string | null {
  if (locale !== 'zh') return null;
  if (lm.nameEn && lm.nameEn !== lm.nameZh) {
    return lm.nameEn;
  }
  return null;
}

/** 获取地标的区域 + 街区位置文本 */
export function getLandmarkLocationLine(lm: RealLandmark, locale: Locale): string {
  const msg = getMessages(locale);
  if (locale === 'en') {
    const area = lm.areaEn && lm.areaEn !== 'Unknown' ? lm.areaEn : msg.footer.unknownArea;
    return lm.districtEn ? `${area} · ${lm.districtEn}` : area;
  }
  const area = lm.areaZh || msg.footer.unknownArea;
  return lm.districtZh ? `${area} · ${lm.districtZh}` : area;
}

export function getCategoryLabel(category: LandmarkCategory, locale: Locale): string {
  return getMessages(locale).categories[category].name;
}

export function getCategoryDescription(category: LandmarkCategory, locale: Locale): string {
  return getMessages(locale).categories[category].description;
}

export function formatLocalizedTag(rawTag: string, locale: Locale): string {
  const msg = getMessages(locale);
  const direct = msg.tags[rawTag] ?? msg.tags[rawTag.toLowerCase()];
  if (direct) return direct;
  const stripped = rawTag.replace(/^#/, '').trim();
  if (locale === 'en' && stripped) {
    return stripped
      .split(/[-_\s]+/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  }
  return stripped;
}

export function getLodTierKey(zoom: number): LodTierKey {
  const clamped = Math.max(0, Math.min(7.5, zoom));
  if (clamped < 2) return 'overview';
  if (clamped < 3.5) return 'regional';
  if (clamped < 5) return 'district';
  if (clamped < 6) return 'street';
  return 'building';
}

export function getLocalizedLodTier(
  zoom: number,
  locale: Locale,
): { key: LodTierKey; name: string; detail: string } {
  const key = getLodTierKey(zoom);
  const tier = getMessages(locale).lodTiers[key];
  return { key, name: tier.name, detail: tier.detail };
}

export function formatTravelDuration(
  meters: number,
  speedKmh: number,
  locale: Locale,
): string {
  const hours = meters / 1000 / speedKmh;
  const totalSeconds = Math.max(1, Math.round(hours * 3600));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  const msg = getMessages(locale);
  if (mins > 0) {
    return msg.travel.minutesSeconds(mins, secs);
  }
  return msg.travel.secondsOnly(secs);
}
