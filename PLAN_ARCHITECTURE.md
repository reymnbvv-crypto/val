> 【臨時文件】本檔案僅供當前階段開發參考，任務完成後必須立即刪除。

# 粒子轉場網頁簡報系統 — 詳細架構規劃與模組設計書

## 1. 簡報內容路線評比與最終建議（回答「哪一個效果會更好？」）

針對主要製作工具為 **Canva、PowerPoint、Google Slides / PDF 匯出** 的工作流程，以下就「視覺效果」、「效能穩定度」與「製作成本」比較三種路線：

| 評估維度 | A. 純靜態單頁圖片／PDF | B. 圖片／PDF 為主的混合型（⭐推薦） | C. 全原生 HTML 簡報 |
| :--- | :--- | :--- | :--- |
| **粒子視覺效果** | 極佳（10 萬～20 萬顆粒子 60–120 FPS；結合前景權重可呈現電影級主體飛散重組） | **最佳**（一般頁享純圖極致幀率，關鍵頁可疊加影片、動態圖表或互動 Demo，且可無縫粒子互轉） | 中～佳（向量字體輪廓最精準，但複雜版面光柵化易失真或延遲） |
| **排版還原度** | 100% 還原 Canva / PPT / Google Slides，零跑版 | **100% 還原**，僅互動頁採 HTML/Video 覆蓋層 | 需全程手刻 CSS，跨環境易受字體與瀏覽器影響 |
| **簡報製作效率** | 最高（直接匯出 PDF 或 PNG 序列即可上場） | **極高**（平常放 PDF/圖片即可，有需要才為特定頁掛載互動層） | 最低（無法直接沿用 Canva / PPT 成果） |
| **演講穩定性** | 最高（開演前全數進 GPU Texture） | **高**（靜態頁全進 GPU，互動頁預先快取快照，並具一鍵降級開關） | 中（DOM 擷取受跨網域與 CSS 特性限制） |

### 結論與架構定案：**Image/PDF-First 混合型架構（路線 B）**
* **日常使用體驗等同路線 A**：直接丟入 Canva / PowerPoint / Google Slides 匯出的 **PDF** 或 **16:9 PNG/WebP 序列**，免寫程式碼、零跑版、全 GPU 60–120 FPS。
* **視覺品質關鍵強化（避免「粗糙馬賽克感」）**：
  1. **雙層合成（背景平滑層 ＋ 主體粒子層）**：預載時自動估測每頁邊緣主背景色；轉場中背景層平滑過渡，前景文字／圖表／插圖則以較高顯著權重（Salience Weight）進行粒子解構重組，畫面乾淨俐落、極具 Keynote 質感。
  2. **雙模式粒子映射**：系統支援「全畫面均勻格點模式（適合滿版圖片／攝影）」與「前景主體壓縮配對模式（適合白底黑字、圖表頁，讓文字與圖形真正跨區域流動變形）」，並以重複配對分裂或零縮放淡入處理前後粒子數差異，避免殘點與空洞。
  3. **底層架構原生支援混合層與多元素取樣**：透過「擷取器（Sampler）與渲染器（Renderer）完全解耦」，未來單頁要插入影片、即時圖表、DOM 元件、SVG 輪廓或 3D 模型時，可直接沿用同一顆粒子引擎無縫互轉，無須重構。

---

## 2. 技術棧與離線執行策略

* **核心語言與打包**：`TypeScript` + `Vite`（嚴格型別保護模組介面，建置輸出 100% 離線靜態檔，**完全不依賴現場網路或 CDN**）。
* **粒子渲染核心**：`Three.js`（WebGL2 優先，自動相容 WebGL1）+ 自訂 `GLSL Vertex / Fragment Shader`。
  * 選用 Three.js 原因：內建穩健的 `WebGLRenderer`、透視相機（3D 景深爆發）、`WebGLRenderTarget`（FBO 連按中斷快照）與貼圖管理，且未來擴充 3D 模型 `MeshSurfaceSampler` 可零縫整合。
