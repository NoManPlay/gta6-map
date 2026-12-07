/**
 * [INPUT]: 依赖 react、lucide-react、./i18n、./hooks/useMapState 与 ./components/ 下的 MapCanvas、Sidebar、MapControlsBar、PoiDetailDrawer、TelemetryFooter
 * [OUTPUT]: 导出 App 根组件，包裹 I18nProvider、同步页面标题与 html lang，并装配全屏列奥尼达实景互动地图工作台与全局快捷键（/ 搜索、Esc 关闭窄屏面板或退出工具、G 网格）
 * [POS]: 前端应用总装配层，连接双语 i18n、地标加载状态、v3 状态中枢与 5 大 HUD/画布组件
 * [PROTOCOL]: 变更时更新此头部，然后检查 GEMINI.md
 */

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import {
  MapCanvas,
  type CursorTelemetry,
  type MapCanvasHandle,
} from './components/MapCanvas';
import { MapControlsBar } from './components/MapControlsBar';
import { PoiDetailDrawer } from './components/PoiDetailDrawer';
import { Sidebar } from './components/Sidebar';
import { TelemetryFooter } from './components/TelemetryFooter';
import { useMapState } from './hooks/useMapState';
import { getMessages, I18nProvider } from './i18n';
import type { GameCoord, RealLandmark } from './types/map';

const MOBILE_VIEWPORT = '(max-width: 1023.98px)';

function subscribeToViewport(callback: () => void) {
  const query = window.matchMedia(MOBILE_VIEWPORT);
  query.addEventListener('change', callback);
  return () => query.removeEventListener('change', callback);
}

function isMobileViewport() {
  return window.matchMedia(MOBILE_VIEWPORT).matches;
}

