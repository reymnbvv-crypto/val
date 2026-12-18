import type {
  DeckCatalogEntry,
  ImageGuideConfig,
  SlideDescriptor,
  SlideKind,
  TransitionPresetId,
} from '../types/presentation';
import { createDemoSlides } from './DemoDeckGenerator';
import type { PdfPageOverride, PdfSlideSampler } from '../engine/samplers/PdfSlideSampler';

export interface ManifestSlideEntry {
  kind?: SlideKind;
  guide?: ImageGuideConfig;
  src?: string;
  clipId?: string;
  clipOptions?: Record<string, unknown>;
  autoplay?: boolean;
  loop?: boolean;
  muted?: boolean;
  posterTimeSec?: number;
  svgMarkup?: string;
  meshPreset?: 'torus-knot' | 'icosahedron' | 'orbital-rings' | 'yersinia-pestis';
  title?: string;
  preset?: TransitionPresetId;
  durationMs?: number;
}

export interface DeckInsertionEntry extends ManifestSlideEntry {
  /** 0 表示插在 PDF 第 1 頁之前；N 表示插在 PDF 第 N 頁之後 */
  afterPage?: number;
  /** 直接替換 PDF 第 N 頁（1-based） */
  replacePage?: number;
}

export interface DeckManifest {
  title?: string;
  defaultPreset?: TransitionPresetId;
  /** 全場影片預設是否進頁自動播放（預設 true；各別影片仍可用 autoplay 單獨覆寫） */
  defaultVideoAutoplay?: boolean;
  pdf?: string;
  pageOverrides?: Record<string, PdfPageOverride>;
  insertions?: DeckInsertionEntry[];
  slides?: ManifestSlideEntry[];
}

export interface ResolvedDeck {
  deckId?: string;
  title: string;
  defaultPreset?: TransitionPresetId;
  slides: SlideDescriptor[];
  sourceKind: 'manifest-pdf' | 'manifest-images' | 'local-pdf' | 'local-images' | 'demo';
}

interface DeckCatalogFile {
  defaultDeck?: string;
  decks?: DeckCatalogEntry[];
}

const IMAGE_EXTENSIONS = /\.(png|jpe?g|webp|bmp|gif)$/i;
const PDF_EXTENSION = /\.pdf$/i;
const HTML_EXTENSION = /\.html?$/i;
const VIDEO_EXTENSION = /\.(mp4|webm|m4v|ogv)$/i;

/**
 * 簡報來源管理器（SlideDeckManager）：
 * 統一處理四種載入路徑並自動回收舊 Object URL 與 PDF 文件記憶體：
 * 1. `public/decks/decks.json` 多場次目錄（支援網址 `?deck=<id>` 直接開啟指定簡報）
 * 2. 複合清單 `manifest.json`（單一 PDF ＋ `insertions`/`replacePage` 穿插程式碼短片／SVG／3D，或混合序列）
 * 3. 本機檔案拖曳／選取匯入（PDF、多張圖片自然排序、或單檔 HTML 短片即時測試）
 * 4. 內建全功能範例簡報
 */
export class SlideDeckManager {
  private readonly pdfSampler: PdfSlideSampler;
  private activeObjectUrls: string[] = [];
  private activePdfDocKey: string | null = null;
  private catalog: DeckCatalogEntry[] = [];
  private defaultDeckId: string | null = null;

  constructor(pdfSampler: PdfSlideSampler) {
    this.pdfSampler = pdfSampler;
  }

  public getCatalog(): DeckCatalogEntry[] {
    return [...this.catalog];
  }

  public getRequestedDeckId(): string | null {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('deck')?.trim();
    return id && id.length > 0 ? id : null;
  }

  public async releaseActiveResources(): Promise<void> {
    await this.releasePreviousResources();
  }

