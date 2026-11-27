import {
  PRESET_LIST,
  PRESET_MAP,
  QUALITY_CONFIGS,
  QUALITY_ORDER,
  type ParticleSampleData,
  type PresentationState,
  type QualityLevel,
  type SlideDescriptor,
  type TransitionPresetId,
} from '../types/presentation';
import { createDemoSlides } from './DemoDeckGenerator';
import { StageViewport } from './StageViewport';
import { InputController } from '../input/InputController';
import { ScreenCurtain } from '../ui/ScreenCurtain';
import { PresentationHud } from '../ui/PresentationHud';
import { ParticleTransitionManager } from '../engine/ParticleTransitionManager';

interface AppDomRefs {
  appShellEl: HTMLElement;
  letterboxEl: HTMLElement;
  stageEl: HTMLElement;
  slideLayerEl: HTMLElement;
  transitionLayerEl: HTMLElement;
  curtainEl: HTMLElement;
  hudRootEl: HTMLElement;
}

/**
 * 簡報播放器主協調器：
 * 管理簡報狀態機、16:9 舞台、輸入控制、粒子轉場調度與緊急降級切換。
 */
export class PresentationApp {
  private readonly dom: AppDomRefs;
  private readonly viewport: StageViewport;
  private readonly curtain: ScreenCurtain;
  private readonly hud: PresentationHud;
  private readonly input: InputController;
  private readonly transitionManager: ParticleTransitionManager;

  private slides: SlideDescriptor[] = [];
  private samples: ParticleSampleData[] = [];
  private state: PresentationState;
  private targetIndex = 0;

  constructor(dom: AppDomRefs) {
    this.dom = dom;
    this.viewport = new StageViewport(dom.letterboxEl, dom.stageEl);
    this.curtain = new ScreenCurtain(dom.curtainEl);

    this.state = {
      status: 'idle',
      currentIndex: 0,
      totalSlides: 0,
      preset: 'sweep',
      quality: 'high',
      engineMode: 'webgl',
      curtain: 'none',
      isFullscreen: Boolean(document.fullscreenElement),
      jumpBuffer: '',
      deckTitle: '內建範例簡報',
    };

    this.hud = new PresentationHud(dom.hudRootEl, {
      onPrev: () => this.prevSlide(),
      onNext: () => this.nextSlide(),
      onSelectPreset: (preset) => this.setPreset(preset),
      onCycleQuality: () => this.cycleQuality(),
      onToggleFallback: () => this.toggleFallbackMode(),
      onToggleCurtain: (mode) => this.toggleCurtain(mode),
      onToggleFullscreen: () => this.toggleFullscreen(),
    });

    this.transitionManager = new ParticleTransitionManager(
      dom.transitionLayerEl,
      this.state.quality,
      {
        onEngineModeAutoFallback: (reason) => {
          this.state.engineMode = 'fallback';
          this.dom.slideLayerEl.classList.remove('is-masked');
          this.renderStaticSlide(this.state.currentIndex);
          this.state.status = 'presenting';
          this.syncHud();
          this.hud.showToast(reason, 'warn');
        },
        onLowFpsWarning: (avgFps) => {
          this.hud.showToast(
            `偵測到轉場約 ${avgFps} FPS，可按 Q 調降細緻度或按 T 切換輕量淡入`,
            'warn',
          );
        },
      },
    );
    this.state.engineMode = this.transitionManager.getMode();

    this.input = new InputController(dom.appShellEl, dom.stageEl, {
      nextSlide: (origin) => this.nextSlide(origin),
      prevSlide: (origin) => this.prevSlide(origin),
      goToSlide: (idx) => this.goToSlide(idx),
      goToFirst: () => this.goToSlide(0),
      goToLast: () => this.goToSlide(Math.max(0, this.slides.length - 1)),
      toggleBlackCurtain: () => this.toggleCurtain('black'),
      toggleWhiteCurtain: () => this.toggleCurtain('white'),
      clearCurtainOrModal: () => this.clearCurtainOrModal(),
      toggleFullscreen: () => this.toggleFullscreen(),
      enterFullscreen: () => this.enterFullscreen(),
      toggleFallbackMode: () => this.toggleFallbackMode(),
      cyclePreset: (step) => this.cyclePreset(step),
      cycleQuality: () => this.cycleQuality(),
      toggleHud: () => {
        const pinned = this.hud.togglePinnedDock();
        this.hud.showToast(pinned ? '已釘選底部控制列（按 H 隱藏）' : '已隱藏控制列');
      },
      onJumpBufferChange: (buffer) => {
        this.state.jumpBuffer = buffer;
        this.syncHud();
      },
      getTotalSlides: () => this.slides.length,
      isCurtainActive: () => this.curtain.getMode() !== 'none',
      isModalOpen: () => this.hud.isHelpOpen(),
    });

    this.viewport.subscribe((metrics) => {
      this.transitionManager.resize(metrics.cssWidth, metrics.cssHeight, metrics.pixelRatio);
    });

    document.addEventListener('fullscreenchange', this.handleFullscreenChange);
  }

