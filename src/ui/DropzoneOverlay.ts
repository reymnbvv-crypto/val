import type { DeckCatalogEntry } from '../types/presentation';

export interface DropzoneCallbacks {
  onImportFiles(files: FileList | File[]): Promise<void>;
  onSelectDeck(deckId: string): Promise<void>;
  onReturnToLauncher(): Promise<void>;
}

/**
 * 簡報大廳與離線匯入層（DropzoneOverlay）：
 * - 支援兩種模式：
 *   1. 全畫面啟動大廳（預設根網址 `/` 進入，純色簡潔深底＋方案 B 面板，無須預載即秒開）
 *   2. 放映中切換／匯入覆蓋彈窗（按 0 / O 或點擊底部「簡報大廳」開啟，可按 Esc 關閉或返回首頁大廳）
 * - 內建簡報選擇採用同風格深色自訂下拉選單，選取後即時顯示簡報簡介並點擊「開始放映」進入預載
 * - 全視窗任意時刻維持拖曳匯入（PDF、多圖、MP4/WebM 影片、獨立 HTML 短片）
 */
export class DropzoneOverlay {
  private readonly rootEl: HTMLElement;
  private readonly callbacks: DropzoneCallbacks;

  private readonly dragCurtainEl: HTMLDivElement;
  private readonly modalBackdropEl: HTMLDivElement;
  private readonly modalTitleEl: HTMLHeadingElement;
  private readonly modalBadgeEl: HTMLSpanElement;
  private readonly closeBtnEl: HTMLButtonElement;
  private readonly selectWrapEl: HTMLDivElement;
  private readonly selectTriggerEl: HTMLButtonElement;
  private readonly selectTriggerTitleEl: HTMLSpanElement;
  private readonly selectTriggerTagEl: HTMLSpanElement;
  private readonly selectMenuEl: HTMLDivElement;
  private readonly launchBtnEl: HTMLButtonElement;
  private readonly previewDescEl: HTMLDivElement;
  private readonly previewMetaEl: HTMLDivElement;
  private readonly returnLobbyBtnEl: HTMLButtonElement;
  private readonly fileInputEl: HTMLInputElement;
  private readonly loadingBackdropEl: HTMLDivElement;
  private readonly loadingTitleEl: HTMLDivElement;
  private readonly loadingSubEl: HTMLDivElement;
  private readonly loadingFillEl: HTMLDivElement;

  private entries: DeckCatalogEntry[] = [];
  private activeDeckId: string | null = null;
  private selectedDeckId: string | null = null;

  private dragDepth = 0;
  private modalOpen = false;
  private launcherMode = false;
  private dropdownOpen = false;
  private loading = false;

