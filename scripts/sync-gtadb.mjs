/**
 * [INPUT]: 无项目代码依赖，从公开仓库 https://github.com/rolux/gtadb.org (CC BY 4.0) 同步真实瓦片与地标
 * [OUTPUT]: 拉取 Z0-Z6 day 实机瓦片至 public/tiles/day、landmarks.json 至 public/data/gtadb-landmarks-raw.json
 * [POS]: 真实数据源同步脚本，避免盗链线上流量并保留完整 CC BY 4.0 授权文件
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gtadb-sync-'));

const cleanEnv = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null' };
for (const k of ['http_proxy', 'https_proxy', 'HTTP_PROXY', 'HTTPS_PROXY', 'all_proxy', 'ALL_PROXY']) {
  delete cleanEnv[k];
}

try {
  console.log('Cloning gtadb.org (sparse checkout: map/data/6, maps/tiles/6/day)...');
  execSync(
    `git clone --depth 1 --filter=blob:none --sparse https://github.com/rolux/gtadb.org.git "${tmpDir}"`,
    { stdio: 'inherit', env: cleanEnv }
  );
  execSync('git sparse-checkout set map/data/6 maps/tiles/6/day', {
    cwd: tmpDir,
    stdio: 'inherit',
    env: cleanEnv,
  });

  const targetTiles = path.join(ROOT, 'public/tiles/day');
  const targetData = path.join(ROOT, 'public/data/gtadb-landmarks-raw.json');
  const targetLicense = path.join(ROOT, 'public/tiles/LICENSE-DATA.txt');

  fs.mkdirSync(path.dirname(targetTiles), { recursive: true });
  fs.mkdirSync(path.dirname(targetData), { recursive: true });
  fs.rmSync(targetTiles, { recursive: true, force: true });

  fs.cpSync(path.join(tmpDir, 'maps/tiles/6/day'), targetTiles, { recursive: true });
  fs.copyFileSync(path.join(tmpDir, 'map/data/6/landmarks.json'), targetData);
  fs.copyFileSync(path.join(tmpDir, 'LICENSE-DATA'), targetLicense);

  const raw = JSON.parse(fs.readFileSync(targetData, 'utf8'));
  console.log(`Synced ${Object.keys(raw).length} real landmarks.`);
  for (let z = 0; z <= 6; z++) {
    const count = fs.readdirSync(path.join(targetTiles, String(z))).length;
    console.log(`  Z${z}: ${count} tiles`);
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
