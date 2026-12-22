# GTA VI 列奥尼达互动地图 (`gta6-map`)

[English](./README.md) · [简体中文](./README.zh-CN.md)

## 项目概览

`gta6-map` 是一款面向《Grand Theft Auto VI》列奥尼达州（Leonida）的非官方双语互动地图，使用 gtadb.org 社区提供的 Z0-Z6 地图瓦片与地标数据。地图侧栏显示当前加载的地标总数，不受筛选影响，并会随上游数据更新。

- **在线演示**：[https://nomanplay.github.io/gta6-map/](https://nomanplay.github.io/gta6-map/)
- **代码仓库**：[NoManPlay/gta6-map](https://github.com/NoManPlay/gta6-map)

## 核心特性

- **浏览器语言自动匹配与双语切换（`zh` / `en`）**：通过 `navigator.languages` 与 `Intl` 自动识别浏览器语言，支持 `?lang=` / `#lang=` 查询与 Hash 参数覆写，并提供顶栏 `中 / EN` 即时切换（不锁定浏览器自动匹配行为）。
- **坐标系投影与多模式瓦片**：基于 `Leaflet CRS.Simple` 映射 `[-16384, +16384]` 米制坐标，实现 Z0-Z6 瓦片边界裁剪（零越界 404），支持日间（Day）、暗夜（Night）、高对比（Contrast）与自定义（Custom）瓦片 URL 模式。
- **地图图例与矢量雷达图标**：还原 GTA VI 9+1 地图图例分类与 28 种 SVG 矢量雷达 Blip 图标，支持 LOD 优先级分层与邻近点位聚合叠堆。
- **多维检索与佛罗里达现实原型**：支持中文地名、英文地名、区域街区及现实佛罗里达地址实时检索，详情抽屉附带 OpenStreetMap 现实原型参考链接。
- **制图工具与本地存档**：支持多点测距（含超跑与直升机耗时估算）、自定义插旗标记、真实米制与 Z/Y/X 瓦片调试网格、`localStorage` v3 进度存档及 JSON 导入/导出。

## 技术栈

- **前端界面**：`React 19`、`TypeScript 5.8`、`Tailwind CSS v4`、`lucide-react`
- **地图引擎**：`Leaflet 1.9`（`L.CRS.Simple`）
- **构建与测试**：`Vite 6`、`Vitest 3`

## 本地开发

### 环境要求

- Node.js 20+（推荐 Node.js 22）
- Git

### 安装与启动

```bash
# 1. 安装依赖
npm install

# 2. 拉取上游 gtadb.org Z0-Z6 瓦片与原始地标，并编译本地化数据集
npm run sync:gtadb && npm run build:data

# 3. 启动本地开发服务器
npm run dev
```

### 脚本说明

| 脚本 | 命令 | 说明 |
| --- | --- | --- |
| `dev` | `npm run dev` | 启动 Vite 本地开发服务器（支持热更新） |
| `build` | `npm run build` | 执行 TypeScript 工程编译（`tsc -b`）并打包生产产物至 `dist/` |
| `preview` | `npm run preview` | 本地预览生产构建产物 |
| `typecheck` | `npm run typecheck` | 执行 TypeScript 严格类型检查（`tsc --noEmit`） |
| `test` | `npm test` | 运行 Vitest 单元测试与全量数据集校验 |
| `sync:gtadb` | `npm run sync:gtadb` | 从 `rolux/gtadb.org` 稀疏检出 Z0-Z6 实机瓦片与原始地标 JSON |
| `build:data` | `npm run build:data` | 结合原始数据、`blipRules.json` 与 `zhTables.json` 编译 `public/data/landmarks-cn.json` |
| `tile:info` | `npm run tile:info` | 统计 `public/tiles/day/` 下 Z0-Z6 瓦片数量、磁盘占用与像素比例尺 |

### 浏览器回归测试

首次执行 `npx playwright install chromium`，之后执行 `npm run test:e2e`。以 GitHub Pages 子路径构建，使用固定的模拟数据测试 320px、390px Chromium 视口，并禁用外部字体和瓦片请求。覆盖搜索、详情、复制及手动复制回退、加载重试、新页面打开分享链接和异步复制反馈错序。PR 与 main 推送会运行同一套测试，不会发布页面。不能替代 iPhone Safari 或微信真机验证。

## 目录结构

```text
gta6-map/
├── public/
│   ├── tiles/day/          # gtadb.org 社区 Z0-Z6 栅格瓦片（{z}/{z},{y},{x}.jpg，2 px/m）
│   └── data/               # gtadb.org 原始地标 JSON 与编译后的 landmarks-cn.json
├── src/
│   ├── types/              # 全站几何坐标、语言类型、9+1 分类、28 雷达图标与存储契约
│   ├── i18n/               # 简体中文 / 英文词库、自动语言检测与双语格式化函数
│   ├── utils/              # [-16384, +16384] CRS 投影、Z0-Z6 边界、测距与 URL Hash 编解码
│   ├── data/               # blipRules.json、zhTables.json、图例分类、地标加载与检索引擎
│   ├── tiles/              # 带边界裁剪的日间/自定义瓦片图层与米制/Z-Y-X 调试网格层
│   ├── hooks/              # 全局地图状态、语言同步、URL Hash 双向同步与 localStorage v3 持久化
│   ├── components/         # MapCanvas、28 种 SVG 图标、Sidebar/SidebarTabs、控制栏、详情抽屉与遥测底栏
│   └── styles/             # 设计令牌与全屏响应式地图样式
└── scripts/                # 上游瓦片/数据同步、地标数据编译与瓦片统计脚本
```

## 环境配置与 GitHub Pages 部署

### 环境变量

完整模板见 [.env.example](./.env.example)。在 GitHub Actions 中可通过 **Settings -> Secrets and variables -> Actions -> Variables** 配置：

| 变量名 | 默认值 | 说明 |
| --- | --- | --- |
| `VITE_BASE_PATH` | `/` | 部署根路径。本地开发与自定义域名保持 `/`；GitHub Pages 项目子路径部署设为 `/<repo>/`（如 `/gta6-map/`）。 |
| `VITE_TILE_BASE_URL` | *(留空)* | 可选外部瓦片 CDN 根路径，指向 `day` 瓦片目录且末尾不含斜杠（如 `https://tiles.example.com/day`）。未设置时自动回退至站点内置的 `public/tiles/day`。 |

### GitHub Pages 部署步骤

项目通过 [.github/workflows/deploy-pages.yml](./.github/workflows/deploy-pages.yml) 实现自动化构建与发布：

1. 将代码推送至 GitHub 仓库的 `main` 分支。
2. 进入仓库 **Settings -> Pages -> Build and deployment -> Source**，将发布源设置为 **GitHub Actions**。
3. 在仓库 **Actions** 页面查看 `Deploy to GitHub Pages` 工作流运行状态。该工作流会在每次推送到 `main`、手动触发 `workflow_dispatch` 以及每周一 UTC 04:00 定时任务时自动执行 `sync:gtadb`、`build:data`、`typecheck`、`test` 与 `build`。

## 快捷键

| 按键 | 功能说明 |
| --- | --- |
| `/` | 展开侧边栏并聚焦地标搜索输入框 |
| `Esc` | 关闭地标详情抽屉，或退出当前激活工具（测距 / 自定义插旗） |
| `G` | 切换真实米制坐标网格叠加层 |

## 翻译贡献指南

1. **地标、区域与街区译名**：编辑 [src/data/zhTables.json](./src/data/zhTables.json)，随后重新编译数据集并运行测试：

```bash
npm run build:data && npm test
```

2. **界面文案（`zh` / `en`）**：编辑 [src/i18n/zh.ts](./src/i18n/zh.ts) 与 [src/i18n/en.ts](./src/i18n/en.ts)，随后运行类型检查与词库对称性测试：

```bash
npm run typecheck && npm test
```

## 开源协议与数据署名

- **源代码与文档**：采用 [MIT License](./LICENSE) 开源许可。
- **地图瓦片与原始地标数据**：`public/tiles/` 与 `public/data/` 中的数据源自 [gtadb.org](https://map.gtadb.org)，遵循 **Creative Commons Attribution 4.0 International (CC BY 4.0)** 协议（署名：`gtadb.org and all contributors`）。完整条款见 [public/tiles/LICENSE-DATA.txt](./public/tiles/LICENSE-DATA.txt)。
- **免责声明**：本项目为社区维护的非官方开源项目，与 Rockstar Games 或 Take-Two Interactive 无隶属、赞助或授权关系。Grand Theft Auto、GTA VI、Vice City 及 Leonida 等名称与商标均归其各自所有者所有。
