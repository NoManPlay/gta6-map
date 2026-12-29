# src/data/
> L2 | Parent: ../GEMINI.md

## 成员清单
- `blipRules.json`: 单一事实源（SSOT）GTA VI 9+1 分类与 28 实机雷达图标解析规则表及未命名建筑中文前缀映射，被 `categories.ts`、`zhDictionary.ts` 与 `scripts/build-landmarks-cn.mjs` 共同读取
- `categories.ts`: 定义 GTA VI 9 核心实机分类 + 1 社区建筑档案分类元数据 `LANDMARK_CATEGORIES`、`CORE_GAME_CATEGORIES`、`ALL_BLIP_ICON_TYPES`、`LANDMARK_CATEGORY_MAP` 与同构解析函数 `resolveBlipInfo` / `classifyLandmarkCategory`
- `zhTables.json`: 全站单一事实源（SSOT）中文化词表，汇总一级区域、二级街区、语义标签、160+ 核心具名地标与拼写归一化别名，被构建脚本与前端词典共同读取
- `zhDictionary.ts`: 导出 `translateArea`、`translateDistrict`、`translateTag`、`translateLandmarkName` 与 `normalizeAreaAndDistrict`，覆盖具名地标、编号设施与未具名建筑的结构化中文化
- `landmarksLoader.ts`: 基于 Vite `BASE_URL` 动态拼接 `data/landmarks-cn.json`（兼容 GitHub Pages 子路径），导出单例异步加载器 `loadLandmarksDataset`、多维检索引擎 `searchLandmarks`、名称/现实原型状态判定 `getLandmarkUncertainty`、视口距离排序 `sortLandmarksByDistance`、米制近邻查询 `findNearestLandmarks` 与坐标归属反查 `findNearestAreaAt`
- `landmarks.test.ts`: Vitest 自动化校验套件，覆盖全量 4,306 点位 9+1 分类/28 雷达图标/LOD 优先级/坐标范围/区域质心/现实原型字段完整性，以及规则解析、词典翻译与距离排序单元测试

[PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
