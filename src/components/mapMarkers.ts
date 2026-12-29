/**
 * [INPUT]: 依赖 leaflet、../i18n（getLandmarkDisplayName、getLandmarkLocationLine、getMessages）、../types/map、../utils/coords（坐标换算与 escapeHtml 转义）与 ./gtaBlipIcons（28 种实机雷达剪影）
 * [OUTPUT]: 导出 GTA VI LOD 分层与像素半径邻近叠堆规划器（buildMarkerRenderPlan）、签名构造（buildBlipSignature）、实机剪影 DivIcon（createGtaBlipDivIcon）、双语提示绑定（bindBlipTooltip、bindCustomPinTooltip、bindMeasureVertexTooltip）与区域/路标/测距 DivIcon
 * [POS]: MapCanvas 的纯渲染辅助层，实现 Pause Map 三级 LOD、邻近优先叠堆（+N 角标）、zh/en 双语标注、名称与现实原型不确定性提示及防 XSS 标记构造
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import L from 'leaflet';
import {
  getLandmarkDisplayName,
  getLandmarkLocationLine,
  getMessages,
} from '../i18n';
import type {
  CustomPin,
  GameCoord,
  Locale,
  RealAreaSummary,
  RealLandmark,
} from '../types/map';
import { getLandmarkUncertainty } from '../data/landmarksLoader';
import { escapeHtml, gameToLatLng } from '../utils/coords';
import { getBlipColor, getBlipSvgMarkup } from './gtaBlipIcons';

export const LOD_CORE_ZOOM_MAX = 1.8;
export const LOD_NAMED_ZOOM_MAX = 4.5;
export const STACK_EXPAND_MAX_ZOOM = 5.8;
export const OVERFLOW_COLLISION_THRESHOLD = 420;

/** 邻近优先叠堆后的主显示雷达图标单元 */
export interface StackedBlip {
  landmark: RealLandmark;
  stackCount: number;
  enterableStackedCount: number;
  isMicroBuilding: boolean;
}

/** 单次视口协调生成的标记渲染计划 */
export interface MarkerRenderPlan {
  blips: StackedBlip[];
  visibleCount: number;
  overflowCount: number | null;
}

interface ProjectedAnchor {
  px: number;
  py: number;
  entry: StackedBlip;
}

/** 根据当前 Leaflet 视口 bounds 外扩指定比例裁剪可见地标 */
export function cullLandmarksToViewport(
  landmarks: RealLandmark[],
  mapBounds: L.LatLngBounds,
  padRatio = 0.2,
): RealLandmark[] {
  const padded = mapBounds.pad(padRatio);
  const south = padded.getSouth();
  const north = padded.getNorth();
  const west = padded.getWest();
  const east = padded.getEast();

  const visible: RealLandmark[] = [];
  for (let i = 0; i < landmarks.length; i += 1) {
    const item = landmarks[i];
    const [lat, lng] = gameToLatLng(item.coords);
    if (lat >= south && lat <= north && lng >= west && lng <= east) {
      visible.push(item);
    }
  }
  return visible;
}

/** 按当前缩放级别与单屏密度决定像素碰撞叠堆半径（0 表示关闭碰撞直接展开） */
export function getCollisionRadiusPx(zoom: number, candidateCount: number): number {
  if (zoom < 3.5) return 28;
  if (zoom < 5.2) return 22;
  if (candidateCount > OVERFLOW_COLLISION_THRESHOLD) return 16;
  return 0;
}

/**
 * GTA VI Pause Map LOD 分层 + O(N) 空间哈希贪心半径叠堆规划器：
 * - zoom < 1.8：仅展示 lodPriority === 1 核心据点（外加当前选中点）
 * - 1.8 <= zoom < 4.5：展示 lodPriority <= 2 全部实机功能点与具名地标
 * - zoom >= 4.5：展示全部筛选点位（world_buildings 渲染为 9px 菱形微标）
 */
