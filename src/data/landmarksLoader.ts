/// <reference types="vite/client" />
/**
 * [INPUT]: 依赖 ../types/map 的 LandmarksDataset、RealLandmark、RealAreaSummary、RealDistrictSummary、GameCoord，以及 ../utils/coords 的 gameDistanceMeters 与 Vite BASE_URL 环境变量
 * [OUTPUT]: 导出单例加载器 loadLandmarksDataset、多维检索 searchLandmarks、距视口距离排序 sortLandmarksByDistance、近邻查询 findNearestLandmarks、地点名称/现实原型不确定性判定 getLandmarkUncertainty 与坐标归属反查 findNearestAreaAt
 * [POS]: 前端数据访问与空间查询层，按 BASE_URL 自适应子路径加载地标数据，供 useMapState、Sidebar、PoiDetailDrawer 与 TelemetryFooter 调用
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import type {
  GameCoord,
  LandmarksDataset,
  RealAreaSummary,
  RealDistrictSummary,
  RealLandmark,
} from '../types/map';
import { gameDistanceMeters } from '../utils/coords';

const DATASET_URL = `${(import.meta.env?.BASE_URL || '/').replace(/\/?$/, '/')}data/landmarks-cn.json`;

let cachedDatasetPromise: Promise<LandmarksDataset> | null = null;

/** 单例加载全量中文化真实地标数据集；若请求失败会自动清空缓存允许重试 */
export function loadLandmarksDataset(): Promise<LandmarksDataset> {
  if (!cachedDatasetPromise) {
    cachedDatasetPromise = fetch(DATASET_URL)
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Landmark dataset load failed (HTTP ${res.status})`);
        }
        return res.json() as Promise<LandmarksDataset>;
      })
      .then((data) => {
        if (!data || !Array.isArray(data.landmarks) || !Array.isArray(data.areas)) {
          throw new Error('Landmark dataset format invalid');
        }
        return data;
      })
      .catch((err) => {
        cachedDatasetPromise = null;
        throw err;
      });
  }
  return cachedDatasetPromise;
}

/**
 * GTADB 的未确认标签指现实世界匹配（须有地址）；名称尾部问号则是独立的游戏内名称状态。
 * 兼容旧版数据里的确切拼写错误，不把未知名称、后续街区问号或无地址标签变成原型确认状态。
 */
export function getLandmarkUncertainty(
  landmark: Pick<RealLandmark, 'rawTitle' | 'isNamed' | 'tags' | 'realWorldAddress'>,
): { name: boolean; realWorldMatch: boolean } {
  const name = landmark.rawTitle.split(',')[0].trim();
  return {
    name: landmark.isNamed && !/^[?"“]/.test(name) && name.endsWith('?'),
    realWorldMatch: Boolean(landmark.realWorldAddress?.trim()) && landmark.tags.some(tag => {
      const key = tag.trim().toLowerCase();
      return key === 'unconfirmed' || key === 'uncomfirmed';
    }),
  };
}

/** 仅供单元测试重置加载缓存 */
export function resetLandmarksCache(): void {
  cachedDatasetPromise = null;
}

/**
 * 在真实地标列表中按中文名、英文原名、街区、区域与现实佛罗里达原型地址检索。
 * 支持多词空格联合过滤，按匹配相关度降序返回。
 */
export function searchLandmarks(
  landmarks: readonly RealLandmark[],
  query: string,
  limit = 100,
): RealLandmark[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return landmarks.slice(0, limit);
  }

  const tokens = normalized.split(/\s+/).filter(Boolean);
  const scored: Array<{ landmark: RealLandmark; score: number }> = [];

  for (const lm of landmarks) {
    const nameZh = lm.nameZh.toLowerCase();
    const nameEn = lm.nameEn.toLowerCase();
    const districtZh = lm.districtZh.toLowerCase();
    const districtEn = lm.districtEn.toLowerCase();
    const areaZh = lm.areaZh.toLowerCase();
    const areaEn = lm.areaEn.toLowerCase();
    const realAddr = (lm.realWorldAddress ?? '').toLowerCase();
    const idLower = lm.id.toLowerCase();

    const combined = `${nameZh} ${nameEn} ${districtZh} ${districtEn} ${areaZh} ${areaEn} ${realAddr} ${idLower}`;

    let matchedAll = true;
    for (const token of tokens) {
      if (!combined.includes(token)) {
        matchedAll = false;
        break;
      }
    }
    if (!matchedAll) continue;

    let score = lm.isNamed ? 20 : 0;
    if (lm.isEnterable) score += 8;

    if (nameZh === normalized || nameEn === normalized || idLower === normalized) {
      score += 200;
    } else if (nameZh.startsWith(normalized) || nameEn.startsWith(normalized)) {
      score += 120;
    } else if (nameZh.includes(normalized) || nameEn.includes(normalized)) {
      score += 80;
    } else if (
      districtZh.includes(normalized) ||
      districtEn.includes(normalized) ||
      areaZh.includes(normalized) ||
      areaEn.includes(normalized)
    ) {
      score += 45;
    } else if (realAddr.includes(normalized)) {
      score += 30;
    } else {
      score += 15;
    }

    scored.push({ landmark: lm, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((item) => item.landmark);
}

function isRealLandmark(target: RealLandmark | GameCoord): target is RealLandmark {
  return 'coords' in target;
}

/** 按距指定游戏坐标中心由近及远排序地标（单位：米），供 GTA VI 图例按距当前视口最近浏览 */
export function sortLandmarksByDistance(
  landmarks: readonly RealLandmark[],
  center: GameCoord,
  limit?: number,
): Array<{ landmark: RealLandmark; distanceMeters: number }> {
  const results: Array<{ landmark: RealLandmark; distanceMeters: number }> =
    landmarks.map((landmark) => ({
      landmark,
      distanceMeters: gameDistanceMeters(center, landmark.coords),
    }));

  results.sort(
    (a, b) =>
      a.distanceMeters - b.distanceMeters ||
      a.landmark.lodPriority - b.landmark.lodPriority ||
      a.landmark.id.localeCompare(b.landmark.id),
  );

  if (limit === undefined) {
    return results;
  }
  return results.slice(0, Math.max(0, limit));
}

/** 查找距离目标点位或游戏坐标最近的 N 处真实地标（单位：米） */
export function findNearestLandmarks(
  landmarks: readonly RealLandmark[],
  target: RealLandmark | GameCoord,
  limit = 3,
  excludeId?: string,
): Array<{ landmark: RealLandmark; distanceMeters: number }> {
  const origin: GameCoord = isRealLandmark(target) ? target.coords : target;
  const skipId = excludeId ?? (isRealLandmark(target) ? target.id : undefined);

  const results: Array<{ landmark: RealLandmark; distanceMeters: number }> = [];

  for (const lm of landmarks) {
    if (skipId && lm.id === skipId) continue;
    const distanceMeters = gameDistanceMeters(origin, lm.coords);
    results.push({ landmark: lm, distanceMeters });
  }

  results.sort((a, b) => a.distanceMeters - b.distanceMeters);
  return results.slice(0, Math.max(0, limit));
}

function isInsideBounds(
  coord: GameCoord,
  bounds: RealAreaSummary['bounds'],
  paddingMeters = 180,
): boolean {
  return (
    coord.gx >= bounds.minGx - paddingMeters &&
    coord.gx <= bounds.maxGx + paddingMeters &&
    coord.gy >= bounds.minGy - paddingMeters &&
    coord.gy <= bounds.maxGy + paddingMeters
  );
}

/** 根据游戏坐标反查当前所在或最近的真实一级区域与二级街区 */
export function findNearestAreaAt(
  areas: readonly RealAreaSummary[],
  coord: GameCoord,
): { area: RealAreaSummary; district?: RealDistrictSummary } | null {
  const candidates = areas.filter(
    (area) => area.nameEn !== 'Unknown' && area.nameEn !== 'Leonida',
  );
  const pool = candidates.length > 0 ? candidates : areas;
  if (pool.length === 0) return null;

  let bestArea: RealAreaSummary | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const area of pool) {
    const dist = gameDistanceMeters(coord, area.center);
    const inBox = isInsideBounds(coord, area.bounds);
    // 位于区域包围盒内的点优先匹配其真实归属区域，同时结合到质心的距离避免大郡县吞并城区
    const score = inBox ? dist * 0.55 : dist + 450;
    if (score < bestScore) {
      bestScore = score;
      bestArea = area;
    }
  }

  if (!bestArea) return null;

  let bestDistrict: RealDistrictSummary | undefined;
  let bestDistrictDist = Number.POSITIVE_INFINITY;
  for (const district of bestArea.districts) {
    const d = gameDistanceMeters(coord, district.center);
    if (d < bestDistrictDist) {
      bestDistrictDist = d;
      bestDistrict = district;
    }
  }

  // 若鼠标距离该区域最近街区超过 2200 米，仅展示一级区域而不强行归入过远街区
  if (bestDistrict && bestDistrictDist > 2200) {
    bestDistrict = undefined;
  }

  return { area: bestArea, district: bestDistrict };
}
