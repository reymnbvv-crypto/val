import {
  PRESET_CATEGORY_LABELS,
  PRESET_CATEGORY_ORDER,
  PRESET_LIST,
  PRESET_MAP,
  QUALITY_CONFIGS,
  type PresentationState,
  type TransitionPresetId,
} from '../types/presentation';

export interface HudCallbacks {
  onPrev(): void;
  onNext(): void;
  onSelectPreset(preset: TransitionPresetId): void;
  onCycleQuality(): void;
  onToggleFallback(): void;
  onToggleCurtain(mode: 'black' | 'white'): void;
  onToggleFullscreen(): void;
  onRequestImport?(): void;
}

const SHORTCUT_ITEMS: readonly [string, string][] = [
  ['Space / → / ↓ / PageDown / 點擊', '下一頁（轉場中連按直接轉向）'],
  ['← / ↑ / PageUp / Backspace', '上一頁'],
  ['F5 / F', '進入／切換全螢幕（已攔截 F5 重整）'],
  ['B 或 .', '黑幕遮罩開關'],
  ['W 或 ,', '白幕遮罩開關'],
  ['1–9（後可接 0）+ Enter', '輸入頁碼直接跳頁'],
  ['[ / ] 或 M', '切換 9 種粒子轉場風格（含進階 3D）'],
  ['Q', '切換粒子細緻度（中／高／超高）'],
  ['T', '緊急降級開關（粒子 ↔ 淡入淡出）'],
  ['H', '顯示／隱藏底部控制列'],
  ['O（字母）或單按 0', '切換庫內簡報／匯入本機檔案'],
  ['P / R / U', '短片與影片：暫停續播 / 重播 / 靜音切換'],
  ['Home / End', '跳至首頁 / 末頁'],
  ['Escape', '關閉彈窗、遮罩或離開全螢幕'],
];

/**
 * 演講舞台低干擾 HUD：
 * - 平時完全隱藏；滑鼠移至畫面最底緣或按 KeyH 才浮現控制列
 * - 內建分組彈出轉場選單（經典粒子／進階 3D 粒子）、角落 Toast、數字跳頁預覽與快捷鍵速查彈窗
 */
export class PresentationHud {
  private readonly rootEl: HTMLElement;
  private readonly callbacks: HudCallbacks;

  private readonly toastEl: HTMLDivElement;
  private readonly jumpBadgeEl: HTMLDivElement;
  private readonly hoverZoneEl: HTMLDivElement;
  private readonly dockEl: HTMLDivElement;
  private readonly counterEl: HTMLSpanElement;
  private readonly presetPickerEl: HTMLDivElement;
  private readonly presetTriggerBtn: HTMLButtonElement;
  private readonly presetTriggerValueEl: HTMLSpanElement;
  private readonly presetPopoverEl: HTMLDivElement;
  private readonly qualityBtn: HTMLButtonElement;
  private readonly modeBtn: HTMLButtonElement;
  private readonly blackBtn: HTMLButtonElement;
  private readonly whiteBtn: HTMLButtonElement;
  private readonly fsBtn: HTMLButtonElement;
  private readonly importBtn: HTMLButtonElement | null;
  private readonly presetOptionBtns = new Map<TransitionPresetId, HTMLButtonElement>();
  private readonly helpBackdropEl: HTMLDivElement;

  private toastTimer: number | null = null;
  private hoverHideTimer: number | null = null;
  private pinnedVisible = false;
  private hoverVisible = false;
  private presetMenuOpen = false;
  private helpOpen = false;
  private deckActive = false;

