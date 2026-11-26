#!/usr/bin/env node
/**
 * [INPUT]: 扫描 public/tiles/day/0..6 下的真实 gtadb.org 官方实机瓦片文件（{z},{y},{x}.jpg）
 * [OUTPUT]: 在终端输出 Z0-Z6 真实瓦片数量、磁盘占用、像素分辨率、米/像素比例尺与有效 X/Y 范围统计表
 * [POS]: scripts/ 下的真实瓦片金字塔资产盘点与规格校验脚本
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(SCRIPT_DIR, '..');
const TILES_DAY_DIR = path.join(PROJECT_ROOT, 'public', 'tiles', 'day');

const MAP_WORLD_METERS = 32768;
const CRS_BASE_SIZE = 1024;
const TILE_PX = 256;
const MIN_ZOOM = 0;
const MAX_NATIVE_ZOOM = 6;

const TILE_FILE_PATTERN = /^(\d+),(\d+),(\d+)\.jpg$/;

function padRight(str, width) {
  return String(str).padEnd(width, ' ');
}

function padLeft(str, width) {
  return String(str).padStart(width, ' ');
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function scanZoomDirectory(z) {
  const dir = path.join(TILES_DAY_DIR, String(z));
  if (!fs.existsSync(dir)) {
    return {
      z,
      fileCount: 0,
      totalBytes: 0,
      minX: null,
      maxX: null,
      minY: null,
      maxY: null,
    };
  }

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  let fileCount = 0;
  let totalBytes = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const match = TILE_FILE_PATTERN.exec(entry.name);
    if (!match) continue;

    const fileZ = Number(match[1]);
    const y = Number(match[2]);
    const x = Number(match[3]);
    if (fileZ !== z) continue;

    const stat = fs.statSync(path.join(dir, entry.name));
    fileCount += 1;
    totalBytes += stat.size;

    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  return {
    z,
    fileCount,
    totalBytes,
    minX: fileCount > 0 ? minX : null,
    maxX: fileCount > 0 ? maxX : null,
    minY: fileCount > 0 ? minY : null,
    maxY: fileCount > 0 ? maxY : null,
  };
}

function main() {
  console.log(
    '==============================================================================================================',
  );
  console.log(' GTA 6 列奥尼达真实实机地图（gtadb.org）· Z0–Z6 官方 day 瓦片金字塔统计表');
  console.log(
    '==============================================================================================================',
  );
  console.log(
    `物理跨度: ${(MAP_WORLD_METERS / 1000).toFixed(3)} km × ${(MAP_WORLD_METERS / 1000).toFixed(3)} km | ` +
      `基础画布: ${CRS_BASE_SIZE}px (Z0) | 瓦片尺寸: ${TILE_PX}px | 目录: public/tiles/day/{z}/{z},{y},{x}.jpg`,
  );
  console.log(
    '--------------------------------------------------------------------------------------------------------------',
  );
  console.log(
    [
      padRight('层级', 5),
      padLeft('真实文件数', 10),
      padLeft('磁盘占用', 11),
      padLeft('全图分辨率(px)', 16),
      padLeft('米/像素', 10),
      padLeft('有效 X 范围', 14),
      padLeft('有效 Y 范围', 14),
      '  有效区分辨率(px)',
    ].join(' '),
  );
  console.log(
    '--------------------------------------------------------------------------------------------------------------',
  );

  let grandFiles = 0;
  let grandBytes = 0;

  for (let z = MIN_ZOOM; z <= MAX_NATIVE_ZOOM; z++) {
    const stats = scanZoomDirectory(z);
    grandFiles += stats.fileCount;
    grandBytes += stats.totalBytes;

    const fullPx = CRS_BASE_SIZE * (1 << z);
    const metersPerPx = MAP_WORLD_METERS / fullPx;

    const xRangeStr =
      stats.minX !== null && stats.maxX !== null ? `[${stats.minX}..${stats.maxX}]` : '无';
    const yRangeStr =
      stats.minY !== null && stats.maxY !== null ? `[${stats.minY}..${stats.maxY}]` : '无';

    const validW =
      stats.minX !== null && stats.maxX !== null ? (stats.maxX - stats.minX + 1) * TILE_PX : 0;
    const validH =
      stats.minY !== null && stats.maxY !== null ? (stats.maxY - stats.minY + 1) * TILE_PX : 0;
    const validResStr = validW > 0 ? `${validW}x${validH}` : '-';

    console.log(
      [
        padRight(`Z${z}`, 5),
        padLeft(stats.fileCount.toLocaleString('en-US'), 10),
        padLeft(formatBytes(stats.totalBytes), 11),
        padLeft(`${fullPx}x${fullPx}`, 16),
        padLeft(`${metersPerPx.toFixed(2)} m`, 10),
        padLeft(xRangeStr, 14),
        padLeft(yRangeStr, 14),
        `  ${validResStr}`,
      ].join(' '),
    );
  }

  console.log(
    '--------------------------------------------------------------------------------------------------------------',
  );
  console.log(
    `总计: ${grandFiles.toLocaleString('en-US')} 张真实 JPEG 瓦片 | 磁盘总占用: ${formatBytes(grandBytes)} (${grandBytes.toLocaleString('en-US')} bytes)`,
  );
  console.log(
    '说明: Z6 原生精度达 0.50 m/px (2 px/m)；地图缩放至 Z7.5 时由 Leaflet maxNativeZoom=6 平滑超采放大，越界坐标在图层内短路为空透明 div（零 404）。',
  );
  console.log(
    '==============================================================================================================',
  );
}

main();