* **PDF 離線解析**：本機打包 `pdfjs-dist`（含內建 Worker，不連外部 CDN），直接於瀏覽器將 Canva / PPT / Google Slides 匯出的 `.pdf` 渲染為 1920×1080 貼圖。
* **DOM 快照（混合層 Phase 4）**：本機打包 `modern-screenshot`（預先於開場載入階段背景快取，不在換頁當下阻塞主執行緒）。
* **發佈與開啟方式**：
  * 開發／預覽：`npm run dev` 或 `npm run preview`（或於 `dist/` 啟動極簡本機伺服器）。
  * 離線攜帶：將整個 `dist/` 資料夾放進隨身碟，或透過選配單檔打包腳本輸出離線執行包；同時提供 **拖曳匯入模式**（直接把 `.pdf` 或多張圖片拖進視窗即可開演）與 **資料夾清單模式**（讀取 `slides/manifest.json` 自動載入）。

---

## 3. 系統分層架構與資料流

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                         PresentationApp (主控層)                         │
│  ┌────────────────────┐   ┌────────────────────┐   ┌─────────────────┐  │
│  │  InputController   │   │  StageViewport     │   │  HUD / Overlay  │  │
│  │ (鍵盤/簡報筆/手勢) │   │ (16:9 居中/DPR鎖定)│   │ (黑/白幕/頁碼/  │  │
│  │  + 防誤觸攔截      │   │                    │   │  隱藏工具列)    │  │
│  └─────────┬──────────┘   └─────────┬──────────┘   └────────┬────────┘  │
└────────────┼────────────────────────┼───────────────────────┼───────────┘
             │ 換頁/中斷/降級指令      │ 尺寸同步              │ 狀態訂閱
             ▼                        ▼                       ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                       SlideDeckManager (簡報載入層)                      │
│  • 解析 manifest.json / 拖曳 PDF / 拖曳圖片序列 / 內建範例簡報           │
│  • 預載排程：decode() → GPU Texture 建立 → 背景色與顯著度分析 → 預載進度 │
└─────────────────────────────────────┬───────────────────────────────────┘
                                      │ 輸出統一 SlideResource
                                      ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                ParticleTransitionManager (通用轉場調度中心)              │
