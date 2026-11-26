/**
 * [INPUT]: 依赖 ./zhTables.json 中文化词表、./blipRules.json 未命名分类标签、./categories 分类元数据与 ../types/map 的 LandmarkCategory 类型
 * [OUTPUT]: 导出 AREA_ZH_MAP、DISTRICT_ZH_MAP、TAG_ZH_MAP、LANDMARK_NAME_ZH_MAP、区域街区归一化及 translateArea / translateDistrict / translateTag / translateLandmarkName 函数
 * [POS]: 全站中文化词典引擎，保障 gtadb.org 原始英文数据在构建期与运行期术语完全一致
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import type { LandmarkCategory } from '../types/map';
import blipRules from './blipRules.json';
import { LANDMARK_CATEGORY_MAP } from './categories';
import zhTables from './zhTables.json';

export const AREA_ZH_MAP: Readonly<Record<string, string>> = zhTables.areas;
export const DISTRICT_ZH_MAP: Readonly<Record<string, string>> = zhTables.districts;
export const TAG_ZH_MAP: Readonly<Record<string, string>> = zhTables.tags;
export const LANDMARK_NAME_ZH_MAP: Readonly<Record<string, string>> = zhTables.landmarks;

const AREA_ALIASES: Readonly<Record<string, string>> = zhTables.areaAliases;
const DISTRICT_ALIASES: Readonly<Record<string, string>> = zhTables.districtAliases;
const VICE_CITY_SUB_DISTRICTS: ReadonlySet<string> = new Set(
  zhTables.viceCitySubDistrictAreas,
);

const DIRECTION_ZH_MAP: Record<string, string> = {
  N: '北侧',
  S: '南侧',
  E: '东侧',
  W: '西侧',
};

/** 归一化 gtadb.org 原始数据中的拼写误差与一级/二级行政归属 */
export function normalizeAreaAndDistrict(
  rawArea: string,
  rawDistrict: string,
): { areaEn: string; districtEn: string } {
  const trimmedArea = rawArea.trim();
  const trimmedDistrict = rawDistrict.trim();

  if (trimmedArea === 'Salton Vice City') {
    return { areaEn: 'Vice City', districtEn: trimmedDistrict || 'Salton' };
  }

  let areaEn = AREA_ALIASES[trimmedArea] ?? trimmedArea;
  let districtEn = DISTRICT_ALIASES[trimmedDistrict] ?? trimmedDistrict;

  if (VICE_CITY_SUB_DISTRICTS.has(areaEn)) {
    districtEn = districtEn || areaEn;
    areaEn = 'Vice City';
  }

  if (!areaEn) {
    areaEn = 'Unknown';
  }

  return { areaEn, districtEn };
}

/** 翻译一级区域英文名为标准中文地名 */
export function translateArea(en: string): string {
  const trimmed = en.trim();
  if (!trimmed) return AREA_ZH_MAP.Unknown;
  const canonical = AREA_ALIASES[trimmed] ?? trimmed;
  return AREA_ZH_MAP[canonical] ?? trimmed;
}

/** 翻译二级街区英文名为标准中文名 */
export function translateDistrict(en: string): string {
  const trimmed = en.trim();
  if (!trimmed) return '';
  const canonical = DISTRICT_ALIASES[trimmed] ?? trimmed;
  return DISTRICT_ZH_MAP[canonical] ?? trimmed;
}

/** 翻译清洗后的语义标签 */
export function translateTag(tag: string): string {
  const key = tag.trim().toLowerCase();
  if (!key) return '';
  return TAG_ZH_MAP[key] ?? tag;
}

const UNNAMED_CATEGORY_LABEL: Readonly<Record<LandmarkCategory, string>> =
  blipRules.unnamedCategoryLabels as Record<LandmarkCategory, string>;

