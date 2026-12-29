# components/
> L2 | Parent: ../GEMINI.md

## 成员清单
- `gtaBlipIcons.tsx`: 28 种 GTA VI 实机雷达剪影 SVG 图标源与 `CUSTOM_PIN_COLORS` 色板，提供 React 组件 `BlipSvgIcon` 与 Leaflet 内联标记构造 `getBlipSvgMarkup`
- `mapMarkers.ts`: GTA VI 优先度分层显示（LOD 1/2/3）与屏幕像素邻近优先叠堆规划器（主图标配 `.gta-stack-badge` `+N` 角标），提供双语感知且防 XSS 转义的雷达图标、无边框区域字体、自定义路标与测距节点 DivIcon
- `MapToolOverlays.tsx`: 双语测距浮动面板（含超跑 260 km/h 与直升机 210 km/h 本地化耗时估算）、路标放置提示条、高密叠堆提示与自定义路标表单
- `MapCanvas.tsx`: 全屏 Leaflet `L.CRS.Simple` 丝滑连续缩放画布，消费 `useI18n()` 并在语言切换时同步调试层 `updateLocale`、区域字标与标记 Tooltip，保持增量标记协调与视图模式零重建切换
- `Sidebar.tsx`: 左侧 344px 双语 GTA VI 暂停菜单风格地图图例工作台（顶部渐变条、单层分割线排版、按加载数据实时显示地标总数），提供 9 大核心分类点击展开距视口最近 5 处地点、探索进度存档，并组合 `SidebarTabs.tsx` 承载区域下钻与路标档案
- `SidebarTabs.tsx`: 侧栏双语子面板模块，导出 `AreasTabPanel`（真实区域与街区树，英文模式不显示中文副标，支持 Z6 微距）与 `PinsTabPanel`（自定义路标放置与管理）
- `MapControlsBar.tsx`: 支持窄屏换行的右上角双语控制栏（日间地图 / 暗夜 / 高对比分段切换 + 测距 / 路标 / 图层工具组 + `中 / EN` 快捷切换按钮），并将自定义瓦片 URL 表单完整收进图层弹出面板
- `PoiDetailDrawer.tsx`: 右侧/底部无胶囊墙双语 GTA VI 地点情报卡，以纯文字键值行展示区域、坐标、分类、视图级别与标签，含独立名称/现实原型待确认标签、探索切换、Z6 微距、左侧天蓝竖线现实佛罗里达原型对照（OpenStreetMap 外链）与附近 3 处真实地标
- `TelemetryFooter.tsx`: 底部紧凑双语制图遥测栏，展示实时游戏坐标、最近真实区域街区、Zoom 与本地化 LOD 分级比例尺、动态米制刻度条、缩放重置控制与桌面、移动端可见的 CC BY 4.0 来源署名

[PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
