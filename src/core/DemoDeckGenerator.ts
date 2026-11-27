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

function createInteractiveHtmlSlide(): HTMLElement {
  const root = document.createElement('div');
  root.className = 'demo-html-slide';

  const tabContent: Record<string, string> = {
    pdf: '直接沿用 Canva / PowerPoint / Google Slides 匯出的 PDF，全數預載至 GPU 貼圖，零跑版、60–120 FPS 最穩。',
    clip: '用 LLM 產出幾 KB 的獨立 HTML 程式碼短片，4K 永遠銳利，離開該頁瞬間自動捕捉當下動態畫面打散為粒子。',
    hybrid: '本頁即是真實互動 HTML（DomRasterSampler）：點選左側頁籤或拖動右側滑桿，再按下一頁，粒子會直接由你操作後的最新畫面解構重組！',
  };

  root.innerHTML = `
    <div>
      <div class="demo-html-eyebrow">INTERACTIVE HTML SLIDE  ·  DOM RASTER SAMPLER</div>
      <h1 class="demo-html-title">頁內真實互動 DOM × 粒子轉場</h1>
      <p class="demo-html-sub">操作下方按鈕與滑桿（不會誤觸翻頁），操作後按空白鍵或 → 體驗即時快照粒子化</p>
    </div>
    <div class="demo-html-workbench" data-interactive="true">
      <div class="demo-html-card">
        <div class="demo-html-card-title">混合架構模式切換（點擊實測）</div>
        <div class="demo-html-tabs">
          <button type="button" class="demo-html-tab is-active" data-tab="hybrid">互動 DOM 頁</button>
          <button type="button" class="demo-html-tab" data-tab="clip">程式碼短片</button>
          <button type="button" class="demo-html-tab" data-tab="pdf">PDF 靜態底層</button>
        </div>
        <div class="demo-html-copy" id="demo-html-copy">${tabContent.hybrid}</div>
      </div>
      <div class="demo-html-card">
        <div class="demo-html-card-title">即時動態估算儀表（拖曳實測）</div>
        <div class="demo-html-slider-row">
          <span>模擬演講頁數負載</span>
          <span class="demo-html-slider-val" id="demo-html-val">24 頁 · 18 MB</span>
        </div>
        <input class="demo-html-range" id="demo-html-range" type="range" min="6" max="80" value="24" />
        <div class="demo-html-meter-track">
          <div class="demo-html-meter-fill" id="demo-html-fill" style="width: 30%"></div>
        </div>
      </div>
    </div>
    <div class="demo-html-footer">
      <span>MODERN-SCREENSHOT OFFLINE SNAPSHOT</span>
      <span>CLICK OUTSIDE PANEL OR PRESS SPACE FOR NEXT</span>
    </div>
  `;

  const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('.demo-html-tab'));
  const copyEl = root.querySelector<HTMLElement>('#demo-html-copy');
  for (const btn of tabs) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const key = btn.dataset.tab ?? 'hybrid';
      tabs.forEach((b) => b.classList.toggle('is-active', b === btn));
      if (copyEl) copyEl.textContent = tabContent[key] ?? tabContent.hybrid;
    });
  }

  const rangeEl = root.querySelector<HTMLInputElement>('#demo-html-range');
  const valEl = root.querySelector<HTMLElement>('#demo-html-val');
  const fillEl = root.querySelector<HTMLElement>('#demo-html-fill');
  rangeEl?.addEventListener('input', (e) => {
    e.stopPropagation();
    const pages = Number.parseInt(rangeEl.value, 10) || 24;
    const vramMb = Math.round(pages * 0.75);
    const pct = Math.min(100, Math.round((pages / 80) * 100));
    if (valEl) valEl.textContent = `${pages} 頁 · ${vramMb} MB`;
    if (fillEl) fillEl.style.width = `${pct}%`;
  });

  return root;
}

