import {
  PRESET_LIST,
  PRESET_MAP,
  QUALITY_CONFIGS,
  QUALITY_ORDER,
  type LiveSlideController,
  type ParticleSampleData,
  type PresentationState,
  type QualityLevel,
  type SlideDescriptor,
  type TransitionPresetId,
} from '../types/presentation';
import { StageViewport } from './StageViewport';
import { SlideDeckManager, type ResolvedDeck } from './SlideDeckManager';
import { InputController } from '../input/InputController';
import { ScreenCurtain } from '../ui/ScreenCurtain';
import { PresentationHud } from '../ui/PresentationHud';
import { ImageGuide } from '../ui/ImageGuide';
import { DropzoneOverlay } from '../ui/DropzoneOverlay';
import { ParticleTransitionManager } from '../engine/ParticleTransitionManager';
import { PdfSlideSampler } from '../engine/samplers/PdfSlideSampler';
import { CodeClipSampler } from '../engine/samplers/CodeClipSampler';
import { VideoFrameSampler } from '../engine/samplers/VideoFrameSampler';
import { DomRasterSampler } from '../engine/samplers/DomRasterSampler';
import { VectorPathSampler } from '../engine/samplers/VectorPathSampler';
import { MeshSurfaceSamplerAdapter } from '../engine/samplers/MeshSurfaceSamplerAdapter';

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
 * 管理簡報狀態機、16:9 舞台、多場次與離線 PDF／程式碼短片／HTML／SVG／3D 預載、輸入控制、粒子轉場調度與緊急降級切換。
 */
export class PresentationApp {
  private readonly dom: AppDomRefs;
  private readonly viewport: StageViewport;
  private readonly curtain: ScreenCurtain;
  private readonly hud: PresentationHud;
  private imageGuide?: ImageGuide;
  private readonly dropzone: DropzoneOverlay;
  private readonly input: InputController;
  private readonly pdfSampler: PdfSlideSampler;
  private readonly codeClipSampler: CodeClipSampler;
  private readonly deckManager: SlideDeckManager;
  private readonly transitionManager: ParticleTransitionManager;

  private slides: SlideDescriptor[] = [];
  private samples: ParticleSampleData[] = [];
  private activeLiveController: LiveSlideController | null = null;
  private activeDeckId: string | null = null;
  private state: PresentationState;
  private targetIndex = 0;

  constructor(dom: AppDomRefs) {
    this.dom = dom;
    this.viewport = new StageViewport(dom.letterboxEl, dom.stageEl);
    this.curtain = new ScreenCurtain(dom.curtainEl);
    this.pdfSampler = new PdfSlideSampler();
    this.codeClipSampler = new CodeClipSampler();
    this.deckManager = new SlideDeckManager(this.pdfSampler);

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
      deckTitle: '粒子轉場簡報系統',
    };

    this.hud = new PresentationHud(dom.hudRootEl, {
      onPrev: () => this.prevSlide(),
      onNext: () => this.nextSlide(),
      onSelectPreset: (preset) => this.setPreset(preset),
      onCycleQuality: () => this.cycleQuality(),
      onToggleFallback: () => this.toggleFallbackMode(),
      onToggleCurtain: (mode) => this.toggleCurtain(mode),
      onToggleFullscreen: () => this.toggleFullscreen(),
      onRequestImport: () => this.dropzone.openModal(),
    });

