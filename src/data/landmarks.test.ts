/**
 * [INPUT]: 依赖 public/data/landmarks-cn.json、./categories、./zhDictionary、./landmarksLoader 与 ../types/map
 * [OUTPUT]: 提供真实全量中文地标数据集 9+1 分类/28 雷达图标/LOD 优先级完整性校验、词典翻译、不确定性语义回归测试与空间距离排序单测
 * [POS]: src/data 自动化验证套件，由 vitest 执行以守卫数据、分类规则与空间查询逻辑正确性
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import { describe, expect, it, vi } from 'vitest';
import rawDataset from '../../public/data/landmarks-cn.json';
import type { BlipIconType, LandmarkCategory, LandmarksDataset } from '../types/map';
import {
  ALL_BLIP_ICON_TYPES,
  classifyLandmarkCategory,
  CORE_GAME_CATEGORIES,
  LANDMARK_CATEGORIES,
  LANDMARK_CATEGORY_MAP,
  resolveBlipInfo,
} from './categories';
import {
  getLandmarkUncertainty,
  findNearestAreaAt,
  findNearestLandmarks,
  loadLandmarksDataset,
  resetLandmarksCache,
  searchLandmarks,
  sortLandmarksByDistance,
} from './landmarksLoader';
import {
  normalizeAreaAndDistrict,
  translateArea,
  translateDistrict,
  translateLandmarkName,
  translateTag,
} from './zhDictionary';

const dataset = rawDataset as unknown as LandmarksDataset;

describe('GTADB tag compatibility', () => {
  it.each([
    ['marina', 'transportation'],
    ['hospital', 'building'],
    ['clothes', 'retail'],
  ] as const)('recognizes both spellings of %s before %s', (tag, generic) => {
    for (const spelling of [tag, `#${tag}`]) {
      expect(resolveBlipInfo([generic, spelling], 'Example', true).blipType).toBe(tag);
    }
  });
});

describe('landmark uncertainty', () => {
  it.each([
    ['Diamond Sands Hotel, Street', true, ['unconfirmed'], 'Candidate address', false, true],
    ['Vice Tower?, Tequesta', true, [], 'Candidate address', true, false],
    ['Metro Station, Downtown', true, ['unconfirmed'], '', false, false],
    ['Sweetbay Inn, Capri', true, [' UNCOMFIRMED ', 'unconfirmed'], 'Candidate address', false, true],
    ['Cafe?, Street', true, ['uncomfirmed'], 'Candidate address', true, true],
    ['? (N), Region', false, [], '', false, false],
    ['?, Region', false, [], '', false, false],
    ['"Hamlet Park"?, Region', true, [], '', false, false],
    ['El Encanto, ?, Region', true, [], 'A street?', false, false],
    ['Cafe, Region', true, ['uncomfirmed-other'], 'Candidate address', false, false],
    ['Cafe, Region', true, ['unconfirmed'], '   ', false, false],
  ] as const)('keeps uncertainty scoped for %s', (rawTitle, isNamed, tags, realWorldAddress, name, realWorldMatch) => {
    expect(getLandmarkUncertainty({ rawTitle, isNamed, tags: [...tags], realWorldAddress })).toEqual({ name, realWorldMatch });
  });
});

describe('public/data/landmarks-cn.json 真实数据集完整性', () => {
  it('包含完整来源元信息与合理统计规模（无虚构坐标）', () => {
    expect(dataset.meta.source).toContain('gtadb.org');
    expect(dataset.meta.license).toBe('CC BY 4.0');
    expect(dataset.landmarks.length).toBeGreaterThanOrEqual(4300);
    expect(dataset.landmarks.length).toBe(dataset.meta.totalCount);
    expect(dataset.meta.namedCount).toBeGreaterThanOrEqual(1000);
    expect(dataset.meta.enterableCount).toBeGreaterThanOrEqual(350);

    const actualNamed = dataset.landmarks.filter((l) => l.isNamed).length;
    const actualEnterable = dataset.landmarks.filter((l) => l.isEnterable).length;
    expect(actualNamed).toBe(dataset.meta.namedCount);
    expect(actualEnterable).toBe(dataset.meta.enterableCount);
  });

  it('数据集内所有点位均拥有合法 9+1 分类、28 雷达图标、有效 LOD 优先级与官方米制坐标', () => {
    const validCategories = new Set<LandmarkCategory>(
      LANDMARK_CATEGORIES.map((c) => c.id),
    );
    const validBlips = new Set<BlipIconType>(ALL_BLIP_ICON_TYPES);
    const validLod = new Set<number>([1, 2, 3]);

    expect(validCategories.size).toBe(10);
    expect(CORE_GAME_CATEGORIES).toHaveLength(9);
    expect(validBlips.size).toBe(28);

    const categoryCounts = new Map<LandmarkCategory, number>();
    const blipCounts = new Map<BlipIconType, number>();
    const lodCounts = new Map<number, number>();

    for (const lm of dataset.landmarks) {
      expect(Number.isFinite(lm.coords.gx)).toBe(true);
      expect(Number.isFinite(lm.coords.gy)).toBe(true);
      expect(lm.coords.gx).toBeGreaterThanOrEqual(-16384);
      expect(lm.coords.gx).toBeLessThanOrEqual(16384);
      expect(lm.coords.gy).toBeGreaterThanOrEqual(-16384);
      expect(lm.coords.gy).toBeLessThanOrEqual(16384);

      expect(validCategories.has(lm.category)).toBe(true);
      expect(validBlips.has(lm.blipType)).toBe(true);
      expect(validLod.has(lm.lodPriority)).toBe(true);

      // 校验数据集记录与运行期 resolveBlipInfo 100% 同构
      const resolved = resolveBlipInfo(lm.tags, lm.rawTitle, lm.isNamed);
      expect(lm.category).toBe(resolved.category);
      expect(lm.blipType).toBe(resolved.blipType);
      expect(lm.lodPriority).toBe(resolved.lodPriority);

      expect(lm.nameZh.length).toBeGreaterThan(0);
      expect(lm.nameZh).not.toBe('?');
      expect(lm.areaZh.length).toBeGreaterThan(0);

      categoryCounts.set(lm.category, (categoryCounts.get(lm.category) ?? 0) + 1);
      blipCounts.set(lm.blipType, (blipCounts.get(lm.blipType) ?? 0) + 1);
      lodCounts.set(lm.lodPriority, (lodCounts.get(lm.lodPriority) ?? 0) + 1);
    }

    // 核心 9 类与社区建筑档案均非空
    for (const cat of CORE_GAME_CATEGORIES) {
      expect(categoryCounts.get(cat) ?? 0).toBeGreaterThan(0);
    }
    expect(categoryCounts.get('world_buildings') ?? 0).toBeGreaterThan(0);

    // 全部 28 种实机雷达图标均有真实点位覆盖
    expect(blipCounts.size).toBe(28);

    // Z0-Z1.8 宏观图例核心点位规模受控
    const lod1Count = lodCounts.get(1) ?? 0;
    expect(lod1Count).toBeGreaterThanOrEqual(80);
    expect(lod1Count).toBeLessThanOrEqual(500);
  });

  it('所有真实一级区域与二级街区包含有效中文化名称与稳健质心', () => {
    expect(dataset.areas.length).toBeGreaterThanOrEqual(20);
    const areaNamesZh = new Set(dataset.areas.map((a) => a.nameZh));
    expect(areaNamesZh.has('罪恶城')).toBe(true);
    expect(areaNamesZh.has('罪恶海滩')).toBe(true);
    expect(areaNamesZh.has('盖尔霍恩港')).toBe(true);
    expect(areaNamesZh.has('伦托岛')).toBe(true);

    // 前 16 核心区域不得被未知兜底区域挤占
    const top16Names = dataset.areas.slice(0, 16).map((a) => a.nameEn);
    expect(top16Names).not.toContain('Unknown');
    expect(top16Names).not.toContain('Leonida');

    for (const area of dataset.areas) {
      expect(area.nameZh.length).toBeGreaterThan(0);
      expect(area.count).toBeGreaterThan(0);
      expect(Number.isFinite(area.center.gx)).toBe(true);
      expect(Number.isFinite(area.center.gy)).toBe(true);
      expect(area.bounds.minGx).toBeLessThanOrEqual(area.bounds.maxGx);
      expect(area.bounds.minGy).toBeLessThanOrEqual(area.bounds.maxGy);
      for (const dist of area.districts) {
        expect(dist.nameZh.length).toBeGreaterThan(0);
        expect(Number.isFinite(dist.center.gx)).toBe(true);
        expect(Number.isFinite(dist.center.gy)).toBe(true);
      }
    }
  });

  it('保留佛罗里达现实原型地址与 GPS 经纬度对照数据', () => {
    const withAddress = dataset.landmarks.filter((l) => Boolean(l.realWorldAddress));
    const withLatLng = dataset.landmarks.filter(
      (l) =>
        Array.isArray(l.realWorldLatLng) &&
        l.realWorldLatLng.length === 2 &&
        Number.isFinite(l.realWorldLatLng[0]) &&
        Number.isFinite(l.realWorldLatLng[1]),
    );
    expect(withAddress.length).toBeGreaterThan(1500);
    expect(withLatLng.length).toBeGreaterThan(1500);
  });
});

describe('GTA VI 9+1 分类元数据、雷达图标解析与词典翻译', () => {
  it('正确定义 9 大实机核心分类与 1 个社区建筑档案分类', () => {
    expect(LANDMARK_CATEGORIES).toHaveLength(10);
    expect(CORE_GAME_CATEGORIES).toHaveLength(9);
    expect(CORE_GAME_CATEGORIES).not.toContain('world_buildings');
    expect(LANDMARK_CATEGORY_MAP.personal.isCoreGameCategory).toBe(true);
    expect(LANDMARK_CATEGORY_MAP.personal.blipType).toBe('safehouse');
    expect(LANDMARK_CATEGORY_MAP.world_buildings.isCoreGameCategory).toBe(false);
    expect(LANDMARK_CATEGORY_MAP.world_buildings.blipType).toBe('building');
  });

  it('resolveBlipInfo 精确覆盖所有核心 #blip 标签、语义标签与优先级回退', () => {
    expect(resolveBlipInfo(['#safehouse', 'hotel', 'enterable'], 'Motel', true)).toEqual({
      category: 'personal',
      blipType: 'safehouse',
      lodPriority: 1,
    });
    expect(resolveBlipInfo(['hotel', 'enterable'], 'Ocean View Hotel', true)).toEqual({
      category: 'personal',
      blipType: 'hotel',
      lodPriority: 2,
    });
    expect(resolveBlipInfo(['#guns', 'retail'], 'Ammu-Nation', true)).toEqual({
      category: 'weapons_crime',
      blipType: 'gun',
      lodPriority: 1,
    });
    expect(resolveBlipInfo(['fence', 'retail'], 'Pawn Shop', true)).toEqual({
      category: 'weapons_crime',
      blipType: 'fence',
      lodPriority: 1,
    });
    expect(resolveBlipInfo(["#pay'n'spray", 'retail'], 'Auto Parts', true)).toEqual({
      category: 'vehicle_services',
      blipType: 'modshop',
      lodPriority: 1,
    });
    expect(resolveBlipInfo(['#gas', '#supermarket', 'retail'], 'Xero Gas', true)).toEqual({
      category: 'vehicle_services',
      blipType: 'gas',
      lodPriority: 2,
    });
    expect(resolveBlipInfo(['#carwash'], 'Car Wash', true)).toEqual({
      category: 'vehicle_services',
      blipType: 'carwash',
      lodPriority: 2,
    });
    expect(resolveBlipInfo(['#jewelry', 'retail'], 'Jewelry', true)).toEqual({
      category: 'shops_style',
      blipType: 'clothes',
      lodPriority: 2,
    });
    expect(resolveBlipInfo(['#hair', 'retail'], 'Salon', true)).toEqual({
      category: 'shops_style',
      blipType: 'hair',
      lodPriority: 2,
    });
    expect(resolveBlipInfo(['#tattoos', 'retail'], 'Ink', true)).toEqual({
      category: 'shops_style',
      blipType: 'tattoo',
      lodPriority: 2,
    });
    expect(resolveBlipInfo(['#electronics', 'retail'], 'Tech', true)).toEqual({
      category: 'shops_style',
      blipType: 'electronics',
      lodPriority: 2,
    });
    expect(resolveBlipInfo(['#pharmacy', 'retail'], 'Pharmacy', true)).toEqual({
      category: 'shops_style',
      blipType: 'shop',
      lodPriority: 2,
    });
    expect(resolveBlipInfo(['#nightclub', 'leisure'], 'The Vault', true)).toEqual({
      category: 'food_nightlife',
      blipType: 'nightclub',
      lodPriority: 1,
    });
    expect(resolveBlipInfo(['#stripclub', 'leisure'], 'Jack of Hearts', true)).toEqual({
      category: 'food_nightlife',
      blipType: 'stripclub',
      lodPriority: 1,
    });
    expect(resolveBlipInfo(['#drinks', 'leisure'], 'Effluvia', true)).toEqual({
      category: 'food_nightlife',
      blipType: 'bar',
      lodPriority: 2,
    });
    expect(resolveBlipInfo(['restaurant'], 'Diner', true)).toEqual({
      category: 'food_nightlife',
      blipType: 'food',
      lodPriority: 2,
    });
    expect(resolveBlipInfo(['#racetrack'], 'Raceway', true)).toEqual({
      category: 'activities',
      blipType: 'racetrack',
      lodPriority: 1,
    });
    expect(resolveBlipInfo(['#gym', 'leisure'], 'Gym', true)).toEqual({
      category: 'activities',
      blipType: 'gym',
      lodPriority: 2,
    });
    expect(resolveBlipInfo(['#ferriswheel', 'recreation'], 'Wheel', true)).toEqual({
      category: 'activities',
      blipType: 'sport',
      lodPriority: 2,
    });
    expect(resolveBlipInfo(['#airbase'], 'Air Base', true)).toEqual({
      category: 'transport',
      blipType: 'airport',
      lodPriority: 1,
    });
    expect(resolveBlipInfo(['#marina', 'transportation'], 'Marina', true)).toEqual({
      category: 'transport',
      blipType: 'marina',
      lodPriority: 1,
    });
    expect(resolveBlipInfo(['#metromover'], 'Station', true)).toEqual({
      category: 'transport',
      blipType: 'transit',
      lodPriority: 2,
    });
    expect(resolveBlipInfo(['#jail', 'government'], 'Prison', true)).toEqual({
      category: 'emergency_gov',
      blipType: 'police',
      lodPriority: 1,
    });
    expect(resolveBlipInfo(['#hospital', 'government'], 'Hospital', true)).toEqual({
      category: 'emergency_gov',
      blipType: 'hospital',
      lodPriority: 1,
    });
    expect(resolveBlipInfo(['government'], 'City Hall', true)).toEqual({
      category: 'emergency_gov',
      blipType: 'police',
      lodPriority: 2,
    });
    expect(resolveBlipInfo(['events'], 'Event', true)).toEqual({
      category: 'landmarks_events',
      blipType: 'event',
      lodPriority: 1,
    });
    expect(resolveBlipInfo(['natural'], 'Mount Kalaga', true)).toEqual({
      category: 'landmarks_events',
      blipType: 'landmark',
      lodPriority: 2,
    });
    expect(resolveBlipInfo(['enterable'], '?', false)).toEqual({
      category: 'landmarks_events',
      blipType: 'enterable',
      lodPriority: 2,
    });
    expect(resolveBlipInfo(['residential', 'unconfirmed'], '?', false)).toEqual({
      category: 'world_buildings',
      blipType: 'building',
      lodPriority: 3,
    });

    expect(classifyLandmarkCategory(['#guns', 'retail'])).toBe('weapons_crime');
    expect(classifyLandmarkCategory(['unconfirmed'])).toBe('world_buildings');
  });

  it('准确翻译区域、街区、标签、核心具名地标与未具名建筑', () => {
    expect(translateArea('Vice City')).toBe('罪恶城');
    expect(translateArea('Port Gellhorn')).toBe('盖尔霍恩港');
    expect(translateDistrict('Ocean Beach')).toBe('海洋海滩');
    expect(translateDistrict('Little Cuba')).toBe('小古巴');
    expect(translateTag('enterable')).toBe('可进入室内');
    expect(translateTag('#guns')).toBe('枪械武器店');

    expect(normalizeAreaAndDistrict('Vice CIty', 'Decor District')).toEqual({
      areaEn: 'Vice City',
      districtEn: 'Vice Decor District',
    });
    expect(normalizeAreaAndDistrict('La Perle', '')).toEqual({
      areaEn: 'Vice City',
      districtEn: 'La Perle',
    });

    expect(
      translateLandmarkName('Ocean View Hotel', 'personal', '罪恶海滩', '海洋海滩', true),
    ).toBe('海景酒店');
    expect(
      translateLandmarkName('Turn 16', 'activities', '盖尔霍恩国际赛道', '', true),
    ).toBe('第 16 号弯道');
    expect(
      translateLandmarkName('?', 'world_buildings', '罪恶海滩', '华盛顿海滩', false),
    ).toBe('未命名建筑 · 华盛顿海滩');
    expect(
      translateLandmarkName('? (N)', 'personal', '罪恶海滩', '海洋海滩', false),
    ).toBe('住宿建筑（北侧） · 海洋海滩');
  });
});

describe('检索、视口距离排序、近邻查询与单例加载器', () => {
  it('支持中英文名、街区与现实佛罗里达地址搜索', () => {
    const byZh = searchLandmarks(dataset.landmarks, '海景酒店', 10);
    expect(byZh.some((l) => l.nameEn === 'Ocean View Hotel')).toBe(true);

    const byEn = searchLandmarks(dataset.landmarks, 'Jack of Hearts', 10);
    expect(byEn.some((l) => l.nameZh === '红桃杰克俱乐部')).toBe(true);

    const byDistrict = searchLandmarks(dataset.landmarks, '海星岛', 20);
    expect(byDistrict.some((l) => l.nameZh === '维赛迪庄园')).toBe(true);

    const byReal = searchLandmarks(dataset.landmarks, 'Ritz-Carlton Bal Harbour', 10);
    expect(byReal.length).toBeGreaterThan(0);
  });

  it('sortLandmarksByDistance 按距指定视口中心由近及远严格排序并支持 limit 截断', () => {
    const sample = dataset.landmarks.find((l) => l.nameEn === 'Ocean View Hotel')!;
    expect(sample).toBeDefined();

    const personalLandmarks = dataset.landmarks.filter((l) => l.category === 'personal');
    const top5 = sortLandmarksByDistance(personalLandmarks, sample.coords, 5);
    expect(top5).toHaveLength(5);
    expect(top5[0].landmark.id).toBe(sample.id);
    expect(top5[0].distanceMeters).toBe(0);
    for (let i = 1; i < top5.length; i++) {
      expect(top5[i - 1].distanceMeters).toBeLessThanOrEqual(top5[i].distanceMeters);
    }

    const allSorted = sortLandmarksByDistance(personalLandmarks, sample.coords);
    expect(allSorted).toHaveLength(personalLandmarks.length);
    for (let i = 1; i < allSorted.length; i++) {
      expect(allSorted[i - 1].distanceMeters).toBeLessThanOrEqual(
        allSorted[i].distanceMeters,
      );
    }

    expect(sortLandmarksByDistance(personalLandmarks, sample.coords, 0)).toEqual([]);
    expect(sortLandmarksByDistance([], sample.coords, 5)).toEqual([]);
  });

  it('按米制距离返回最近真实地标并自动排除自身', () => {
    const sample = dataset.landmarks.find((l) => l.nameEn === 'Ocean View Hotel');
    expect(sample).toBeDefined();
    const nearest = findNearestLandmarks(dataset.landmarks, sample!, 3);
    expect(nearest).toHaveLength(3);
    expect(nearest.every((n) => n.landmark.id !== sample!.id)).toBe(true);
    expect(nearest[0].distanceMeters).toBeLessThanOrEqual(nearest[1].distanceMeters);
    expect(nearest[1].distanceMeters).toBeLessThanOrEqual(nearest[2].distanceMeters);
  });

  it('根据真实坐标反查最近的一级区域与二级街区', () => {
    const viceBeach = dataset.areas.find((a) => a.nameEn === 'Vice Beach');
    expect(viceBeach).toBeDefined();
    const found = findNearestAreaAt(dataset.areas, viceBeach!.center);
    expect(found?.area.nameEn).toBe('Vice Beach');
  });

  it('loadLandmarksDataset 复用单例缓存并在失败后允许重试', async () => {
    resetLandmarksCache();
    const mockFetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => dataset,
    });
    vi.stubGlobal('fetch', mockFetch);

    const [a, b] = await Promise.all([
      loadLandmarksDataset(),
      loadLandmarksDataset(),
    ]);
    expect(a).toBe(b);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    resetLandmarksCache();
    const retryFetch = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValueOnce({ ok: true, json: async () => dataset });
    vi.stubGlobal('fetch', retryFetch);

    await expect(loadLandmarksDataset()).rejects.toThrow('HTTP 500');
    const recovered = await loadLandmarksDataset();
    expect(recovered.meta.totalCount).toBe(dataset.meta.totalCount);
    expect(retryFetch).toHaveBeenCalledTimes(2);

    resetLandmarksCache();
    vi.unstubAllGlobals();
  });
});
