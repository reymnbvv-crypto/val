import type {
  ITransitionRenderer,
  ParticleSampleData,
  TransitionOptions,
} from '../../types/presentation';

/**
 * 輕量 CSS 淡入淡出降級渲染器：
 * 1. 按下 KeyT 緊急降級時使用，幾乎零 GPU 負擔。
 * 2. 若 WebGL Context Lost 或裝置不支援 WebGL 時自動接管，保證演講絕不中斷。
 * 3. 同樣支援連按中斷重導向，不鎖定換頁按鍵。
 */
export class CssFadeFallbackRenderer implements ITransitionRenderer {
  public readonly mode = 'fallback' as const;

  private readonly hostEl: HTMLElement;
  private rafId: number | null = null;
  private active = false;
  private currentFromNode: HTMLCanvasElement | null = null;
  private currentToNode: HTMLCanvasElement | null = null;
  private currentTargetSample: ParticleSampleData | null = null;
  private startTime = 0;
  private durationMs = 320;
  private progress = 0;
  private onCompleteCb: (() => void) | null = null;

  constructor(hostEl: HTMLElement) {
    this.hostEl = hostEl;
  }

  public get isTransitioning(): boolean {
    return this.active;
  }

  public transition(
    from: ParticleSampleData,
    to: ParticleSampleData,
    options: TransitionOptions,
    onComplete: () => void,
  ): void {
    this.cancel();
    this.startFade(this.cloneToCanvas(from.previewElement), to, Math.min(options.durationMs * 0.42, 380), onComplete);
  }

  public interruptTo(
    newTarget: ParticleSampleData,
    options: TransitionOptions,
    onComplete: () => void,
  ): void {
    // 將目前混合中的視覺快照合併至單張畫布，立即平順轉向新目標頁
    const snapshot = this.captureBlendedFrame();
    this.stopRaf();
    this.clearNodes();
    const fastDuration = Math.min(options.durationMs * 0.3, 240);
    this.startFade(snapshot, newTarget, fastDuration, onComplete);
  }

  public cancel(): void {
    this.stopRaf();
    this.clearNodes();
    this.active = false;
    this.progress = 0;
    this.currentTargetSample = null;
    this.onCompleteCb = null;
  }

  public resize(_width: number, _height: number, _pixelRatio: number): void {
    // CSS object-fit: contain 會自動隨舞台尺寸等比縮放
  }

  public dispose(): void {
    this.cancel();
  }

  private startFade(
    fromCanvas: HTMLCanvasElement,
    to: ParticleSampleData,
    durationMs: number,
    onComplete: () => void,
  ): void {
    const toCanvas = this.cloneToCanvas(to.previewElement);
    fromCanvas.className = 'css-fade-frame';
    toCanvas.className = 'css-fade-frame';
    fromCanvas.style.opacity = '1';
    toCanvas.style.opacity = '0';

    this.hostEl.appendChild(fromCanvas);
    this.hostEl.appendChild(toCanvas);

    this.currentFromNode = fromCanvas;
    this.currentToNode = toCanvas;
    this.currentTargetSample = to;
    this.durationMs = Math.max(120, durationMs);
    this.startTime = performance.now();
    this.progress = 0;
    this.active = true;
    this.onCompleteCb = onComplete;

    this.rafId = requestAnimationFrame(this.tick);
  }

  private readonly tick = (now: number): void => {
    if (!this.active) return;

    const rawT = Math.min(1, (now - this.startTime) / this.durationMs);
    // Smooth cubic ease-out
    const eased = 1 - Math.pow(1 - rawT, 3);
    this.progress = eased;

    if (this.currentToNode) {
      this.currentToNode.style.opacity = eased.toFixed(4);
    }

    if (rawT >= 1) {
      const done = this.onCompleteCb;
      this.cancel();
      done?.();
      return;
    }

    this.rafId = requestAnimationFrame(this.tick);
  };

  private captureBlendedFrame(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    const base = this.currentToNode ?? this.currentFromNode ?? this.currentTargetSample?.previewElement;
    const w = base ? ('naturalWidth' in base ? base.naturalWidth : base.width) || 1920 : 1920;
    const h = base ? ('naturalHeight' in base ? base.naturalHeight : base.height) || 1080 : 1080;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      if (this.currentFromNode) {
        ctx.globalAlpha = 1;
        ctx.drawImage(this.currentFromNode, 0, 0, w, h);
      }
      if (this.currentToNode) {
        ctx.globalAlpha = Math.max(0, Math.min(1, this.progress));
        ctx.drawImage(this.currentToNode, 0, 0, w, h);
      }
      ctx.globalAlpha = 1;
    }
    return canvas;
  }

  private cloneToCanvas(source: HTMLCanvasElement | HTMLImageElement): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    const w = ('naturalWidth' in source ? source.naturalWidth : source.width) || 1920;
    const h = ('naturalHeight' in source ? source.naturalHeight : source.height) || 1080;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(source, 0, 0, w, h);
    }
    return canvas;
  }

  private stopRaf(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private clearNodes(): void {
    this.currentFromNode?.remove();
    this.currentToNode?.remove();
    this.currentFromNode = null;
    this.currentToNode = null;
  }
}