  public async boot(): Promise<void> {
    this.state.status = 'loading';
    const demoSlides = createDemoSlides();
    await this.loadDeck(demoSlides, '內建範例簡報');
  }

  public async loadDeck(slides: SlideDescriptor[], deckTitle: string): Promise<void> {
    this.transitionManager.cancel();
    this.dom.slideLayerEl.classList.remove('is-masked');
    this.disposeSamples();

    this.slides = slides;
    const sampled: ParticleSampleData[] = [];
    for (const slide of slides) {
      sampled.push(await this.transitionManager.sampleSlide(slide));
    }
    this.samples = sampled;
    this.state.totalSlides = slides.length;
    this.state.deckTitle = deckTitle;

    const initialIdx = this.input.readInitialSlideIndex(slides.length);
    this.state.currentIndex = initialIdx;
    this.targetIndex = initialIdx;
    this.state.status = 'presenting';

    this.renderStaticSlide(initialIdx);
    this.input.syncHash(initialIdx);
    this.syncHud();
  }

  public nextSlide(origin?: { x: number; y: number }): void {
    const nextIdx = Math.min(this.slides.length - 1, this.targetIndex + 1);
    if (nextIdx !== this.targetIndex) {
      this.goToSlide(nextIdx, origin);
    }
  }

  public prevSlide(origin?: { x: number; y: number }): void {
    const prevIdx = Math.max(0, this.targetIndex - 1);
    if (prevIdx !== this.targetIndex) {
      this.goToSlide(prevIdx, origin);
    }
  }

  public goToSlide(nextIndex: number, origin?: { x: number; y: number }): void {
    if (this.slides.length === 0) return;
    const clamped = Math.max(0, Math.min(this.slides.length - 1, nextIndex));
    if (clamped === this.targetIndex && !this.transitionManager.isTransitioning) {
      return;
    }

    const direction: 1 | -1 = clamped >= this.targetIndex ? 1 : -1;
    const fromSample = this.samples[this.state.currentIndex];
    const toSample = this.samples[clamped];
    if (!fromSample || !toSample) return;

    const targetSlide = this.slides[clamped];
    const preset = targetSlide.presetOverride ?? this.state.preset;
    const durationMs = targetSlide.durationMsOverride ?? PRESET_MAP[preset].defaultDurationMs;

    this.targetIndex = clamped;
    this.state.currentIndex = clamped;
    this.state.status = 'transitioning';
    this.input.syncHash(clamped);
    this.syncHud();

    // 隱藏底層靜態畫面，改由頂層轉場畫布接管
    this.dom.slideLayerEl.classList.add('is-masked');

    const options = { preset, durationMs, direction, origin };
    const onComplete = (): void => {
      this.renderStaticSlide(clamped);
      this.dom.slideLayerEl.classList.remove('is-masked');
      this.state.status = 'presenting';
      this.syncHud();
    };

    if (this.transitionManager.isTransitioning) {
      this.transitionManager.interruptTo(toSample, options, onComplete);
    } else {
      this.transitionManager.transition(fromSample, toSample, options, onComplete);
    }
  }

