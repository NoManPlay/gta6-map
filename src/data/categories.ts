/**
 * [INPUT]: 依赖 ../types/map 中的 LandmarkCategory、BlipIconType 与 LandmarkCategoryMeta 类型契约，以及 ./blipRules.json 单一事实源规则表
 * [OUTPUT]: 导出 9+1 GTA VI 实机图例分类数组 LANDMARK_CATEGORIES、核心分类列表 CORE_GAME_CATEGORIES、查询字典 LANDMARK_CATEGORY_MAP、全部雷达图标列表 ALL_BLIP_ICON_TYPES 与解析函数 resolveBlipInfo / classifyLandmarkCategory
 * [POS]: src/data 分类与雷达图标语义中心，供前端图例面板、地图标点渲染与离线构建脚本共享同一分类契约
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import type {
  BlipIconType,
  LandmarkCategory,
  LandmarkCategoryMeta,
} from '../types/map';
import blipRulesRaw from './blipRules.json';

interface BlipRule {
  tags: string[];
  category: LandmarkCategory;
  blipType: BlipIconType;
  lodPriority: 1 | 2 | 3;
}

interface BlipRulesConfig {
  rules: BlipRule[];
  fallback: {
    category: LandmarkCategory;
    blipType: BlipIconType;
    lodPriority: 1 | 2 | 3;
  };
}

const BLIP_RULES_CONFIG = blipRulesRaw as unknown as BlipRulesConfig;

/** 参照 GTA VI 暂停菜单地图图例（Map Index）的 9 大核心实机分类 + 1 个社区测绘建筑档案分类 */
export const LANDMARK_CATEGORIES: LandmarkCategoryMeta[] = [
  {
    id: 'personal',
    nameZh: '个人与住宿',
    color: '#ff3b8d',
    iconName: 'Home',
    blipType: 'safehouse',
    isCoreGameCategory: true,
    descriptionZh: '安全屋、度假酒店与汽车旅馆住宿设施',
  },
  {
    id: 'weapons_crime',
    nameZh: '武器与黑市',
    color: '#f43f5e',
    iconName: 'Crosshair',
    blipType: 'gun',
    isCoreGameCategory: true,
    descriptionZh: '枪械商店、军火铺与黑市销赃点位',
  },
  {
    id: 'vehicle_services',
    nameZh: '载具与改装',
    color: '#fb923c',
    iconName: 'Wrench',
    blipType: 'modshop',
    isCoreGameCategory: true,
    descriptionZh: '加油站、改装车行、喷漆厂与洗车服务',
  },
  {
    id: 'shops_style',
    nameZh: '商店与造型',
    color: '#38bdf8',
    iconName: 'ShoppingBag',
    blipType: 'clothes',
    isCoreGameCategory: true,
    descriptionZh: '服饰、理发、纹身、电子产品与便利店零售',
  },
  {
    id: 'food_nightlife',
    nameZh: '餐饮与夜生活',
    color: '#e879f9',
    iconName: 'Martini',
    blipType: 'nightclub',
    isCoreGameCategory: true,
    descriptionZh: '餐厅、快餐店、酒吧、夜店与成人俱乐部',
  },
  {
    id: 'activities',
    nameZh: '活动与休闲',
    color: '#2dd4bf',
    iconName: 'Trophy',
    blipType: 'racetrack',
    isCoreGameCategory: true,
    descriptionZh: '赛道、健身房、球场、摩天轮与户外娱乐',
  },
  {
    id: 'transport',
    nameZh: '交通与航运',
    color: '#60a5fa',
    iconName: 'Plane',
    blipType: 'airport',
    isCoreGameCategory: true,
    descriptionZh: '机场、游艇码头、铁路、轻轨与公交枢纽',
  },
  {
    id: 'emergency_gov',
    nameZh: '警局与医疗',
    color: '#93c5fd',
    iconName: 'Shield',
    blipType: 'police',
    isCoreGameCategory: true,
    descriptionZh: '警察局、监狱、医院与市政公共设施',
  },
  {
    id: 'landmarks_events',
    nameZh: '地标与奇遇',
    color: '#fbbf24',
    iconName: 'Compass',
    blipType: 'landmark',
    isCoreGameCategory: true,
    descriptionZh: '标志地标、自然奇观、随机事件与可进入建筑',
  },
  {
    id: 'world_buildings',
    nameZh: '城市建筑档案',
    color: '#94a3b8',
    iconName: 'Building2',
    blipType: 'building',
    isCoreGameCategory: false,
    descriptionZh: '社区测绘住宅、工业、公用与未细分城市建筑',
  },
];

/** 默认开启的 9 大 GTA VI 实机核心分类 ID 数组 */
export const CORE_GAME_CATEGORIES: LandmarkCategory[] = LANDMARK_CATEGORIES.filter(
  (meta) => meta.isCoreGameCategory,
).map((meta) => meta.id);

/** 全部 28 种 GTA VI 实机雷达剪影图标类型列表 */
export const ALL_BLIP_ICON_TYPES: readonly BlipIconType[] = [
  'safehouse',
  'hotel',
  'gun',
  'fence',
  'gas',
  'modshop',
  'carwash',
  'clothes',
  'hair',
  'tattoo',
  'shop',
  'electronics',
  'food',
  'bar',
  'nightclub',
  'stripclub',
  'racetrack',
  'sport',
  'gym',
  'airport',
  'marina',
  'transit',
  'police',
  'hospital',
  'event',
  'enterable',
  'landmark',
  'building',
] as const;

/** O(1) 分类元数据查询字典 */
export const LANDMARK_CATEGORY_MAP: Record<LandmarkCategory, LandmarkCategoryMeta> =
  LANDMARK_CATEGORIES.reduce(
    (acc, meta) => {
      acc[meta.id] = meta;
      return acc;
    },
    {} as Record<LandmarkCategory, LandmarkCategoryMeta>,
  );

export interface ResolvedBlipInfo {
  category: LandmarkCategory;
  blipType: BlipIconType;
  lodPriority: 1 | 2 | 3;
}

/**
 * 将清洗后的 gtadb.org 标签数组解析为 GTA VI 9+1 主分类、28 种实机雷达图标与三级 LOD 优先级。
 * 规则直接读取自 blipRules.json，确保前端运行期与离线编译脚本 100% 同构。
 */
export function resolveBlipInfo(
  tags: readonly string[],
  rawTitle: string,
  isNamed: boolean,
): ResolvedBlipInfo {
  // 保留 rawTitle 与 isNamed 参数以维持统一解析契约；当前分级严格遵循标签优先级以控制 Z0-Z1.8 核心点位密度
  void rawTitle;
  void isNamed;

  const tagSet = new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean));

  for (const rule of BLIP_RULES_CONFIG.rules) {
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

  return { ...BLIP_RULES_CONFIG.fallback };
}

/** 快捷返回标签对应的主分类 ID（复用 resolveBlipInfo 单一逻辑） */
export function classifyLandmarkCategory(tags: readonly string[]): LandmarkCategory {
  return resolveBlipInfo(tags, '', false).category;
}