│  transition(source, target, options) / interruptTo(newTarget, options)  │
│  ┌────────────────────────────┐      ┌───────────────────────────────┐  │
│  │      Sampler Registry      │      │       Renderer Layer          │  │
│  │  • ImageTextureSampler     │ ───▶ │  • WebGLParticleRenderer      │  │
│  │  • PdfSlideSampler         │統一  │    - Preset Shader Library    │  │
│  │  • VideoFrameSampler (P4)  │點雲/ │    - FBO 即時中斷快照管線     │  │
│  │  • DomRasterSampler  (P4)  │貼圖  │    - Quality 粒子池管理       │  │
│  │  • VectorPathSampler (P4)  │格式  │  • CssFadeFallbackRenderer    │  │
│  │  • MeshSurfaceSampler(P4)  │      │    (KeyT 降級 / ContextLost)  │  │
│  └────────────────────────────┘      └───────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────┘
```

### 轉場生命週期（單次換頁與連按中斷）
1. **靜止展示階段（0% GPU 待機）**：僅顯示底層高解析度靜態層（Canvas/Img）或真實可互動 DOM 層；頂層 WebGL 覆蓋畫布（`pointer-events: none`）處於隱藏與暫停渲染迴圈狀態，省電且文字銳利度 100%。
2. **啟動轉場（`transition(from, to, opts)`）**：
   * 透過對應 Sampler 取得已預載之起點／終點 `ParticleSampleBuffer`（貼圖＋背景色＋顯著權重）。
   * 顯示頂層全螢幕 WebGL 覆蓋層（覆蓋於 16:9 舞台上），暫時隱藏底層 DOM／靜態層。
   * 單一 `requestAnimationFrame` 迴圈僅更新 `uProgress`、`uTime` 與 `uDirection` 等 Uniform，全數粒子位移與變色由 GPU Vertex/Fragment Shader 計算。
3. **連按中斷重導向（Interruptible Retargeting）**：
   * 轉場進行中（例如 `uProgress = 0.42`）若再次收到換頁指令：
   * **不鎖死按鍵、不排隊連播**。立即觸發一次離屏 **FBO 狀態快照 Pass**（單次 Draw Call，耗時 `< 0.2ms`），將當前所有粒子的即時 3D 座標 `(x, y, z, size)` 與即時顏色 `(r, g, b, a)` 寫入兩張 `W×H` 浮點（`HalfFloat`；不支援時自動降級 `RGBA8` 區間編碼）紋理。
   * 立即以快照紋理作為新起點、新目標頁作為終點、`uProgress` 重設為 `0`（並縮短加速曲線時長），粒子直接從空中平順改道飛向新頁。
4. **轉場結束**：
   * 當 `uProgress >= 1.0`，將底層切換為目標頁靜態／互動畫面，隱藏 WebGL 覆蓋層並停止 `rAF` 迴圈。

---

## 4. 規劃目錄結構與核心模組職責

```text
val/
├── index.html                        # 單頁應用程式進入點（16:9 舞台與最小化掛載點）
├── package.json                      # 套件依賴與 dev / build / preview / typecheck 腳本
├── tsconfig.json                     # TypeScript 嚴格型別設定
├── vite.config.ts                    # Vite 離線建置設定（含 pdf.js worker 本機打包）
├── public/
│   └── slides/                       # 使用者自訂簡報放置區（支援 manifest.json + 圖片/PDF）
├── src/
│   ├── main.ts                       # 應用程式啟動、組裝模組、預載與錯誤邊界
│   ├── types/
│   │   └── presentation.ts           # 核心介面定義（SlideDescriptor, ParticleSampleData, TransitionOptions 等）
│   ├── core/
│   │   ├── PresentationApp.ts        # 總協調器：狀態機（idle / loading / presenting / transitioning / blackout）
│   │   ├── SlideDeckManager.ts       # 簡報清單解析、PDF/圖片拖曳匯入、預載排程、顯存釋放
│   │   ├── DemoDeckGenerator.ts      # 演算法動態生成 16:9 高質感內建範例簡報（免放大型靜態圖檔）
│   │   └── StageViewport.ts          # 16:9 等比居中縮放（黑邊補齊）與 DPR <= 2 / 1080p 上限控制
│   ├── input/
│   │   └── InputController.ts        # 鍵盤、簡報筆（Clicker）、滑鼠、滾輪/觸控板防抖、數字跳頁與 Hash 同步
│   ├── engine/
│   │   ├── ParticleTransitionManager.ts  # 通用轉場統一介面（transition / interruptTo / fallback 切換）
│   │   ├── samplers/
│   │   │   ├── BaseSampler.ts        # 統一 Sampler 介面與背景色／顯著度分析工具
│   │   │   ├── ImageTextureSampler.ts# 圖片／Canvas 轉 GPU Texture（含前景權重通道）
│   │   │   ├── PdfSlideSampler.ts    # 整合本機 pdfjs-dist 逐頁離線光柵化為 1920×1080
│   │   │   ├── VideoFrameSampler.ts  # [Phase 4] 影片影格擷取器
│   │   │   ├── DomRasterSampler.ts   # [Phase 4] HTML/DOM 快照擷取器（預快取機制）
│   │   │   └── GeometrySamplers.ts   # [Phase 4] SVG 路徑與 Three.js 3D MeshSurfaceSampler 介面
│   │   ├── renderers/
│   │   │   ├── WebGLParticleRenderer.ts   # Three.js 粒子池、Shader Warm-up、FBO 中斷快照與雙層渲染
│   │   │   └── CssFadeFallbackRenderer.ts # 輕量淡入淡出降級渲染器（KeyT / WebGL Context Lost）
│   │   └── shaders/
│   │       ├── noise.glsl.ts         # 3D Simplex Noise 與 Curl Noise 共用 GLSL 函式庫
│   │       ├── particle.vert.glsl.ts # 頂點著色器：統一處理 Stagger、sin(πt) 擾動與四大預設模式
│   │       ├── particle.frag.glsl.ts # 片段著色器：柔焦圓點／方形像素切換、景深透明衰減與顯著度混合
│   │       └── capture.frag.glsl.ts  # FBO 狀態快照著色器（即時捕捉中斷瞬間之位置與顏色）
│   └── ui/
│       ├── PresentationHud.ts        # 隱藏式控制列、風格/細緻度切換器、預載進度條、頁碼輸入提示、降級標示
│       ├── ScreenCurtain.ts          # 黑幕（B / .）與白幕（W / ,）獨立最高層遮罩
│       └── DropzoneOverlay.ts        # 無外部簡報或按下匯入鍵時的本機 PDF / 圖片拖曳匯入介面
```

---

## 5. 粒子轉場視覺預設與細緻度規格

### A. 內建 4 大預設風格（可即時切換，並支援於 `manifest.json` 逐頁覆寫）

| 風格 ID | 名稱 | 核心演算法與視覺特徵 | 適用情境 |
| :--- | :--- | :--- | :--- |
| `sweep` | **方向性掃描解構** | 依翻頁方向（`uDirection = +1 / -1`）沿 X 軸加上微小 Y 軸斜率計算 Stagger 延遲；過渡中段疊加橫向微流場與輕微 Z 軸弧線。 | 商務簡報、產品發表會（預設推薦，最順眼俐落） |
| `curl-wind` | **微風流體飄散** | 以 $\sin(\pi t)$ 為包絡線權重，在 3D 空間套用 3D Curl Noise 流場（無散度渦流），前景粒子如光塵般隨風飄散後重新凝聚。 | 科技主題演講、品牌故事、封面至章節頁 |
| `depth-burst` | **3D 景深爆發重組** | 依距畫面中心徑向距離與雜湊亂數將粒子推向 Z 軸前後（透視放大＋景深柔和散景），中段旋轉收斂成下一頁。 | 震撼轉場、重大數據揭曉、章節高潮 |
| `pixel-grid` | **高密度像素格點重組** | 以網格區塊（Macro-tile）為單位建立階梯式延遲，粒子呈銳利微圓角方點並附帶輕微數位閃爍與軸向對齊位移。 | 數據視覺化、工程架構分享、AI/軟體主題 |

### B. 粒子細緻度檔位（Quality Presets）

| 檔位 | 網格解析度 (`W × H`) | 總粒子數 | 預估 VRAM（含 FBO） | 建議硬體 |
| :--- | :--- | :--- | :--- | :--- |
| `medium`（中） | `240 × 135` | **32,400** | ~12 MB | 一般文書筆電／內顯穩跑 60 FPS |
| `high`（高，預設） | `360 × 202` | **72,720** | ~24 MB | 主流筆電／MacBook 60–120 FPS |
| `ultra`（超高） | `480 × 270` | **129,600** | ~42 MB | Apple Silicon / 獨顯極致細緻度 |

> **註**：另保留可選的「自動幀率守護（Auto-FPS Guard）」開關，若轉場連續 3 次低於 35 FPS，於隱藏工具列提示降檔或切換降級模式。

---

## 6. 操作對齊與上台防翻車設計細節

### A. 完整按鍵與手持簡報筆（Clicker）對照表

| 功能 | 對應按鍵 / 操作 | 防護與行為細節 |
| :--- | :--- | :--- |
| **下一頁** | `Space`, `ArrowRight`, `ArrowDown`, `PageDown`, `Enter`, 舞台左鍵點擊, 滾輪下 / 觸控板左滑 | 攔截瀏覽器預設捲動；滾輪／觸控板加 280ms 防連跳冷卻 |
| **上一頁** | `ArrowLeft`, `ArrowUp`, `PageUp`, `Backspace`, 滾輪上 / 觸控板右滑 | 攔截 `Backspace` 返回上頁與預設捲動 |
| **黑幕／白幕** | `KeyB` 或 `.`（黑屏）；`KeyW` 或 `,`（白屏） | 獨立最高層遮罩，再次按下同一鍵或 `Escape` 解除；幕布開啟時不觸發翻頁 |
| **全螢幕／放映** | `KeyF`, `F5`（離開：`Escape`） | **強制 `preventDefault()` 攔截 `F5`**，將簡報筆播放鍵轉為安全進入全螢幕，杜絕誤重整 |
| **數字快速跳頁** | `0`–`9` 連續輸入 + `Enter` | 右下角浮現半透明頁碼緩衝（例如 `跳至第 12 頁`），2.5 秒未按 Enter 自動取消；同步 URL Hash (`#12`) |
| **緊急降級開關** | `KeyT` | 一鍵在「WebGL 粒子轉場」與「極輕量 CSS 淡入淡出」之間切換（附極短角落狀態提示） |
| **切換轉場風格** | `BracketLeft` `[` / `BracketRight` `]`（或 `KeyM` 循環） | 避開數字跳頁鍵，演講前彩排可即時預覽 4 種風格 |
| **切換粒子細緻度** | `KeyQ` | 依序循環 `中 → 高 → 超高`，即時重建粒子池緩衝 |
| **顯示／隱藏控制台** | `KeyH`（或滑鼠移至畫面最底緣） | 演講時預設自動隱藏，滑鼠靜止 2 秒自動隱去游標 |

