import type { SlideDescriptor, TransitionPresetId } from '../types/presentation';
import { createDemoSlides } from './DemoDeckGenerator';
import type { PdfPageOverride, PdfSlideSampler } from '../engine/samplers/PdfSlideSampler';

export interface ManifestSlideEntry {
  src: string;
  title?: string;
  preset?: TransitionPresetId;
  durationMs?: number;
}

export interface DeckManifest {
  title?: string;
  defaultPreset?: TransitionPresetId;
  pdf?: string;
  pageOverrides?: Record<string, PdfPageOverride>;
  slides?: ManifestSlideEntry[];
}

export interface ResolvedDeck {
  title: string;
  defaultPreset?: TransitionPresetId;
  slides: SlideDescriptor[];
  sourceKind: 'manifest-pdf' | 'manifest-images' | 'local-pdf' | 'local-images' | 'demo';
}

const IMAGE_EXTENSIONS = /\.(png|jpe?g|webp|bmp|gif)$/i;
const PDF_EXTENSION = /\.pdf$/i;

/**
 * 簡報來源管理器（SlideDeckManager）：
 * 統一處理三種載入路徑並自動回收舊 Object URL 與 PDF 文件記憶體：
 * 1. `public/slides/manifest.json`（正式上台資料夾模式：支援單一 PDF 或圖片序列與逐頁轉場設定）
 * 2. 本機檔案拖曳／選取匯入（單一 PDF 或多張圖片自然數值排序）
 * 3. 內建 6 頁高質感範例簡報
 */
export class SlideDeckManager {
  private readonly pdfSampler: PdfSlideSampler;
  private activeObjectUrls: string[] = [];
  private activePdfDocKey: string | null = null;

  constructor(pdfSampler: PdfSlideSampler) {
    this.pdfSampler = pdfSampler;
  }

  /**
   * 啟動時嘗試讀取 `./slides/manifest.json`；若未設定內容則回傳內建範例簡報。
   */
  public async loadInitialDeck(): Promise<ResolvedDeck> {
    try {
      const res = await fetch('./slides/manifest.json', { cache: 'no-store' });
      if (res.ok) {
        const manifest = (await res.json()) as DeckManifest;
        const fromManifest = await this.resolveManifest(manifest);
        if (fromManifest) {
          return fromManifest;
        }
      }
    } catch {
      // 若無 manifest 或開啟於受限環境，靜默切換回內建範例簡報
    }

    return this.loadDemoDeck();
  }

  public async loadDemoDeck(): Promise<ResolvedDeck> {
    await this.releasePreviousResources();
    return {
      title: '內建範例簡報',
      slides: createDemoSlides(),
      sourceKind: 'demo',
    };
  }

  /**
   * 匯入使用者拖曳或選取的本機檔案（PDF 或多張圖片）。
   */
  public async importLocalFiles(fileList: FileList | File[]): Promise<ResolvedDeck> {
    const files = Array.from(fileList);
    if (files.length === 0) {
      throw new Error('未選取任何檔案');
    }

    const pdfFile = files.find(
      (f) => f.type === 'application/pdf' || PDF_EXTENSION.test(f.name),
    );
    if (pdfFile) {
      await this.releasePreviousResources();
      const buffer = await pdfFile.arrayBuffer();
      const title = pdfFile.name.replace(PDF_EXTENSION, '');
      const loaded = await this.pdfSampler.openDocument({ data: buffer }, title);
      this.activePdfDocKey = loaded.docKey;
      return {
        title,
        slides: loaded.slides,
        sourceKind: 'local-pdf',
      };
    }

    const imageFiles = files
      .filter((f) => f.type.startsWith('image/') || IMAGE_EXTENSIONS.test(f.name))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

    if (imageFiles.length === 0) {
      throw new Error('僅支援 .pdf 或 PNG / JPG / WebP 圖片檔案');
    }

    await this.releasePreviousResources();

    const slides: SlideDescriptor[] = imageFiles.map((file, idx) => {
      const objectUrl = URL.createObjectURL(file);
      this.activeObjectUrls.push(objectUrl);
      return {
        id: `local-img-${idx + 1}`,
        kind: 'image',
        title: file.name,
        src: objectUrl,
      };
    });

    return {
      title: `本機圖片簡報（${slides.length} 頁）`,
      slides,
      sourceKind: 'local-images',
    };
  }

  public async dispose(): Promise<void> {
    await this.releasePreviousResources();
  }

  private async resolveManifest(manifest: DeckManifest): Promise<ResolvedDeck | null> {
    const title = manifest.title?.trim() || '我的簡報';

    if (manifest.pdf && manifest.pdf.trim().length > 0) {
      const pdfUrl = this.resolveSlidePath(manifest.pdf.trim());
      await this.releasePreviousResources();
      const loaded = await this.pdfSampler.openDocument(
        { url: pdfUrl },
        title,
        manifest.pageOverrides,
      );
      this.activePdfDocKey = loaded.docKey;
      return {
        title,
        defaultPreset: manifest.defaultPreset,
        slides: loaded.slides,
        sourceKind: 'manifest-pdf',
      };
    }

    if (Array.isArray(manifest.slides) && manifest.slides.length > 0) {
      await this.releasePreviousResources();
      const slides: SlideDescriptor[] = manifest.slides.map((entry, idx) => ({
        id: `manifest-slide-${idx + 1}`,
        kind: 'image',
        title: entry.title ?? `第 ${idx + 1} 頁`,
        src: this.resolveSlidePath(entry.src),
        presetOverride: entry.preset,
        durationMsOverride: entry.durationMs,
      }));
      return {
        title,
        defaultPreset: manifest.defaultPreset,
        slides,
        sourceKind: 'manifest-images',
      };
    }

    return null;
  }

  private resolveSlidePath(pathStr: string): string {
    if (/^(https?:|blob:|data:|\/|\.\/)/i.test(pathStr)) {
      return pathStr;
    }
    return `./slides/${pathStr}`;
  }

  private async releasePreviousResources(): Promise<void> {
    for (const url of this.activeObjectUrls) {
      URL.revokeObjectURL(url);
    }
    this.activeObjectUrls = [];

    if (this.activePdfDocKey) {
      const key = this.activePdfDocKey;
      this.activePdfDocKey = null;
      await this.pdfSampler.releaseDocument(key);
    }
  }
}