    this.dropzone = new DropzoneOverlay(dom.hudRootEl, {
      onImportFiles: async (files) => {
        await this.handleLocalImport(files);
      },
      onSelectDeck: async (deckId) => {
        await this.handleSelectDeck(deckId);
      },
      onReturnToLauncher: async () => {
        await this.enterLauncherMode();
      },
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
    this.transitionManager.registerSampler(this.pdfSampler);
    this.transitionManager.registerSampler(this.codeClipSampler);
    this.transitionManager.registerSampler(
      new VideoFrameSampler({
        onAutoplayMutedFallback: () => {
          this.hud.showToast('瀏覽器限制自動出聲，已靜音播放（按 U 開啟聲音）', 'warn');
        },
        onVideoPausedReady: () => {
          this.hud.showToast('影片已就緒，按 P 開始播放');
        },
      }),
    );
    this.transitionManager.registerSampler(new DomRasterSampler());
    this.transitionManager.registerSampler(new VectorPathSampler());
    this.transitionManager.registerSampler(new MeshSurfaceSamplerAdapter());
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
        if (this.slides.length > 0) {
          this.hud.showToast(pinned ? '已釘選底部控制列（按 H 隱藏）' : '已隱藏控制列');
        }
      },
      openImport: () => this.dropzone.openModal(),
      toggleClipPause: () => this.toggleActiveClipPause(),
      restartClip: () => this.restartActiveClip(),
      toggleClipMute: () => this.toggleActiveClipMute(),
      onJumpBufferChange: (buffer) => {
        this.state.jumpBuffer = buffer;
        this.syncHud();
      },
      getTotalSlides: () => this.slides.length,
      isCurtainActive: () => this.curtain.getMode() !== 'none',
      isModalOpen: () => this.isOverlayOpen(),
    });

    this.viewport.subscribe((metrics) => {
      this.transitionManager.resize(metrics.cssWidth, metrics.cssHeight, metrics.pixelRatio);
    });

    document.addEventListener('fullscreenchange', this.handleFullscreenChange);
  }

  public async boot(): Promise<void> {
    this.state.status = 'loading';
    try {
      const deck = await this.deckManager.loadInitialDeck();
      if (deck) {
        await this.loadResolvedDeck(deck, true, true);
        return;
      }
      await this.enterLauncherMode();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '載入指定簡報失敗';
      this.hud.showToast(`${msg}，已返回首頁大廳`, 'warn');
      await this.enterLauncherMode();
    }
  }

  public async enterLauncherMode(): Promise<void> {
    this.imageGuide?.dispose();
    this.imageGuide = undefined;
    this.transitionManager.cancel();
    this.unmountActiveLiveSlide();
    this.dom.slideLayerEl.classList.remove('is-masked');
    this.dom.slideLayerEl.replaceChildren();
    this.disposeSamples();
    await this.deckManager.releaseActiveResources();

    if (this.curtain.clear()) {
      this.state.curtain = 'none';
    }

    this.slides = [];
    this.activeDeckId = null;
    this.targetIndex = 0;
    this.state.status = 'idle';
    this.state.currentIndex = 0;
    this.state.totalSlides = 0;
    this.state.jumpBuffer = '';
    this.state.deckTitle = '粒子轉場簡報系統';

    this.hud.setDeckActive(false);
    this.syncHud();
    this.syncUrl(null, null);
    this.dropzone.setCatalog(this.deckManager.getCatalog(), null);
    this.dropzone.openLauncher();
  }

  public async loadDeck(
    slides: SlideDescriptor[],
    deckTitle: string,
    showProgress = false,
    respectUrlHash = false,
  ): Promise<void> {
    this.transitionManager.cancel();
    this.unmountActiveLiveSlide();
    this.dom.slideLayerEl.classList.remove('is-masked');
    this.disposeSamples();

    this.state.status = 'loading';
    this.slides = slides;
    const sampled: ParticleSampleData[] = [];

    try {
      if (showProgress) {
        this.dropzone.showLoading(`正在預載「${deckTitle}」並上傳 GPU 貼圖…`, 0, slides.length);
      }

      for (let i = 0; i < slides.length; i++) {
        sampled.push(await this.transitionManager.sampleSlide(slides[i]));
        if (showProgress) {
          this.dropzone.showLoading(
            `正在預載「${deckTitle}」並上傳 GPU 貼圖…`,
            i + 1,
            slides.length,
          );
          // 讓瀏覽器繪製進度條更新，避免大型 PDF 預載時畫面凍結
          await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        }
      }
    } finally {
      if (showProgress) {
        this.dropzone.hideLoading();
      }
    }

    this.samples = sampled;
    this.state.totalSlides = slides.length;
    this.state.deckTitle = deckTitle;

    const initialIdx = respectUrlHash ? this.input.readInitialSlideIndex(slides.length) : 0;
    this.state.currentIndex = initialIdx;
    this.targetIndex = initialIdx;
    this.state.status = 'presenting';

    this.hud.setDeckActive(true);
    this.dropzone.forceClose();
    this.imageGuide?.dispose();
    this.imageGuide = undefined;
    if (slides.some((s) => s.guide) && slides.every((s) => s.kind === 'image' && s.src)) {
      this.imageGuide = new ImageGuide(this.dom.appShellEl, slides, {
        goTo: (index) => this.goToSlide(index),
        fullscreen: () => this.toggleFullscreen(),
        settings: () => this.hud.togglePinnedDock(),
        blocked: () => this.isOverlayOpen() || this.curtain.getMode() !== 'none',
      }, deckTitle);
      this.viewport.forceUpdate();
    }
    this.renderStaticSlide(initialIdx);
    this.syncUrl(this.activeDeckId, initialIdx);
    this.syncHud();
  }

  private async loadResolvedDeck(
    deck: ResolvedDeck,
    showProgress: boolean,
    respectUrlHash = false,
  ): Promise<void> {
    if (deck.defaultPreset && PRESET_MAP[deck.defaultPreset]) {
      this.state.preset = deck.defaultPreset;
    }
    this.activeDeckId = deck.deckId ?? null;
    this.dropzone.setCatalog(this.deckManager.getCatalog(), this.activeDeckId);
    await this.loadDeck(deck.slides, deck.title, showProgress, respectUrlHash);
  }

  private async handleSelectDeck(deckId: string): Promise<void> {
    try {
      this.dropzone.showLoading('正在載入所選簡報…', 0, 0);
      const deck = await this.deckManager.loadDeckById(deckId);
      if (!deck) {
        this.dropzone.hideLoading();
        if (this.slides.length === 0) this.dropzone.openLauncher();
        return;
      }
      await this.loadResolvedDeck(deck, true, false);
      this.hud.showToast(`已載入簡報：「${deck.title}」（共 ${deck.slides.length} 頁）`);
    } catch (err) {
      this.dropzone.hideLoading();
      const message = err instanceof Error ? err.message : '切換簡報失敗';
      this.hud.showToast(message, 'warn');
      if (this.slides.length === 0) {
        this.dropzone.openLauncher();
      }
    }
  }

  private async handleLocalImport(files: FileList | File[]): Promise<void> {
    try {
      this.dropzone.showLoading('正在解析簡報檔案…', 0, 0);
      const deck = await this.deckManager.importLocalFiles(files);
      await this.loadResolvedDeck(deck, true, false);
      this.hud.showToast(`已載入「${deck.title}」（共 ${deck.slides.length} 頁，全數預載完畢）`);
    } catch (err) {
      this.dropzone.hideLoading();
      const message = err instanceof Error ? err.message : '匯入簡報失敗，請確認檔案格式';
      this.hud.showToast(message, 'warn');
      if (this.slides.length === 0) {
        this.dropzone.openLauncher();
      }
    }
  }

  private syncUrl(deckId: string | null, zeroBasedIndex: number | null): void {
    const url = new URL(window.location.href);
    if (deckId) {
      url.searchParams.set('deck', deckId);
    } else {
      url.searchParams.delete('deck');
    }
    url.hash = zeroBasedIndex !== null ? `#${zeroBasedIndex + 1}` : '';
    const target = `${url.pathname}${url.search}${url.hash}`;
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (target !== current) {
      window.history.replaceState(null, '', target);
    }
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

    // 離開動態短片或互動頁的瞬間，即時擷取當下畫面送進 GPU 貼圖後暫停其迴圈
    if (!this.transitionManager.isTransitioning && fromSample.liveController) {
      void fromSample.liveController.captureLiveFrame();
    }
    this.unmountActiveLiveSlide();

    const targetSlide = this.slides[clamped];
    const preset =
      targetSlide.presetOverride && PRESET_MAP[targetSlide.presetOverride]
        ? targetSlide.presetOverride
        : this.state.preset;
    const durationMs = targetSlide.durationMsOverride ?? PRESET_MAP[preset].defaultDurationMs;

    this.targetIndex = clamped;
    this.imageGuide?.select(clamped);
    this.state.currentIndex = clamped;
    this.state.status = 'transitioning';
    this.input.syncHash(clamped);
    this.syncHud();

    // 隱藏底層靜態／互動畫面，改由頂層粒子畫布接管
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

  public toggleActiveClipPause(): void {
    if (!this.activeLiveController?.togglePause) return;
    const paused = this.activeLiveController.togglePause();
    this.hud.showToast(paused ? '已暫停播放（按 P 繼續）' : '已繼續播放');
  }

  public restartActiveClip(): void {
    if (!this.activeLiveController?.restart) return;
    this.activeLiveController.restart();
    this.hud.showToast('已重頭播放');
  }

  public toggleActiveClipMute(): void {
    if (!this.activeLiveController?.toggleMute) return;
    const muted = this.activeLiveController.toggleMute();
    this.hud.showToast(muted ? '影片已靜音（按 U 開啟聲音）' : '已開啟影片聲音');
  }

  public toggleCurtain(mode: 'black' | 'white'): void {
    const prev = this.curtain.getMode();
    const next = this.curtain.toggle(mode);
    this.state.curtain = next;
    if (prev === 'none' && next !== 'none') {
      this.activeLiveController?.pauseForCurtain?.();
    } else if (prev !== 'none' && next === 'none') {
      this.activeLiveController?.resumeFromCurtain?.();
    }
    this.syncHud();
  }

  private isOverlayOpen(): boolean {
    return !!this.imageGuide?.isOpen || this.hud.isHelpOpen() ||
      this.dropzone.isOpen() || this.hud.isPresetMenuOpen();
  }

  public clearCurtainOrModal(): boolean {
    if (this.imageGuide?.close()) return true;
    if (this.hud.closePresetMenu()) {
      return true;
    }
    if (this.dropzone.closeModal()) {
      return true;
    }
    if (this.hud.isHelpOpen()) {
      this.hud.setHelpOpen(false);
      return true;
    }
    if (this.curtain.clear()) {
      this.state.curtain = 'none';
      this.activeLiveController?.resumeFromCurtain?.();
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
    this.imageGuide?.dispose();
    document.removeEventListener('fullscreenchange', this.handleFullscreenChange);
    this.unmountActiveLiveSlide();
    this.input.dispose();
    this.viewport.dispose();
    this.dropzone.dispose();
    this.hud.dispose();
    this.transitionManager.dispose();
    void this.deckManager.dispose();
    this.disposeSamples();
  }

  private readonly handleFullscreenChange = (): void => {
    this.state.isFullscreen = Boolean(document.fullscreenElement);
    this.viewport.forceUpdate();
    this.syncHud();
  };

  private renderStaticSlide(index: number): void {
    this.unmountActiveLiveSlide();
    const sample = this.samples[index];
    if (!sample) return;

    if (sample.liveController) {
      this.activeLiveController = sample.liveController;
      sample.liveController.mount(this.dom.slideLayerEl);
      return;
    }

    const el = sample.previewElement;
    el.className = 'slide-visual';
    this.dom.slideLayerEl.replaceChildren(el);
    this.imageGuide?.select(index);
    this.imageGuide?.attachLinks(this.dom.slideLayerEl);
  }

  private unmountActiveLiveSlide(): void {
    if (this.activeLiveController) {
      this.activeLiveController.unmount();
      this.activeLiveController = null;
    }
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