  public async loadCatalog(): Promise<DeckCatalogEntry[]> {
    try {
      const res = await fetch('./decks/decks.json', { cache: 'no-store' });
      if (res.ok) {
        const parsed = (await res.json()) as DeckCatalogFile;
        this.defaultDeckId = parsed.defaultDeck?.trim() || null;
        if (Array.isArray(parsed.decks) && parsed.decks.length > 0) {
          this.catalog = this.sortCatalogEntries(parsed.decks);
          return this.getCatalog();
        }
      }
    } catch {
      // 若無目錄檔則保留預設項目
    }

    this.catalog = [
      {
        id: 'demo',
        title: '效果demo',
        description:
          '展示九大經典與進階 3D 粒子轉場風格、程式碼短片、互動 HTML、SVG 輪廓與 3D 點雲互轉（11 頁）',
        builtIn: true,
        pinned: true,
      },
    ];
    return this.getCatalog();
  }

  /**
   * 依「置頂優先（如效果demo），其餘依 updatedAt 由新到舊」穩定排序。
   */
  private sortCatalogEntries(entries: DeckCatalogEntry[]): DeckCatalogEntry[] {
    return entries
      .map((entry, idx) => ({ entry, idx }))
      .sort((a, b) => {
        const pinDiff = Number(Boolean(b.entry.pinned)) - Number(Boolean(a.entry.pinned));
        if (pinDiff !== 0) return pinDiff;

        const timeA = a.entry.updatedAt ? Date.parse(a.entry.updatedAt) : Number.NaN;
        const timeB = b.entry.updatedAt ? Date.parse(b.entry.updatedAt) : Number.NaN;
        const validA = Number.isFinite(timeA);
        const validB = Number.isFinite(timeB);
        if (validA && validB && timeB !== timeA) return timeB - timeA;
        if (validA !== validB) return validB ? 1 : -1;

        return a.idx - b.idx;
      })
      .map((item) => item.entry);
  }

  /**
   * 若網址含 `?deck=<id>` 則直接解析該簡報；否則回傳 null 交由主程式呈現首頁大廳。
   */
  public async loadInitialDeck(): Promise<ResolvedDeck | null> {
    await this.loadCatalog();

    const requestedDeckId = this.getRequestedDeckId();
    if (requestedDeckId) {
      return this.loadDeckById(requestedDeckId);
    }

    if (this.defaultDeckId) {
      return this.loadDeckById(this.defaultDeckId);
    }

    return null;
  }

  public async loadDeckById(deckId: string): Promise<ResolvedDeck | null> {
    if (deckId === 'demo') {
      return this.loadDemoDeck();
    }

    const entry = this.catalog.find((d) => d.id === deckId);
    if (entry?.builtIn) {
      return this.loadDemoDeck();
    }

    const manifestUrl = entry?.manifestUrl ?? `./decks/${deckId}/manifest.json`;
    const resolved = await this.tryLoadManifestUrl(manifestUrl, deckId);
    if (!resolved) {
      throw new Error(`簡報「${entry?.title ?? deckId}」尚未填入 PDF 或投影片項目`);
    }
    return resolved;
  }

  public async loadDemoDeck(): Promise<ResolvedDeck> {
    await this.releasePreviousResources();
    const entry = this.catalog.find((d) => d.id === 'demo');
    return {
      deckId: 'demo',
      title: entry?.title ?? '效果demo',
      slides: createDemoSlides(),
      sourceKind: 'demo',
    };
  }

