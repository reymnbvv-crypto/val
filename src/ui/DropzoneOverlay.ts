import type { DeckCatalogEntry } from '../types/presentation';

export interface DropzoneCallbacks {
  onImportFiles(files: FileList | File[]): Promise<void>;
  onSelectDeck(deckId: string): Promise<void>;
  onLoadDemo(): Promise<void>;
}

/**
 * 離線簡報匯入彈窗、GitHub 多場次簡報切換器、全視窗拖曳感應層與預載進度遮罩：
 * - 任意時刻可直接將 Canva / PowerPoint / Google Slides 匯出的 `.pdf`、多張圖片或獨立 `.html` 程式碼短片拖進視窗
 * - 內建多場次目錄（讀取 public/decks/decks.json），可一鍵切換庫內各場簡報
 */
export class DropzoneOverlay {
  private readonly rootEl: HTMLElement;
  private readonly callbacks: DropzoneCallbacks;

  private readonly dragCurtainEl: HTMLDivElement;
  private readonly modalBackdropEl: HTMLDivElement;
  private readonly deckListEl: HTMLDivElement;
  private readonly fileInputEl: HTMLInputElement;
  private readonly loadingBackdropEl: HTMLDivElement;
  private readonly loadingTitleEl: HTMLDivElement;
  private readonly loadingSubEl: HTMLDivElement;
  private readonly loadingFillEl: HTMLDivElement;

  private dragDepth = 0;
  private modalOpen = false;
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

    // 2. 匯入與多場次選擇彈窗（點擊控制列「簡報 / 匯入」或按 O 開啟）
    this.fileInputEl = document.createElement('input');
    this.fileInputEl.type = 'file';
    this.fileInputEl.accept =
      '.pdf,application/pdf,image/png,image/jpeg,image/webp,.mp4,.webm,video/mp4,video/webm,.html,.htm,text/html';
    this.fileInputEl.multiple = true;
    this.fileInputEl.style.display = 'none';
    this.fileInputEl.addEventListener('change', this.handleFileInputChange);

    this.deckListEl = document.createElement('div');
    this.deckListEl.className = 'deck-catalog-list';

    this.modalBackdropEl = this.buildImportModal();

    // 3. GPU 預載進度條覆蓋層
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
  }

  public setCatalog(entries: DeckCatalogEntry[], activeDeckId?: string): void {
    this.deckListEl.replaceChildren();
    for (const entry of entries) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'deck-catalog-item';
      if (entry.id === activeDeckId) {
        btn.classList.add('is-current');
      }

      const title = document.createElement('div');
      title.className = 'deck-catalog-title';
      title.textContent = entry.title;

      const meta = document.createElement('div');
      meta.className = 'deck-catalog-desc';
      meta.textContent = entry.description ?? `?deck=${entry.id}`;

      btn.append(title, meta);
      btn.addEventListener('click', () => {
        this.closeModal();
        void this.callbacks.onSelectDeck(entry.id);
      });
      this.deckListEl.appendChild(btn);
    }
  }

  public isOpen(): boolean {
    return this.modalOpen || this.loading;
  }

  public openModal(): void {
    this.modalOpen = true;
    this.modalBackdropEl.classList.add('is-open');
    this.modalBackdropEl.setAttribute('aria-hidden', 'false');
  }

  public closeModal(): boolean {
    if (!this.modalOpen) return false;
    this.modalOpen = false;
    this.modalBackdropEl.classList.remove('is-open');
    this.modalBackdropEl.setAttribute('aria-hidden', 'true');
    return true;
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
      if (e.target === backdrop) this.closeModal();
    });

    const modal = document.createElement('div');
    modal.className = 'hud-help-modal import-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-label', '簡報管理與本機匯入');

    const header = document.createElement('div');
    header.className = 'hud-help-header';
    const title = document.createElement('h2');
    title.className = 'hud-help-title';
    title.textContent = '切換簡報或本機匯入（100% 離線處理）';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.id = 'btn-close-import';
    closeBtn.className = 'hud-btn';
    closeBtn.textContent = '關閉 (Esc)';
    closeBtn.addEventListener('click', () => this.closeModal());
    header.append(title, closeBtn);

    const catalogLabel = document.createElement('div');
    catalogLabel.className = 'import-section-label';
    catalogLabel.textContent = '儲存庫內建簡報（可透過 ?deck=<id> 直接開啟）';

    const dropLabel = document.createElement('div');
    dropLabel.className = 'import-section-label';
    dropLabel.textContent = '或直接載入本機檔案（僅留在本機瀏覽器，不上傳）';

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
      <div class="import-guide-note">正式多場次簡報可放進 <code>public/decks/&lt;場次&gt;/</code> 並於 <code>decks.json</code> 註冊。</div>
    `;

    const actions = document.createElement('div');
    actions.className = 'import-actions';

    const pickBtn = document.createElement('button');
    pickBtn.type = 'button';
    pickBtn.id = 'btn-pick-files';
    pickBtn.className = 'hud-btn is-active';
    pickBtn.textContent = '選取 PDF / 圖片 / 影片 / HTML';
    pickBtn.addEventListener('click', () => this.fileInputEl.click());

    const demoBtn = document.createElement('button');
    demoBtn.type = 'button';
    demoBtn.id = 'btn-load-demo';
    demoBtn.className = 'hud-btn';
    demoBtn.textContent = '切回內建示範簡報';
    demoBtn.addEventListener('click', () => {
      this.closeModal();
      void this.callbacks.onLoadDemo();
    });

    actions.append(pickBtn, demoBtn);
    modal.append(header, catalogLabel, this.deckListEl, dropLabel, dropArea, guide, actions);
    backdrop.appendChild(modal);
    return backdrop;
  }

  private readonly handleFileInputChange = (): void => {
    const files = this.fileInputEl.files;
    if (files && files.length > 0) {
      const picked = Array.from(files);
      this.fileInputEl.value = '';
      this.closeModal();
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
      this.closeModal();
      void this.callbacks.onImportFiles(Array.from(files));
    }
  };
}
