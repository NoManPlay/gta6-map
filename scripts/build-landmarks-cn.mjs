/**
 * [INPUT]: 依赖 public/data/gtadb-landmarks-raw.json、src/data/zhTables.json 词表与 src/data/blipRules.json 分类规则（Node 原生 ESM，无外部依赖）
 * [OUTPUT]: 编译生成符合 GTA VI 9+1 分类与 28 实机雷达图标契约的 public/data/landmarks-cn.json （含已知标签拼写归一化）并输出全量分布统计
 * [POS]: 离线数据编译脚本，确保 gtadb.org 原始数据与前端词典、分类规则 100% 同构、零坐标虚构
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const RAW_PATH = path.join(ROOT, 'public/data/gtadb-landmarks-raw.json');
const TABLES_PATH = path.join(ROOT, 'src/data/zhTables.json');
const BLIP_RULES_PATH = path.join(ROOT, 'src/data/blipRules.json');
const OUT_PATH = path.join(ROOT, 'public/data/landmarks-cn.json');

const WORLD_LIMIT = 16384;

const tables = JSON.parse(fs.readFileSync(TABLES_PATH, 'utf8'));
const blipRulesConfig = JSON.parse(fs.readFileSync(BLIP_RULES_PATH, 'utf8'));

const AREA_ZH_MAP = tables.areas;
const DISTRICT_ZH_MAP = tables.districts;
const LANDMARK_NAME_ZH_MAP = tables.landmarks;
const AREA_ALIASES = tables.areaAliases;
const DISTRICT_ALIASES = tables.districtAliases;
const VICE_CITY_SUB_DISTRICTS = new Set(tables.viceCitySubDistrictAreas);
const UNNAMED_CATEGORY_LABEL = blipRulesConfig.unnamedCategoryLabels;

const DIRECTION_ZH_MAP = { N: '北侧', S: '南侧', E: '东侧', W: '西侧' };

/** 与 src/data/categories.ts 中的 resolveBlipInfo 共享 blipRules.json 规则表，保证 100% 同构 */
function resolveBlipInfo(tags, rawTitle, isNamed) {
  void rawTitle;
  void isNamed;

  const tagSet = new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean));
  for (const rule of blipRulesConfig.rules) {
    for (const tag of rule.tags) {
      if (tagSet.has(tag)) {
        return {
          category: rule.category,
          blipType: rule.blipType,
          lodPriority: rule.lodPriority,
        };
      }
    }
  }
  return { ...blipRulesConfig.fallback };
}

function normalizeAreaAndDistrict(rawArea, rawDistrict) {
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
  if (!areaEn) areaEn = 'Unknown';
  return { areaEn, districtEn };
}

function translateArea(en) {
  const canonical = AREA_ALIASES[en] ?? en;
  return AREA_ZH_MAP[canonical] ?? en;
}

function translateDistrict(en) {
  if (!en) return '';
  const canonical = DISTRICT_ALIASES[en] ?? en;
  return DISTRICT_ZH_MAP[canonical] ?? en;
}

function translatePatternName(cleanEn) {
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
    const placeZh = placeEn === 'The Keys' ? '列奥尼达群岛' : translateArea(placeEn);
    return `「欢迎来到${placeZh}」欢迎标志牌`;
  }
  const signMatch = /^(.+?)\s+Sign$/i.exec(cleanEn);
  if (signMatch) {
    const base = signMatch[1].trim();
    const baseZh = LANDMARK_NAME_ZH_MAP[base] ?? AREA_ZH_MAP[base] ?? DISTRICT_ZH_MAP[base];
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

function translateLandmarkName(nameEn, category, areaZh, districtZh, isNamed) {
  const trimmed = nameEn.trim();
  const dirOnlyMatch = /^\?\s*\(([NSEW])\)$/.exec(trimmed);
  const locationLabel = districtZh || areaZh || AREA_ZH_MAP.Unknown;

  if (!isNamed) {
    const prefix = UNNAMED_CATEGORY_LABEL[category] ?? '未命名建筑';
    if (dirOnlyMatch) {
      return `${prefix}（${DIRECTION_ZH_MAP[dirOnlyMatch[1]]}） · ${locationLabel}`;
    }
    return `${prefix} · ${locationLabel}`;
  }

  const cleanEn = trimmed.replace(/^\?\s+/, '').replace(/\?+$/, '').trim();
  const exact = LANDMARK_NAME_ZH_MAP[trimmed] ?? LANDMARK_NAME_ZH_MAP[cleanEn];
  if (exact) return exact;

  const patterned = translatePatternName(cleanEn);
  if (patterned) return patterned;

  return cleanEn || `${UNNAMED_CATEGORY_LABEL[category]} · ${locationLabel}`;
}

function cleanTags(rawTags) {
  if (!Array.isArray(rawTags)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of rawTags) {
    const tag = String(raw ?? '').trim();
    if (!tag) continue;
    if (tag.startsWith('//') || tag.startsWith('/')) continue;
    if (/^l\d+$/i.test(tag)) continue;
    if (tag.startsWith('@')) continue;
    const normalized = tag.toLowerCase();
    const key = normalized === 'uncomfirmed' ? 'unconfirmed' : normalized;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(key);
    }
  }
  return out;
}

