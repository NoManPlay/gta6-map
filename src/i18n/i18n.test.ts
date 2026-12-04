/**
 * [INPUT]: 依赖 vitest 与 ./index、./zh、./en
 * [OUTPUT]: 验证 detectBrowserLocale、parseUrlLocale、detectInitialLocale 优先级、双语字典对称性与未命名地标英文兜底无中文泄漏
 * [POS]: src/i18n 单元测试集
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import { describe, expect, it } from 'vitest';
import type { RealLandmark } from '../types/map';
import {
  detectBrowserLocale,
  detectInitialLocale,
  formatLocalizedTag,
  formatTravelDuration,
  getCategoryLabel,
  getLandmarkDisplayName,
  getLandmarkLocationLine,
  getLandmarkSubtitle,
  getLocalizedLodTier,
  parseUrlLocale,
} from './index';
import { EN_MESSAGES } from './en';
import { ZH_MESSAGES } from './zh';

const CJK_REGEX = /[\u4e00-\u9fff]/;

const SAMPLE_NAMED_LANDMARK: RealLandmark = {
  id: 'L1',
  rawTitle: 'Ocean View Hotel',
  nameEn: 'Ocean View Hotel',
  nameZh: '海景酒店',
  isNamed: true,
  isEnterable: true,
  isUnconfirmed: false,
  areaEn: 'Vice City Beach',
  areaZh: '罪恶都市海滩',
  districtEn: 'Ocean Beach',
  districtZh: '海洋海滩',
  coords: { gx: 1000, gy: 2000 },
  category: 'personal',
  blipType: 'hotel',
  lodPriority: 1,
  tags: ['hotel', 'enterable'],
};

const SAMPLE_UNNAMED_LANDMARK: RealLandmark = {
  id: 'U1',
  rawTitle: 'Building',
  nameEn: '',
  nameZh: '温伍德未命名建筑',
  isNamed: false,
  isEnterable: false,
  isUnconfirmed: false,
  areaEn: 'Vice City',
  areaZh: '罪恶都市',
  districtEn: 'Wynwood',
  districtZh: '温伍德',
  coords: { gx: 100, gy: 200 },
  category: 'world_buildings',
  blipType: 'building',
  lodPriority: 3,
  tags: ['unverified-building'],
};

describe('i18n runtime & dictionaries', () => {
  it('detects browser locale from navigator languages, Intl fallback, and empty default', () => {
    expect(detectBrowserLocale(['zh-CN'])).toBe('zh');
    expect(detectBrowserLocale(['zh-TW'])).toBe('zh');
    expect(detectBrowserLocale(['zh_HK'])).toBe('zh');
    expect(detectBrowserLocale(['zh'])).toBe('zh');
    expect(detectBrowserLocale(['en-US', 'zh-CN'])).toBe('en');
    expect(detectBrowserLocale(['fr-FR'])).toBe('en');
    expect(detectBrowserLocale([], 'zh-Hans-CN')).toBe('zh');
    expect(detectBrowserLocale(['  '], 'zh-Hant-TW')).toBe('zh');
    expect(detectBrowserLocale([], 'en-GB')).toBe('en');
    expect(detectBrowserLocale([])).toBe('en');
  });

  it('parses URL locale with hash overriding query and ignores invalid values', () => {
    expect(parseUrlLocale('?lang=en', '')).toBe('en');
    expect(parseUrlLocale('?lang=zh', '')).toBe('zh');
    expect(parseUrlLocale('', '#lang=zh')).toBe('zh');
    expect(parseUrlLocale('?lang=en', '#z=3&lang=zh')).toBe('zh');
    expect(parseUrlLocale('?lang=zh', '#z=3&lang=invalid')).toBe('zh');
    expect(parseUrlLocale('?lang= EN ', '')).toBe('en');
    expect(parseUrlLocale('?lang=fr', '#lang=jp')).toBeUndefined();
    expect(parseUrlLocale('', '')).toBeUndefined();
  });

  it('detects initial locale in url > stored > browser/intl order', () => {
    expect(detectInitialLocale('en', 'zh', ['zh-CN'])).toBe('en');
    expect(detectInitialLocale(undefined, 'en', ['zh-CN'])).toBe('en');
    expect(detectInitialLocale(undefined, undefined, ['zh-CN', 'en-US'])).toBe('zh');
    expect(detectInitialLocale(undefined, undefined, ['en-US', 'en'])).toBe('en');
    expect(detectInitialLocale(undefined, undefined, ['ja-JP'])).toBe('en');
    expect(detectInitialLocale(undefined, undefined, [], 'zh-Hans-CN')).toBe('zh');
    expect(detectInitialLocale(undefined, undefined, [])).toBe('en');
  });

  it('keeps en/zh dictionaries structurally aligned without CJK leaks in English', () => {
    expect(Object.keys(EN_MESSAGES.categories)).toEqual(Object.keys(ZH_MESSAGES.categories));
    expect(Object.keys(EN_MESSAGES.unnamedCategories)).toEqual(
      Object.keys(ZH_MESSAGES.unnamedCategories),
    );
    expect(Object.keys(EN_MESSAGES.lodTiers)).toEqual(Object.keys(ZH_MESSAGES.lodTiers));
    expect(Object.keys(EN_MESSAGES.tags)).toEqual(Object.keys(ZH_MESSAGES.tags));

    for (const [cat, meta] of Object.entries(EN_MESSAGES.categories)) {
      expect(meta.name, `category ${cat}`).not.toMatch(CJK_REGEX);
      expect(meta.description, `category desc ${cat}`).not.toMatch(CJK_REGEX);
    }
    for (const [tag, label] of Object.entries(EN_MESSAGES.tags)) {
      expect(label, `tag ${tag}`).not.toMatch(CJK_REGEX);
    }
    expect(EN_MESSAGES.controls.viewModes.day).toBe('Day');
    expect(EN_MESSAGES.tabs.legend).toBe('Legend');
  });

  it('formats the current dataset size in both languages', () => {
    expect(EN_MESSAGES.brand.datasetTotal(1234)).toBe('1,234 landmarks in this dataset');
    expect(ZH_MESSAGES.brand.datasetTotal(1234)).toBe('本数据集共 1,234 个地标');
  });

  it('formats landmark names, subtitles, tags, LOD tiers, and travel times cleanly per locale', () => {
    expect(getLandmarkDisplayName(SAMPLE_NAMED_LANDMARK, 'zh')).toBe('海景酒店');
    expect(getLandmarkDisplayName(SAMPLE_NAMED_LANDMARK, 'en')).toBe('Ocean View Hotel');
    expect(getLandmarkSubtitle(SAMPLE_NAMED_LANDMARK, 'zh')).toBe('Ocean View Hotel');
    expect(getLandmarkSubtitle(SAMPLE_NAMED_LANDMARK, 'en')).toBeNull();

    const unnamedEn = getLandmarkDisplayName(SAMPLE_UNNAMED_LANDMARK, 'en');
    expect(unnamedEn).toBe('Wynwood · Mapped Building');
    expect(unnamedEn).not.toMatch(CJK_REGEX);

    expect(getLandmarkLocationLine(SAMPLE_NAMED_LANDMARK, 'zh')).toBe('罪恶都市海滩 · 海洋海滩');
    expect(getLandmarkLocationLine(SAMPLE_NAMED_LANDMARK, 'en')).toBe('Vice City Beach · Ocean Beach');

    expect(getCategoryLabel('personal', 'en')).toBe('Safehouses & Lodging');
    expect(formatLocalizedTag('enterable', 'en')).toBe('Enterable');
    expect(formatLocalizedTag('enterable', 'zh')).toBe('可进入室内');
    expect(formatLocalizedTag('church', 'zh')).toBe('教堂');
    expect(formatLocalizedTag('scarface', 'en')).toBe('Scarface Tribute');
    expect(formatLocalizedTag('#sculpture', 'zh')).toBe('艺术雕塑');
    expect(formatLocalizedTag('#sculpture', 'en')).toBe('Sculpture');
    expect(formatLocalizedTag('custom-map-tag', 'en')).toBe('Custom Map Tag');
    expect(getLocalizedLodTier(6, 'en').name).toBe('Building Macro');
    expect(formatTravelDuration(2600, 260, 'en')).toBe('~36s');
    expect(formatTravelDuration(2600, 260, 'zh')).toBe('约 36 秒');
  });
});
