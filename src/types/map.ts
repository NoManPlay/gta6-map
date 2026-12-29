/**
 * [INPUT]: 无外部依赖，定义基于真实 gtadb.org 官方瓦片与 GTA VI 实机图例分类体系的全站共享契约
 * [OUTPUT]: 导出 Locale、GameCoord、TileViewMode、OverlayOptions、LandmarkCategory（9 核心实机分类 + 1 建筑档案）、BlipIconType（28 实机雷达图标）、RealLandmark 等契约
 * [POS]: 全站类型契约中心，被 utils/、data/、tiles/、hooks/、components/ 共同引用
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

/** GTA VI 游戏内米制坐标（以世界中心为原点，范围约 [-16384, +16384]，东正西负、北正南负） */
export interface GameCoord {
  gx: number;
  gy: number;
}

/** 支持的界面语言（简体中文 / English） */
export type Locale = 'zh' | 'en';

/** 底图视图模式（基于真实 day 官方瓦片 + 滤镜模式 + 自定义外部瓦片源） */
export type TileViewMode = 'day' | 'night' | 'contrast' | 'custom';

/** 图层叠加开关 */
export interface OverlayOptions {
  showLabels: boolean;
  showMetricGrid: boolean;
  showTileDebug: boolean;
}

/**
 * 参照 GTA VI 游戏内暂停菜单地图图例（Map Index）的 9 大实机核心分类 + 1 个社区建筑档案分类
 */
export type LandmarkCategory =
  | 'personal'
  | 'weapons_crime'
  | 'vehicle_services'
  | 'shops_style'
  | 'food_nightlife'
  | 'activities'
  | 'transport'
  | 'emergency_gov'
  | 'landmarks_events'
  | 'world_buildings';

/** 参照 GTA VI 游戏内小地图与暂停菜单雷达图标的 28 种矢量剪影标识 */
export type BlipIconType =
  | 'safehouse'
  | 'hotel'
  | 'gun'
  | 'fence'
  | 'gas'
  | 'modshop'
  | 'carwash'
  | 'clothes'
  | 'hair'
  | 'tattoo'
  | 'shop'
  | 'electronics'
  | 'food'
  | 'bar'
  | 'nightclub'
  | 'stripclub'
  | 'racetrack'
  | 'sport'
  | 'gym'
  | 'airport'
  | 'marina'
  | 'transit'
  | 'police'
  | 'hospital'
  | 'event'
  | 'enterable'
  | 'landmark'
  | 'building';

/** 地标分类元数据 */
export interface LandmarkCategoryMeta {
  id: LandmarkCategory;
  nameZh: string;
  color: string;
  iconName: string;
  blipType: BlipIconType;
  isCoreGameCategory: boolean;
  descriptionZh: string;
}

/** 真实 GTA VI 地标记录（源自 gtadb.org map/data/6/landmarks.json，CC BY 4.0） */
export interface RealLandmark {
  id: string;
  rawTitle: string;
  nameEn: string;
  nameZh: string;
  isNamed: boolean;
  isEnterable: boolean;
  /** 兼容早期数据集的聚合字段；界面按名称与现实匹配分别判定。 */
  isUnconfirmed: boolean;
  areaEn: string;
  areaZh: string;
  districtEn: string;
  districtZh: string;
  coords: GameCoord;
  category: LandmarkCategory;
  blipType: BlipIconType;
  lodPriority: 1 | 2 | 3;
  tags: string[];
  realWorldAddress?: string;
  realWorldLatLng?: [number, number];
}

/** 二级街区汇总（由真实点位聚合计算质心与统计数） */
export interface RealDistrictSummary {
  id: string;
  nameEn: string;
  nameZh: string;
  count: number;
  namedCount: number;
  enterableCount: number;
  center: GameCoord;
}

/** 一级区域汇总（由真实点位聚合计算质心、包围盒与下属街区） */
export interface RealAreaSummary {
  id: string;
  nameEn: string;
  nameZh: string;
  count: number;
  namedCount: number;
  enterableCount: number;
  center: GameCoord;
  bounds: {
    minGx: number;
    maxGx: number;
    minGy: number;
    maxGy: number;
  };
  districts: RealDistrictSummary[];
}

/** 完整中文化数据集结构（对应 public/data/landmarks-cn.json） */
export interface LandmarksDataset {
  meta: {
    source: string;
    license: string;
    totalCount: number;
    namedCount: number;
    enterableCount: number;
    generatedAt: string;
  };
  areas: RealAreaSummary[];
  landmarks: RealLandmark[];
}

/** 用户右键或插旗放置的自定义标记 */
export interface CustomPin {
  id: string;
  title: string;
  note: string;
  color: string;
  coords: GameCoord;
  createdAt: number;
}

/** 持久化到本地浏览器的用户探索进度 */
export interface PersistedUserState {
  version: 3;
  collectedIds: string[];
  customPins: CustomPin[];
  viewMode: TileViewMode;
  customTileUrl: string;
  overlays: OverlayOptions;
  locale?: Locale;
}

/** 当前缩放层级对应的真实比例尺与 LOD 描述 */
export interface LODTierInfo {
  zoom: number;
  tierNameZh: string;
  detailDescZh: string;
  metersPerPixel: number;
}

/** 交互工具模式 */
export type ToolMode = 'browse' | 'measure' | 'pin';

/** URL Hash 同步状态 */
export interface MapHashState {
  z?: number;
  gx?: number;
  gy?: number;
  mode?: TileViewMode;
  poi?: string;
  lang?: Locale;
}