### B. 演講現場 6 項關鍵防護（含 5 項必備＋額外 2 項實戰強化）
1. **事件攔截白名單**：所有放映快捷鍵統一攔截預設行為；若開啟匯入對話窗或焦點在表單元素時自動暫停攔截。
2. **連按中斷無縫重導向**：透過 FBO 狀態快照即時接管空中粒子，完全不鎖鍵盤。
3. **開演前全頁預載 ＋ Shader 預熱（Warm-up）**：
   * 預載所有投影片圖片 `decode()` / PDF 頁面光柵化並預先上傳 GPU Texture。
   * 預載階段主動呼叫 `renderer.compile()` 並執行 1 幀隱藏預熱繪製，徹底消除「第一下換頁因 GLSL 首次編譯導致的卡頓」。
4. **16:9 嚴格等比縮放與高 DPI 防掉幀**：舞台鎖定 `16:9` 居中黑邊補齊，渲染器 `pixelRatio = Math.min(window.devicePixelRatio, 2)` 且邏輯畫布上限壓在 `1920×1080` 以內，4K 投影機／Retina 螢幕同樣滿幀。
5. **緊急降級與 WebGL 崩潰自癒**：除手動 `KeyT` 外，額外監聽 `webglcontextlost` 事件；若現場驅動異常導致 GPU Context 遺失，立即自動無縫接管為 `CssFadeFallbackRenderer`，保證絕不黑畫面。
6. **完全離線運作**：所有 JS、CSS、GLSL 與 `pdf.worker` 全部打包於本機目錄，斷網狀態 100% 正常放映。

