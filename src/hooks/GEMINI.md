# hooks/
> L2 | Parent: ../GEMINI.md

## 成员清单
- `useMapState.ts`: 全图状态中枢 Hook 与 `importUserStateJson` 校验解析器，异步加载 4,306 条真实地标，默认勾选 GTA VI 9 大核心实机分类，分离管理 `urlLocale` / `manualLocale` / `browserLocale` 并监听 `languagechange` 自动匹配浏览器语言，提供 `showWorldBuildings` 社区建筑档案切换、`gta6-leonida-real-v3` 本地持久化（仅持久化显式 `manualLocale` 并兼容 v2 迁移）、本地化 JSON 导入导出及仅在显式语言模式下携带 `#lang=` 的 URL Hash 防抖双向同步

[PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