export function buildMarkerRenderPlan(
  landmarks: RealLandmark[],
  map: L.Map,
  selectedPoiId: string | null,
): MarkerRenderPlan {
  const zoom = map.getZoom();
  const visible = cullLandmarksToViewport(landmarks, map.getBounds(), 0.2);

  if (visible.length === 0) {
    return { blips: [], visibleCount: 0, overflowCount: null };
  }

  /* 1. Pause Map 三级 LOD 过滤（始终保留当前选中地标） */
  const maxPriority = zoom < LOD_CORE_ZOOM_MAX ? 1 : zoom < LOD_NAMED_ZOOM_MAX ? 2 : 3;
  const candidates: RealLandmark[] = [];
  for (let i = 0; i < visible.length; i += 1) {
    const item = visible[i];
    if (item.lodPriority <= maxPriority || item.id === selectedPoiId) {
      candidates.push(item);
    }
  }

  if (candidates.length === 0) {
    return { blips: [], visibleCount: 0, overflowCount: null };
  }

  /* 2. 优先级排序：选中最前 -> lodPriority 升序 -> 可进入优先 -> 具名优先 -> ID 稳定保序 */
  candidates.sort((a, b) => {
    const aSel = a.id === selectedPoiId ? 1 : 0;
    const bSel = b.id === selectedPoiId ? 1 : 0;
    if (aSel !== bSel) return bSel - aSel;

    if (a.lodPriority !== b.lodPriority) return a.lodPriority - b.lodPriority;

    const aEnt = a.isEnterable ? 1 : 0;
    const bEnt = b.isEnterable ? 1 : 0;
    if (aEnt !== bEnt) return bEnt - aEnt;

    const aNamed = a.isNamed ? 1 : 0;
    const bNamed = b.isNamed ? 1 : 0;
    if (aNamed !== bNamed) return bNamed - aNamed;

    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

  const collisionRadius = getCollisionRadiusPx(zoom, candidates.length);
  const overflowCount =
    zoom >= 5.2 && candidates.length > OVERFLOW_COLLISION_THRESHOLD
      ? candidates.length
      : null;

  /* 3. 无碰撞高倍率直出 */
  if (collisionRadius <= 0) {
    const blips: StackedBlip[] = candidates.map((landmark) => ({
      landmark,
      stackCount: 0,
      enterableStackedCount: 0,
      isMicroBuilding:
        landmark.category === 'world_buildings' && landmark.id !== selectedPoiId,
    }));
    return { blips, visibleCount: candidates.length, overflowCount };
  }

  /* 4. 屏幕像素坐标 O(N) 空间哈希贪心半径碰撞叠堆 */
  const radiusSq = collisionRadius * collisionRadius;
  const grid = new Map<string, ProjectedAnchor[]>();
  const blips: StackedBlip[] = [];

  for (let i = 0; i < candidates.length; i += 1) {
    const item = candidates[i];
    const [lat, lng] = gameToLatLng(item.coords);
    const pt = map.project(L.latLng(lat, lng), zoom);
    const cx = Math.floor(pt.x / collisionRadius);
    const cy = Math.floor(pt.y / collisionRadius);

    let nearestAnchor: ProjectedAnchor | null = null;
    let nearestDistSq = radiusSq;

    // 选中点始终作为独立主锚点，不向他点合并
    if (item.id !== selectedPoiId) {
      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dy = -1; dy <= 1; dy += 1) {
          const bucket = grid.get(`${cx + dx}:${cy + dy}`);
          if (!bucket) continue;
          for (let j = 0; j < bucket.length; j += 1) {
            const anchor = bucket[j];
            const distSq =
              (pt.x - anchor.px) * (pt.x - anchor.px) +
              (pt.y - anchor.py) * (pt.y - anchor.py);
            if (distSq < nearestDistSq) {
              nearestDistSq = distSq;
              nearestAnchor = anchor;
            }
          }
        }
      }
    }

    if (nearestAnchor) {
      nearestAnchor.entry.stackCount += 1;
      if (item.isEnterable) {
        nearestAnchor.entry.enterableStackedCount += 1;
      }
      if (nearestAnchor.entry.isMicroBuilding) {
        nearestAnchor.entry.isMicroBuilding = false;
      }
      continue;
    }

    const entry: StackedBlip = {
      landmark: item,
      stackCount: 0,
      enterableStackedCount: 0,
      isMicroBuilding:
        item.category === 'world_buildings' && item.id !== selectedPoiId,
    };
    const anchor: ProjectedAnchor = { px: pt.x, py: pt.y, entry };
    const cellKey = `${cx}:${cy}`;
    const cellList = grid.get(cellKey);
    if (cellList) {
      cellList.push(anchor);
    } else {
      grid.set(cellKey, [anchor]);
    }
    blips.push(entry);
  }

  return {
    blips,
    visibleCount: candidates.length,
    overflowCount,
  };
}