export function App() {
  const state = useMapState();
  const { locale, setLocale } = state;
  const msg = getMessages(locale);
  const isMobile = useSyncExternalStore(subscribeToViewport, isMobileViewport, () => false);
  const mobileSidebarOpen = isMobile && state.sidebarOpen;

  const mapRef = useRef<MapCanvasHandle | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const sidebarReturnFocusRef = useRef<HTMLElement | null>(null);
  const [focusSearchNonce, setFocusSearchNonce] = useState(0);
  /* 仅当首屏 URL Hash 显式携带 poi 参数时才允许加载完成后自动飞往该地标 */
  const hashPoiFocusedRef = useRef<boolean>(state.selectedPoiId === null);

  const [cursorTelemetry, setCursorTelemetry] = useState<CursorTelemetry>(() => ({
    coord: { gx: state.initialViewport.gx, gy: state.initialViewport.gy },
    areaZh: getMessages(state.locale).footer.unknownArea,
    districtZh: '',
  }));

  /* 同步页面标题、documentElement.lang，并在光标尚未移入具体区域时刷新默认海域文案 */
  useEffect(() => {
    document.title = msg.meta.pageTitle;
    document.documentElement.lang = msg.meta.htmlLang;
  }, [msg.meta.pageTitle, msg.meta.htmlLang]);

  useEffect(() => {
    const zhUnknown = getMessages('zh').footer.unknownArea;
    const enUnknown = getMessages('en').footer.unknownArea;
    setCursorTelemetry((prev) => {
      if (prev.areaZh === zhUnknown || prev.areaZh === enUnknown || !prev.areaZh) {
        return { ...prev, areaZh: msg.footer.unknownArea };
      }
      return prev;
    });
  }, [msg.footer.unknownArea]);

  const handleFlyToCoord = useCallback((coord: GameCoord, zoom = 5) => {
    mapRef.current?.flyToCoord(coord, zoom);
  }, []);

  const handleSelectLandmark = useCallback(
    (landmark: RealLandmark) => {
      state.setSelectedPoiId(landmark.id);
    },
    [state],
  );

  /* URL Hash 携带 ?poi=... 时，数据加载完成后若未定位则平滑飞往该地标 */
  useEffect(() => {
    if (hashPoiFocusedRef.current || !state.dataset || !state.selectedLandmark) return;
    hashPoiFocusedRef.current = true;
    const target = state.selectedLandmark;
    const targetZoom = Math.max(state.viewport.z, 5);
    mapRef.current?.flyToCoord(target.coords, targetZoom);
  }, [state.dataset, state.selectedLandmark, state.viewport.z]);

  /* 全局快捷键：/ 聚焦搜索框，Esc 关闭抽屉/退出工具，G 切换真实米制网格 */
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      const target = event.target as HTMLElement | null;
      const isEditable =
        target !== null &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (event.key === 'Escape') {
        if (mobileSidebarOpen) {
          event.preventDefault();
          state.setSidebarOpen(false);
          return;
        }
        if (state.toolMode !== 'browse') {
          state.resetToolMode();
          return;
        }
        if (state.selectedPoiId) {
          state.setSelectedPoiId(null);
          return;
        }
        return;
      }

      if (isEditable) return;

      if (event.key === '/') {
        event.preventDefault();
        if (isMobile && !state.sidebarOpen) sidebarReturnFocusRef.current = target;
        state.setSidebarOpen(true);
        setFocusSearchNonce((prev) => prev + 1);
        return;
      }

      if (!mobileSidebarOpen && (event.key === 'g' || event.key === 'G')) {
        event.preventDefault();
        state.toggleMetricGrid();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [state, isMobile, mobileSidebarOpen]);

  return (
    <I18nProvider locale={locale} onChangeLocale={setLocale}>
      <main className="relative h-[100dvh] w-[100vw] overflow-hidden select-none">
        <div className="contents" inert={mobileSidebarOpen}>
          {/* 全屏 Leaflet 实景瓦片画布 */}
          <MapCanvas
            ref={mapRef}
            dataset={state.dataset}
            filteredLandmarks={state.filteredLandmarks}
            initialViewport={state.initialViewport}
            viewMode={state.viewMode}
            customTileUrl={state.customTileUrl}
            overlays={state.overlays}
            selectedPoiId={state.selectedPoiId}
            collectedIds={state.collectedIds}
            customPins={state.customPins}
            toolMode={state.toolMode}
            measurePoints={state.measurePoints}
            onViewportChange={state.setViewport}
            onCursorMove={setCursorTelemetry}
            onSelectPoi={state.setSelectedPoiId}
            onAddMeasurePoint={state.addMeasurePoint}
            onUndoMeasurePoint={state.undoMeasurePoint}
            onClearMeasurePoints={state.clearMeasurePoints}
            onExitToolMode={state.resetToolMode}
            onSaveCustomPin={state.addCustomPin}
          />
        </div>

        {/* 数据加载提示与错误重试浮层 */}
        {state.loading && (
          <div className="pointer-events-none fixed left-1/2 top-1/2 z-[600] -translate-x-1/2 -translate-y-1/2">
            <div className="hud-panel flex items-center gap-3 rounded-xl px-5 py-3.5 text-[14px] text-[var(--text-primary)]">
              <Loader2 size={18} className="shrink-0 animate-spin text-[var(--accent-primary)]" />
              <div>
                <div className="font-semibold">{msg.app.loadingTitle}</div>
                <div className="text-[13px] text-[var(--text-secondary)]">
                  {msg.app.loadingSubtitle}
                </div>
              </div>
            </div>
          </div>
        )}

        {state.error && !state.loading && (
          <div className="fixed left-1/2 top-1/2 z-[600] w-[min(92vw,380px)] -translate-x-1/2 -translate-y-1/2">
            <div className="hud-panel overflow-hidden rounded-xl text-[14px]">
              <div className="gta-accent-bar" aria-hidden="true" />
              <div className="p-5">
                <div className="flex items-center gap-2 font-semibold text-[var(--accent-danger)]">
                  <AlertTriangle size={18} />
                  <span>{msg.app.errorHeading}</span>
                </div>
                <p className="mt-2 text-[13px] text-[var(--text-secondary)]">
                  {(() => {
                    const httpMatch = /HTTP (\d+)/.exec(state.error);
                    if (httpMatch) return msg.app.errorHttp(httpMatch[1]);
                    if (
                      !state.error ||
                      state.error === 'Landmark dataset format invalid' ||
                      (state.locale === 'en' && /[\u4e00-\u9fff]/.test(state.error))
                    ) {
                      return msg.app.errorFallback;
                    }
                    return state.error;
                  })()}
                </p>
                <button
                  type="button"
                  onClick={state.retryLoad}
                  className="hud-transition mt-4 inline-flex items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[var(--accent-primary-hover)]"
                >
                  <RefreshCw size={15} />
                  <span>{msg.app.retry}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 左侧 GTA VI 地图图例 / 区域下钻 / 路标档案栏 */}
        <Sidebar
          open={state.sidebarOpen}
          mobileModal={mobileSidebarOpen}
          returnFocusRef={sidebarReturnFocusRef}
          onToggleOpen={state.setSidebarOpen}
          dataset={state.dataset}
          datasetLoadFailed={Boolean(state.error) && !state.loading}
          viewport={state.viewport}
          baseFilteredLandmarks={state.baseFilteredLandmarks}
          filteredLandmarks={state.filteredLandmarks}
          searchQuery={state.searchQuery}
          onSearchChange={state.setSearchQuery}
          searchInputRef={searchInputRef}
          focusSearchNonce={focusSearchNonce}
          onlyEnterable={state.onlyEnterable}
          onOnlyEnterableChange={state.setOnlyEnterable}
          hideCollected={state.hideCollected}
          onHideCollectedChange={state.setHideCollected}
          showWorldBuildings={state.showWorldBuildings}
          onToggleWorldBuildings={state.onToggleWorldBuildings}
          activeCategories={state.activeCategories}
          categoryCounts={state.categoryCounts}
          onToggleCategory={state.toggleCategory}
          onEnsureCategoryEnabled={state.ensureCategoryEnabled}
          onSelectCoreCategories={state.selectCoreCategories}
          onClearAllCategories={state.clearAllCategories}
          progressStats={state.progressStats}
          customPins={state.customPins}
          onStartPinTool={() => state.setToolMode('pin')}
          onRemoveCustomPin={state.removeCustomPin}
          onFlyToCoord={handleFlyToCoord}
          onSelectLandmark={handleSelectLandmark}
          onExportJson={state.exportProgressJson}
          onImportJson={state.importProgressJson}
        />

        <div className="contents" inert={mobileSidebarOpen}>
          {/* 右上角单行视图模式切换与图层控制栏 */}
          <MapControlsBar
            viewMode={state.viewMode}
            onViewModeChange={state.setViewMode}
            customTileUrl={state.customTileUrl}
            onCustomTileUrlChange={state.setCustomTileUrl}
            overlays={state.overlays}
            onOverlayChange={state.updateOverlay}
            toolMode={state.toolMode}
            onToolModeChange={state.setToolMode}
          />

          {/* 右侧 / 底部地点情报抽屉 */}
          <PoiDetailDrawer
            landmark={state.selectedLandmark}
            allLandmarks={state.dataset?.landmarks ?? []}
            isCollected={
              state.selectedLandmark ? state.collectedIds.has(state.selectedLandmark.id) : false
            }
            onClose={() => state.setSelectedPoiId(null)}
            onToggleCollected={state.toggleCollected}
            onFlyToCoord={handleFlyToCoord}
            onSelectLandmark={handleSelectLandmark}
            onBuildShareUrl={state.buildShareUrl}
          />

          {/* 底部实时坐标、区域与比例尺遥测栏 */}
          <TelemetryFooter
            cursor={cursorTelemetry}
            zoom={state.viewport.z}
            onZoomIn={() => mapRef.current?.zoomIn()}
            onZoomOut={() => mapRef.current?.zoomOut()}
            onResetView={() => mapRef.current?.resetView()}
          />
        </div>

      </main>
    </I18nProvider>
  );
}

export default App;
