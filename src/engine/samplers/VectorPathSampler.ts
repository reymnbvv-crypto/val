import * as THREE from 'three';
import type {
  ISlideSampler,
  ParticleSampleData,
  PointCloudData,
  SlideDescriptor,
  SlideKind,
} from '../../types/presentation';
import { extractDominantBorderColor } from './BaseSampler';

const TARGET_WIDTH = 1920;
const TARGET_HEIGHT = 1080;
const ASPECT = 16 / 9;
const DEFAULT_CLOUD_POINTS = 22000;

interface ParsedSvgColor {
  r: number;
  g: number;
  b: number;
}

/**
 * SVG 向量路徑輪廓取樣器（VectorPathSampler）：
 * - 實際呼叫瀏覽器原生 `SVGGeometryElement.getTotalLength()` 與 `getPointAtLength()`
 *   沿所有 `<path>/<circle>/<rect>/<polygon>/<line>/<polyline>/<ellipse>` 精準撒點
 * - 產出與共用 WebGL 粒子池對齊的 `PointCloudData`，實現 2D 畫面與向量輪廓無縫點雲互轉
 */
export class VectorPathSampler implements ISlideSampler {
  public readonly supportedKinds: readonly SlideKind[] = ['svg'];

  public async sample(slide: SlideDescriptor): Promise<ParticleSampleData> {
    const markup = await this.resolveSvgMarkup(slide);

    const mountBox = document.createElement('div');
    mountBox.style.cssText =
      'position:fixed;left:-9999px;top:0;width:1920px;height:1080px;opacity:0;pointer-events:none;';
    mountBox.innerHTML = markup;
    document.body.appendChild(mountBox);

    const svgEl = mountBox.querySelector('svg');
    if (!svgEl) {
      mountBox.remove();
      throw new Error(`SVG 投影片 ${slide.id} 未包含有效的 <svg> 節點`);
    }

    const viewBoxAttr = svgEl.getAttribute('viewBox');
    let vbX = 0;
    let vbY = 0;
    let vbW = TARGET_WIDTH;
    let vbH = TARGET_HEIGHT;
    if (viewBoxAttr) {
      const nums = viewBoxAttr
        .trim()
        .split(/[\s,]+/)
        .map((n) => Number.parseFloat(n));
      if (nums.length === 4 && nums.every((n) => Number.isFinite(n))) {
        [vbX, vbY, vbW, vbH] = nums;
      }
    }

    const pointCloud = this.sampleSvgContours(svgEl, vbX, vbY, vbW, vbH, DEFAULT_CLOUD_POINTS);
    const canvas = await this.rasterizeSvgToCanvas(markup, slide.title ?? 'SVG 向量輪廓');
    mountBox.remove();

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
      pointCloud,
      dominantBgColor,
      aspectRatio: TARGET_WIDTH / TARGET_HEIGHT,
      sourceWidth: TARGET_WIDTH,
      sourceHeight: TARGET_HEIGHT,
      previewElement: canvas,
      dispose: () => {
        texture.dispose();
      },
    };
  }

  private sampleSvgContours(
    svgEl: SVGSVGElement,
    vbX: number,
    vbY: number,
    vbW: number,
    vbH: number,
    targetCount: number,
  ): PointCloudData {
    const geomEls = Array.from(
      svgEl.querySelectorAll('path, circle, ellipse, rect, polygon, polyline, line'),
    ).filter((el): el is SVGGeometryElement => {
      // 略過滿版背景矩形，專注在向量主體線條與圖示輪廓
      if (el.getAttribute('data-bg') === 'true') return false;
      return typeof (el as SVGGeometryElement).getTotalLength === 'function';
    });

    const segments: { el: SVGGeometryElement; length: number; color: ParsedSvgColor }[] = [];
    let totalLen = 0;

    for (const el of geomEls) {
      let len = 0;
      try {
        len = el.getTotalLength();
      } catch {
        continue;
      }
      if (!Number.isFinite(len) || len <= 0.5) continue;

      const style = window.getComputedStyle(el);
      const rawStroke = el.getAttribute('stroke') || style.stroke;
      const rawFill = el.getAttribute('fill') || style.fill;
      const color = this.parseCssColor(
        rawStroke && rawStroke !== 'none' ? rawStroke : rawFill && rawFill !== 'none' ? rawFill : '#dfb166',
      );
      segments.push({ el, length: len, color });
      totalLen += len;
    }

    if (segments.length === 0 || totalLen <= 0) {
      return { positions: new Float32Array(0), colors: new Float32Array(0), count: 0 };
    }

    const positions = new Float32Array(targetCount * 3);
    const colors = new Float32Array(targetCount * 3);
    let cursor = 0;

    for (let sIdx = 0; sIdx < segments.length; sIdx++) {
      const seg = segments[sIdx];
      const quota =
        sIdx === segments.length - 1
          ? targetCount - cursor
          : Math.max(1, Math.round((seg.length / totalLen) * targetCount));

      for (let i = 0; i < quota && cursor < targetCount; i++) {
        const dist = (i / Math.max(1, quota)) * seg.length;
        const pt = seg.el.getPointAtLength(dist);
        const u = (pt.x - vbX) / Math.max(1, vbW);
        const v = 1 - (pt.y - vbY) / Math.max(1, vbH);

        const p3 = cursor * 3;
        positions[p3] = (u - 0.5) * 2.0 * ASPECT;
        positions[p3 + 1] = (v - 0.5) * 2.0;
        positions[p3 + 2] = 0;

        colors[p3] = seg.color.r;
        colors[p3 + 1] = seg.color.g;
        colors[p3 + 2] = seg.color.b;
        cursor += 1;
      }
    }

    return { positions, colors, count: cursor };
  }

  private async rasterizeSvgToCanvas(markup: string, fallbackTitle: string): Promise<HTMLCanvasElement> {
    const canvas = document.createElement('canvas');
    canvas.width = TARGET_WIDTH;
    canvas.height = TARGET_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, TARGET_WIDTH, TARGET_HEIGHT);

    try {
      const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      try {
        const img = new Image();
        img.decoding = 'async';
        img.src = url;
        await img.decode();
        ctx.drawImage(img, 0, 0, TARGET_WIDTH, TARGET_HEIGHT);
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch {
      ctx.fillStyle = '#f4f2ec';
      ctx.font = '700 64px "PingFang TC", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(fallbackTitle, TARGET_WIDTH / 2, TARGET_HEIGHT / 2);
      ctx.textAlign = 'left';
    }

    return canvas;
  }

  private async resolveSvgMarkup(slide: SlideDescriptor): Promise<string> {
    if (slide.svgMarkup) {
      return slide.svgMarkup;
    }
    if (slide.src) {
      const res = await fetch(slide.src, { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`無法載入 SVG 檔案：${slide.src}`);
      }
      return res.text();
    }
    throw new Error(`SVG 投影片 ${slide.id} 缺少 svgMarkup 或 src`);
  }

  private parseCssColor(raw: string): ParsedSvgColor {
    const trimmed = raw.trim();
    const hexMatch = trimmed.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (hexMatch) {
      let hex = hexMatch[1];
      if (hex.length === 3) {
        hex = hex
          .split('')
          .map((c) => c + c)
          .join('');
      }
      return {
        r: Number.parseInt(hex.slice(0, 2), 16) / 255,
        g: Number.parseInt(hex.slice(2, 4), 16) / 255,
        b: Number.parseInt(hex.slice(4, 6), 16) / 255,
      };
    }

    const rgbMatch = trimmed.match(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
    if (rgbMatch) {
      return {
        r: Math.min(255, Number.parseInt(rgbMatch[1], 10)) / 255,
        g: Math.min(255, Number.parseInt(rgbMatch[2], 10)) / 255,
        b: Math.min(255, Number.parseInt(rgbMatch[3], 10)) / 255,
      };
    }

    return { r: 0.875, g: 0.694, b: 0.4 };
  }
}