  constructor(rootEl: HTMLElement, callbacks: HudCallbacks) {
    this.rootEl = rootEl;
    this.callbacks = callbacks;

    // 角落 Toast
    this.toastEl = document.createElement('div');
    this.toastEl.className = 'hud-toast';
    this.toastEl.setAttribute('role', 'status');
    this.toastEl.setAttribute('aria-live', 'polite');

    // 數字跳頁緩衝徽章
    this.jumpBadgeEl = document.createElement('div');
    this.jumpBadgeEl.className = 'hud-jump-badge';

    // 底部移入感應區
    this.hoverZoneEl = document.createElement('div');
    this.hoverZoneEl.className = 'hud-bottom-hover-zone';
    this.hoverZoneEl.addEventListener('mouseenter', this.handleDockEnter);
    this.hoverZoneEl.addEventListener('mouseleave', this.handleDockLeave);

    // 底部控制列
    this.dockEl = document.createElement('div');
    this.dockEl.className = 'hud-dock';
    this.dockEl.addEventListener('mouseenter', this.handleDockEnter);
    this.dockEl.addEventListener('mouseleave', this.handleDockLeave);

    // 翻頁群組
    const navGroup = this.createGroup();
    const prevBtn = this.createButton('‹ 上一頁', 'btn-prev', () => this.callbacks.onPrev());
    this.counterEl = document.createElement('span');
    this.counterEl.className = 'hud-counter';
    this.counterEl.textContent = '01 / 01';
    const nextBtn = this.createButton('下一頁 ›', 'btn-next', () => this.callbacks.onNext());
    navGroup.append(prevBtn, this.counterEl, nextBtn);

    // 轉場預設風格分組彈出選擇器
    const presetGroup = this.createGroup();
    this.presetPickerEl = document.createElement('div');
    this.presetPickerEl.className = 'hud-preset-picker';

    this.presetTriggerBtn = document.createElement('button');
    this.presetTriggerBtn.type = 'button';
    this.presetTriggerBtn.id = 'btn-preset-picker';
    this.presetTriggerBtn.className = 'hud-btn hud-preset-trigger';
    this.presetTriggerBtn.title = '選擇粒子轉場風格（快捷鍵 [ / ] 或 M 快速循環）';
    this.presetTriggerBtn.setAttribute('aria-haspopup', 'listbox');
    this.presetTriggerBtn.setAttribute('aria-expanded', 'false');

    const kickerEl = document.createElement('span');
    kickerEl.className = 'hud-preset-trigger-kicker';
    kickerEl.textContent = '轉場';

    this.presetTriggerValueEl = document.createElement('span');
    this.presetTriggerValueEl.className = 'hud-preset-trigger-value';
    this.presetTriggerValueEl.textContent = PRESET_MAP.sweep.shortLabel;

    const chevronEl = document.createElement('span');
    chevronEl.className = 'hud-preset-chevron';
    chevronEl.setAttribute('aria-hidden', 'true');
    chevronEl.innerHTML =
      '<svg width="11" height="11" viewBox="0 0 12 12" fill="none"><path d="M2.5 7.5L6 4L9.5 7.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

    this.presetTriggerBtn.append(kickerEl, this.presetTriggerValueEl, chevronEl);
    this.presetTriggerBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.presetTriggerBtn.blur();
      this.setPresetMenuOpen(!this.presetMenuOpen);
    });

    this.presetPopoverEl = this.buildPresetPopover();
    this.presetPickerEl.append(this.presetPopoverEl, this.presetTriggerBtn);
    presetGroup.appendChild(this.presetPickerEl);

    // 細緻度與降級開關群組
    const engineGroup = this.createGroup();
    this.qualityBtn = this.createButton('細緻度：高', 'btn-quality', () =>
      this.callbacks.onCycleQuality(),
    );
    this.qualityBtn.title = '快捷鍵 Q：切換粒子細緻度';

    this.modeBtn = this.createButton('粒子模式', 'btn-fallback-toggle', () =>
      this.callbacks.onToggleFallback(),
    );
    this.modeBtn.title = '快捷鍵 T：緊急降級開關';
    engineGroup.append(this.qualityBtn, this.modeBtn);

    // 舞台輔助群組（黑幕、白幕、簡報大廳、全螢幕、說明）
    const utilGroup = this.createGroup();
    this.blackBtn = this.createButton('黑幕', 'btn-black-curtain', () =>
      this.callbacks.onToggleCurtain('black'),
    );
    this.blackBtn.title = '快捷鍵 B 或 .';

    this.whiteBtn = this.createButton('白幕', 'btn-white-curtain', () =>
      this.callbacks.onToggleCurtain('white'),
    );
    this.whiteBtn.title = '快捷鍵 W 或 ,';

    if (this.callbacks.onRequestImport) {
      this.importBtn = this.createButton('簡報大廳', 'btn-import-deck', () =>
        this.callbacks.onRequestImport?.(),
      );
      this.importBtn.title = '快捷鍵 O（英文字母）或單按 0：切換庫內簡報／匯入本機檔案／回大廳';
    } else {
      this.importBtn = null;
    }

    this.fsBtn = this.createButton('全螢幕', 'btn-fullscreen', () =>
      this.callbacks.onToggleFullscreen(),
    );
    this.fsBtn.title = '快捷鍵 F 或 F5';

    const helpBtn = this.createButton('快捷鍵', 'btn-shortcuts', () => this.setHelpOpen(true));

    utilGroup.append(this.blackBtn, this.whiteBtn);
    if (this.importBtn) utilGroup.appendChild(this.importBtn);
    utilGroup.append(this.fsBtn, helpBtn);

    this.dockEl.append(
      navGroup,
      this.createDivider(),
      presetGroup,
      this.createDivider(),
      engineGroup,
      this.createDivider(),
      utilGroup,
    );

    // 快捷鍵說明彈窗
    this.helpBackdropEl = this.buildHelpModal();

    this.rootEl.append(
      this.toastEl,
      this.jumpBadgeEl,
      this.hoverZoneEl,
      this.dockEl,
      this.helpBackdropEl,
    );
    document.addEventListener('click', this.handleDocumentClick);
    this.setDeckActive(false);
  }

  public updateState(state: PresentationState): void {
    const current = String(state.currentIndex + 1).padStart(2, '0');
    const total = String(state.totalSlides).padStart(2, '0');
    this.counterEl.textContent = `${current} / ${total}`;

    const activePreset = PRESET_MAP[state.preset] ?? PRESET_MAP.sweep;
    this.presetTriggerValueEl.textContent = activePreset.shortLabel;
    this.presetTriggerBtn.title = `目前轉場：${activePreset.label}（點擊展開全部，或按 [ / ] / M 切換）`;

    for (const [id, btn] of this.presetOptionBtns.entries()) {
      const selected = id === state.preset;
      btn.classList.toggle('is-active', selected);
      btn.setAttribute('aria-selected', selected ? 'true' : 'false');
    }

    const q = QUALITY_CONFIGS[state.quality];
    this.qualityBtn.textContent = `細緻度：${q.label}`;

    const isFallback = state.engineMode === 'fallback';
    this.modeBtn.textContent = isFallback ? '降級淡入' : 'WebGL 粒子';
    this.modeBtn.classList.toggle('is-warn', isFallback);
    this.modeBtn.classList.toggle('is-active', !isFallback);

    this.blackBtn.classList.toggle('is-active', state.curtain === 'black');
    this.whiteBtn.classList.toggle('is-active', state.curtain === 'white');
    this.fsBtn.textContent = state.isFullscreen ? '離開全螢幕' : '全螢幕';

    if (state.jumpBuffer.length > 0) {
      this.jumpBadgeEl.innerHTML = `跳至第 <span class="hud-jump-number">${state.jumpBuffer}</span> 頁（按 Enter 確認）`;
      this.jumpBadgeEl.classList.add('is-visible');
    } else {
      this.jumpBadgeEl.classList.remove('is-visible');
    }
  }

  public showToast(message: string, tone: 'default' | 'warn' = 'default'): void {
    this.toastEl.textContent = message;
    this.toastEl.dataset.tone = tone;
    this.toastEl.classList.add('is-visible');

    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('is-visible');
    }, 1500);
  }

  public setDeckActive(active: boolean): void {
    this.deckActive = active;
    this.hoverZoneEl.style.display = active ? '' : 'none';
    if (!active) {
      this.hoverVisible = false;
      this.pinnedVisible = false;
      this.setPresetMenuOpen(false);
      this.setHelpOpen(false);
    }
    this.syncDockVisibility();
  }

  public togglePinnedDock(): boolean {
    if (!this.deckActive) return false;
    this.pinnedVisible = !this.pinnedVisible;
    if (!this.pinnedVisible) {
      this.setPresetMenuOpen(false);
    }
    this.syncDockVisibility();
    return this.pinnedVisible;
  }

  public isPresetMenuOpen(): boolean {
    return this.presetMenuOpen;
  }

  public closePresetMenu(): boolean {
    if (!this.presetMenuOpen) return false;
    this.setPresetMenuOpen(false);
    return true;
  }

  public isHelpOpen(): boolean {
    return this.helpOpen;
  }

  public setHelpOpen(open: boolean): void {
    this.helpOpen = open;
    if (open) {
      this.setPresetMenuOpen(false);
    }
    this.helpBackdropEl.classList.toggle('is-open', open);
    this.helpBackdropEl.setAttribute('aria-hidden', open ? 'false' : 'true');
  }

  public dispose(): void {
    document.removeEventListener('click', this.handleDocumentClick);
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    if (this.hoverHideTimer !== null) window.clearTimeout(this.hoverHideTimer);
    this.rootEl.innerHTML = '';
  }

  private setPresetMenuOpen(open: boolean): void {
    if (this.presetMenuOpen === open) return;
    this.presetMenuOpen = open;
    this.presetPickerEl.classList.toggle('is-open', open);
    this.presetTriggerBtn.classList.toggle('is-active', open);
    this.presetTriggerBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    this.presetPopoverEl.setAttribute('aria-hidden', open ? 'false' : 'true');

    if (open && this.hoverHideTimer !== null) {
      window.clearTimeout(this.hoverHideTimer);
      this.hoverHideTimer = null;
    }
    this.syncDockVisibility();
  }

  private readonly handleDocumentClick = (e: MouseEvent): void => {
    if (!this.presetMenuOpen) return;
    const target = e.target as Node | null;
    if (target && this.presetPickerEl.contains(target)) {
      return;
    }
    this.setPresetMenuOpen(false);
  };

  private readonly handleDockEnter = (): void => {
    if (!this.deckActive) return;
    if (this.hoverHideTimer !== null) {
      window.clearTimeout(this.hoverHideTimer);
      this.hoverHideTimer = null;
    }
    this.hoverVisible = true;
    this.syncDockVisibility();
  };

  private readonly handleDockLeave = (): void => {
    if (this.presetMenuOpen) return;
    if (this.hoverHideTimer !== null) {
      window.clearTimeout(this.hoverHideTimer);
    }
    this.hoverHideTimer = window.setTimeout(() => {
      if (this.presetMenuOpen) return;
      this.hoverVisible = false;
      this.syncDockVisibility();
    }, 320);
  };

  private syncDockVisibility(): void {
    this.dockEl.classList.toggle(
      'is-visible',
      this.deckActive && (this.pinnedVisible || this.hoverVisible || this.presetMenuOpen),
    );
  }

  private buildPresetPopover(): HTMLDivElement {
    const popover = document.createElement('div');
    popover.className = 'hud-preset-popover';
    popover.setAttribute('role', 'listbox');
    popover.setAttribute('aria-label', '選擇粒子轉場風格');
    popover.setAttribute('aria-hidden', 'true');
    popover.addEventListener('click', (e) => {
      e.stopPropagation();
    });

    for (const category of PRESET_CATEGORY_ORDER) {
      const items = PRESET_LIST.filter((preset) => preset.category === category);
      if (items.length === 0) continue;

      const section = document.createElement('div');
      section.className = 'hud-preset-section';

      const heading = document.createElement('div');
      heading.className = 'hud-preset-section-title';
      heading.textContent = `${PRESET_CATEGORY_LABELS[category]}（${items.length}）`;

      const grid = document.createElement('div');
      grid.className = 'hud-preset-grid';

      for (const preset of items) {
        const option = document.createElement('button');
        option.type = 'button';
        option.id = `btn-preset-${preset.id}`;
        option.className = 'hud-preset-option';
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', 'false');

        const head = document.createElement('div');
        head.className = 'hud-preset-option-head';

        const title = document.createElement('span');
        title.className = 'hud-preset-option-title';
        title.textContent = preset.label;

        const badge = document.createElement('span');
        badge.className = 'hud-preset-option-check';
        badge.textContent = '使用中';

        head.append(title, badge);

        const desc = document.createElement('div');
        desc.className = 'hud-preset-option-desc';
        desc.textContent = preset.description;

        option.append(head, desc);
        option.addEventListener('click', (e) => {
          e.stopPropagation();
          option.blur();
          this.setPresetMenuOpen(false);
          this.callbacks.onSelectPreset(preset.id);
        });

        this.presetOptionBtns.set(preset.id, option);
        grid.appendChild(option);
      }

      section.append(heading, grid);
      popover.appendChild(section);
    }

    const footer = document.createElement('div');
    footer.className = 'hud-preset-popover-footer';
    footer.textContent = '放映中可隨時按 [ / ] 或 M 快速循環切換轉場';
    popover.appendChild(footer);

    return popover;
  }

  private createGroup(): HTMLDivElement {
    const div = document.createElement('div');
    div.className = 'hud-group';
    return div;
  }

  private createDivider(): HTMLDivElement {
    const div = document.createElement('div');
    div.className = 'hud-divider';
    return div;
  }

  private createButton(label: string, id: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = id;
    btn.className = 'hud-btn';
    btn.textContent = label;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      btn.blur();
      this.setPresetMenuOpen(false);
      onClick();
    });
    return btn;
  }

  private buildHelpModal(): HTMLDivElement {
    const backdrop = document.createElement('div');
    backdrop.className = 'hud-help-backdrop';
    backdrop.setAttribute('aria-hidden', 'true');
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        this.setHelpOpen(false);
      }
    });

    const modal = document.createElement('div');
    modal.className = 'hud-help-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-label', '快捷鍵與簡報筆對照表');

    const header = document.createElement('div');
    header.className = 'hud-help-header';

    const title = document.createElement('h2');
    title.className = 'hud-help-title';
    title.textContent = '快捷鍵與無線簡報筆操作一覽';

    const closeBtn = this.createButton('關閉 (Esc)', 'btn-close-help', () =>
      this.setHelpOpen(false),
    );
    header.append(title, closeBtn);

    const grid = document.createElement('div');
    grid.className = 'hud-help-grid';

    for (const [keyText, labelText] of SHORTCUT_ITEMS) {
      const row = document.createElement('div');
      row.className = 'hud-shortcut-row';

      const kbd = document.createElement('span');
      kbd.className = 'hud-kbd';
      kbd.textContent = keyText;

      const label = document.createElement('span');
      label.className = 'hud-shortcut-label';
      label.textContent = labelText;

      row.append(label, kbd);
      grid.appendChild(row);
    }

    modal.append(header, grid);
    backdrop.appendChild(modal);
    return backdrop;
  }
}