function createVectorContourSvgMarkup(): string {
  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" width="1920" height="1080">
      <rect data-bg="true" width="1920" height="1080" fill="#0d1117" />
      <g fill="none" stroke-linecap="round" stroke-linejoin="round">
        <!-- 右側幾何向量徽章（由 SVGGeometryElement.getPointAtLength 沿路徑精準採樣） -->
        <circle cx="1360" cy="540" r="320" stroke="#58b8a8" stroke-width="4" />
        <circle cx="1360" cy="540" r="230" stroke="#dfb166" stroke-width="5" />
        <circle cx="1360" cy="540" r="130" stroke="#f4f2ec" stroke-width="4" />
        <polygon points="1360,220 1637,380 1637,700 1360,860 1083,700 1083,380" stroke="#dfb166" stroke-width="4" />
        <polygon points="1360,310 1559,655 1161,655" stroke="#58b8a8" stroke-width="4" />
        <polygon points="1360,770 1161,425 1559,425" stroke="#f4f2ec" stroke-width="3" />
        <path d="M 1040 540 C 1180 340, 1540 740, 1680 540" stroke="#dfb166" stroke-width="5" />
        <path d="M 1040 540 C 1180 740, 1540 340, 1680 540" stroke="#58b8a8" stroke-width="5" />
        <!-- 左側裝飾向量折線 -->
        <path d="M 116 250 L 220 250" stroke="#dfb166" stroke-width="6" />
        <rect x="116" y="640" width="680" height="156" rx="18" stroke="#58b8a8" stroke-width="3" />
        <path d="M 164 718 L 280 718 L 320 676 L 372 756 L 424 692 L 476 738 L 530 718 L 748 718" stroke="#dfb166" stroke-width="4.5" />
      </g>
      <text x="116" y="210" fill="#58b8a8" font-family="ui-monospace, monospace" font-size="24" font-weight="600">SVG VECTOR PATH SAMPLER  ·  getPointAtLength()</text>
      <text x="116" y="366" fill="#f4f2ec" font-family="PingFang TC, Noto Sans TC, Microsoft JhengHei, sans-serif" font-size="72" font-weight="700">SVG 向量輪廓</text>
      <text x="116" y="460" fill="#f4f2ec" font-family="PingFang TC, Noto Sans TC, Microsoft JhengHei, sans-serif" font-size="72" font-weight="700">沿路徑精準採樣</text>
      <text x="116" y="548" fill="#c7c5be" font-family="PingFang TC, Noto Sans TC, Microsoft JhengHei, sans-serif" font-size="30">依各路徑弧長等比例撒出 22,000 個輪廓點雲，</text>
      <text x="116" y="594" fill="#c7c5be" font-family="PingFang TC, Noto Sans TC, Microsoft JhengHei, sans-serif" font-size="30">直接與下頁 3D 模型共用同一 WebGL 粒子池變形。</text>
    </svg>
  `.trim();
}

/**
 * 動態產生 11 頁 1920x1080 內建全功能範例簡報：
 * 涵蓋靜態簡報、即時程式碼短片（TypeScript + 獨立 HTML）、互動 DOM、SVG 向量輪廓與 3D 網格表面點雲。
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
      presetOverride: 'warp-tunnel',
    },
    {
      id: 'demo-html-interactive',
      kind: 'html',
      title: '互動式 HTML 頁 — DomRasterSampler',
      htmlFactory: createInteractiveHtmlSlide,
      presetOverride: 'prism-flip',
    },
    {
      id: 'demo-svg-contour',
      kind: 'svg',
      title: 'SVG 向量輪廓點雲 — VectorPathSampler',
      svgMarkup: createVectorContourSvgMarkup(),
      presetOverride: 'wave-ripple',
    },
    {
      id: 'demo-mesh-3d',
      kind: 'mesh3d',
      title: '3D 網格表面點雲 — MeshSurfaceSampler',
      meshPreset: 'torus-knot',
      presetOverride: 'vortex-spiral',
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