---

## 7. 核心介面契約（TypeScript 設計草圖）

```ts
export type SlideKind = 'image' | 'pdf-page' | 'video' | 'html' | 'svg' | 'mesh3d';
export type TransitionPresetId = 'sweep' | 'curl-wind' | 'depth-burst' | 'pixel-grid';
export type QualityLevel = 'medium' | 'high' | 'ultra';

export interface SlideDescriptor {
  id: string;
  kind: SlideKind;
  title?: string;
  src?: string;                     // 圖片路徑、PDF 來源或影片路徑
  pdfPageIndex?: number;            // PDF 頁碼（1-based）
  htmlElement?: HTMLElement;        // 混合型互動頁掛載容器
  presetOverride?: TransitionPresetId; // 可針對特定單頁指定專屬轉場風格
  durationMsOverride?: number;
}

export interface ParticleSampleData {
  texture: THREE.Texture;           // 1920x1080 頁面貼圖（含顏色）
  salienceTexture?: THREE.Texture;  // 前景顯著度權重貼圖（可選）
  dominantBgColor: THREE.Color;     // 頁面邊緣主背景色（供背景平滑層使用）
  aspectRatio: number;              // 預設 16 / 9
  dispose(): void;
}

export interface ISlideSampler {
  readonly supportedKinds: SlideKind[];
  sample(slide: SlideDescriptor): Promise<ParticleSampleData>;
}

export interface TransitionOptions {
  preset: TransitionPresetId;
  durationMs: number;               // 預設 950ms（中斷重導向時自動縮短）
  direction: 1 | -1;                // +1 下一頁, -1 上一頁
  origin?: { x: number; y: number };// 可選觸發中心點（0~1）
}
```

