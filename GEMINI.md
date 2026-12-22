# GTA 6 列奥尼达互动地图站 (gta6-map)
React 19 + TypeScript 5.8 + Vite 6 + Tailwind CSS v4 + Leaflet 1.9 + Vitest 3
数据源：`gtadb.org` 社区 Z0-Z6 地图瓦片与地标数据（CC BY 4.0）；当前地标总数从已加载的数据集生成

<directory>
public/tiles/day/ - Z0-Z6 社区地图瓦片（{z}/{z},{y},{x}.jpg，2 px/m）
public/data/ - gtadb.org 原始地标 JSON 与编译后的中文地标数据集 landmarks-cn.json
src/types/ - 全站共享制图几何、Locale 语言类型、GTA VI 实机 9+1 图例分类、28 雷达图标与持久化契约
src/i18n/ - 简体中文 / English 双语词库、I18nProvider/useI18n 上下文、初始语言检测与双语地标格式化辅助函数
src/utils/ - 官方 [-16384,+16384] 游戏坐标与 Leaflet CRS.Simple 投影、Z0-Z6 边界、测距与含 lang 参数的 Hash 编解码纯函数
src/data/ - 中文化词典、GTA VI 地图图例分类与 Blip 映射、地标加载器与校验测试
src/tiles/ - 官方实机瓦片图层封装（无缩放抖动、零 404 边界裁剪）与支持双语 `updateLocale` 的米制/Z-Y-X 网格调试叠加层
src/hooks/ - URL Hash 同步（含 `#lang=`）、双语 locale 状态、按操作保存并跨标签页同步的 localStorage v3 进度存档与全图交互状态管理
src/components/ - 全屏无抖动地图画布、GTA VI 雷达图标与邻近叠堆、双语 HUD 图例侧栏（拆出 SidebarTabs）、中英切换顶栏与佛罗里达原型详情抽屉
src/styles/ - 日落暗夜制图设计令牌与全局响应式样式
e2e/ - 固定模拟数据的 Pages 子路径移动浏览器分享回归测试
scripts/ - 真实数据源拉取脚本、中文数据构建脚本与瓦片统计脚本
</directory>

<config>
package.json - 依赖与 scripts (dev / build / preview / typecheck / test / test:e2e / sync:gtadb / build:data / tile:info)
tsconfig.json - TypeScript 严格模式编译配置
playwright.config.ts - Chromium 320/390px 生产子路径回归配置
vite.config.ts - Vite + React + Tailwind v4 构建配置
index.html - 英文默认页面入口、浏览器语言自动适配与 Google Fonts 字体声明
LICENSE - MIT 源码开源协议与 CC BY 4.0 地图数据署名附注
README.md - 英文开发者文档、本地开发、GitHub Pages 部署、快捷键与翻译指南
README.zh-CN.md - 简体中文镜像开发者文档（与 README.md 章节完全对应）
.env.example - 部署根路径 (VITE_BASE_PATH) 与外部瓦片 CDN (VITE_TILE_BASE_URL) 环境变量样例
.github/workflows/deploy-pages.yml - GitHub Pages 全自动数据同步、测试、构建与每周定时发布工作流
.github/workflows/browser-regression.yml - PR 与 main 的固定数据移动分享回归（不发布）
</config>

[PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