  public setPreset(preset: TransitionPresetId): void {
    this.state.preset = preset;
    this.syncHud();
    this.hud.showToast(`轉場風格：${PRESET_MAP[preset].label}`);
  }

  public cyclePreset(step: 1 | -1): void {
    const idx = PRESET_LIST.findIndex((p) => p.id === this.state.preset);
    const nextIdx = (idx + step + PRESET_LIST.length) % PRESET_LIST.length;
    this.setPreset(PRESET_LIST[nextIdx].id);
  }

  public setQuality(quality: QualityLevel): void {
    this.state.quality = quality;
    const wasTransitioning = this.transitionManager.isTransitioning;
    this.transitionManager.setQuality(quality);
    if (wasTransitioning) {
      this.renderStaticSlide(this.state.currentIndex);
      this.dom.slideLayerEl.classList.remove('is-masked');
      this.state.status = 'presenting';
    }
    this.syncHud();
    const cfg = QUALITY_CONFIGS[quality];
    this.hud.showToast(`粒子細緻度：${cfg.label}（${cfg.particleCount.toLocaleString()} 顆）`);
  }

  public cycleQuality(): void {
    const idx = QUALITY_ORDER.indexOf(this.state.quality);
    const next = QUALITY_ORDER[(idx + 1) % QUALITY_ORDER.length];
    this.setQuality(next);
  }

  public toggleFallbackMode(): void {
    const wasTransitioning = this.transitionManager.isTransitioning;
    const nextMode = this.transitionManager.toggleFallbackMode();
    if (wasTransitioning) {
      this.renderStaticSlide(this.state.currentIndex);
      this.dom.slideLayerEl.classList.remove('is-masked');
      this.state.status = 'presenting';
    }
    this.state.engineMode = nextMode;
    this.syncHud();

    if (nextMode === 'fallback') {
      this.hud.showToast('已切換為緊急降級模式（輕量淡入淡出，按 T 恢復粒子）', 'warn');
    } else {
      this.hud.showToast('已恢復 WebGL 粒子轉場引擎');
    }
  }

  public toggleCurtain(mode: 'black' | 'white'): void {
    const next = this.curtain.toggle(mode);
    this.state.curtain = next;
    this.syncHud();
  }

  public clearCurtainOrModal(): boolean {
    if (this.hud.isHelpOpen()) {
      this.hud.setHelpOpen(false);
      return true;
    }
    if (this.curtain.clear()) {
      this.state.curtain = 'none';
      this.syncHud();
      return true;
    }
    return false;
  }

  public enterFullscreen(): void {
    if (document.fullscreenElement) return;
    document.documentElement.requestFullscreen?.().catch(() => {
      this.hud.showToast('瀏覽器已攔截自動全螢幕，請再按一次 F 或點擊全螢幕鈕', 'warn');
    });
  }

  public toggleFullscreen(): void {
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    } else {
      this.enterFullscreen();
    }
  }

  public dispose(): void {
    document.removeEventListener('fullscreenchange', this.handleFullscreenChange);
    this.input.dispose();
    this.viewport.dispose();
    this.hud.dispose();
    this.transitionManager.dispose();
    this.disposeSamples();
  }

  private readonly handleFullscreenChange = (): void => {
    this.state.isFullscreen = Boolean(document.fullscreenElement);
    this.viewport.forceUpdate();
    this.syncHud();
  };

  private renderStaticSlide(index: number): void {
    const sample = this.samples[index];
    if (!sample) return;

    const el = sample.previewElement;
    el.className = 'slide-visual';
    this.dom.slideLayerEl.replaceChildren(el);
  }

  private disposeSamples(): void {
    for (const sample of this.samples) {
      sample.dispose();
    }
    this.samples = [];
  }

  private syncHud(): void {
    this.hud.updateState(this.state);
  }
}
