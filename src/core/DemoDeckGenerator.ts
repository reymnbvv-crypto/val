import type { SlideDescriptor } from '../types/presentation';

const SLIDE_W = 1920;
const SLIDE_H = 1080;
const FONT_DISPLAY =
  '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", "SF Pro Display", system-ui, sans-serif';
const FONT_MONO = '"SF Mono", "JetBrains Mono", ui-monospace, monospace';

function createCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = SLIDE_W;
  canvas.height = SLIDE_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('無法建立 2D Canvas 繪圖環境');
  }
  return [canvas, ctx];
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawSlideNumber(ctx: CanvasRenderingContext2D, page: number, total: number, dark: boolean): void {
  ctx.save();
  ctx.font = `500 24px ${FONT_MONO}`;
  ctx.fillStyle = dark ? 'rgba(244, 242, 236, 0.42)' : 'rgba(20, 24, 31, 0.42)';
  ctx.textAlign = 'right';
  ctx.fillText(`${String(page).padStart(2, '0')} / ${String(total).padStart(2, '0')}`, SLIDE_W - 96, SLIDE_H - 64);

  ctx.textAlign = 'left';
  ctx.font = `500 22px ${FONT_DISPLAY}`;
  ctx.fillText('PARTICLE PRESENTATION ENGINE', 96, SLIDE_H - 64);
  ctx.restore();
}

