/**
 * [INPUT]: 依赖 ../types/map 的 BlipIconType 与 ../utils/coords 的 escapeHtml
 * [OUTPUT]: 导出 28 种 GTA VI 实机雷达剪影 SVG 字典、BlipSvgIcon 组件、getBlipSvgMarkup、getBlipSvgInner、getBlipColor 与 CUSTOM_PIN_COLORS
 * [POS]: 全站雷达图标视觉源，统一供给 Sidebar 暂停菜单图例、PoiDetailDrawer 地点情报卡与 MapCanvas Leaflet DivIcon
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import type { BlipIconType } from '../types/map';
import { escapeHtml } from '../utils/coords';

/** 全部 28 种 GTA VI 实机雷达剪影路径（统一 24x24 viewBox，实心几何剪影 + 负空间镂空） */
const BLIP_SVG_INNER: Record<BlipIconType, string> = {
  safehouse:
    '<path fill-rule="evenodd" d="M12 2.5 2 11h3v10h14V11h3L12 2.5Zm-2 16.5v-5h4v5h-4Z"/>',
  hotel:
    '<path d="M2 6h2v6h16a2 2 0 0 1 2 2v5h-2v-3H4v3H2V6Z"/><circle cx="7.5" cy="9.2" r="2"/><path d="M10.5 7.5H18a3 3 0 0 1 3 3V11H10.5V7.5Z"/>',
  gun:
    '<path fill-rule="evenodd" d="M3 6.5h17.5a1 1 0 0 1 1 1v3.2a1 1 0 0 1-1 1H14l-.9 2.3H9.5L7.8 20H4.2l1.9-7.5H3a1 1 0 0 1-1-1V7.5a1 1 0 0 1 1-1Zm6.6 5.2-.5 1.3h2.6l.5-1.3H9.6Z"/>',
  fence:
    '<path fill-rule="evenodd" d="M6.5 4h11L22 9.5 12 21 2 9.5 6.5 4Zm1.7 2-2.7 3h5L8.2 6Zm3.8 0-1.6 3h3.2L12 6Zm3.8 0L13.5 9h5l-2.7-3ZM11 11H5.6L11 17.5V11Zm2 0v6.5L18.4 11H13Z"/>',
  gas:
    '<path fill-rule="evenodd" d="M4 3.5A1.5 1.5 0 0 1 5.5 2h8A1.5 1.5 0 0 1 15 3.5V10h1.5A2.5 2.5 0 0 1 19 12.5V16a1 1 0 0 0 2 0v-5.2l-2-2 1.2-1.2 2.4 2.4c.25.25.4.6.4.95V16a3 3 0 0 1-6 0v-3.5a.5.5 0 0 0-.5-.5H15v8h1v2H3v-2h1V3.5ZM6.5 5v5h6V5h-6Z"/>',
  modshop:
    '<path d="M21.2 6.8a5.5 5.5 0 0 1-7.4 7.1l-7.2 7.2a2.1 2.1 0 0 1-3-3l7.2-7.2a5.5 5.5 0 0 1 7.1-7.4l-3.1 3.1 2.3 2.3 3.1-3.1Z"/>',
  carwash:
    '<path fill-rule="evenodd" d="M5.5 12 7 8.5A2 2 0 0 1 8.8 7.3h6.4A2 2 0 0 1 17 8.5L18.5 12H20a1 1 0 0 1 1 1v5h-2v2h-2.5v-2h-9v2H5v-2H3v-5a1 1 0 0 1 1-1h1.5Zm2.2 0h8.6l-.9-2.5H8.6L7.7 12Zm-.2 3.8a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4Zm9 0a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4Z"/><circle cx="7" cy="4" r="1.3"/><circle cx="12" cy="3" r="1.5"/><circle cx="17" cy="4" r="1.3"/>',
  clothes:
    '<path d="M8.5 3.5 4 5.5 2 10.5l3.5 1.5 1-2.5V21h11V9.5l1 2.5 3.5-1.5-2-5-4.5-2a3.6 3.6 0 0 1-7 0Z"/>',
  hair:
    '<path d="M19.8 4.2 9.4 14.6l1.7 1.7L21.5 5.9a1.2 1.2 0 0 0-1.7-1.7Z"/><path d="M19.8 19.8 12.8 12.8l1.7-1.7 7 7a1.2 1.2 0 0 1-1.7 1.7Z"/><path d="M11.1 11.1 9.4 9.4 11.1 7.7l1.7 1.7-1.7 1.7Z"/><path fill-rule="evenodd" d="M6.5 4a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4Zm0 1.8a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 0 1 0-2.8ZM6.5 13.6a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4Zm0 1.8a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 0 1 0-2.8Z"/>',
  tattoo:
    '<path fill-rule="evenodd" d="M16.8 2.5 21.5 7.2l-2.3 2.3-4.7-4.7 2.3-2.3Zm-3.6 3.6 4.7 4.7-6.6 6.6-6.3 2.1 2.1-6.3 6.1-7.1Zm-1.7 6.4a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Z"/><path d="M3 20.5 6.8 19.2 4.8 17.2 3 20.5Z"/>',
  shop:
    '<path fill-rule="evenodd" d="M9.2 3.5 5.4 9H2v2.5h1.3l1.9 8.2A1.8 1.8 0 0 0 7 21h10a1.8 1.8 0 0 0 1.8-1.3l1.9-8.2H22V9h-3.4l-3.8-5.5-1.8 1.2L16 9H8l3-4.3-1.8-1.2ZM8.5 13v5h2v-5h-2Zm5 0v5h2v-5h-2Z"/>',
  electronics:
    '<path fill-rule="evenodd" d="M7 2.5A1.5 1.5 0 0 0 5.5 4v16A1.5 1.5 0 0 0 7 21.5h10a1.5 1.5 0 0 0 1.5-1.5V4A1.5 1.5 0 0 0 17 2.5H7Zm1.5 3h7v11h-7v-11Zm3.5 12.2a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Z"/>',
  food:
    '<path d="M5 2.5v6.5a3 3 0 0 0 2 2.8V21.5h2.5v-9.7a3 3 0 0 0 2-2.8V2.5H9.8v5H8.9v-5H7.6v5H6.7v-5H5Zm11.5 0A3.5 3.5 0 0 0 13 6v6.5h2.5v9H18V2.5h-1.5Z"/>',
  bar:
    '<path d="M3 3.5h18l-7.7 9.2v6.8h3.7v2H7v-2h3.7v-6.8L3 3.5Z"/>',
  nightclub:
    '<path d="M19 3 9 5.2v10.6a3.2 3.2 0 1 0 2 3V9.6l6-1.3v5.5a3.2 3.2 0 1 0 2 3V3Z"/>',
  stripclub:
    '<path d="M4.5 6.5 7 5.5l4.2 6.8c.9 1.4 2.4 2.2 4 2.2h3.3c1.6 0 2.5 1 2.5 2.4v1.6H11.8c-2 0-3.8-1-4.8-2.8L6 14v4.5H4.2V9.8c0-1.3.1-2.4.3-3.3Z"/>',
  racetrack:
    '<path fill-rule="evenodd" d="M4.5 3v18.5H7V14h12.5V4H7V3H4.5ZM7 6h3v3H7V6Zm6 0h3v3h-3V6Zm-3 3h3v3h-3V9Zm6 0h2v3h-2V9Z"/>',
  sport:
    '<path fill-rule="evenodd" d="M6 3.5h12V6h3v3.5a4.5 4.5 0 0 1-4.2 4.5 5.8 5.8 0 0 1-3.6 2.8V19h3.3v2.5h-9V19h3.3v-2.2A5.8 5.8 0 0 1 7.2 14 4.5 4.5 0 0 1 3 9.5V6h3V3.5ZM4.8 7.8v1.7a2.6 2.6 0 0 0 1.4 2.3V7.8H4.8Zm13 0v4a2.6 2.6 0 0 0 1.4-2.3V7.8h-1.4Z"/>',
  gym:
    '<path d="M2 9.5h2.2v5H2v-5Zm3.2-2.5h2.6v10H5.2V7Zm3.6 3.7h6.4v2.6H8.8v-2.6ZM16.2 7h2.6v10h-2.6V7Zm3.6 2.5H22v5h-2.2v-5Z"/>',
  airport:
    '<path d="M12 2c.9 0 1.6.7 1.6 1.6V9l7.4 4.2v2.1l-7.4-2.1v4.7l2.5 1.8V21.5L12 20.3 7.9 21.5v-1.8l2.5-1.8v-4.7L3 15.3v-2.1L10.4 9V3.6C10.4 2.7 11.1 2 12 2Z"/>',
  marina:
    '<path fill-rule="evenodd" d="M12 2.5a2.7 2.7 0 1 0 1.1 5.1V9.5H9.2v2h1.7v7a5.6 5.6 0 0 1-4.7-4l1.3-.2-2.8-3.1-2 3.7 1.3-.2A7.8 7.8 0 0 0 12 21.5a7.8 7.8 0 0 0 8-6.8l1.3.2-2-3.7-2.8 3.1 1.3.2a5.6 5.6 0 0 1-4.7 4v-7h1.7v-2h-3.9V7.6A2.7 2.7 0 0 0 12 2.5Zm0 1.7a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z"/>',
  transit:
    '<path fill-rule="evenodd" d="M6.5 3A2.5 2.5 0 0 0 4 5.5v11A2.5 2.5 0 0 0 6.5 19h.7l-1.7 2.5H8l1.3-2.5h5.4l1.3 2.5h2.5L16.8 19h.7a2.5 2.5 0 0 0 2.5-2.5v-11A2.5 2.5 0 0 0 17.5 3h-11ZM6.5 6.5h11v5.5h-11V6.5ZM8 16.5a1.3 1.3 0 1 0 0-2.6 1.3 1.3 0 0 0 0 2.6Zm8 0a1.3 1.3 0 1 0 0-2.6 1.3 1.3 0 0 0 0 2.6Z"/>',
  police:
    '<path fill-rule="evenodd" d="M12 2.2 4 5.4v6.2c0 4.9 3.4 9.1 8 10.4 4.6-1.3 8-5.5 8-10.4V5.4L12 2.2Zm0 4.4 1.1 2.4 2.6.3-1.9 1.8.5 2.6-2.3-1.3-2.3 1.3.5-2.6-1.9-1.8 2.6-.3L12 6.6Z"/>',
  hospital:
    '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3Z"/>',
  event:
    '<path d="M13.2 2 4.5 13.3h6.2L9.8 22l9.7-11.8h-6.3L13.2 2Z"/>',
  enterable:
    '<path fill-rule="evenodd" d="M5 3h12a1 1 0 0 1 1 1v16h2v2H4v-2h1V3Zm9 2H7v15h7V5Zm-2 6.5a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Z"/>',
  landmark:
    '<path d="M12 2.4 14.9 8.4l6.6.9-4.8 4.6 1.2 6.6L12 17.3l-5.9 3.2 1.2-6.6L2.5 9.3l6.6-.9L12 2.4Z"/>',
  building:
    '<path d="M12 3 21 12l-9 9-9-9 9-9Z"/>',
};

