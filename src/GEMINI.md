# src/
> L2 | Parent: ../GEMINI.md

## 成员清单
- `App.tsx`: 全屏地图工作台根组件，包裹 `I18nProvider`、同步 `document.title` 与 `html lang`，装配 5 大 HUD/画布组件并绑定 `/`、`Esc`、`G` 快捷键
- `main.tsx`: React 19 应用挂载入口并引入全局样式
- `types/`: 全站共享制图几何、`Locale` 类型、GTA VI 9+1 分类与 28 雷达图标契约
- `i18n/`: 简体中文 / English 双语字典契约、React Context、初始语言检测与双语地标格式化工具
- `utils/`: 官方 [-16384,+16384] 游戏坐标、CRS.Simple 投影、Z0-Z6 边界与含 `lang` 参数的 URL Hash 编解码纯函数
- `data/`: 中文化词典、GTA VI 图例分类与 4,306 条真实地标加载器
- `tiles/`: gtadb.org 官方实机 Z0-Z6 瓦片图层与支持双语 `updateLocale` 的米制/调试叠加层
- `hooks/`: 全图状态中枢、`locale` 双语持久化、localStorage v3 存档与 URL Hash 同步
- `components/`: 全屏无抖动地图画布、GTA VI 雷达图标、双语侧栏图例（含 `SidebarTabs.tsx`）、中英切换顶栏与详情抽屉
- `styles/`: 日落暗夜制图设计令牌与全局响应式样式

[PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
