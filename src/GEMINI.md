# src/
> L2 | Parent: ../GEMINI.md

## 成员清单
- `App.tsx`: 全屏地图工作台根组件，装配 5 大 HUD/画布组件并绑定 `/`、`Esc`、`G` 快捷键
- `main.tsx`: React 19 应用挂载入口并引入全局样式
- `types/`: 全站共享制图几何、GTA VI 9+1 分类与 28 雷达图标契约
- `utils/`: 官方 [-16384,+16384] 游戏坐标、CRS.Simple 投影与 Z0-Z6 边界纯函数
- `data/`: 中文化词典、GTA VI 图例分类与 4,306 条真实地标加载器
- `tiles/`: gtadb.org 官方实机 Z0-Z6 瓦片图层与米制/调试叠加层
- `hooks/`: 全图状态中枢、localStorage v3 持久化与 URL Hash 同步
- `components/`: 全屏无抖动地图画布、GTA VI 雷达图标、侧边栏图例、顶栏与详情抽屉
- `styles/`: 日落暗夜制图设计令牌与全局响应式样式

[PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
