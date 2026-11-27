import * as THREE from 'three';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist';
import type {
  ISlideSampler,
  ParticleSampleData,
  SlideDescriptor,
  SlideKind,
  TransitionPresetId,
} from '../../types/presentation';
import { extractDominantBorderColor } from './BaseSampler';

// 本機離線 Worker 路徑（由 Vite 打包至 dist/assets，零 CDN 依賴）
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const TARGET_WIDTH = 1920;
const TARGET_HEIGHT = 1080;

export interface PdfPageOverride {
  preset?: TransitionPresetId;
  durationMs?: number;
}

export interface LoadedPdfDeck {
  docKey: string;
  pageCount: number;
  slides: SlideDescriptor[];
}

interface PdfEntry {
  doc: PDFDocumentProxy;
  task: PDFDocumentLoadingTask;
}

/**
 * 本機離線 PDF 投影片取樣器：
 * 直接解析 PowerPoint / Canva / Google Slides 匯出的 `.pdf`，
 * 逐頁光柵化為標準 1920×1080 畫布並建立 GPU Texture 與背景主色。
 */
export class PdfSlideSampler implements ISlideSampler {
  public readonly supportedKinds: readonly SlideKind[] = ['pdf-page'];

  private readonly documents = new Map<string, PdfEntry>();
  private docSeq = 0;

  /**
   * 載入 PDF（支援 ArrayBuffer 拖曳檔或本機 URL），回傳所有分頁的 SlideDescriptor。
   */
  public async openDocument(
    source: { data: ArrayBuffer } | { url: string },
    titlePrefix: string,
    pageOverrides?: Record<string, PdfPageOverride>,
  ): Promise<LoadedPdfDeck> {
    const loadingTask = pdfjsLib.getDocument({
      ...source,
      useSystemFonts: true,
    });

    const pdfDoc = await loadingTask.promise;
    const docKey = `pdf-${++this.docSeq}`;
    this.documents.set(docKey, { doc: pdfDoc, task: loadingTask });

    const slides: SlideDescriptor[] = [];
    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      const override = pageOverrides?.[String(pageNum)];
      slides.push({
        id: `${docKey}-p${pageNum}`,
        kind: 'pdf-page',
        title: `${titlePrefix} — 第 ${pageNum} 頁`,
        src: docKey,
        pdfPageIndex: pageNum,
        presetOverride: override?.preset,
        durationMsOverride: override?.durationMs,
      });
    }

    return {
      docKey,
      pageCount: pdfDoc.numPages,
      slides,
    };
  }

  public async sample(slide: SlideDescriptor): Promise<ParticleSampleData> {
    const docKey = slide.src;
    const pageIndex = slide.pdfPageIndex ?? 1;
    if (!docKey) {
      throw new Error(`PDF 投影片 ${slide.id} 缺少文件識別碼`);
    }

    const entry = this.documents.get(docKey);
    if (!entry) {
      throw new Error(`找不到已載入的 PDF 文件 (${docKey})`);
    }

    const page = await entry.doc.getPage(pageIndex);
    const baseViewport = page.getViewport({ scale: 1 });

    // 等比縮放至 1920×1080 內，確保 16:9 與非 16:9 PDF 都不會變形裁切
    const scale = Math.min(TARGET_WIDTH / baseViewport.width, TARGET_HEIGHT / baseViewport.height);
    const renderViewport = page.getViewport({ scale });

    const pageCanvas = document.createElement('canvas');
    pageCanvas.width = Math.max(1, Math.round(renderViewport.width));
    pageCanvas.height = Math.max(1, Math.round(renderViewport.height));
    const pageCtx = pageCanvas.getContext('2d');
    if (!pageCtx) {
      throw new Error('無法建立 PDF 渲染暫存畫布');
    }

    // 預填純白底色（防止透明底 PDF 頁面出現黑色破圖）
    pageCtx.fillStyle = '#ffffff';
    pageCtx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);

    await page.render({
      canvasContext: pageCtx,
      viewport: renderViewport,
      canvas: pageCanvas,
    }).promise;
    page.cleanup();

    // 合成至統一 1920×1080 畫布（若原始即為 16:9 則直接滿版貼合）
    let finalCanvas = pageCanvas;
    const dominantBgColor = extractDominantBorderColor(pageCanvas);

    if (pageCanvas.width !== TARGET_WIDTH || pageCanvas.height !== TARGET_HEIGHT) {
      finalCanvas = document.createElement('canvas');
      finalCanvas.width = TARGET_WIDTH;
      finalCanvas.height = TARGET_HEIGHT;
      const finalCtx = finalCanvas.getContext('2d');
      if (finalCtx) {
        finalCtx.fillStyle = `rgb(${Math.round(dominantBgColor.r * 255)}, ${Math.round(dominantBgColor.g * 255)}, ${Math.round(dominantBgColor.b * 255)})`;
        finalCtx.fillRect(0, 0, TARGET_WIDTH, TARGET_HEIGHT);
        const offsetX = Math.round((TARGET_WIDTH - pageCanvas.width) / 2);
        const offsetY = Math.round((TARGET_HEIGHT - pageCanvas.height) / 2);
        finalCtx.drawImage(pageCanvas, offsetX, offsetY);
      }
    }

    const texture = new THREE.CanvasTexture(finalCanvas);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.NoColorSpace;
    texture.needsUpdate = true;

    return {
      texture,
      salienceTexture: null,
      dominantBgColor,
      aspectRatio: finalCanvas.width / Math.max(1, finalCanvas.height),
      sourceWidth: finalCanvas.width,
      sourceHeight: finalCanvas.height,
      previewElement: finalCanvas,
      dispose: () => {
        texture.dispose();
      },
    };
  }

  /**
   * 釋放指定或所有舊 PDF 文件實例（切換簡報時回收記憶體）。
   */
  public async releaseDocument(docKey?: string): Promise<void> {
    if (docKey) {
      const entry = this.documents.get(docKey);
      if (entry) {
        this.documents.delete(docKey);
        await entry.task.destroy();
      }
      return;
    }

    const all = Array.from(this.documents.values());
    this.documents.clear();
    await Promise.all(all.map((entry) => entry.task.destroy()));
  }
}
