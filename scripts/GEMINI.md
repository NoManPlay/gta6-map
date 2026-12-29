# scripts/
> L2 | Parent: ../GEMINI.md

## 成员清单
- `sync-gtadb.mjs`: 从公开仓库 `rolux/gtadb.org` 通过 `git sparse-checkout` 拉取 Z0-Z6 官方瓦片与原始地标
- `build-landmarks-cn.mjs`: 解析上游地标（归一化已知未确认标签拼写）并依 `blipRules.json` / `zhTables.json` 编译中文数据集 `landmarks-cn.json`
- `tile-info.mjs`: 扫描 `public/tiles/day/0..6` 真实瓦片统计数量、占用与每像素米数

[PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