function renderSlide1Cover(): HTMLCanvasElement {
  const [canvas, ctx] = createCanvas();

  // 深墨黑基底搭配柔和徑向光源（無紫光）
  ctx.fillStyle = '#0d1015';
  ctx.fillRect(0, 0, SLIDE_W, SLIDE_H);

  const glow = ctx.createRadialGradient(1420, 440, 40, 1420, 440, 620);
  glow.addColorStop(0, 'rgba(223, 177, 102, 0.22)');
  glow.addColorStop(0.5, 'rgba(88, 184, 168, 0.08)');
  glow.addColorStop(1, 'rgba(13, 16, 21, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, SLIDE_W, SLIDE_H);

  // 右側幾何軌道圓環與金色微點（粒子轉場視覺焦點）
  ctx.save();
  ctx.translate(1420, 500);
  const radii = [120, 190, 265, 340];
  radii.forEach((radius, idx) => {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.strokeStyle =
      idx === 1 ? 'rgba(223, 177, 102, 0.55)' : `rgba(244, 242, 236, ${0.14 - idx * 0.025})`;
    ctx.lineWidth = idx === 1 ? 2.5 : 1.5;
    ctx.stroke();
  });

  // 環上星點群
  for (let i = 0; i < 42; i++) {
    const angle = (i / 42) * Math.PI * 2 + 0.4;
    const ring = radii[i % radii.length] + Math.sin(i * 3.1) * 18;
    const x = Math.cos(angle) * ring;
    const y = Math.sin(angle) * ring;
    const size = i % 5 === 0 ? 7 : 3.5;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fillStyle = i % 3 === 0 ? '#dfb166' : i % 3 === 1 ? '#58b8a8' : '#f4f2ec';
    ctx.fill();
  }
  ctx.restore();

  // 左側主視覺標題
  ctx.fillStyle = '#dfb166';
  ctx.fillRect(116, 268, 72, 5);

  ctx.fillStyle = '#f4f2ec';
  ctx.font = `700 104px ${FONT_DISPLAY}`;
  ctx.fillText('粒子轉場', 112, 412);
  ctx.fillText('網頁簡報系統', 112, 540);

  ctx.fillStyle = 'rgba(244, 242, 236, 0.72)';
  ctx.font = `400 34px ${FONT_DISPLAY}`;
  ctx.fillText('WebGL 即時粒子變形引擎 × 上台防翻車操控體驗', 116, 636);

  ctx.fillStyle = 'rgba(244, 242, 236, 0.45)';
  ctx.font = `500 24px ${FONT_MONO}`;
  ctx.fillText('60–120 FPS  ·  100% OFFLINE  ·  PDF / PNG / HYBRID READY', 116, 724);

  drawSlideNumber(ctx, 1, 6, true);
  return canvas;
}

function renderSlide2Pillars(): HTMLCanvasElement {
  const [canvas, ctx] = createCanvas();

  // 暖象牙白紙感背景（刻意測試深底→淺底大幅對比轉場）
  ctx.fillStyle = '#f6f3ec';
  ctx.fillRect(0, 0, SLIDE_W, SLIDE_H);

  // 頂部細標記與標題
  ctx.fillStyle = '#b4782a';
  ctx.font = `600 24px ${FONT_MONO}`;
  ctx.fillText('01 / CORE ARCHITECTURE', 112, 148);

  ctx.fillStyle = '#15181e';
  ctx.font = `700 72px ${FONT_DISPLAY}`;
  ctx.fillText('專為實戰演講打造的三項核心原則', 112, 244);

  const items = [
    {
      num: '01',
      accent: '#b4782a',
      title: '零跑版、高幀率',
      body: '直接讀取 Canva、PowerPoint 與 Google Slides 匯出的 PDF 或 16:9 圖片序列，全數駐留 GPU 顯存。',
    },
    {
      num: '02',
      accent: '#23796d',
      title: '電影級主體粒子重組',
      body: '自動分離背景與前景顯著內容，背景柔順過渡，文字與圖表以 Curl Noise 及 3D 景深重塑。',
    },
    {
      num: '03',
      accent: '#2e4c73',
      title: '簡報筆連按絕不卡死',
      body: '攔截 F5 誤重整、轉場中途即時捕捉粒子狀態無縫轉向，並配備 KeyT 一鍵降級保護機制。',
    },
  ];

  items.forEach((item, idx) => {
    const x = 112 + idx * 580;
    const y = 340;
    const w = 532;
    const h = 520;

    drawRoundedRect(ctx, x, y, w, h, 20);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(21, 24, 30, 0.09)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = item.accent;
    ctx.fillRect(x + 44, y + 48, 56, 6);

    ctx.font = `700 54px ${FONT_MONO}`;
    ctx.fillStyle = item.accent;
    ctx.fillText(item.num, x + 44, y + 132);

    ctx.font = `700 38px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#15181e';
    ctx.fillText(item.title, x + 44, y + 216);

    // 手動換行文字
    ctx.font = `400 28px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#474e59';
    drawWrappedText(ctx, item.body, x + 44, y + 284, w - 88, 44);
  });

  drawSlideNumber(ctx, 2, 6, false);
  return canvas;
}

function renderSlide3Metrics(): HTMLCanvasElement {
  const [canvas, ctx] = createCanvas();

  ctx.fillStyle = '#0c1824';
  ctx.fillRect(0, 0, SLIDE_W, SLIDE_H);

  ctx.fillStyle = '#58b8a8';
  ctx.font = `600 24px ${FONT_MONO}`;
  ctx.fillText('02 / GPU PERFORMANCE BENCHMARK', 112, 140);

  ctx.fillStyle = '#f4f2ec';
  ctx.font = `700 68px ${FONT_DISPLAY}`;
  ctx.fillText('單一 Uniform 驅動十萬級粒子渲染', 112, 232);

  // 左側三個大指標
  const kpis = [
    { val: '129,600', unit: '超高細緻度粒子數', color: '#dfb166' },
    { val: '< 0.2 ms', unit: 'FBO 連按中斷快照耗時', color: '#58b8a8' },
    { val: '0 %', unit: '靜止放映時 GPU 待機耗用', color: '#f4f2ec' },
  ];

  kpis.forEach((kpi, idx) => {
    const y = 340 + idx * 192;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    drawRoundedRect(ctx, 112, y, 560, 156, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = kpi.color;
    ctx.font = `700 64px ${FONT_MONO}`;
    ctx.fillText(kpi.val, 152, y + 84);

    ctx.fillStyle = 'rgba(244, 242, 236, 0.68)';
    ctx.font = `400 26px ${FONT_DISPLAY}`;
    ctx.fillText(kpi.unit, 152, y + 128);
  });

  // 右側資料柱狀與趨勢圖表
  const chartX = 760;
  const chartY = 340;
  const chartW = 1048;
  const chartH = 540;

  drawRoundedRect(ctx, chartX, chartY, chartW, chartH, 20);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = 'rgba(244, 242, 236, 0.78)';
  ctx.font = `600 28px ${FONT_DISPLAY}`;
  ctx.fillText('不同粒子檔位實測幀率表現（FPS）', chartX + 48, chartY + 62);

  // 水平參考線
  for (let i = 0; i <= 4; i++) {
    const ly = chartY + 120 + i * 82;
    ctx.beginPath();
    ctx.moveTo(chartX + 96, ly);
    ctx.lineTo(chartX + chartW - 56, ly);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = 'rgba(244, 242, 236, 0.42)';
    ctx.font = `500 20px ${FONT_MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${120 - i * 30}`, chartX + 80, ly + 7);
  }
  ctx.textAlign = 'left';

  const bars = [
    { label: 'CSS 降級', fps: 120, color: '#8ba4bd' },
    { label: '中 32K', fps: 118, color: '#58b8a8' },
    { label: '高 73K', fps: 98, color: '#dfb166' },
    { label: '超高 130K', fps: 76, color: '#d68259' },
  ];

  const baseLine = chartY + 448;
  const maxBarH = 328;
  bars.forEach((bar, i) => {
    const bx = chartX + 160 + i * 212;
    const bh = (bar.fps / 120) * maxBarH;
    drawRoundedRect(ctx, bx, baseLine - bh, 118, bh, 10);
    ctx.fillStyle = bar.color;
    ctx.fill();

    ctx.fillStyle = '#f4f2ec';
    ctx.font = `700 26px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${bar.fps}`, bx + 59, baseLine - bh - 16);

    ctx.fillStyle = 'rgba(244, 242, 236, 0.72)';
    ctx.font = `500 24px ${FONT_DISPLAY}`;
    ctx.fillText(bar.label, bx + 59, baseLine + 44);
  });
  ctx.textAlign = 'left';

  drawSlideNumber(ctx, 3, 6, true);
  return canvas;
}

