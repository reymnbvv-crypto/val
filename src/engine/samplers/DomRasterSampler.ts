import * as THREE from 'three';
import { domToCanvas } from 'modern-screenshot';
import type {
  ISlideSampler,
  LiveSlideController,
  ParticleSampleData,
  SlideDescriptor,
  SlideKind,
} from '../../types/presentation';
import { extractDominantBorderColor } from './BaseSampler';

const TARGET_WIDTH = 1920;
const TARGET_HEIGHT = 1080;

/**
 * 互動式 HTML / DOM 投影片取樣器（DomRasterSampler）：
 * - 靜止放映時掛載真實可點擊、可拖拉滑桿的原生 HTML 互動層（標記 data-interactive="true" 防誤翻頁）
 * - 預載時與使用者互動後透過本機打包之 `modern-screenshot` 離屏光柵化為 1920×1080 GPU Texture，
 *   轉場瞬間零延遲由 WebGL 粒子層接管，結束後恢復真實 DOM 互動。
 */
export class DomRasterSampler implements ISlideSampler {
  public readonly supportedKinds: readonly SlideKind[] = ['html'];

  public async sample(slide: SlideDescriptor): Promise<ParticleSampleData> {
    const domNode = await this.resolveDomNode(slide);

    const previewCanvas = document.createElement('canvas');
    previewCanvas.width = TARGET_WIDTH;
    previewCanvas.height = TARGET_HEIGHT;

    const texture = new THREE.CanvasTexture(previewCanvas);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.NoColorSpace;

    // 建立離屏 1920×1080 容器預先光柵化一次
    const offscreenHost = document.createElement('div');
    offscreenHost.style.cssText =
      'position:fixed;left:-9999px;top:0;width:1920px;height:1080px;overflow:hidden;pointer-events:none;';
    const wrapper = document.createElement('div');
    wrapper.className = 'html-slide-stage';
    wrapper.appendChild(domNode);
    offscreenHost.appendChild(wrapper);
    document.body.appendChild(offscreenHost);

    const rasterizeNow = async (): Promise<void> => {
      try {
        const captured = await domToCanvas(wrapper, {
          width: TARGET_WIDTH,
          height: TARGET_HEIGHT,
          scale: 1,
          backgroundColor: '#0e131a',
        });
        const ctx = previewCanvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, TARGET_WIDTH, TARGET_HEIGHT);
          ctx.drawImage(captured, 0, 0, TARGET_WIDTH, TARGET_HEIGHT);
        }
      } catch {
        // 若受限環境不允許 foreignObject，退回簡潔標示畫布確保不中斷放映
        this.drawFallbackSnapshot(previewCanvas, slide.title ?? '互動 HTML 投影片');
      }
      sampleData.dominantBgColor = extractDominantBorderColor(previewCanvas);
      texture.needsUpdate = true;
    };

    const sampleData: ParticleSampleData = {
      texture,
      salienceTexture: null,
      dominantBgColor: { r: 0.055, g: 0.075, b: 0.1 },
      aspectRatio: TARGET_WIDTH / TARGET_HEIGHT,
      sourceWidth: TARGET_WIDTH,
      sourceHeight: TARGET_HEIGHT,
      previewElement: previewCanvas,
      dispose: () => {
        if (refreshTimer !== null) window.clearTimeout(refreshTimer);
        resizeObserver?.disconnect();
        offscreenHost.remove();
        texture.dispose();
      },
    };

    await rasterizeNow();
    offscreenHost.remove();

    let refreshTimer: number | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let mountedScaler: HTMLDivElement | null = null;

    const scheduleSnapshot = (): void => {
      if (refreshTimer !== null) window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        refreshTimer = null;
        void rasterizeNow();
      }, 220);
    };

    const onInteract = (): void => {
      scheduleSnapshot();
    };

    const liveController: LiveSlideController = {
      mount: (containerEl) => {
        const scaler = document.createElement('div');
        scaler.className = 'html-slide-scaler';
        scaler.appendChild(wrapper);
        mountedScaler = scaler;

        const syncScale = (): void => {
          const rect = containerEl.getBoundingClientRect();
          const scale = Math.min(rect.width / TARGET_WIDTH, rect.height / TARGET_HEIGHT);
          wrapper.style.transform = `scale(${Math.max(0.1, scale)})`;
        };

        containerEl.replaceChildren(scaler);
        syncScale();

        resizeObserver?.disconnect();
        resizeObserver = new ResizeObserver(syncScale);
        resizeObserver.observe(containerEl);

        wrapper.addEventListener('click', onInteract, true);
        wrapper.addEventListener('input', onInteract, true);
        wrapper.addEventListener('change', onInteract, true);
      },
      unmount: () => {
        wrapper.removeEventListener('click', onInteract, true);
        wrapper.removeEventListener('input', onInteract, true);
        wrapper.removeEventListener('change', onInteract, true);
        resizeObserver?.disconnect();
        resizeObserver = null;
        mountedScaler?.remove();
        mountedScaler = null;
      },
      captureLiveFrame: () => {
        // 互動期間已自動排程更新最新貼圖，這裡確保最新畫布送出
        texture.needsUpdate = true;
      },
    };

    sampleData.liveController = liveController;
    return sampleData;
  }

  private async resolveDomNode(slide: SlideDescriptor): Promise<HTMLElement> {
    if (slide.htmlFactory) {
      return slide.htmlFactory();
    }
    if (slide.htmlElement) {
      return slide.htmlElement;
    }
    if (slide.src) {
      const res = await fetch(slide.src, { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`無法載入 HTML 投影片：${slide.src}`);
      }
      const htmlText = await res.text();
      const box = document.createElement('div');
      box.style.width = '100%';
      box.style.height = '100%';
      box.innerHTML = htmlText;
      return box;
    }
    throw new Error(`HTML 投影片 ${slide.id} 缺少 htmlFactory、htmlElement 或 src`);
  }

  private drawFallbackSnapshot(canvas: HTMLCanvasElement, title: string): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#0e131a';
    ctx.fillRect(0, 0, TARGET_WIDTH, TARGET_HEIGHT);
    ctx.fillStyle = '#f4f2ec';
    ctx.font = '700 64px "PingFang TC", "Noto Sans TC", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, TARGET_WIDTH / 2, TARGET_HEIGHT / 2);
    ctx.textAlign = 'left';
  }
}
