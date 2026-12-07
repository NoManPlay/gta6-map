# hooks/
> L2 | Parent: ../GEMINI.md

## 成员清单
- `useMapState.ts`: 全图状态中枢 Hook 与 `importUserStateJson` 校验解析器，异步加载社区地标，默认勾选 GTA VI 9 大核心实机分类，分离管理 `urlLocale` / `manualLocale` / `browserLocale` 并监听 `languagechange` 自动匹配浏览器语言，提供 `showWorldBuildings` 社区建筑档案切换、`gta6-leonida-real-v3` 本地持久化（仅持久化显式 `manualLocale` 并兼容 v2 迁移）、本地化 JSON 导入导出（校验备份后才替换现有进度）及仅在显式语言模式下携带 `#lang=` 的 URL Hash 防抖双向同步

- `useMapState.test.ts`: 导入文件校验、空备份、旧版兼容与 v3 备份恢复回归测试

[PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
