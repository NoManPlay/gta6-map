# tiles/
> L2 | Parent: ../GEMINI.md
成员清单
GtadbTileLayer.ts: 官方 gtadb.org Z0-Z6 实机 day 瓦片图层与自定义 URL 瓦片图层工厂，提供 `resolveDayTileBase` / `formatDayTileUrl` 兼容 GitHub Pages 子路径与 `VITE_TILE_BASE_URL` 外部 CDN，利用 `isDayTileInBounds` 拦截越界请求实现零 404，配置 `updateWhenZooming: false` / `updateWhenIdle: false` / `keepBuffer: 4` 并移除瓦片 CSS 透明度过渡以消除缩放抖动
GridDebugLayer.ts: 米制坐标网格与 Z/Y/X 瓦片调试叠加层，双关零 Canvas 开销，启用防缩放重绘配置，提供 `updateLocale` 支持双语切换重绘，按 `32768m / 1024px` 换算米制网格并按当前语言标注 `DAY_TILE_RANGES` 越界空白
tileLayer.test.ts: 瓦片 URL 格式、子路径与 `VITE_TILE_BASE_URL` 基准解析、协议安全校验、防抖动图层参数、Z0-Z6 边界一致性、米制网格步长阶梯与瓦片米制范围单元测试
[PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