/** GTA VI 雷达剪影高对比实机配色（白 / 珊瑚粉 / 琥珀金 / 海湾青 / 执法蓝） */
export const BLIP_COLORS: Record<BlipIconType, string> = {
  safehouse: '#ff3b8d',
  hotel: '#fb7185',
  gun: '#f43f5e',
  fence: '#f97316',
  gas: '#fb923c',
  modshop: '#fb923c',
  carwash: '#38bdf8',
  clothes: '#f8fafc',
  hair: '#f8fafc',
  tattoo: '#f8fafc',
  shop: '#38bdf8',
  electronics: '#38bdf8',
  food: '#fde047',
  bar: '#e879f9',
  nightclub: '#e879f9',
  stripclub: '#ff3b8d',
  racetrack: '#f8fafc',
  sport: '#4ade80',
  gym: '#4ade80',
  airport: '#f8fafc',
  marina: '#2dd4bf',
  transit: '#60a5fa',
  police: '#3b82f6',
  hospital: '#ef4444',
  event: '#facc15',
  enterable: '#2dd4bf',
  landmark: '#fbbf24',
  building: '#cbd5e1',
};

/** 用户自定义路标预设色板 */
export const CUSTOM_PIN_COLORS: ReadonlyArray<{ hex: string; labelZh: string }> = [
  { hex: '#ff3b8d', labelZh: '罪城粉' },
  { hex: '#2dd4bf', labelZh: '碧海青' },
  { hex: '#fbbf24', labelZh: '日落金' },
  { hex: '#38bdf8', labelZh: '晴空蓝' },
  { hex: '#e879f9', labelZh: '霓虹紫' },
  { hex: '#fb7185', labelZh: '珊瑚红' },
];