function renderSlide4Pipeline(): HTMLCanvasElement {
  const [canvas, ctx] = createCanvas();

  ctx.fillStyle = '#f3ede4';
  ctx.fillRect(0, 0, SLIDE_W, SLIDE_H);

  ctx.fillStyle = '#a85a32';
  ctx.font = `600 24px ${FONT_MONO}`;
  ctx.fillText('03 / MODULAR PIPELINE', 112, 144);

  ctx.fillStyle = '#181a1f';
  ctx.font = `700 68px ${FONT_DISPLAY}`;
  ctx.fillText('擷取與渲染完全解耦的通用管線', 112, 236);

  const stages = [
    {
      step: 'STAGE 01',
      title: '多來源擷取器',
      sub: 'Sampler Registry',
      tags: ['PDF 離線光柵化', 'PNG / WebP 圖片', '影片與 HTML 混合層'],
      color: '#256b62',
    },
    {
      step: 'STAGE 02',
      title: '統一粒子轉場中心',
      sub: 'ParticleTransitionManager',
      tags: ['顯著度前景加權', 'FBO 連按中斷快照', '四大 GLSL 風格切換'],
      color: '#b4782a',
    },
    {
      step: 'STAGE 03',
      title: '安全放映舞台',
      sub: 'Stage & Failsafe Shield',
      tags: ['16:9 居中與 DPR 鎖定', 'F5 全螢幕防誤觸', 'KeyT 降級與自癒'],
      color: '#a85a32',
    },
  ];

  stages.forEach((stage, i) => {
    const x = 112 + i * 594;
    const y = 344;
    const w = 510;
    const h = 500;

    drawRoundedRect(ctx, x, y, w, h, 22);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(24, 26, 31, 0.1)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 頂部色條
    drawRoundedRect(ctx, x, y, w, 16, 8);
    ctx.fillStyle = stage.color;
    ctx.fill();

    ctx.fillStyle = stage.color;
    ctx.font = `700 22px ${FONT_MONO}`;
    ctx.fillText(stage.step, x + 42, y + 78);

    ctx.fillStyle = '#181a1f';
    ctx.font = `700 40px ${FONT_DISPLAY}`;
    ctx.fillText(stage.title, x + 42, y + 144);

    ctx.fillStyle = '#6c7380';
    ctx.font = `500 22px ${FONT_MONO}`;
    ctx.fillText(stage.sub, x + 42, y + 188);

    stage.tags.forEach((tag, tIdx) => {
      const ty = y + 244 + tIdx * 74;
      drawRoundedRect(ctx, x + 42, ty, w - 84, 54, 12);
      ctx.fillStyle = '#f6f3ec';
      ctx.fill();

      ctx.fillStyle = stage.color;
      ctx.beginPath();
      ctx.arc(x + 68, ty + 27, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#252932';
      ctx.font = `500 25px ${FONT_DISPLAY}`;
      ctx.fillText(tag, x + 90, ty + 36);
    });

    // 箭頭連接
    if (i < 2) {
      const ax = x + w + 18;
      const ay = y + h / 2;
      ctx.strokeStyle = '#9e978b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax + 44, ay);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ax + 32, ay - 12);
      ctx.lineTo(ax + 48, ay);
      ctx.lineTo(ax + 32, ay + 12);
      ctx.stroke();
    }
  });

  drawSlideNumber(ctx, 4, 6, false);
  return canvas;
}

function renderSlide5Quote(): HTMLCanvasElement {
  const [canvas, ctx] = createCanvas();

  // 大面積留白深色頁，特別適合展現前景文字粒子飄散重組
  ctx.fillStyle = '#101216';
  ctx.fillRect(0, 0, SLIDE_W, SLIDE_H);

  ctx.fillStyle = '#dfb166';
  ctx.fillRect(220, 326, 8, 356);

  ctx.fillStyle = '#f4f2ec';
  ctx.font = `700 84px ${FONT_DISPLAY}`;
  ctx.fillText('好的簡報特效，', 280, 444);
  ctx.fillText('應該讓訊息更深刻，', 280, 560);
  ctx.fillStyle = '#dfb166';
  ctx.fillText('而不是讓現場更緊張。', 280, 676);

  ctx.fillStyle = 'rgba(244, 242, 236, 0.5)';
  ctx.font = `400 28px ${FONT_DISPLAY}`;
  ctx.fillText('按 [ / ] 切換 4 種轉場風格 · 按 Q 調整細緻度 · 按 T 測試即時降級', 280, 790);

  drawSlideNumber(ctx, 5, 6, true);
  return canvas;
}

function renderSlide6Outro(): HTMLCanvasElement {
  const [canvas, ctx] = createCanvas();

  ctx.fillStyle = '#0b1c1b';
  ctx.fillRect(0, 0, SLIDE_W, SLIDE_H);

  const glow = ctx.createRadialGradient(420, 540, 30, 420, 540, 560);
  glow.addColorStop(0, 'rgba(88, 184, 168, 0.16)');
  glow.addColorStop(1, 'rgba(11, 28, 27, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, SLIDE_W, SLIDE_H);

  ctx.fillStyle = '#58b8a8';
  ctx.font = `600 24px ${FONT_MONO}`;
  ctx.fillText('READY FOR STAGE', 116, 236);

  ctx.fillStyle = '#f4f2ec';
  ctx.font = `700 96px ${FONT_DISPLAY}`;
  ctx.fillText('感謝聆聽', 112, 366);

  ctx.fillStyle = 'rgba(244, 242, 236, 0.72)';
  ctx.font = `400 34px ${FONT_DISPLAY}`;
  ctx.fillText('現在就可以拿起你的簡報筆或鍵盤實測操控', 116, 456);

  // 右側精簡快捷鍵卡
  const boxX = 960;
  const boxY = 216;
  const boxW = 840;
  const boxH = 620;
  drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 22);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#dfb166';
  ctx.font = `600 28px ${FONT_DISPLAY}`;
  ctx.fillText('上台常用快捷鍵速查', boxX + 52, boxY + 74);

  const rows: [string, string][] = [
    ['Space / → / PageDown', '下一頁（支援連按不鎖死）'],
    ['← / PageUp / Backspace', '上一頁'],
    ['F5 / F', '進入全螢幕（已攔截 F5 誤重整）'],
    ['B 或 . / W 或 ,', '黑幕 / 白幕遮罩'],
    ['0–9 + Enter', '輸入頁碼快速跳頁'],
    ['[ / ] 或 M / Q', '切換轉場風格 / 切換細緻度'],
    ['T / H', '緊急降級開關 / 顯示底部控制台'],
  ];

  rows.forEach(([key, desc], idx) => {
    const ry = boxY + 148 + idx * 64;
    ctx.fillStyle = '#f4f2ec';
    ctx.font = `600 22px ${FONT_MONO}`;
    ctx.fillText(key, boxX + 52, ry);

    ctx.fillStyle = 'rgba(244, 242, 236, 0.72)';
    ctx.font = `400 24px ${FONT_DISPLAY}`;
    ctx.fillText(desc, boxX + 390, ry);
  });

  drawSlideNumber(ctx, 6, 6, true);
  return canvas;
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
): void {
  let line = '';
  let currentY = y;
  for (const ch of text) {
    const testLine = line + ch;
    if (ctx.measureText(testLine).width > maxWidth && line.length > 0) {
      ctx.fillText(line, x, currentY);
      line = ch;
      currentY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line.length > 0) {
    ctx.fillText(line, x, currentY);
  }
}

/**
 * 動態產生 8 頁 1920x1080 內建全功能範例簡報：
 * 涵蓋深／淺靜態頁、即時程式碼動畫短片（TypeScript + 獨立 HTML）、數據圖表與架構圖。
 */
export function createDemoSlides(): SlideDescriptor[] {
  return [
    {
      id: 'demo-1',
      kind: 'image',
      title: '封面 — 粒子轉場網頁簡報系統',
      canvas: renderSlide1Cover(),
    },
    {
      id: 'demo-2',
      kind: 'image',
      title: '三大核心原則',
      canvas: renderSlide2Pillars(),
    },
    {
      id: 'demo-clip-wave',
      kind: 'clip',
      title: '即時程式碼短片 — 粒子管線動態資料流',
      clipId: 'data-wave',
      presetOverride: 'curl-wind',
    },
    {
      id: 'demo-3',
      kind: 'image',
      title: 'GPU 效能基準與數據圖表',
      canvas: renderSlide3Metrics(),
      presetOverride: 'pixel-grid',
    },
    {
      id: 'demo-clip-html',
      kind: 'clip',
      title: '獨立 HTML 程式碼短片 — 神經網路訊號傳遞',
      src: './clips/neural-pulse.html',
      presetOverride: 'depth-burst',
    },
    {
      id: 'demo-4',
      kind: 'image',
      title: '擷取與渲染解耦管線',
      canvas: renderSlide4Pipeline(),
    },
    {
      id: 'demo-5',
      kind: 'image',
      title: '演講視覺哲學',
      canvas: renderSlide5Quote(),
    },
    {
      id: 'demo-6',
      kind: 'image',
      title: '結尾與快捷鍵速查',
      canvas: renderSlide6Outro(),
    },
  ];
}
