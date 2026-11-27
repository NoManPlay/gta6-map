# GTA 6 列奥尼达互动地图站 (`gta6-map`)

基于 `gtadb.org` 开源实机瓦片与真实坐标数据打造的《Grand Theft Auto VI》列奥尼达州（Leonida）互动地图应用，内置简体中文与 English 双语界面。
在线演示（Live Demo）：[https://nomanplay.github.io/gta6-map/](https://nomanplay.github.io/gta6-map/) · 仓库：`NoManPlay/gta6-map`

## 核心特性

- **内置中英双语界面（Bilingual `中文 / EN` UI）**：顶栏一键切换简体中文与英文，自动识别浏览器语言，并持久化到 `localStorage` 与 URL Hash（`#lang=en` / `#lang=zh`），全站 HUD、图例、区域字标、测距工具与地标详情零残留切换。
- **官方实机 Z0-Z6 瓦片金字塔**：集成 `gtadb.org` 日间实机瓦片（`2 px/m`），采用 `Leaflet CRS.Simple` 精确映射官方 `[-16384, +16384]` 游戏坐标系，支持边界裁剪零 404 与无抖动缩放。
- **4,306 条真实坐标地标**：内置中文化地标管线，覆盖罪恶城（Vice City）、罪恶海滩、盖尔霍恩港、伦托岛、安布罗西亚与列奥尼达各郡，支持中英文关键词实时检索。
- **GTA VI 9+1 暂停菜单图例与 28 种雷达剪影图标**：还原实机地图图例分类与 28 套雷达 Blip 剪影图标，支持分类筛选、邻近点位聚合与点位收集进度存档（`localStorage` + JSON 导入/导出）。
- **现实佛罗里达原型对照**：在详情抽屉中展示地标行政区划、精确游戏坐标、现实佛罗里达参考原型与 URL Hash 分享直链。
- **制图与探索工具**：支持两点/多点测距（含超跑与直升机耗时估算）、自定义插旗标记以及真实米制 / Z-Y-X 瓦片调试网格叠加层。

## 技术栈

React 19 + TypeScript 5.8 + Vite 6 + Tailwind CSS v4 + Leaflet 1.9 + Vitest 3

## 本地开发

环境要求：Node.js 20+（推荐 Node.js 22）与 Git。

### 1. 安装依赖

```bash
npm install
```

### 2. 同步上游实机瓦片与构建中文地标数据

```bash
npm run sync:gtadb && npm run build:data
```

该步骤会通过稀疏检出从公开仓库 `rolux/gtadb.org` 拉取 Z0-Z6 实机瓦片与原始地标 JSON，再结合 `src/data/zhTables.json` 编译生成 `public/data/landmarks-cn.json`。

### 3. 启动本地开发服务器

```bash
npm run dev
```

常用开发校验命令：

- `npm run typecheck`：TypeScript 严格类型检查
- `npm test`：运行 Vitest 单元测试
- `npm run build`：构建生产静态产物至 `dist/`

### 快捷键一览

| 按键 | 功能说明 |
| --- | --- |
| `/` | 展开侧栏并聚焦地标搜索框 |
| `Esc` | 退出当前工具模式（测距 / 插旗），或关闭地标详情抽屉 |
| `G` | 开启 / 关闭真实米制网格叠加层 |

## 免费部署方案 B：GitHub Pages 全自动 CI/CD（零信用卡）

仓库已内置 [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml)，无需服务器与信用卡，3 步即可自动完成瓦片同步、数据编译、测试与静态站点发布：

1. **推送代码至 `main` 分支**：Fork 本仓库或将本地代码推送至你的 GitHub 仓库 `main` 分支。
2. **启用 GitHub Actions 作为 Pages 源**：进入 GitHub 仓库页面，依次打开 **Settings -> Pages -> Build and deployment -> Source**，将发布源切换为 **GitHub Actions**。
3. **等待自动构建上线**：进入仓库的 **Actions** 面板查看 `Deploy to GitHub Pages` 工作流，构建与部署完成后即可通过 `https://<你的用户名>.github.io/<仓库名>/` 访问站点。

> 工作流默认在每次推送到 `main`、手动点击 `Run workflow` 以及每周一 UTC 04:00（北京时间 12:00）自动执行，持续同步 `gtadb.org` 上游最新瓦片与地标更新。

### 进阶配置（自定义域名与外部瓦片 CDN）

所有环境变量说明详见 [.env.example](.env.example)，在 GitHub 仓库的 **Settings -> Secrets and variables -> Actions -> Variables** 中配置即可：

- **绑定自定义域名（根路径部署）**：默认情况下，工作流会自动以 `/<仓库名>/` 作为 `VITE_BASE_PATH`。若你为 GitHub Pages 绑定了自定义域名（例如 `https://map.example.com/`），请新增仓库 Variable：
  - `VITE_BASE_PATH` = `/`
- **可选接入 Cloudflare R2 / 外部瓦片 CDN**：如需降低主站带宽或加速国内访问，可将 `public/tiles/day/` 目录上传至 Cloudflare R2 或其他对象存储 CDN，并新增仓库 Variable：
  - `VITE_TILE_BASE_URL` = `https://tiles.example.com/day`（末尾无需斜杠）

## 中文词表贡献指南

欢迎社区共同完善列奥尼达地名、区域与建筑类型的中文译名：

1. Fork 本仓库并新建分支。
2. 编辑 [src/data/zhTables.json](src/data/zhTables.json)，补充或校正区域译名（`areas`）、别名映射（`areaAliases` / `districtAliases`）及地标译名词条。
3. 在本地重新编译中文地标数据并运行完整测试，确认数据校验全部通过：

```bash
npm run build:data && npm test
```

4. 提交 Pull Request，说明你修改的地名依据或参考来源。

## 开源协议与数据署名

本项目采用代码与数据双协议授权：

- **项目源码与文档**：采用 [MIT License](LICENSE) 开源（Copyright (c) 2026 Contributors）。
- **官方实机地图瓦片与原始地标数据**：位于 `public/tiles/` 与 `public/data/` 中的实机瓦片与原始地标数据源自 `gtadb.org`，遵循 **Creative Commons Attribution 4.0 International (CC BY 4.0)** 协议授权：
  - 署名：`gtadb.org and all contributors`（[https://map.gtadb.org](https://map.gtadb.org)）
  - 协议全文与详细声明见 [public/tiles/LICENSE-DATA.txt](public/tiles/LICENSE-DATA.txt)

## 免责声明

本项目为玩家社区维护的开源互动地图项目，与 Rockstar Games、Take-Two Interactive 无任何官方隶属、赞助或授权关系。Grand Theft Auto、GTA VI、Vice City、Leonida 等相关名称、商标与游戏内容版权均归其各自所有者所有。