/** 计算单个雷达图标的视觉与双语状态签名，用于增量 diff 避免无意义 DOM 重建 */
export function buildBlipSignature(
  blip: StackedBlip,
  isSelected: boolean,
  isCollected: boolean,
  canExpandStack: boolean,
  locale: Locale = 'zh',
): string {
  return `${locale}|${blip.landmark.blipType}|${blip.stackCount}|${blip.enterableStackedCount}|${
    isSelected ? 1 : 0
  }|${isCollected ? 1 : 0}|${blip.isMicroBuilding ? 1 : 0}|${canExpandStack ? 1 : 0}`;
}

/** 构造雷达图标悬停提示文案（双语本地化并严格转义防 XSS） */
export function buildBlipTooltipHtml(
  blip: StackedBlip,
  currentZoom: number,
  locale: Locale = 'zh',
): string {
  const { landmark, stackCount, enterableStackedCount } = blip;
  const messages = getMessages(locale);
  const msg = messages.map;
  const displayName = getLandmarkDisplayName(landmark, locale);
  const locationPart = getLandmarkLocationLine(landmark, locale);

  const flags: string[] = [];
  if (landmark.isEnterable) {
    flags.push(msg.enterableTag);
  }
  const uncertainty = getLandmarkUncertainty(landmark);
  if (uncertainty.name) flags.push(messages.drawer.nameUnconfirmed);
  if (uncertainty.realWorldMatch) flags.push(messages.drawer.realWorldMatchUnconfirmed);
  const flagsPart = flags.length > 0 ? ` · ${flags.join(' · ')}` : '';

  if (stackCount > 0) {
    if (locale === 'en') {
      const enterableHint =
        enterableStackedCount > 0 ? ` (${enterableStackedCount} enterable)` : '';
      const actionHint =
        currentZoom < STACK_EXPAND_MAX_ZOOM ? 'Click to zoom & expand' : 'Click to inspect';
      const stackLabel =
        stackCount === 1 ? '1 more spot nearby' : `${stackCount} more spots nearby`;
      return `<strong>${escapeHtml(displayName)}</strong><br/><span>${escapeHtml(
        `${stackLabel}${enterableHint} · ${actionHint}`,
      )}</span>`;
    }

    const enterableHint =
      enterableStackedCount > 0 ? `（含 ${enterableStackedCount} 处可进入）` : '';
    const actionHint =
      currentZoom < STACK_EXPAND_MAX_ZOOM ? '点击放大散开' : '点击查看主地标';
    return `<strong>${escapeHtml(displayName)}</strong><br/><span>${escapeHtml(
      `附近另含 ${stackCount} 处地点${enterableHint} · ${actionHint}`,
    )}</span>`;
  }

  return `<strong>${escapeHtml(displayName)}</strong><br/><span>${escapeHtml(
    locationPart + flagsPart,
  )}</span>`;
}

/** 为雷达图标绑定或刷新双语悬停 Tooltip */
export function bindBlipTooltip(
  marker: L.Marker,
  blip: StackedBlip,
  currentZoom: number,
  locale: Locale = 'zh',
): void {
  const html = buildBlipTooltipHtml(blip, currentZoom, locale);
  if (marker.getTooltip()) {
    marker.setTooltipContent(html);
    return;
  }
  marker.bindTooltip(html, {
    className: 'leonida-tooltip',
    direction: 'top',
    offset: [0, -14],
  });
}

/**
 * 构造 GTA VI 实机雷达剪影 DivIcon：
 * - 无圆形大底框，直接使用高对比纯净剪影 + 硬朗暗色轮廓阴影
 * - 可进入建筑带精致青色内圈提示
 * - 已探索半透明 + 右下角小勾选角标
 * - 邻近叠堆在右上角渲染紧凑 `.gta-stack-badge` (`+N`)
 * - 选中时显示 GTA VI 四角锁定准星 `<span class="gta-reticle"></span>`
 * - `world_buildings` 单点采用 9px 精致菱形微标，避免遮挡街景
 */