  constructor(rootEl: HTMLElement, callbacks: DropzoneCallbacks) {
    this.rootEl = rootEl;
    this.callbacks = callbacks;

    // 1. 全視窗拖曳提示覆蓋層
    this.dragCurtainEl = document.createElement('div');
    this.dragCurtainEl.className = 'drop-drag-curtain';
    this.dragCurtainEl.innerHTML = `
      <div class="drop-drag-card">
        <div class="drop-drag-title">放開檔案立即載入簡報</div>
        <div class="drop-drag-sub">支援 PDF、PNG / WebP / JPG 圖片、MP4 / WebM 影片，或獨立 .html 程式碼動畫短片</div>
      </div>
    `;

    // 2. 檔案選取器
    this.fileInputEl = document.createElement('input');
    this.fileInputEl.type = 'file';
    this.fileInputEl.accept =
      '.pdf,application/pdf,image/png,image/jpeg,image/webp,.mp4,.webm,video/mp4,video/webm,.html,.htm,text/html';
    this.fileInputEl.multiple = true;
    this.fileInputEl.style.display = 'none';
    this.fileInputEl.addEventListener('change', this.handleFileInputChange);

    // 3. 大廳／切換覆蓋面板（建立結構並保留動態更新參照）
    this.modalTitleEl = document.createElement('h2');
    this.modalTitleEl.className = 'hud-help-title';

    this.modalBadgeEl = document.createElement('span');
    this.modalBadgeEl.className = 'launcher-subtitle-badge';
    this.modalBadgeEl.textContent = '100% 離線 WebGL 播放器';

    this.closeBtnEl = document.createElement('button');
    this.closeBtnEl.type = 'button';
    this.closeBtnEl.id = 'btn-close-import';
    this.closeBtnEl.className = 'hud-btn';
    this.closeBtnEl.textContent = '關閉 (Esc)';
    this.closeBtnEl.addEventListener('click', () => {
      this.closeModal();
    });

    this.selectWrapEl = document.createElement('div');
    this.selectWrapEl.className = 'deck-select-wrap';

    this.selectTriggerEl = document.createElement('button');
    this.selectTriggerEl.type = 'button';
    this.selectTriggerEl.id = 'deck-select-trigger';
    this.selectTriggerEl.className = 'deck-select-trigger';
    this.selectTriggerEl.setAttribute('role', 'combobox');
    this.selectTriggerEl.setAttribute('aria-haspopup', 'listbox');
    this.selectTriggerEl.setAttribute('aria-expanded', 'false');
    this.selectTriggerEl.setAttribute('aria-controls', 'deck-select-menu');

    const triggerMain = document.createElement('span');
    triggerMain.className = 'deck-select-trigger-main';
    this.selectTriggerTitleEl = document.createElement('span');
    this.selectTriggerTitleEl.className = 'deck-select-trigger-title';
    this.selectTriggerTitleEl.textContent = '載入清單中…';
    this.selectTriggerTagEl = document.createElement('span');
    this.selectTriggerTagEl.className = 'deck-select-tag';
    triggerMain.append(this.selectTriggerTitleEl, this.selectTriggerTagEl);

    const chevron = document.createElement('span');
    chevron.className = 'deck-select-chevron';
    chevron.setAttribute('aria-hidden', 'true');
    chevron.innerHTML =
      '<svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M3.25 5.25L7 9L10.75 5.25" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

    this.selectTriggerEl.append(triggerMain, chevron);
    this.selectTriggerEl.addEventListener('click', () => this.toggleDropdown());
    this.selectTriggerEl.addEventListener('keydown', this.handleSelectKeyDown);

    this.selectMenuEl = document.createElement('div');
    this.selectMenuEl.id = 'deck-select-menu';
    this.selectMenuEl.className = 'deck-select-menu';
    this.selectMenuEl.setAttribute('role', 'listbox');
    this.selectMenuEl.addEventListener('keydown', this.handleSelectKeyDown);

    this.selectWrapEl.append(this.selectTriggerEl, this.selectMenuEl);

    this.launchBtnEl = document.createElement('button');
    this.launchBtnEl.type = 'button';
    this.launchBtnEl.id = 'btn-launch-deck';
    this.launchBtnEl.className = 'hud-btn is-active deck-launch-btn';
    this.launchBtnEl.textContent = '開始放映';
    this.launchBtnEl.addEventListener('click', () => {
      if (!this.selectedDeckId) return;
      const targetId = this.selectedDeckId;
      this.closeDropdown();
      this.forceClose();
      void this.callbacks.onSelectDeck(targetId);
    });

    this.previewDescEl = document.createElement('div');
    this.previewDescEl.className = 'deck-preview-desc';

    this.previewMetaEl = document.createElement('div');
    this.previewMetaEl.className = 'deck-preview-meta';

    this.returnLobbyBtnEl = document.createElement('button');
    this.returnLobbyBtnEl.type = 'button';
    this.returnLobbyBtnEl.id = 'btn-return-launcher';
    this.returnLobbyBtnEl.className = 'hud-btn';
    this.returnLobbyBtnEl.textContent = '回到首頁大廳';
    this.returnLobbyBtnEl.addEventListener('click', () => {
      this.closeDropdown();
      void this.callbacks.onReturnToLauncher();
    });

    this.modalBackdropEl = this.buildImportModal();

    // 4. GPU 預載進度條覆蓋層
    this.loadingBackdropEl = document.createElement('div');
    this.loadingBackdropEl.className = 'preload-backdrop';
    const loadingCard = document.createElement('div');
    loadingCard.className = 'preload-card';

    this.loadingTitleEl = document.createElement('div');
    this.loadingTitleEl.className = 'preload-title';
    this.loadingTitleEl.textContent = '正在預載簡報至 GPU 顯存…';

    const track = document.createElement('div');
    track.className = 'preload-track';
    this.loadingFillEl = document.createElement('div');
    this.loadingFillEl.className = 'preload-fill';
    track.appendChild(this.loadingFillEl);

    this.loadingSubEl = document.createElement('div');
    this.loadingSubEl.className = 'preload-sub';

    loadingCard.append(this.loadingTitleEl, track, this.loadingSubEl);
    this.loadingBackdropEl.appendChild(loadingCard);

    this.rootEl.append(
      this.fileInputEl,
      this.dragCurtainEl,
      this.modalBackdropEl,
      this.loadingBackdropEl,
    );

    window.addEventListener('dragenter', this.handleDragEnter);
    window.addEventListener('dragover', this.handleDragOver);
    window.addEventListener('dragleave', this.handleDragLeave);
    window.addEventListener('drop', this.handleDrop);
    document.addEventListener('pointerdown', this.handleOutsidePointerDown);
  }

