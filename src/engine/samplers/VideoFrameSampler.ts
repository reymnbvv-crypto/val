import * as THREE from 'three';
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
const PRELOAD_TIMEOUT_MS = 4500;

export interface VideoSamplerHooks {
  onAutoplayMutedFallback?(title?: string): void;
  onVideoPausedReady?(title?: string): void;
}

/**
 * 真實影片投影片取樣器（VideoFrameSampler，支援 .mp4 / .webm）：
 * - 預載時自動解碼首幀（預設 0.15s，避開 0.0s 黑幀）為 1920×1080 GPU Texture 供粒子進場凝聚
 * - 進頁依設定自動播放（`autoplay` 預設 true，可單支或全場自訂為 false）
 * - 遇瀏覽器自動播放出聲限制時，自動降級為靜音播放並通知提示按 U 開聲，絕不卡住
 * - 離開頁面瞬間即時抓取當前播放影格送入 WebGL 粒子場，同時停止音訊防止漏音
 * - 開啟黑／白幕（B/W）時自動暫停，解除後恢復播放
 */
export class VideoFrameSampler implements ISlideSampler {
  public readonly supportedKinds: readonly SlideKind[] = ['video'];
  private readonly hooks: VideoSamplerHooks;

  constructor(hooks: VideoSamplerHooks = {}) {
    this.hooks = hooks;
  }