/** 对高频编号模式与规则前缀进行结构化中文化（不编造虚构专名） */
function translatePatternName(cleanEn: string): string | null {
  const turnMatch = /^Turn\s+([0-9]+[A-Z]?|\?)$/i.exec(cleanEn);
  if (turnMatch) {
    return turnMatch[1] === '?' ? '赛道未编号弯道' : `第 ${turnMatch[1]} 号弯道`;
  }

  const craneMatch = /^Container Crane\s*(?:#|\()(\d+)\)?$/i.exec(cleanEn);
  if (craneMatch) {
    return `${craneMatch[1]} 号集装箱龙门吊`;
  }

  const prisonTowerMatch = /^Prison Tower\s*\((\d+)\)$/i.exec(cleanEn);
  if (prisonTowerMatch) {
    return `监狱瞭望塔 ${prisonTowerMatch[1]} 号`;
  }

  const fuzzardMatch = /^Fuzzard Power Station\s*\(([^)]+)\)$/i.exec(cleanEn);
  if (fuzzardMatch) {
    const suffix = DIRECTION_ZH_MAP[fuzzardMatch[1]] ?? `${fuzzardMatch[1]} 号`;
    return `法扎德发电站（${suffix}）`;
  }

  const welcomeMatch = /^"?Welcome to ([^"]+)"?\s+Sign$/i.exec(cleanEn);
  if (welcomeMatch) {
    const placeEn = welcomeMatch[1].trim();
    const placeZh =
      placeEn === 'The Keys' ? '列奥尼达群岛' : translateArea(placeEn);
    return `「欢迎来到${placeZh}」欢迎标志牌`;
  }

  const signMatch = /^(.+?)\s+Sign$/i.exec(cleanEn);
  if (signMatch) {
    const base = signMatch[1].trim();
    const baseZh =
      LANDMARK_NAME_ZH_MAP[base] ?? AREA_ZH_MAP[base] ?? DISTRICT_ZH_MAP[base];
    if (baseZh) return `${baseZh}标志牌`;
  }

  const dirPairMatch = /^(.+?)\s*\(([NSEW])\)$/.exec(cleanEn);
  if (dirPairMatch) {
    const base = dirPairMatch[1].trim();
    const dirZh = DIRECTION_ZH_MAP[dirPairMatch[2]];
    const baseZh = LANDMARK_NAME_ZH_MAP[base];
    if (baseZh && dirZh) return `${baseZh}（${dirZh}）`;
    if (dirZh && base === 'Archipelago') return `群岛大厦（${dirZh}）`;
    if (dirZh && base === 'Arcadia Towers') return `阿卡迪亚大厦（${dirZh}）`;
  }

  return null;
}

/**
 * 将地标英文原名转换为中文展示名。
 * - 具名地标优先命中核心词典与结构化编号规则，未命中保留真实英文原名；
 * - 未具名建筑（`?` 或空标题）按分类与所在街区/区域生成结构化中文标签，绝不虚构名称。
 */
export function translateLandmarkName(
  nameEn: string,
  category: LandmarkCategory,
  areaZh: string,
  districtZh = '',
  isNamed?: boolean,
): string {
  const trimmed = nameEn.trim();
  const dirOnlyMatch = /^\?\s*\(([NSEW])\)$/.exec(trimmed);
  const effectiveNamed =
    isNamed ?? Boolean(trimmed && trimmed !== '?' && !dirOnlyMatch);

  const locationLabel = districtZh || areaZh || AREA_ZH_MAP.Unknown;

  if (!effectiveNamed) {
    const prefix = UNNAMED_CATEGORY_LABEL[category] ?? LANDMARK_CATEGORY_MAP[category].nameZh;
    if (dirOnlyMatch) {
      const dirZh = DIRECTION_ZH_MAP[dirOnlyMatch[1]];
      return `${prefix}（${dirZh}） · ${locationLabel}`;
    }
    return `${prefix} · ${locationLabel}`;
  }

  const cleanEn = trimmed.replace(/^\?\s+/, '').replace(/\?+$/, '').trim();
  const exact = LANDMARK_NAME_ZH_MAP[trimmed] ?? LANDMARK_NAME_ZH_MAP[cleanEn];
  if (exact) {
    return exact;
  }

  const patterned = translatePatternName(cleanEn);
  if (patterned) {
    return patterned;
  }

  return cleanEn || `${UNNAMED_CATEGORY_LABEL[category]} · ${locationLabel}`;
}