  public setCatalog(entries: DeckCatalogEntry[], activeDeckId?: string | null): void {
    this.entries = [...entries];
    this.activeDeckId = activeDeckId ?? null;

    if (this.activeDeckId && this.entries.some((e) => e.id === this.activeDeckId)) {
      this.selectedDeckId = this.activeDeckId;
    } else if (!this.selectedDeckId || !this.entries.some((e) => e.id === this.selectedDeckId)) {
      this.selectedDeckId = this.entries[0]?.id ?? null;
    }

    this.renderDeckSelector();
  }

  public isOpen(): boolean {
    return this.modalOpen || this.loading;
  }

  public isLauncherMode(): boolean {
    return this.modalOpen && this.launcherMode;
  }

  /**
   * 開啟「全畫面啟動大廳」（預設網址 `/` 或點「回到首頁大廳」進入，不可關閉）。
   */
  public openLauncher(): void {
    this.launcherMode = true;
    this.modalOpen = true;
    this.closeDropdown();
    this.syncModalModeUI();
    this.modalBackdropEl.classList.add('is-open', 'is-launcher');
    this.modalBackdropEl.setAttribute('aria-hidden', 'false');
  }

  /**
   * 放映中開啟「切換簡報／本機匯入」覆蓋彈窗（可按 Esc 關閉）。
   */
  public openModal(): void {
    this.launcherMode = false;
    this.modalOpen = true;
    this.closeDropdown();
    if (this.activeDeckId && this.entries.some((e) => e.id === this.activeDeckId)) {
      this.selectedDeckId = this.activeDeckId;
    }
    this.syncModalModeUI();
    this.renderDeckSelector();
    this.modalBackdropEl.classList.remove('is-launcher');
    this.modalBackdropEl.classList.add('is-open');
    this.modalBackdropEl.setAttribute('aria-hidden', 'false');
  }

  /**
   * 供 Esc 或關閉鈕呼叫：
   * - 若下拉選單展開中，優先只收合下拉選單
   * - 若處於全畫面啟動大廳，維持大廳開啟不關閉
   * - 若處於放映中覆蓋彈窗，關閉彈窗回到原簡報
   */
  public closeModal(): boolean {
    if (this.closeDropdown()) {
      return true;
    }
    if (!this.modalOpen || this.launcherMode) {
      return false;
    }
    this.forceClose();
    return true;
  }

  public forceClose(): void {
    this.closeDropdown();
    this.modalOpen = false;
    this.launcherMode = false;
    this.modalBackdropEl.classList.remove('is-open', 'is-launcher');
    this.modalBackdropEl.setAttribute('aria-hidden', 'true');
  }

