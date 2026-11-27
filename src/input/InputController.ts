export interface InputActions {
  nextSlide(origin?: { x: number; y: number }): void;
  prevSlide(origin?: { x: number; y: number }): void;
  goToSlide(zeroBasedIndex: number): void;
  goToFirst(): void;
  goToLast(): void;
  toggleBlackCurtain(): void;
  toggleWhiteCurtain(): void;
  clearCurtainOrModal(): boolean;
  toggleFullscreen(): void;
  enterFullscreen(): void;
  toggleFallbackMode(): void;
  cyclePreset(step: 1 | -1): void;
  cycleQuality(): void;
  toggleHud(): void;
  openImport?(): void;
  toggleClipPause?(): void;
  restartClip?(): void;
  toggleClipMute?(): void;
  onJumpBufferChange(buffer: string): void;
  getTotalSlides(): number;
  isCurtainActive(): boolean;
  isModalOpen(): boolean;
}

const WHEEL_COOLDOWN_MS = 280;
const WHEEL_THRESHOLD = 28;
const JUMP_TIMEOUT_MS = 2500;
const CURSOR_HIDE_MS = 2200;

/**
 * 全域簡報操控與防誤觸引擎：
 * - 完整支援無線簡報筆（USB HID 模擬鍵盤）與主流簡報軟體快捷鍵
 * - 強制攔截 F5（轉為進入全螢幕）、Space、PageUp/Down、方向鍵與 Backspace 預設行為
 * - 滾輪與觸控板防連跳節流、數字鍵跳頁緩衝、URL Hash (#1) 雙向同步、靜止隱藏游標
 */
export class InputController {
  private readonly appShellEl: HTMLElement;
  private readonly stageEl: HTMLElement;
  private readonly actions: InputActions;

  private jumpBuffer = '';
  private jumpTimer: number | null = null;
  private lastWheelTrigger = 0;
  private wheelAccumulator = 0;
  private wheelResetTimer: number | null = null;
  private cursorTimer: number | null = null;
  private touchStartX = 0;
  private touchStartY = 0;
  private touchTracking = false;

  constructor(appShellEl: HTMLElement, stageEl: HTMLElement, actions: InputActions) {
    this.appShellEl = appShellEl;
    this.stageEl = stageEl;
    this.actions = actions;

    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('wheel', this.handleWheel, { passive: false });
    window.addEventListener('hashchange', this.handleHashChange);
    window.addEventListener('mousemove', this.handlePointerActivity, { passive: true });
    this.stageEl.addEventListener('click', this.handleStageClick);
    this.stageEl.addEventListener('touchstart', this.handleTouchStart, { passive: true });
    this.stageEl.addEventListener('touchend', this.handleTouchEnd, { passive: true });

    this.scheduleCursorHide();
  }

  public readInitialSlideIndex(totalSlides: number): number {
    const parsed = this.parseHashIndex();
    if (parsed === null) return 0;
    return Math.max(0, Math.min(totalSlides - 1, parsed));
  }