function slugifyId(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'unknown';
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

function buildDataset() {
  const raw = JSON.parse(fs.readFileSync(RAW_PATH, 'utf8'));
  const entries = Object.entries(raw);

  const landmarks = [];
  let skippedNoCoords = 0;

  for (const [id, record] of entries) {
    if (!Array.isArray(record)) continue;
    const rawCoord = record[1];
    if (
      !Array.isArray(rawCoord) ||
      rawCoord.length < 2 ||
      !Number.isFinite(rawCoord[0]) ||
      !Number.isFinite(rawCoord[1])
    ) {
      skippedNoCoords += 1;
      continue;
    }

    const gx = round1(Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, rawCoord[0])));
    const gy = round1(Math.max(-WORLD_LIMIT, Math.min(WORLD_LIMIT, rawCoord[1])));

    const rawTitle = String(record[0] ?? '').trim();
    const parts = rawTitle
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    let rawName = '';
    let rawArea = '';
    let rawDistrict = '';

    if (parts.length === 0) {
      rawName = '';
      rawArea = 'Unknown';
    } else if (parts.length === 1) {
      rawName = parts[0];
      rawArea = 'Leonida';
    } else if (parts.length === 2) {
      rawName = parts[0];
      rawArea = parts[1];
    } else {
      rawName = parts[0];
      rawArea = parts[parts.length - 1];
      rawDistrict = parts[parts.length - 2];
      // 修正个别街道与街区顺序颠倒记录（如 Crosstown, Catalan Blvd, Vice City）
      if (rawDistrict === 'Catalan Blvd' && parts.length >= 4 && DISTRICT_ZH_MAP[parts[parts.length - 3]]) {
        rawDistrict = parts[parts.length - 3];
      }
    }

    const { areaEn, districtEn } = normalizeAreaAndDistrict(rawArea, rawDistrict);
    const areaZh = translateArea(areaEn);
    const districtZh = translateDistrict(districtEn);

    const dirOnlyMatch = /^\?\s*\(([NSEW])\)$/.test(rawName);
    const isNamed = Boolean(rawName && rawName !== '?' && !dirOnlyMatch);

    const tags = cleanTags(record[6]);
    const isEnterable = tags.includes('enterable');
    const isUnconfirmed = tags.includes('unconfirmed') || rawName.endsWith('?');
    const { category, blipType, lodPriority } = resolveBlipInfo(tags, rawTitle, isNamed);

    const nameEn = isNamed ? rawName.replace(/^\?\s+/, '').trim() : '';
    const nameZh = translateLandmarkName(rawName, category, areaZh, districtZh, isNamed);

    const realAddrRaw = String(record[3] ?? '').replace(/\u00a0/g, ' ').trim();
    const realLatLngRaw = record[4];
    const hasValidLatLng =
      Array.isArray(realLatLngRaw) &&
      realLatLngRaw.length === 2 &&
      Number.isFinite(realLatLngRaw[0]) &&
      Number.isFinite(realLatLngRaw[1]);

    const item = {
      id,
      rawTitle,
      nameEn,
      nameZh,
      isNamed,
      isEnterable,
      isUnconfirmed,
      areaEn,
      areaZh,
      districtEn,
      districtZh,
      coords: { gx, gy },
      category,
      blipType,
      lodPriority,
      tags,
    };

    if (realAddrRaw) {
      item.realWorldAddress = realAddrRaw;
    }
    if (hasValidLatLng) {
      item.realWorldLatLng = [
        Math.round(realLatLngRaw[0] * 1e6) / 1e6,
        Math.round(realLatLngRaw[1] * 1e6) / 1e6,
      ];
    }

    landmarks.push(item);
  }

  // 按真实一级区域与二级街区聚合计算稳健质心（中位数）与包围盒
  const areaBuckets = new Map();
  for (const lm of landmarks) {
    let bucket = areaBuckets.get(lm.areaEn);
    if (!bucket) {
      bucket = {
        nameEn: lm.areaEn,
        nameZh: lm.areaZh,
        items: [],
        districts: new Map(),
      };
      areaBuckets.set(lm.areaEn, bucket);
    }
    bucket.items.push(lm);

    if (lm.districtEn) {
      let distBucket = bucket.districts.get(lm.districtEn);
      if (!distBucket) {
        distBucket = {
          nameEn: lm.districtEn,
          nameZh: lm.districtZh,
          items: [],
        };
        bucket.districts.set(lm.districtEn, distBucket);
      }
      distBucket.items.push(lm);
    }
  }

  const areas = [];
  for (const bucket of areaBuckets.values()) {
    const gxs = bucket.items.map((x) => x.coords.gx);
    const gys = bucket.items.map((x) => x.coords.gy);

    const districts = [];
    for (const d of bucket.districts.values()) {
      const dgxs = d.items.map((x) => x.coords.gx);
      const dgys = d.items.map((x) => x.coords.gy);
      districts.push({
        id: `${slugifyId(bucket.nameEn)}--${slugifyId(d.nameEn)}`,
        nameEn: d.nameEn,
        nameZh: d.nameZh,
        count: d.items.length,
        namedCount: d.items.filter((x) => x.isNamed).length,
        enterableCount: d.items.filter((x) => x.isEnterable).length,
        center: {
          gx: round1(median(dgxs)),
          gy: round1(median(dgys)),
        },
      });
    }
    districts.sort((a, b) => b.count - a.count || a.nameEn.localeCompare(b.nameEn));

    areas.push({
      id: slugifyId(bucket.nameEn),
      nameEn: bucket.nameEn,
      nameZh: bucket.nameZh,
      count: bucket.items.length,
      namedCount: bucket.items.filter((x) => x.isNamed).length,
      enterableCount: bucket.items.filter((x) => x.isEnterable).length,
      center: {
        gx: round1(median(gxs)),
        gy: round1(median(gys)),
      },
      bounds: {
        minGx: Math.min(...gxs),
        maxGx: Math.max(...gxs),
        minGy: Math.min(...gys),
        maxGy: Math.max(...gys),
      },
      districts,
    });
  }

  // 按点数降序排列，并将 Unknown / Leonida 全州兜底分组排至末尾，避免挤占前 16 核心真实区域标注
  const tailRank = (nameEn) => {
    if (nameEn === 'Unknown') return 2;
    if (nameEn === 'Leonida') return 1;
    return 0;
  };
  areas.sort(
    (a, b) =>
      tailRank(a.nameEn) - tailRank(b.nameEn) ||
      b.count - a.count ||
      a.nameEn.localeCompare(b.nameEn),
  );

  const namedCount = landmarks.filter((x) => x.isNamed).length;
  const enterableCount = landmarks.filter((x) => x.isEnterable).length;
  const realAddressCount = landmarks.filter((x) => Boolean(x.realWorldAddress)).length;
  const realLatLngCount = landmarks.filter((x) => Boolean(x.realWorldLatLng)).length;

  const dataset = {
    meta: {
      source: 'gtadb.org (CC BY 4.0)',
      license: 'CC BY 4.0',
      totalCount: landmarks.length,
      namedCount,
      enterableCount,
      generatedAt: new Date().toISOString(),
    },
    areas,
    landmarks,
  };

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(dataset), 'utf8');

  const categoryDist = {};
  const blipDist = {};
  const lodDist = { 1: 0, 2: 0, 3: 0 };
  for (const lm of landmarks) {
    categoryDist[lm.category] = (categoryDist[lm.category] ?? 0) + 1;
    blipDist[lm.blipType] = (blipDist[lm.blipType] ?? 0) + 1;
    lodDist[lm.lodPriority] = (lodDist[lm.lodPriority] ?? 0) + 1;
  }

  const sizeKb = (fs.statSync(OUT_PATH).size / 1024).toFixed(1);
  console.log(`Built ${OUT_PATH} (${sizeKb} KB)`);
  console.log({
    rawRecords: entries.length,
    mappedTotal: landmarks.length,
    skippedNoCoords,
    namedCount,
    enterableCount,
    areasCount: areas.length,
    realAddressCount,
    realLatLngCount,
    categoryDist,
    blipTypeCount: Object.keys(blipDist).length,
    lodDist,
    top16Areas: areas.slice(0, 16).map((a) => `${a.nameZh}(${a.nameEn}):${a.count}`),
  });
}

buildDataset();
