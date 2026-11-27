export interface DropzoneCallbacks {
  onImportFiles(files: FileList | File[]): Promise<void>;
  onLoadDemo(): Promise<void>;
}

/**
 * 離線簡報匯入彈窗、全視窗拖曳感應層與預載進度遮罩：
 * - 任意時刻可直接將 Canva / PowerPoint / Google Slides 匯出的 `.pdf` 或多張圖片拖進視窗
 * - 預載時顯示精準頁數與進度條，確保上台前全頁完成 GPU Texture 上傳
 */
export class DropzoneOverlay {
  private readonly rootEl: HTMLElement;
  private readonly callbacks: DropzoneCallbacks;

  private readonly dragCurtainEl: HTMLDivElement;
  private readonly modalBackdropEl: HTMLDivElement;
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
        <div class="drop-drag-sub">支援 Canva / PowerPoint / Google Slides 匯出之 PDF 或多張 16:9 PNG / WebP / JPG</div>
      </div>
    `;

    // 2. 匯入彈窗（點擊控制列「匯入簡報」或按 O 開啟）
    this.fileInputEl = document.createElement('input');
    this.fileInputEl.type = 'file';
    this.fileInputEl.accept = '.pdf,application/pdf,image/png,image/jpeg,image/webp';
    this.fileInputEl.multiple = true;
    this.fileInputEl.style.display = 'none';
    this.fileInputEl.addEventListener('change', this.handleFileInputChange);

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
    modal.setAttribute('aria-label', '匯入簡報檔案');

    const header = document.createElement('div');
    header.className = 'hud-help-header';
    const title = document.createElement('h2');
    title.className = 'hud-help-title';
    title.textContent = '匯入你的簡報（完全離線處理）';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.id = 'btn-close-import';
    closeBtn.className = 'hud-btn';
    closeBtn.textContent = '關閉 (Esc)';
    closeBtn.addEventListener('click', () => this.closeModal());
    header.append(title, closeBtn);

    const dropArea = document.createElement('div');
    dropArea.className = 'import-drop-area';
    dropArea.id = 'import-drop-area';
    dropArea.innerHTML = `
      <div class="import-drop-headline">拖曳檔案到此處，或點擊選取檔案</div>
      <div class="import-drop-meta">支援單一 <strong>.pdf</strong> 簡報，或一次選取多張 <strong>PNG / WebP / JPG</strong>（自動依數字排序）</div>
    `;
    dropArea.addEventListener('click', () => this.fileInputEl.click());

    const guide = document.createElement('div');
    guide.className = 'import-guide';
    guide.innerHTML = `
      <div class="import-guide-title">如何從常見簡報軟體匯出（零跑版）</div>
      <ul>
        <li><strong>PowerPoint</strong>：檔案 → 匯出 → 建立 PDF（或另存為 PNG 圖片）</li>
        <li><strong>Canva</strong>：分享 → 下載 → 選擇「標準 PDF」或 1920×1080 PNG</li>
        <li><strong>Google Slides</strong>：檔案 → 下載 → PDF 文件（.pdf）</li>
      </ul>
      <div class="import-guide-note">正式上台建議將 PDF 放入 <code>public/slides/</code> 並設定 <code>manifest.json</code>，開啟網頁即自動預載放映。</div>
    `;

    const actions = document.createElement('div');
    actions.className = 'import-actions';

    const pickBtn = document.createElement('button');
    pickBtn.type = 'button';
    pickBtn.id = 'btn-pick-files';
    pickBtn.className = 'hud-btn is-active';
    pickBtn.textContent = '選取 PDF 或圖片檔';
    pickBtn.addEventListener('click', () => this.fileInputEl.click());

    const demoBtn = document.createElement('button');
    demoBtn.type = 'button';
    demoBtn.id = 'btn-load-demo';
    demoBtn.className = 'hud-btn';
    demoBtn.textContent = '切回內建 6 頁範例簡報';
    demoBtn.addEventListener('click', () => {
      this.closeModal();
      void this.callbacks.onLoadDemo();
    });

    actions.append(pickBtn, demoBtn);
    modal.append(header, dropArea, guide, actions);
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