  /**
   * 匯入使用者拖曳或選取的本機檔案（PDF、多張圖片或獨立 HTML 程式碼短片）。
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

    const htmlClips = files
      .filter((f) => f.type === 'text/html' || HTML_EXTENSION.test(f.name))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

    const videoFiles = files
      .filter((f) => f.type.startsWith('video/') || VIDEO_EXTENSION.test(f.name))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

    const imageFiles = files
      .filter((f) => f.type.startsWith('image/') || IMAGE_EXTENSIONS.test(f.name))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

    if (imageFiles.length === 0 && htmlClips.length === 0 && videoFiles.length === 0) {
      throw new Error('僅支援 .pdf、PNG / JPG / WebP 圖片、MP4 / WebM 影片或獨立 .html 程式碼短片');
    }

    await this.releasePreviousResources();

    const slides: SlideDescriptor[] = [];
    for (const [idx, file] of imageFiles.entries()) {
      const objectUrl = URL.createObjectURL(file);
      this.activeObjectUrls.push(objectUrl);
      slides.push({
        id: `local-img-${idx + 1}`,
        kind: 'image',
        title: file.name,
        src: objectUrl,
      });
    }

    for (const [idx, file] of videoFiles.entries()) {
      const objectUrl = URL.createObjectURL(file);
      this.activeObjectUrls.push(objectUrl);
      slides.push({
        id: `local-video-${idx + 1}`,
        kind: 'video',
        title: file.name,
        src: objectUrl,
        videoOptions: {
          autoplay: true,
          loop: false,
          muted: false,
        },
      });
    }

    for (const [idx, file] of htmlClips.entries()) {
      const objectUrl = URL.createObjectURL(file);
      this.activeObjectUrls.push(objectUrl);
      slides.push({
        id: `local-clip-${idx + 1}`,
        kind: 'clip',
        title: file.name,
        src: objectUrl,
      });
    }

    return {
      title: `本機簡報（${slides.length} 頁）`,
      slides,
      sourceKind: 'local-images',
    };
  }

  public async dispose(): Promise<void> {
    await this.releasePreviousResources();
  }

  private async tryLoadManifestUrl(
    manifestUrl: string,
    deckId: string,
  ): Promise<ResolvedDeck | null> {
    try {
      const res = await fetch(manifestUrl, { cache: 'no-store' });
      if (!res.ok) return null;
      const manifest = (await res.json()) as DeckManifest;
      const baseDir = this.extractBaseDir(manifestUrl);
      return await this.resolveManifest(manifest, baseDir, deckId);
    } catch {
      return null;
    }
  }

  private async resolveManifest(
    manifest: DeckManifest,
    baseDir: string,
    deckId: string,
  ): Promise<ResolvedDeck | null> {
    const title = manifest.title?.trim() || '我的簡報';
    const defaultVideoAutoplay = manifest.defaultVideoAutoplay ?? true;

    if (manifest.pdf && manifest.pdf.trim().length > 0) {
      const pdfUrl = this.resolveAssetPath(manifest.pdf.trim(), baseDir);
      await this.releasePreviousResources();
      const loaded = await this.pdfSampler.openDocument(
        { url: pdfUrl },
        title,
        manifest.pageOverrides,
      );
      this.activePdfDocKey = loaded.docKey;
      const mergedSlides = this.applyInsertions(
        loaded.slides,
        manifest.insertions,
        baseDir,
        defaultVideoAutoplay,
      );
      return {
        deckId,
        title,
        defaultPreset: manifest.defaultPreset,
        slides: mergedSlides,
        sourceKind: 'manifest-pdf',
      };
    }

    if (Array.isArray(manifest.slides) && manifest.slides.length > 0) {
      await this.releasePreviousResources();
      const slides: SlideDescriptor[] = manifest.slides.map((entry, idx) =>
        this.entryToDescriptor(
          entry,
          `manifest-slide-${idx + 1}`,
          baseDir,
          idx + 1,
          defaultVideoAutoplay,
        ),
      );
      return {
        deckId,
        title,
        defaultPreset: manifest.defaultPreset,
        slides,
        sourceKind: 'manifest-images',
      };
    }

    return null;
  }

  /**
   * 將 `insertions`（`afterPage` 穿插與 `replacePage` 取代）無縫套用至 PDF 分頁序列。
   */
  private applyInsertions(
    pdfSlides: SlideDescriptor[],
    insertions: DeckInsertionEntry[] | undefined,
    baseDir: string,
    defaultVideoAutoplay: boolean,
  ): SlideDescriptor[] {
    if (!Array.isArray(insertions) || insertions.length === 0) {
      return pdfSlides;
    }

    const replacements = new Map<number, DeckInsertionEntry>();
    const afterBuckets = new Map<number, DeckInsertionEntry[]>();

    for (const item of insertions) {
      if (typeof item.replacePage === 'number' && item.replacePage >= 1) {
        replacements.set(Math.floor(item.replacePage), item);
      } else {
        const after = Math.max(0, Math.floor(item.afterPage ?? pdfSlides.length));
        const list = afterBuckets.get(after) ?? [];
        list.push(item);
        afterBuckets.set(after, list);
      }
    }

    const result: SlideDescriptor[] = [];
    let insCounter = 0;

    const pushBucket = (pageNum: number): void => {
      const bucket = afterBuckets.get(pageNum);
      if (!bucket) return;
      for (const item of bucket) {
        insCounter += 1;
        result.push(
          this.entryToDescriptor(
            item,
            `insert-${pageNum}-${insCounter}`,
            baseDir,
            result.length + 1,
            defaultVideoAutoplay,
          ),
        );
      }
    };

    pushBucket(0);
    pdfSlides.forEach((slide, idx) => {
      const pageNum = idx + 1;
      const replacement = replacements.get(pageNum);
      if (replacement) {
        insCounter += 1;
        result.push(
          this.entryToDescriptor(
            replacement,
            `replace-${pageNum}-${insCounter}`,
            baseDir,
            pageNum,
            defaultVideoAutoplay,
          ),
        );
      } else {
        result.push(slide);
      }
      pushBucket(pageNum);
    });

    // 處理 afterPage 超出總頁數的穿插項目（統一附掛於末頁後）
    for (const [pageNum, bucket] of afterBuckets.entries()) {
      if (pageNum > pdfSlides.length) {
        for (const item of bucket) {
          insCounter += 1;
          result.push(
            this.entryToDescriptor(
              item,
              `insert-tail-${pageNum}-${insCounter}`,
              baseDir,
              result.length + 1,
              defaultVideoAutoplay,
            ),
          );
        }
      }
    }

    return result;
  }