export function createGtaBlipDivIcon(
  blip: StackedBlip,
  isCollected: boolean,
  isSelected: boolean,
  locale: Locale = 'zh',
): L.DivIcon {
  void locale;
  const { landmark, stackCount, isMicroBuilding } = blip;

  /* 社区建筑档案单点：9px 精致菱形微标（保留 18px 舒适点选热区） */
  if (isMicroBuilding && !isSelected && stackCount === 0) {
    const fill = landmark.isEnterable ? '#2dd4bf' : '#cbd5e1';
    const opacity = isCollected ? 0.45 : 0.88;
    const html = `
      <div class="gta-blip-wrap" style="width:18px;height:18px;opacity:${opacity};">
        <span style="
          display:block;
          width:9px;
          height:9px;
          background:${fill};
          border:1.5px solid #060a14;
          border-radius:1.5px;
          transform:rotate(45deg);
        "></span>
      </div>
    `;
    return L.divIcon({
      className: 'leonida-blip-icon',
      html,
      iconSize: [18, 18],
      iconAnchor: [9, 9],
    });
  }

  const glyphSize = isSelected ? 24 : landmark.lodPriority === 1 ? 22 : 19;
  const wrapSize = glyphSize + 8;
  const color = isSelected ? '#ffffff' : getBlipColor(landmark.blipType);
  const svgMarkup = getBlipSvgMarkup(landmark.blipType, glyphSize, color, true);
  const opacity = isCollected && !isSelected ? 0.55 : 1;

  const enterableRing = landmark.isEnterable
    ? `<span style="
        position:absolute;
        inset:1px;
        border-radius:999px;
        border:1.5px solid rgba(45,212,191,0.9);
        box-shadow:0 0 6px rgba(45,212,191,0.35);
        pointer-events:none;
      "></span>`
    : '';

  const reticleHtml = isSelected ? '<span class="gta-reticle"></span>' : '';

  const stackBadgeHtml =
    stackCount > 0 ? `<span class="gta-stack-badge">+${stackCount}</span>` : '';

  const checkBadgeHtml = isCollected
    ? `<span style="
        position:absolute;
        right:-3px;
        bottom:-3px;
        width:13px;
        height:13px;
        border-radius:999px;
        background:#2dd4bf;
        color:#060a12;
        display:flex;
        align-items:center;
        justify-content:center;
        border:1.5px solid #060a14;
      "><svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></span>`
    : '';

  const html = `
    <div class="gta-blip-wrap" style="width:${wrapSize}px;height:${wrapSize}px;opacity:${opacity};">
      ${enterableRing}
      ${reticleHtml}
      ${svgMarkup}
      ${stackBadgeHtml}
      ${checkBadgeHtml}
    </div>
  `;

  return L.divIcon({
    className: 'leonida-blip-icon',
    html,
    iconSize: [wrapSize, wrapSize],
    iconAnchor: [wrapSize / 2, wrapSize / 2],
  });
}