  public showLoading(title: string, current = 0, total = 1): void {
    this.loading = true;
    const pct = total > 0 ? Math.min(100, Math.round((current / total) * 100)) : 0;
    this.loadingTitleEl.textContent = title;
    this.loadingFillEl.style.width = `${pct}%`;
    this.loadingSubEl.textContent =
      total > 0 ? `進度 ${current} / ${total} 頁（${pct}%）` : '正在初始化檔案…';
    this.loadingBackdropEl.classList.add('is-visible');
  }

  public hideLoading(): void {
    this.loading = false;
    this.loadingBackdropEl.classList.remove('is-visible');
  }

  public dispose(): void {
    window.removeEventListener('dragenter', this.handleDragEnter);
    window.removeEventListener('dragover', this.handleDragOver);
    window.removeEventListener('dragleave', this.handleDragLeave);
    window.removeEventListener('drop', this.handleDrop);
    document.removeEventListener('pointerdown', this.handleOutsidePointerDown);
    this.fileInputEl.remove();
    this.dragCurtainEl.remove();
    this.modalBackdropEl.remove();
    this.loadingBackdropEl.remove();
  }

  private buildImportModal(): HTMLDivElement {
    const backdrop = document.createElement('div');
    backdrop.className = 'hud-help-backdrop';
    backdrop.setAttribute('aria-hidden', 'true');
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        this.closeModal();
      }
    });

    const modal = document.createElement('div');
    modal.className = 'hud-help-modal import-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-label', '簡報大廳與本機匯入');

    const header = document.createElement('div');
    header.className = 'hud-help-header';
    const titleGroup = document.createElement('div');
    titleGroup.className = 'launcher-title-group';
    titleGroup.append(this.modalTitleEl, this.modalBadgeEl);
    header.append(titleGroup, this.closeBtnEl);

    // 區塊 1：儲存庫內建簡報（自訂同風格下拉選單＋簡介預覽＋開始放映鈕）
    const catalogLabel = document.createElement('div');
    catalogLabel.className = 'import-section-label';
    catalogLabel.textContent = '選擇儲存庫內建簡報';

    const selectRow = document.createElement('div');
    selectRow.className = 'deck-select-row';
    selectRow.append(this.selectWrapEl, this.launchBtnEl);

    const previewBox = document.createElement('div');
    previewBox.className = 'deck-selected-preview';
    previewBox.append(this.previewDescEl, this.previewMetaEl);

    // 區塊 2：本機檔案拖曳匯入
    const dropLabel = document.createElement('div');
    dropLabel.className = 'import-section-label';
    dropLabel.textContent = '或載入本機簡報檔案（僅留在本機瀏覽器，不上傳）';

    const dropArea = document.createElement('div');
    dropArea.className = 'import-drop-area';
    dropArea.id = 'import-drop-area';
    dropArea.innerHTML = `
      <div class="import-drop-headline">拖曳檔案到此處，或點擊選取檔案</div>
      <div class="import-drop-meta">支援單一 <strong>.pdf</strong>、多張 <strong>PNG / WebP / JPG</strong>、<strong>MP4 / WebM</strong> 影片，或獨立 <strong>.html</strong> 程式碼短片</div>
    `;
    dropArea.addEventListener('click', () => this.fileInputEl.click());

    const guide = document.createElement('div');
    guide.className = 'import-guide';
    guide.innerHTML = `
      <div class="import-guide-title">常見簡報軟體匯出與 GitHub 庫整合</div>
      <ul>
        <li><strong>PowerPoint / Canva / Google Slides</strong>：匯出為標準 <code>.pdf</code> 或 1920×1080 PNG</li>
        <li><strong>AI 整理收件匣</strong>：將 PDF / MP4 上傳至根目錄 <code>upload/</code>，再請 AI 搬移並穿插短片、影片與 3D 頁</li>
      </ul>
      <div class="import-guide-note">放映中按 <code>0</code> 或 <code>O</code> 可隨時切回本選單；複製含 <code>?deck=</code> 的網址即可直連指定簡報。</div>
    `;

    const actions = document.createElement('div');
    actions.className = 'import-actions';

    const pickBtn = document.createElement('button');
    pickBtn.type = 'button';
    pickBtn.id = 'btn-pick-files';
    pickBtn.className = 'hud-btn';
    pickBtn.textContent = '選取本機檔案';
    pickBtn.addEventListener('click', () => this.fileInputEl.click());

    actions.append(this.returnLobbyBtnEl, pickBtn);

    modal.append(
      header,
      catalogLabel,
      selectRow,
      previewBox,
      dropLabel,
      dropArea,
      guide,
      actions,
    );
    backdrop.appendChild(modal);
    return backdrop;
  }

  private syncModalModeUI(): void {
    if (this.launcherMode) {
      this.modalTitleEl.textContent = '粒子轉場簡報系統';
      this.modalBadgeEl.style.display = '';
      this.closeBtnEl.style.display = 'none';
      this.returnLobbyBtnEl.style.display = 'none';
    } else {
      this.modalTitleEl.textContent = '切換簡報或本機匯入（100% 離線處理）';
      this.modalBadgeEl.style.display = 'none';
      this.closeBtnEl.style.display = '';
      this.returnLobbyBtnEl.style.display = '';
    }
    this.syncLaunchButtonLabel();
  }

  private syncLaunchButtonLabel(): void {
    this.launchBtnEl.disabled = !this.selectedDeckId;
    if (this.launcherMode) {
      this.launchBtnEl.textContent = '開始放映';
    } else if (this.selectedDeckId && this.selectedDeckId === this.activeDeckId) {
      this.launchBtnEl.textContent = '重新開始';
    } else {
      this.launchBtnEl.textContent = '切換放映';
    }
  }

  private renderDeckSelector(): void {
    const selected = this.entries.find((e) => e.id === this.selectedDeckId) ?? this.entries[0] ?? null;
    if (selected) {
      this.selectedDeckId = selected.id;
      this.selectTriggerTitleEl.textContent = selected.title;
      const badge = this.formatEntryTag(selected);
      this.selectTriggerTagEl.textContent = badge;
      this.selectTriggerTagEl.style.display = badge ? '' : 'none';
      this.selectTriggerTagEl.classList.toggle('is-current', selected.id === this.activeDeckId);

      this.previewDescEl.textContent = selected.description ?? '點擊右側按鈕立即載入並開始放映。';
      const metaParts = [`直連參數：?deck=${selected.id}`];
      const formattedDate = this.formatDateLabel(selected.updatedAt);
      if (formattedDate) {
        metaParts.push(`最後更新：${formattedDate}`);
      }
      this.previewMetaEl.textContent = metaParts.join('  ·  ');
    } else {
      this.selectTriggerTitleEl.textContent = '尚無內建簡報';
      this.selectTriggerTagEl.style.display = 'none';
      this.previewDescEl.textContent = '請從下方拖曳或選取本機簡報檔案開始放映。';
      this.previewMetaEl.textContent = '';
    }

    this.selectMenuEl.replaceChildren();
    for (const entry of this.entries) {
      const option = document.createElement('button');
      option.type = 'button';
      option.className = 'deck-select-option';
      option.setAttribute('role', 'option');
      option.dataset.deckId = entry.id;
      const isSelected = entry.id === this.selectedDeckId;
      option.setAttribute('aria-selected', isSelected ? 'true' : 'false');
      if (isSelected) option.classList.add('is-selected');

      const topRow = document.createElement('div');
      topRow.className = 'deck-select-option-top';

      const titleSpan = document.createElement('span');
      titleSpan.className = 'deck-select-option-title';
      titleSpan.textContent = entry.title;
      topRow.appendChild(titleSpan);

      const tagText = this.formatEntryTag(entry);
      if (tagText) {
        const tagSpan = document.createElement('span');
        tagSpan.className = 'deck-select-tag';
        if (entry.id === this.activeDeckId) tagSpan.classList.add('is-current');
        tagSpan.textContent = tagText;
        topRow.appendChild(tagSpan);
      }

      const descDiv = document.createElement('div');
      descDiv.className = 'deck-select-option-desc';
      descDiv.textContent = entry.description ?? `?deck=${entry.id}`;

      option.append(topRow, descDiv);
      option.addEventListener('click', () => {
        this.selectedDeckId = entry.id;
        this.renderDeckSelector();
        this.closeDropdown();
        this.launchBtnEl.focus();
      });

      this.selectMenuEl.appendChild(option);
    }

    this.syncLaunchButtonLabel();
  }

  private formatEntryTag(entry: DeckCatalogEntry): string {
    if (entry.id === this.activeDeckId) return '目前放映';
    if (entry.pinned) return '置頂示範';
    const d = this.formatDateLabel(entry.updatedAt);
    return d ? `更新 ${d}` : '';
  }

  private formatDateLabel(iso?: string): string {
    if (!iso) return '';
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return '';
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const day = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private toggleDropdown(): void {
    if (this.entries.length === 0) return;
    if (this.dropdownOpen) {
      this.closeDropdown();
    } else {
      this.openDropdown();
    }
  }

  private openDropdown(): void {
    this.dropdownOpen = true;
    this.selectWrapEl.classList.add('is-dropdown-open');
    this.selectTriggerEl.setAttribute('aria-expanded', 'true');
  }

  private closeDropdown(): boolean {
    if (!this.dropdownOpen) return false;
    this.dropdownOpen = false;
    this.selectWrapEl.classList.remove('is-dropdown-open');
    this.selectTriggerEl.setAttribute('aria-expanded', 'false');
    return true;
  }

  private readonly handleSelectKeyDown = (e: KeyboardEvent): void => {
    if (this.entries.length === 0) return;

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      const idx = Math.max(
        0,
        this.entries.findIndex((entry) => entry.id === this.selectedDeckId),
      );
      if (!this.dropdownOpen) {
        this.openDropdown();
        return;
      }
      const step = e.key === 'ArrowDown' ? 1 : -1;
      const nextIdx = (idx + step + this.entries.length) % this.entries.length;
      this.selectedDeckId = this.entries[nextIdx].id;
      this.renderDeckSelector();
      return;
    }

    if (e.key === 'Escape' && this.dropdownOpen) {
      e.preventDefault();
      e.stopPropagation();
      this.closeDropdown();
      this.selectTriggerEl.focus();
      return;
    }

    if (e.key === 'Enter' && this.dropdownOpen) {
      e.preventDefault();
      e.stopPropagation();
      this.closeDropdown();
      this.launchBtnEl.focus();
    }
  };

  private readonly handleOutsidePointerDown = (e: PointerEvent): void => {
    if (!this.dropdownOpen) return;
    const target = e.target as Node | null;
    if (target && !this.selectWrapEl.contains(target)) {
      this.closeDropdown();
    }
  };

  private readonly handleFileInputChange = (): void => {
    const files = this.fileInputEl.files;
    if (files && files.length > 0) {
      const picked = Array.from(files);
      this.fileInputEl.value = '';
      this.forceClose();
      void this.callbacks.onImportFiles(picked);
    }
  };

  private readonly handleDragEnter = (e: DragEvent): void => {
    if (!e.dataTransfer?.types.includes('Files')) return;
    e.preventDefault();
    this.dragDepth += 1;
    this.dragCurtainEl.classList.add('is-active');
  };

  private readonly handleDragOver = (e: DragEvent): void => {
    if (!e.dataTransfer?.types.includes('Files')) return;
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
  };

  private readonly handleDragLeave = (e: DragEvent): void => {
    if (!e.dataTransfer?.types.includes('Files')) return;
    e.preventDefault();
    this.dragDepth = Math.max(0, this.dragDepth - 1);
    if (this.dragDepth === 0) {
      this.dragCurtainEl.classList.remove('is-active');
    }
  };

  private readonly handleDrop = (e: DragEvent): void => {
    if (!e.dataTransfer?.types.includes('Files')) return;
    e.preventDefault();
    this.dragDepth = 0;
    this.dragCurtainEl.classList.remove('is-active');

    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      this.forceClose();
      void this.callbacks.onImportFiles(Array.from(files));
    }
  };
}