/** 获取指定雷达图标类型对应的实机高对比填充色 */
export function getBlipColor(blipType: BlipIconType): string {
  return BLIP_COLORS[blipType] ?? '#f8fafc';
}

/** 获取 24x24 viewBox 内部 SVG 路径片段 */
export function getBlipSvgInner(blipType: BlipIconType): string {
  return BLIP_SVG_INNER[blipType] ?? BLIP_SVG_INNER.landmark;
}

/**
 * 为 Leaflet DivIcon 生成完整 GTA VI 雷达剪影 SVG 字符串。
 * 默认附带暗色描边轮廓（paint-order="stroke fill"），确保纯色剪影在沙滩、公路与深海背景下均锐利可读。
 */
export function getBlipSvgMarkup(
  blipType: BlipIconType,
  size = 20,
  color?: string,
  outlined = true,
): string {
  const safeColor = escapeHtml(color ?? getBlipColor(blipType));
  const inner = getBlipSvgInner(blipType);
  const strokeAttrs = outlined
    ? ' stroke="#060a14" stroke-width="1.65" stroke-linejoin="round" paint-order="stroke fill"'
    : '';
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${safeColor}"${strokeAttrs} aria-hidden="true">${inner}</svg>`;
}

export interface BlipSvgIconProps {
  blipType: BlipIconType;
  size?: number;
  color?: string;
  outlined?: boolean;
  className?: string;
}

/** React 雷达剪影组件（供 Sidebar 图例、PoiDetailDrawer 与搜索结果使用） */
export function BlipSvgIcon({
  blipType,
  size = 18,
  color,
  outlined = false,
  className,
}: BlipSvgIconProps) {
  const inner = getBlipSvgInner(blipType);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={color ?? 'currentColor'}
      stroke={outlined ? '#060a14' : 'none'}
      strokeWidth={outlined ? 1.5 : 0}
      strokeLinejoin="round"
      style={outlined ? { paintOrder: 'stroke fill' } : undefined}
      className={className}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: inner }}
    />
  );
}
