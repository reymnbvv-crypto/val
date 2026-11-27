import * as THREE from 'three';
import type {
  ISlideSampler,
  LiveSlideController,
  ParticleSampleData,
  SlideDescriptor,
  SlideKind,
} from '../../types/presentation';
import {
  MotionClipRegistry,
  type IMotionClip,
  type StandaloneHtmlClipBridge,
} from '../../clips/MotionClip';
import { DataWaveClip } from '../../clips/builtins/DataWaveClip';
import { extractDominantBorderColor } from './BaseSampler';

const CLIP_WIDTH = 1920;
const CLIP_HEIGHT = 1080;

interface ClipWindow extends Window {
  __PRESENTATION_CLIP__?: StandaloneHtmlClipBridge;
}

/**
 * 程式碼生成短片取樣器（CodeClipSampler）：
 * 同時支援兩種 LLM 程式碼短片模式，且皆具備「離開瞬間即時擷取當前影格進 GPU 粒子場」能力：
 * 1. 內建／註冊之 TypeScript IMotionClip（透過 `clipId` 指定，直接繪製於 1920×1080 Canvas）
 * 2. 獨立同源 HTML 短片（透過 `src` 指定，例如 `./clips/neural-pulse.html`，放入 public/clips/ 免重編即可運作）
 */
export class CodeClipSampler implements ISlideSampler {
  public readonly supportedKinds: readonly SlideKind[] = ['clip'];
  public readonly registry = new MotionClipRegistry();

  constructor() {
    this.registry.register('data-wave', () => new DataWaveClip());
  }

  public async sample(slide: SlideDescriptor): Promise<ParticleSampleData> {
    if (slide.clipId) {
      const clip = this.registry.create(slide.clipId);
      if (!clip) {
        throw new Error(`找不到已註冊的程式碼短片 clipId="${slide.clipId}"`);
      }
      return this.sampleRegisteredClip(clip, slide);
    }

    if (slide.src) {
      return this.sampleStandaloneHtmlClip(slide.src, slide);
    }

    throw new Error(`短片投影片 ${slide.id} 必須提供 clipId 或 src`);
  }

  private async sampleRegisteredClip(
    clip: IMotionClip,
    slide: SlideDescriptor,
  ): Promise<ParticleSampleData> {
    const canvas = document.createElement('canvas');
    canvas.width = CLIP_WIDTH;
    canvas.height = CLIP_HEIGHT;

    await clip.mount(canvas, {
      width: CLIP_WIDTH,
      height: CLIP_HEIGHT,
      options: slide.clipOptions,
    });

    const posterTime = clip.posterTimeSec ?? 0.5;
    clip.render(posterTime, 0);

    const dominantBgColor = extractDominantBorderColor(canvas);
    const texture = this.createCanvasTexture(canvas);

    let rafId: number | null = null;
    let paused = false;
    let elapsed = 0;
    let lastTs = 0;
    let mounted = false;

    const tick = (now: number): void => {
      if (!mounted) return;
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      if (!paused) {
        elapsed += dt;
        clip.render(elapsed, dt);
      }
      rafId = requestAnimationFrame(tick);
    };

    const sampleData: ParticleSampleData = {
      texture,
      salienceTexture: null,
      dominantBgColor,
      aspectRatio: CLIP_WIDTH / CLIP_HEIGHT,
      sourceWidth: CLIP_WIDTH,
      sourceHeight: CLIP_HEIGHT,
      previewElement: canvas,
      dispose: () => {
        if (rafId !== null) cancelAnimationFrame(rafId);
        mounted = false;
        clip.dispose();
        texture.dispose();
      },
    };

    const liveController: LiveSlideController = {
      mount: (containerEl) => {
        canvas.className = 'slide-visual';
        containerEl.replaceChildren(canvas);
        mounted = true;
        paused = false;
        elapsed = 0;
        lastTs = performance.now();
        clip.reset?.();
        clip.render(0, 0);
        if (rafId !== null) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(tick);
      },
      unmount: () => {
        mounted = false;
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      },
      togglePause: () => {
        paused = !paused;
        lastTs = performance.now();
        return paused;
      },
      restart: () => {
        elapsed = 0;
        paused = false;
        lastTs = performance.now();
        clip.reset?.();
        clip.render(0, 0);
      },
      captureLiveFrame: () => {
        // Canvas 已即時存放最新畫面，只需更新背景主色並標記 GPU 貼圖重傳
        sampleData.dominantBgColor = extractDominantBorderColor(canvas);
        texture.needsUpdate = true;
      },
    };

    sampleData.liveController = liveController;
    return sampleData;
  }