/** 构造无边框 GTA VI 制图区域字标 DivIcon（纯白粗体 + 暗色文字光晕，严格 >= 13px，严格转义防 XSS） */
export function createAreaLabelDivIcon(
  area: RealAreaSummary,
  locale: Locale = 'zh',
): L.DivIcon {
  if (locale === 'en') {
    const safeEn = escapeHtml((area.nameEn || area.nameZh).toUpperCase());
    const html = `
      <div class="gta-region-text">
        <div style="
          color:#f8fafc;
          font-size:16px;
          font-weight:800;
          letter-spacing:0.1em;
          line-height:1.2;
        ">${safeEn}</div>
      </div>
    `;
    return L.divIcon({
      className: 'leonida-area-label-wrapper',
      html,
      iconSize: [0, 0],
      iconAnchor: [0, 0],
    });
  }

  const safeZh = escapeHtml(area.nameZh);
  const safeEn = escapeHtml(area.nameEn.toUpperCase());
  const showEn = Boolean(area.nameEn && area.nameEn !== area.nameZh);

  const html = `
    <div class="gta-region-text">
      <div style="
        color:#f8fafc;
        font-size:16px;
        font-weight:800;
        letter-spacing:0.08em;
        line-height:1.2;
      ">${safeZh}</div>
      ${
        showEn
          ? `<div style="
              color:rgba(226,232,240,0.86);
              font-size:13px;
              font-weight:600;
              letter-spacing:0.12em;
              line-height:1.2;
              margin-top:2px;
            ">${safeEn}</div>`
          : ''
      }
    </div>
  `;

  return L.divIcon({
    className: 'leonida-area-label-wrapper',
    html,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

/** 构造用户自定义路标 DivIcon */
export function createCustomPinDivIcon(
  pin: CustomPin,
  locale: Locale = 'zh',
): L.DivIcon {
  void locale;
  const safeColor = escapeHtml(pin.color);
  const html = `
    <div style="
      width:28px;
      height:28px;
      border-radius:999px 999px 999px 4px;
      transform:rotate(-45deg);
      background:${safeColor};
      border:2px solid #060a14;
      box-shadow:0 6px 16px rgba(0,0,0,0.6);
      display:flex;
      align-items:center;
      justify-content:center;
      cursor:pointer;
    ">
      <span style="
        width:8px;
        height:8px;
        border-radius:999px;
        background:#060a14;
      "></span>
    </div>
  `;

  return L.divIcon({
    className: 'leonida-custom-pin-icon',
    html,
    iconSize: [28, 28],
    iconAnchor: [14, 26],
  });
}

/** 为自定义路标绑定或刷新双语悬停 Tooltip（严格转义防 XSS） */
export function bindCustomPinTooltip(
  marker: L.Marker,
  pin: CustomPin,
  locale: Locale = 'zh',
): void {
  const msg = getMessages(locale).map;
  const noteText = pin.note.trim() || msg.pinDefaultNote;
  const tipHtml = `<strong>${escapeHtml(pin.title)}</strong><br/><span style="color:#cbd5e1;">${escapeHtml(
    noteText,
  )}</span><br/><span style="color:#94a3b8;font-variant-numeric:tabular-nums;">X ${pin.coords.gx} · Y ${pin.coords.gy}</span><br/><span style="color:#94a3b8;">${escapeHtml(
    msg.pinClickHint,
  )}</span>`;

  if (marker.getTooltip()) {
    marker.setTooltipContent(tipHtml);
    return;
  }
  marker.bindTooltip(tipHtml, {
    className: 'leonida-tooltip',
    direction: 'top',
    offset: [0, -24],
  });
}

/** 构造测距顶点 DivIcon */
export function createMeasureVertexDivIcon(index: number): L.DivIcon {
  const html = `
    <div style="
      width:24px;
      height:24px;
      border-radius:999px;
      background:#080c16;
      border:2px solid #fbbf24;
      color:#fbbf24;
      font-size:13px;
      font-weight:700;
      font-variant-numeric:tabular-nums;
      display:flex;
      align-items:center;
      justify-content:center;
      box-shadow:0 4px 12px rgba(0,0,0,0.55);
    ">${index + 1}</div>
  `;

  return L.divIcon({
    className: 'leonida-measure-vertex-icon',
    html,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
}

/** 为测距顶点绑定双语坐标 Tooltip（严格转义防 XSS） */
export function bindMeasureVertexTooltip(
  marker: L.Marker,
  index: number,
  coord: GameCoord,
  locale: Locale = 'zh',
): void {
  const title = locale === 'en' ? `Point ${index + 1}` : `测距点 ${index + 1}`;
  const tipHtml = `<strong>${escapeHtml(title)}</strong><br/><span style="color:#94a3b8;font-variant-numeric:tabular-nums;">X ${coord.gx} · Y ${coord.gy}</span>`;

  if (marker.getTooltip()) {
    marker.setTooltipContent(tipHtml);
    return;
  }
  marker.bindTooltip(tipHtml, {
    className: 'leonida-tooltip',
    direction: 'top',
    offset: [0, -14],
  });
}