  public syncHash(zeroBasedIndex: number): void {
    const targetHash = `#${zeroBasedIndex + 1}`;
    if (window.location.hash !== targetHash) {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.search}${targetHash}`,
      );
    }
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('wheel', this.handleWheel);
    window.removeEventListener('hashchange', this.handleHashChange);
    window.removeEventListener('mousemove', this.handlePointerActivity);
    this.stageEl.removeEventListener('click', this.handleStageClick);
    this.stageEl.removeEventListener('touchstart', this.handleTouchStart);
    this.stageEl.removeEventListener('touchend', this.handleTouchEnd);

    this.clearJumpBuffer();
    if (this.wheelResetTimer !== null) window.clearTimeout(this.wheelResetTimer);
    if (this.cursorTimer !== null) window.clearTimeout(this.cursorTimer);
  }

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    // F5 經常為簡報筆「開始放映」鍵，無論何時都先攔截避免誤重新整理網頁
    if (e.key === 'F5' || e.code === 'F5') {
      e.preventDefault();
      this.actions.enterFullscreen();
      return;
    }

    if (this.isEditableTarget(e.target)) {
      return;
    }

    // Escape：優先關閉快捷鍵說明或黑／白幕；否則交由瀏覽器退出全螢幕
    if (e.key === 'Escape') {
      if (this.jumpBuffer.length > 0) {
        e.preventDefault();
        this.clearJumpBuffer();
        return;
      }
      if (this.actions.clearCurtainOrModal()) {
        e.preventDefault();
      }
      return;
    }

    if (e.ctrlKey || e.metaKey || e.altKey) {
      return;
    }

    // 說明彈窗開啟時不觸發翻頁
    if (this.actions.isModalOpen()) {
      return;
    }

    // 黑幕／白幕快捷鍵（即便已開幕也能切換或關閉）
    if (e.code === 'KeyB' || e.key === '.' || e.code === 'Period' || e.code === 'NumpadDecimal') {
      e.preventDefault();
      this.clearJumpBuffer();
      this.actions.toggleBlackCurtain();
      return;
    }

    if (e.code === 'KeyW' || e.key === ',' || e.code === 'Comma') {
      e.preventDefault();
      this.clearJumpBuffer();
      this.actions.toggleWhiteCurtain();
      return;
    }

    // 全螢幕切換
    if (e.code === 'KeyF') {
      e.preventDefault();
      this.actions.toggleFullscreen();
      return;
    }

    // 緊急降級切換（粒子 <-> 輕量淡入淡出）
    if (e.code === 'KeyT') {
      e.preventDefault();
      this.actions.toggleFallbackMode();
      return;
    }

    // 切換轉場預設風格
    if (e.code === 'BracketRight' || e.code === 'KeyM') {
      e.preventDefault();
      this.actions.cyclePreset(1);
      return;
    }
    if (e.code === 'BracketLeft') {
      e.preventDefault();
      this.actions.cyclePreset(-1);
      return;
    }

    // 切換粒子細緻度
    if (e.code === 'KeyQ') {
      e.preventDefault();
      this.actions.cycleQuality();
      return;
    }

    // 顯隱底部控制列
    if (e.code === 'KeyH') {
      e.preventDefault();
      this.actions.toggleHud();
      return;
    }

    // 開啟簡報選擇／匯入選單（英文字母 O）
    if (e.code === 'KeyO' && !this.actions.isCurtainActive()) {
      e.preventDefault();
      this.clearJumpBuffer();
      this.actions.openImport?.();
      return;
    }

    // 短片與影片控制：P 暫停續播、R 重頭播放、U 靜音開聲
    if (e.code === 'KeyP' && !this.actions.isCurtainActive()) {
      e.preventDefault();
      this.actions.toggleClipPause?.();
      return;
    }

    if (e.code === 'KeyR' && !this.actions.isCurtainActive()) {
      e.preventDefault();
      this.actions.restartClip?.();
      return;
    }

    if (e.code === 'KeyU' && !this.actions.isCurtainActive()) {
      e.preventDefault();
      this.actions.toggleClipMute?.();
      return;
    }

    // 黑白幕開啟時阻擋翻頁與跳頁，防止演講停頓期間誤翻
    if (this.actions.isCurtainActive()) {
      if (
        e.code === 'Space' ||
        e.code === 'ArrowRight' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'PageDown' ||
        e.code === 'PageUp'
      ) {
        e.preventDefault();
      }
      return;
    }

    // 數字 0：頁碼由 1 起算不會以 0 開頭；未在輸入頁碼時單按 0 開啟簡報選擇／匯入選單，接在 1–9 後則組合成 10、20 等頁碼
    const isZeroKey =
      e.key === '0' || (!e.shiftKey && (e.code === 'Digit0' || e.code === 'Numpad0'));
    if (isZeroKey) {
      e.preventDefault();
      if (this.jumpBuffer.length === 0) {
        this.actions.openImport?.();
      } else {
        this.appendJumpDigit('0');
      }
      return;
    }

    // 數字鍵 1–9 累積跳頁
    if (/^[1-9]$/.test(e.key)) {
      e.preventDefault();
      this.appendJumpDigit(e.key);
      return;
    }

    // Enter：若有數字緩衝則跳至該頁，否則視為下一頁
    if (e.key === 'Enter') {
      e.preventDefault();
      if (this.jumpBuffer.length > 0) {
        this.commitJumpBuffer();
      } else {
        this.actions.nextSlide();
      }
      return;
    }

    // 下一頁
    if (
      e.code === 'Space' ||
      e.code === 'ArrowRight' ||
      e.code === 'ArrowDown' ||
      e.code === 'PageDown'
    ) {
      e.preventDefault();
      this.clearJumpBuffer();
      this.actions.nextSlide();
      return;
    }

    // 上一頁
    if (
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowUp' ||
      e.code === 'PageUp' ||
      e.code === 'Backspace'
    ) {
      e.preventDefault();
      this.clearJumpBuffer();
      this.actions.prevSlide();
      return;
    }

    if (e.code === 'Home') {
      e.preventDefault();
      this.clearJumpBuffer();
      this.actions.goToFirst();
      return;
    }

    if (e.code === 'End') {
      e.preventDefault();
      this.clearJumpBuffer();
      this.actions.goToLast();
    }
  };

  private readonly handleStageClick = (e: MouseEvent): void => {
    if (e.button !== 0) return;
    if (this.actions.isCurtainActive() || this.actions.isModalOpen()) return;

    const target = e.target as HTMLElement | null;
    if (
      target?.closest('button, a, input, select, textarea, video[controls], [data-interactive="true"]')
    ) {
      return;
    }

    const rect = this.stageEl.getBoundingClientRect();
    const origin = {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height))),
    };

    this.clearJumpBuffer();
    this.actions.nextSlide(origin);
  };

  private readonly handleWheel = (e: WheelEvent): void => {
    if (this.actions.isModalOpen() || this.actions.isCurtainActive()) return;
    if (this.isEditableTarget(e.target)) return;

    e.preventDefault();

    const now = performance.now();
    if (now - this.lastWheelTrigger < WHEEL_COOLDOWN_MS) {
      return;
    }

    const primaryDelta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    this.wheelAccumulator += primaryDelta;

    if (this.wheelResetTimer !== null) window.clearTimeout(this.wheelResetTimer);
    this.wheelResetTimer = window.setTimeout(() => {
      this.wheelAccumulator = 0;
    }, 180);

    if (Math.abs(this.wheelAccumulator) >= WHEEL_THRESHOLD) {
      const forward = this.wheelAccumulator > 0;
      this.wheelAccumulator = 0;
      this.lastWheelTrigger = now;
      this.clearJumpBuffer();
      if (forward) {
        this.actions.nextSlide();
      } else {
        this.actions.prevSlide();
      }
    }
  };

  private readonly handleTouchStart = (e: TouchEvent): void => {
    if (e.touches.length !== 1) return;
    this.touchStartX = e.touches[0].clientX;
    this.touchStartY = e.touches[0].clientY;
    this.touchTracking = true;
  };

  private readonly handleTouchEnd = (e: TouchEvent): void => {
    if (!this.touchTracking || e.changedTouches.length === 0) return;
    this.touchTracking = false;
    if (this.actions.isCurtainActive() || this.actions.isModalOpen()) return;

    const dx = e.changedTouches[0].clientX - this.touchStartX;
    const dy = e.changedTouches[0].clientY - this.touchStartY;

    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      if (dx < 0) {
        this.actions.nextSlide();
      } else {
        this.actions.prevSlide();
      }
    }
  };

  private readonly handleHashChange = (): void => {
    const parsed = this.parseHashIndex();
    if (parsed !== null) {
      this.actions.goToSlide(parsed);
    }
  };

  private readonly handlePointerActivity = (): void => {
    this.appShellEl.classList.remove('cursor-hidden');
    this.scheduleCursorHide();
  };

  private scheduleCursorHide(): void {
    if (this.cursorTimer !== null) {
      window.clearTimeout(this.cursorTimer);
    }
    this.cursorTimer = window.setTimeout(() => {
      if (!this.actions.isModalOpen()) {
        this.appShellEl.classList.add('cursor-hidden');
      }
    }, CURSOR_HIDE_MS);
  }

  private appendJumpDigit(digit: string): void {
    if (this.jumpBuffer.length === 0 && digit === '0') {
      return;
    }
    if (this.jumpBuffer.length >= 3) {
      if (digit === '0') return;
      this.jumpBuffer = digit;
    } else {
      this.jumpBuffer += digit;
    }
    this.actions.onJumpBufferChange(this.jumpBuffer);

    if (this.jumpTimer !== null) window.clearTimeout(this.jumpTimer);
    this.jumpTimer = window.setTimeout(() => {
      this.clearJumpBuffer();
    }, JUMP_TIMEOUT_MS);
  }

  private commitJumpBuffer(): void {
    const pageNumber = Number.parseInt(this.jumpBuffer, 10);
    this.clearJumpBuffer();
    if (!Number.isFinite(pageNumber) || pageNumber <= 0) return;

    const total = this.actions.getTotalSlides();
    if (total <= 0) return;
    const clampedIndex = Math.max(0, Math.min(total - 1, pageNumber - 1));
    this.actions.goToSlide(clampedIndex);
  }

  private clearJumpBuffer(): void {
    if (this.jumpTimer !== null) {
      window.clearTimeout(this.jumpTimer);
      this.jumpTimer = null;
    }
    if (this.jumpBuffer !== '') {
      this.jumpBuffer = '';
      this.actions.onJumpBufferChange('');
    }
  }

  private parseHashIndex(): number | null {
    const match = window.location.hash.match(/^#(\d+)$/);
    if (!match) return null;
    const oneBased = Number.parseInt(match[1], 10);
    if (!Number.isFinite(oneBased) || oneBased < 1) return null;
    return oneBased - 1;
  }

  private isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      target.isContentEditable
    );
  }
}
