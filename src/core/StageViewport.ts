import type { ViewportMetrics } from '../types/presentation';

const TARGET_ASPECT = 16 / 9;
const MAX_PIXEL_RATIO = 2;
const MAX_RENDER_WIDTH = 1920;
const MAX_RENDER_HEIGHT = 1080;

export type ViewportResizeListener = (metrics: ViewportMetrics) => void;

/**
 * 負責 16:9 簡報舞台居中縮放（黑邊補齊）與高 DPI 渲染解析度上限控制，
 * 避免 4K / Retina 螢幕在粒子轉場時因像素填充率過高掉幀。
 */
export class StageViewport {
  private readonly containerEl: HTMLElement;
  private readonly stageEl: HTMLElement;
  private readonly listeners = new Set<ViewportResizeListener>();
  private resizeObserver: ResizeObserver | null = null;
  private metrics: ViewportMetrics;

  constructor(containerEl: HTMLElement, stageEl: HTMLElement) {
    this.containerEl = containerEl;
    this.stageEl = stageEl;
    this.metrics = this.measureAndApply();

    this.resizeObserver = new ResizeObserver(() => {
      this.handleResize();
    });
    this.resizeObserver.observe(this.containerEl);

    window.addEventListener('resize', this.handleResize, { passive: true });
    document.addEventListener('fullscreenchange', this.handleResize);
  }

  public getMetrics(): ViewportMetrics {
    return { ...this.metrics };
  }

  public subscribe(listener: ViewportResizeListener): () => void {
    this.listeners.add(listener);
    listener(this.getMetrics());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public forceUpdate(): void {
    this.handleResize();
  }

  private readonly handleResize = (): void => {
    const next = this.measureAndApply();
    const changed =
      next.cssWidth !== this.metrics.cssWidth ||
      next.cssHeight !== this.metrics.cssHeight ||
      next.renderWidth !== this.metrics.renderWidth ||
      next.renderHeight !== this.metrics.renderHeight ||
      next.pixelRatio !== this.metrics.pixelRatio;

    this.metrics = next;
    if (changed) {
      for (const listener of this.listeners) {
        listener(this.getMetrics());
      }
    }
  };

  private measureAndApply(): ViewportMetrics {
    const bounds = this.containerEl.getBoundingClientRect();
    const availW = Math.max(320, Math.floor(bounds.width || window.innerWidth));
    const availH = Math.max(180, Math.floor(bounds.height || window.innerHeight));
    const availAspect = availW / availH;

    let cssWidth: number;
    let cssHeight: number;
    if (availAspect >= TARGET_ASPECT) {
      cssHeight = availH;
      cssWidth = Math.round(availH * TARGET_ASPECT);
    } else {
      cssWidth = availW;
      cssHeight = Math.round(availW / TARGET_ASPECT);
    }

    this.stageEl.style.width = `${cssWidth}px`;
    this.stageEl.style.height = `${cssHeight}px`;

    // 鎖定 DPR 上限 <= 2，同時限制實體緩衝解析度不超過 1920x1080
    const rawDpr = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    const maxScaleW = MAX_RENDER_WIDTH / cssWidth;
    const maxScaleH = MAX_RENDER_HEIGHT / cssHeight;
    const effectivePixelRatio = Math.max(0.5, Math.min(rawDpr, maxScaleW, maxScaleH));

    return {
      cssWidth,
      cssHeight,
      renderWidth: Math.round(cssWidth * effectivePixelRatio),
      renderHeight: Math.round(cssHeight * effectivePixelRatio),
      pixelRatio: effectivePixelRatio,
    };
  }

  public dispose(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('fullscreenchange', this.handleResize);
    this.listeners.clear();
  }
}