  private entryToDescriptor(
    entry: ManifestSlideEntry,
    id: string,
    baseDir: string,
    order: number,
    defaultVideoAutoplay: boolean,
  ): SlideDescriptor {
    const inferredKind: SlideKind = entry.clipId
      ? 'clip'
      : entry.src && VIDEO_EXTENSION.test(entry.src)
        ? 'video'
        : 'image';
    const kind: SlideKind = entry.kind ?? inferredKind;

    return {
      id,
      kind,
      title: entry.title ?? `第 ${order} 頁`,
      guide: entry.guide,
      src: entry.src ? this.resolveAssetPath(entry.src, baseDir) : undefined,
      clipId: entry.clipId,
      clipOptions: entry.clipOptions,
      videoOptions:
        kind === 'video'
          ? {
              autoplay: entry.autoplay ?? defaultVideoAutoplay,
              loop: entry.loop ?? false,
              muted: entry.muted ?? false,
              posterTimeSec: entry.posterTimeSec,
            }
          : undefined,
      svgMarkup: entry.svgMarkup,
      meshPreset: entry.meshPreset,
      presetOverride: entry.preset,
      durationMsOverride: entry.durationMs,
    };
  }

  private extractBaseDir(manifestUrl: string): string {
    const slashIdx = manifestUrl.lastIndexOf('/');
    if (slashIdx < 0) return './';
    return manifestUrl.slice(0, slashIdx + 1);
  }

  private resolveAssetPath(pathStr: string, baseDir: string): string {
    if (/^(https?:|blob:|data:|\/|\.\/)/i.test(pathStr)) {
      return pathStr;
    }
    return `${baseDir}${pathStr}`;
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

