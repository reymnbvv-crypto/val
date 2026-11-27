import * as THREE from 'three';
import type {
  ISlideSampler,
  ParticleSampleData,
  SlideDescriptor,
  SlideKind,
} from '../../types/presentation';
import { extractDominantBorderColor } from './BaseSampler';

const TARGET_WIDTH = 1920;
const TARGET_HEIGHT = 1080;

/**
 * 圖片與 Canvas 投影片取樣器：
 * - 支援外部 PNG / WebP / JPG（自動 decode() 並統一等比置中至 1920×1080）
 * - 支援程式生成 Canvas（零額外複製）
 * - 建立 GPU Texture（LinearFilter + ClampToEdge）並分析主背景色
 */
export class ImageTextureSampler implements ISlideSampler {
  public readonly supportedKinds: readonly SlideKind[] = ['image'];

  public async sample(slide: SlideDescriptor): Promise<ParticleSampleData> {
    const canvas = await this.resolveCanvas(slide);
    const dominantBgColor = extractDominantBorderColor(canvas);

    const texture = new THREE.CanvasTexture(canvas);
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
      aspectRatio: canvas.width / Math.max(1, canvas.height),
      sourceWidth: canvas.width,
      sourceHeight: canvas.height,
      previewElement: canvas,
      dispose: () => {
        texture.dispose();
      },
    };
  }

  private async resolveCanvas(slide: SlideDescriptor): Promise<HTMLCanvasElement> {
    if (slide.canvas) {
      return slide.canvas;
    }

    if (!slide.src) {
      throw new Error(`投影片 ${slide.id} 缺少圖片來源或畫布`);
    }

    const img = new Image();
    img.decoding = 'async';
    img.crossOrigin = 'anonymous';
    img.src = slide.src;

    await img.decode();

    // 等比居中繪製於標準 1920x1080 畫布，確保不同尺寸匯出圖與粒子網格完美對齊
    const canvas = document.createElement('canvas');
    canvas.width = TARGET_WIDTH;
    canvas.height = TARGET_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('無法建立投影片光柵化畫布');
    }

    const borderBg = extractDominantBorderColor(img);
    ctx.fillStyle = `rgb(${Math.round(borderBg.r * 255)}, ${Math.round(borderBg.g * 255)}, ${Math.round(borderBg.b * 255)})`;
    ctx.fillRect(0, 0, TARGET_WIDTH, TARGET_HEIGHT);

    const scale = Math.min(TARGET_WIDTH / img.naturalWidth, TARGET_HEIGHT / img.naturalHeight);
    const drawW = Math.round(img.naturalWidth * scale);
    const drawH = Math.round(img.naturalHeight * scale);
    const offsetX = Math.round((TARGET_WIDTH - drawW) / 2);
    const offsetY = Math.round((TARGET_HEIGHT - drawH) / 2);
    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

    return canvas;
  }
}