  private async sampleStandaloneHtmlClip(
    src: string,
    slide: SlideDescriptor,
  ): Promise<ParticleSampleData> {
    const mirrorCanvas = document.createElement('canvas');
    mirrorCanvas.width = CLIP_WIDTH;
    mirrorCanvas.height = CLIP_HEIGHT;
    const mirrorCtx = mirrorCanvas.getContext('2d');

    // 先建立離屏同源 iframe 載入短片並擷取首幀
    const iframe = document.createElement('iframe');
    iframe.src = src;
    iframe.title = slide.title ?? 'HTML 程式碼短片';
    iframe.className = 'clip-iframe';
    iframe.setAttribute('loading', 'eager');

    const preloadHost = document.createElement('div');
    preloadHost.style.cssText =
      'position:fixed;left:-9999px;top:-9999px;width:960px;height:540px;opacity:0;pointer-events:none;';
    preloadHost.appendChild(iframe);
    document.body.appendChild(preloadHost);

    const copyFromIframe = (): boolean => {
      try {
        const win = iframe.contentWindow as ClipWindow | null;
        const doc = iframe.contentDocument;
        const sourceCanvas =
          win?.__PRESENTATION_CLIP__?.captureCanvas?.() ??
          (doc?.querySelector('canvas') as HTMLCanvasElement | null);
        if (sourceCanvas && mirrorCtx && sourceCanvas.width > 0 && sourceCanvas.height > 0) {
          mirrorCtx.clearRect(0, 0, CLIP_WIDTH, CLIP_HEIGHT);
          mirrorCtx.drawImage(sourceCanvas, 0, 0, CLIP_WIDTH, CLIP_HEIGHT);
          return true;
        }
      } catch {
        // 跨網域或尚未就緒時改以保留畫面
      }
      return false;
    };

    await new Promise<void>((resolve) => {
      const timer = window.setTimeout(resolve, 2400);
      iframe.addEventListener(
        'load',
        () => {
          window.setTimeout(() => {
            window.clearTimeout(timer);
            resolve();
          }, 120);
        },
        { once: true },
      );
    });

    const captured = copyFromIframe();
    if (!captured && mirrorCtx) {
      mirrorCtx.fillStyle = '#0d1218';
      mirrorCtx.fillRect(0, 0, CLIP_WIDTH, CLIP_HEIGHT);
    }

    // 釋放預載隱藏 iframe（進頁時再重新掛載乾淨播放）
    preloadHost.remove();

    const dominantBgColor = extractDominantBorderColor(mirrorCanvas);
    const texture = this.createCanvasTexture(mirrorCanvas);

    let activeIframe: HTMLIFrameElement | null = null;

    const sampleData: ParticleSampleData = {
      texture,
      salienceTexture: null,
      dominantBgColor,
      aspectRatio: CLIP_WIDTH / CLIP_HEIGHT,
      sourceWidth: CLIP_WIDTH,
      sourceHeight: CLIP_HEIGHT,
      previewElement: mirrorCanvas,
      dispose: () => {
        activeIframe?.remove();
        activeIframe = null;
        texture.dispose();
      },
    };

    const liveController: LiveSlideController = {
      mount: (containerEl) => {
        const liveIframe = document.createElement('iframe');
        liveIframe.src = src;
        liveIframe.title = slide.title ?? 'HTML 程式碼短片';
        liveIframe.className = 'clip-iframe';
        liveIframe.addEventListener(
          'load',
          () => {
            try {
              const win = liveIframe.contentWindow as ClipWindow | null;
              win?.__PRESENTATION_CLIP__?.restart?.();
            } catch {
              // 忽略跨網域例外
            }
          },
          { once: true },
        );
        activeIframe = liveIframe;
        containerEl.replaceChildren(liveIframe);
      },
      unmount: () => {
        activeIframe?.remove();
        activeIframe = null;
      },
      togglePause: () => {
        try {
          const win = activeIframe?.contentWindow as ClipWindow | null;
          return win?.__PRESENTATION_CLIP__?.togglePause?.() ?? false;
        } catch {
          return false;
        }
      },
      restart: () => {
        try {
          const win = activeIframe?.contentWindow as ClipWindow | null;
          if (win?.__PRESENTATION_CLIP__?.restart) {
            win.__PRESENTATION_CLIP__.restart();
          } else if (activeIframe) {
            activeIframe.src = src;
          }
        } catch {
          if (activeIframe) activeIframe.src = src;
        }
      },
      captureLiveFrame: () => {
        try {
          const win = activeIframe?.contentWindow as ClipWindow | null;
          const doc = activeIframe?.contentDocument;
          const sourceCanvas =
            win?.__PRESENTATION_CLIP__?.captureCanvas?.() ??
            (doc?.querySelector('canvas') as HTMLCanvasElement | null);
          if (sourceCanvas && mirrorCtx && sourceCanvas.width > 0 && sourceCanvas.height > 0) {
            mirrorCtx.clearRect(0, 0, CLIP_WIDTH, CLIP_HEIGHT);
            mirrorCtx.drawImage(sourceCanvas, 0, 0, CLIP_WIDTH, CLIP_HEIGHT);
            sampleData.dominantBgColor = extractDominantBorderColor(mirrorCanvas);
            texture.needsUpdate = true;
          }
        } catch {
          // 保留既有首幀貼圖
        }
      },
    };

    sampleData.liveController = liveController;
    return sampleData;
  }

  private createCanvasTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.NoColorSpace;
    texture.needsUpdate = true;
    return texture;
  }
}