---

## 8. 分階段實作計畫（Phase Roadmap）

遵循 `AGENTS.md` 開發規範，每個階段皆可獨立建置、驗證、更新 `PROGRESS.md` 並自動 commit / push：

* **Phase 1：基礎專案骨架與防翻車簡報播放器核心**
  * 初始化 Vite + TypeScript + Three.js 專案環境（零 CDN）。
  * 實作 `StageViewport`（16:9 居中縮放＋DPR 鎖定）、`InputController`（完整鍵盤／簡報筆／防誤觸／數字跳頁／Hash 同步）、`ScreenCurtain`（黑／白幕）、`CssFadeFallbackRenderer` 與 `DemoDeckGenerator`（內建 6 頁高質感程式繪製範例簡報，涵蓋封面、深淺背景切換、圖表、文字重點與結尾頁）。
* **Phase 2：WebGL 粒子轉場引擎、四大風格與 FBO 連按中斷**
  * 實作 `ParticleTransitionManager`、`ImageTextureSampler`（含主背景色與前景顯著度計算）、`WebGLParticleRenderer`。
  * 撰寫 GLSL 著色器群（`noise.glsl`、`particle.vert`、`particle.frag`、`capture.frag`），完整實作 **掃描解構、微風流體、3D 景深爆發、像素重組** 四大風格、3 段細緻度檔位、Shader 預熱與 FBO 即時中斷重導向。
* **Phase 3：PDF 與圖片實戰匯入系統 ＋ 隱藏式控制台**
  * 整合本機離線 `pdfjs-dist`（`PdfSlideSampler`），支援直接載入 Canva / PowerPoint / Google Slides 匯出的 `.pdf`。
  * 實作 `SlideDeckManager`（自動偵測 `public/slides/manifest.json`、拖曳匯入 PDF 或多張圖片排序、預載進度條）與 `PresentationHud`（風格切換、細緻度切換、緊急降級狀態提示、快捷鍵速查）。
* **Phase 4：混合型簡報與多元素取樣器擴充**
  * 實作 `VideoFrameSampler`（頁內影片與粒子轉場互轉）與 `DomRasterSampler`（互動 HTML 頁預先光柵化快取，轉場完畢恢復真實 DOM 互動）。
  * 實作可擴充的 `VectorPathSampler`（SVG 路徑輪廓採樣）與 `MeshSurfaceSamplerAdapter`（3D 物件表面點雲），完整驗證通用粒子管線。
* **Phase 5：上台壓力測試、效能調校與離線交付指南**
  * 驗證連按 10 次中斷、4K 螢幕 DPR 限制、WebGL Context Lost 自動降級、離線無網路建置與執行測試，補齊使用說明並清除本臨時規劃檔。

---

## 9. 開始寫程式前的待確認項目

請審閱以上架構設計，確認以下細節無異議後即可立刻進入 **Phase 1**：
1. **架構路線**：是否同意採用 **「Image/PDF-First 混合型架構（路線 B）」**（平常直接丟 PDF 或 16:9 圖片即可，並保留單頁掛載影片／HTML 互動層的能力）？
2. **技術棧**：是否同意採用 **Vite + TypeScript + Three.js + 本機打包 pdf.js**（完全離線、零 CDN）？
3. **快捷鍵配置**：上述快捷鍵（特別是 `KeyT` 降級、`[` / `]` 切風格、`KeyQ` 切細緻度、`KeyH` 顯隱工具列、`F5` 轉全螢幕）是否符合你的上台習慣？