  public async sample(slide: SlideDescriptor): Promise<ParticleSampleData> {
    if (!slide.src) {
      throw new Error(`影片投影片 ${slide.id} 缺少來源路徑 src`);
    }

    const opts = slide.videoOptions ?? {};
    const autoplay = opts.autoplay ?? true;
    const loop = opts.loop ?? false;
    const defaultMuted = opts.muted ?? false;
    const posterTimeSec = Math.max(0, opts.posterTimeSec ?? 0.15);

    const video = document.createElement('video');
    video.src = slide.src;
    video.preload = 'auto';
    video.playsInline = true;
    video.loop = loop;
    video.muted = true; // 預載解碼首幀階段先靜音避免干擾
    video.crossOrigin = 'anonymous';
    video.className = 'slide-visual video-slide-visual';

    const previewCanvas = document.createElement('canvas');
    previewCanvas.width = TARGET_WIDTH;
    previewCanvas.height = TARGET_HEIGHT;
    const previewCtx = previewCanvas.getContext('2d');

    await this.waitForVideoPosterFrame(video, posterTimeSec);
    this.drawVideoToCanvas(video, previewCanvas, previewCtx, slide.title ?? '影片投影片');

    const dominantBgColor = extractDominantBorderColor(previewCanvas);
    const texture = new THREE.CanvasTexture(previewCanvas);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.NoColorSpace;
    texture.needsUpdate = true;

    let mounted = false;
    let wasPlayingBeforeCurtain = false;

    const sampleData: ParticleSampleData = {
      texture,
      salienceTexture: null,
      dominantBgColor,
      aspectRatio: TARGET_WIDTH / TARGET_HEIGHT,
      sourceWidth: TARGET_WIDTH,
      sourceHeight: TARGET_HEIGHT,
      previewElement: previewCanvas,
      dispose: () => {
        mounted = false;
        video.pause();
        video.removeAttribute('src');
        video.load();
        video.remove();
        texture.dispose();
      },
    };

    const startPlayback = (): void => {
      video.muted = defaultMuted;
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          if (!mounted) return;
          // 瀏覽器阻擋有聲自動播放時，自動改為靜音開播並提示按 U 開啟聲音
          video.muted = true;
          video.play().catch(() => {});
          this.hooks.onAutoplayMutedFallback?.(slide.title);
        });
      }
    };

    const liveController: LiveSlideController = {
      mount: (containerEl) => {
        mounted = true;
        wasPlayingBeforeCurtain = false;
        video.loop = loop;
        video.muted = defaultMuted;
        containerEl.replaceChildren(video);

        // 切入時重置至起始點（若非自動播放則停在 posterTimeSec 視覺畫面待命）
        const startPos = autoplay ? 0 : this.clampSeekTime(video, posterTimeSec);
        try {
          video.currentTime = startPos;
        } catch {
          // 尚未可 seek 時略過
        }

        if (autoplay) {
          startPlayback();
        } else {
          video.pause();
          this.hooks.onVideoPausedReady?.(slide.title);
        }
      },
      unmount: () => {
        mounted = false;
        wasPlayingBeforeCurtain = false;
        video.pause();
        video.remove();
      },
      togglePause: () => {
        if (video.paused || video.ended) {
          if (video.ended) {
            try {
              video.currentTime = 0;
            } catch {
              // ignore
            }
          }
          video.play().catch(() => {
            video.muted = true;
            video.play().catch(() => {});
          });
          return false;
        }
        video.pause();
        return true;
      },
      restart: () => {
        try {
          video.currentTime = 0;
        } catch {
          // ignore
        }
        startPlayback();
      },
      toggleMute: () => {
        video.muted = !video.muted;
        return video.muted;
      },
      pauseForCurtain: () => {
        wasPlayingBeforeCurtain = !video.paused && !video.ended;
        if (wasPlayingBeforeCurtain) {
          video.pause();
        }
      },
      resumeFromCurtain: () => {
        if (mounted && wasPlayingBeforeCurtain) {
          wasPlayingBeforeCurtain = false;
          video.play().catch(() => {});
        }
      },
      captureLiveFrame: () => {
        // 退場瞬間把影片當下播放影格抓進 Canvas 並同步 GPU Texture，同時暫停防漏音
        this.drawVideoToCanvas(video, previewCanvas, previewCtx, slide.title ?? '影片投影片');
        sampleData.dominantBgColor = extractDominantBorderColor(previewCanvas);
        texture.needsUpdate = true;
        video.pause();
      },
    };

    sampleData.liveController = liveController;
    return sampleData;
  }

  private async waitForVideoPosterFrame(
    video: HTMLVideoElement,
    posterTimeSec: number,
  ): Promise<void> {
    await new Promise<void>((resolve) => {
      let settled = false;
      const done = (): void => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        video.removeEventListener('loadeddata', onLoadedData);
        video.removeEventListener('seeked', onSeeked);
        video.removeEventListener('error', done);
        resolve();
      };

      const onSeeked = (): void => {
        done();
      };

      const onLoadedData = (): void => {
        const seekTarget = this.clampSeekTime(video, posterTimeSec);
        if (seekTarget > 0.02 && Math.abs(video.currentTime - seekTarget) > 0.02) {
          video.addEventListener('seeked', onSeeked, { once: true });
          try {
            video.currentTime = seekTarget;
          } catch {
            done();
          }
        } else {
          done();
        }
      };

      const timer = window.setTimeout(done, PRELOAD_TIMEOUT_MS);
      video.addEventListener('loadeddata', onLoadedData, { once: true });
      video.addEventListener('error', done, { once: true });
      video.load();
    });
  }

  private clampSeekTime(video: HTMLVideoElement, requestedSec: number): number {
    if (!Number.isFinite(video.duration) || video.duration <= 0) {
      return 0;
    }
    if (video.duration <= 0.3) {
      return 0;
    }
    return Math.min(requestedSec, Math.max(0, video.duration - 0.1));
  }

  private drawVideoToCanvas(
    video: HTMLVideoElement,
    _canvas: HTMLCanvasElement,
    ctx: CanvasRenderingContext2D | null,
    fallbackTitle: string,
  ): void {
    if (!ctx) return;

    ctx.fillStyle = '#090b0e';
    ctx.fillRect(0, 0, TARGET_WIDTH, TARGET_HEIGHT);

    if (video.videoWidth > 0 && video.videoHeight > 0 && video.readyState >= 2) {
      const scale = Math.min(TARGET_WIDTH / video.videoWidth, TARGET_HEIGHT / video.videoHeight);
      const drawW = Math.round(video.videoWidth * scale);
      const drawH = Math.round(video.videoHeight * scale);
      const offsetX = Math.round((TARGET_WIDTH - drawW) / 2);
      const offsetY = Math.round((TARGET_HEIGHT - drawH) / 2);
      ctx.drawImage(video, offsetX, offsetY, drawW, drawH);
      return;
    }

    ctx.fillStyle = '#f4f2ec';
    ctx.font = '700 54px "PingFang TC", "Noto Sans TC", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(fallbackTitle, TARGET_WIDTH / 2, TARGET_HEIGHT / 2);
    ctx.textAlign = 'left';
  }
}
