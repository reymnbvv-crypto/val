import type {
  ISlideSampler,
  ITransitionRenderer,
  ParticleSampleData,
  QualityLevel,
  RenderEngineMode,
  SlideDescriptor,
  TransitionOptions,
} from '../types/presentation';
import { SamplerRegistry } from './samplers/BaseSampler';
import { ImageTextureSampler } from './samplers/ImageTextureSampler';
import { CssFadeFallbackRenderer } from './renderers/CssFadeFallbackRenderer';
import { WebGLParticleRenderer } from './renderers/WebGLParticleRenderer';

export interface TransitionManagerHooks {
  onEngineModeAutoFallback?(reason: string): void;
  onLowFpsWarning?(avgFps: number): void;
}

/**
 * 統一粒子轉場調度中心（ParticleTransitionManager）：
 * - 將資料擷取器（SamplerRegistry）與渲染器（WebGL / CSS Fallback）完全解耦
 * - 提供統一介面 `transition(source, target, options)` 與 `interruptTo(newTarget, options)`
 * - 內建 KeyT 緊急降級切換與 WebGL Context Lost 自動降級保護
 */
export class ParticleTransitionManager {
  private readonly samplerRegistry = new SamplerRegistry();
  private readonly fallbackRenderer: CssFadeFallbackRenderer;
  private webglRenderer: WebGLParticleRenderer | null = null;
  private mode: RenderEngineMode = 'webgl';
  private quality: QualityLevel;
  private readonly hooks: TransitionManagerHooks;
  private lastViewport = { width: 1280, height: 720, pixelRatio: 1 };

  constructor(
    transitionLayerEl: HTMLElement,
    initialQuality: QualityLevel = 'high',
    hooks: TransitionManagerHooks = {},
  ) {
    this.quality = initialQuality;
    this.hooks = hooks;

    // 預設註冊圖片／Canvas 取樣器，Phase 3/4 可動態擴充 PDF、影片、DOM、SVG、3D 取樣器
    this.samplerRegistry.register(new ImageTextureSampler());

    this.fallbackRenderer = new CssFadeFallbackRenderer(transitionLayerEl);

    try {
      this.webglRenderer = new WebGLParticleRenderer(transitionLayerEl, initialQuality, {
        onContextLost: () => {
          this.mode = 'fallback';
          this.hooks.onEngineModeAutoFallback?.('GPU 環境意外中斷，已自動切換為安全淡入淡出模式');
        },
        onLowFpsDetected: (avgFps) => {
          this.hooks.onLowFpsWarning?.(avgFps);
        },
      });
      this.mode = 'webgl';
    } catch {
      this.webglRenderer = null;
      this.mode = 'fallback';
      this.hooks.onEngineModeAutoFallback?.('此裝置不支援 WebGL 粒子引擎，已自動啟用淡入淡出模式');
    }
  }

  public registerSampler(sampler: ISlideSampler): void {
    this.samplerRegistry.register(sampler);
  }

  public async sampleSlide(slide: SlideDescriptor): Promise<ParticleSampleData> {
    return this.samplerRegistry.sample(slide);
  }

  public getMode(): RenderEngineMode {
    return this.mode;
  }

  public isWebGLAvailable(): boolean {
    return this.webglRenderer !== null && !this.webglRenderer.isContextLost;
  }

  public get isTransitioning(): boolean {
    return this.getActiveRenderer().isTransitioning;
  }

  public setMode(nextMode: RenderEngineMode): RenderEngineMode {
    if (nextMode === 'webgl' && !this.isWebGLAvailable()) {
      this.mode = 'fallback';
      return this.mode;
    }

    if (nextMode !== this.mode) {
      this.getActiveRenderer().cancel();
      this.mode = nextMode;
    }
    return this.mode;
  }

  public toggleFallbackMode(): RenderEngineMode {
    if (this.mode === 'webgl') {
      return this.setMode('fallback');
    }
    return this.setMode('webgl');
  }

  public setQuality(nextQuality: QualityLevel): void {
    this.quality = nextQuality;
    if (this.webglRenderer) {
      this.webglRenderer.setQuality(nextQuality);
      this.webglRenderer.resize(
        this.lastViewport.width,
        this.lastViewport.height,
        this.lastViewport.pixelRatio,
      );
    }
  }

  public getQuality(): QualityLevel {
    return this.quality;
  }

  public transition(
    source: ParticleSampleData,
    target: ParticleSampleData,
    options: TransitionOptions,
    onComplete: () => void,
  ): void {
    this.getActiveRenderer().transition(source, target, options, onComplete);
  }

  public interruptTo(
    newTarget: ParticleSampleData,
    options: TransitionOptions,
    onComplete: () => void,
  ): void {
    this.getActiveRenderer().interruptTo(newTarget, options, onComplete);
  }

  public cancel(): void {
    this.webglRenderer?.cancel();
    this.fallbackRenderer.cancel();
  }

  public resize(width: number, height: number, pixelRatio: number): void {
    this.lastViewport = { width, height, pixelRatio };
    this.webglRenderer?.resize(width, height, pixelRatio);
    this.fallbackRenderer.resize(width, height, pixelRatio);
  }

  public dispose(): void {
    this.webglRenderer?.dispose();
    this.fallbackRenderer.dispose();
  }

  private getActiveRenderer(): ITransitionRenderer {
    if (this.mode === 'webgl' && this.webglRenderer && !this.webglRenderer.isContextLost) {
      return this.webglRenderer;
    }
    return this.fallbackRenderer;
  }
}
