# 粒子轉場網頁簡報系統（Particle Transition Web Presentation）

一套可實際上台演講、100% 離線運作的 **WebGL 粒子轉場網頁簡報播放器**。直接相容 **PowerPoint、Canva、Google Slides 匯出的 PDF／圖片**，並原生整合 **LLM 程式碼生成短片、互動 HTML、SVG 向量輪廓與 3D 網格表面點雲**，全部共用同一顆 GPU 粒子池無縫互轉。

* **線上試玩與放映網址**：https://reymnbvv-crypto.github.io/val/
* **核心規格**：60–120 FPS（GPU 單一 `uProgress` 驅動 3.2 萬～13 萬顆粒子）、零 CDN 依賴、支援 PWA 斷網快取。

---

## 核心特色

1. **九大內建 GLSL 粒子轉場風格（底部控制列分組選單或 `[` / `]` / `M` 即時切換，支援逐頁覆寫）**
   * **經典粒子（4 款）**：`sweep` 方向性掃描解構（預設）、`curl-wind` 微風流體飄散、`depth-burst` 3D 景深爆發重組、`pixel-grid` 高密度像素格點重組
   * **進階 3D 粒子（5 款）**：`vortex-spiral` 3D 螺旋星系、`sphere-morph` 3D 球面旋轉、`wave-ripple` 3D 波浪布幕、`prism-flip` 3D 百葉稜柱翻轉、`warp-tunnel` 3D 星際穿梭
2. **三段細緻度檔位（`Q` 切換）**：`中`（32,400 顆）／`高`（72,720 顆，預設）／`超高`（129,600 顆）。
3. **雙層前景顯著度合成**：自動估測每頁邊緣主背景色，轉場中背景平順過渡、前景文字與圖表粒子鮮明重組，靜止時 100% 銳利且 0% GPU 待機負載。
4. **擷取與渲染完全解耦（7 種取樣器共用粒子池）**：
   * `ImageTextureSampler`：PNG / WebP / JPG 圖片序列
   * `PdfSlideSampler`：本機離線 `pdfjs-dist` 直接載入 PDF
   * `VideoFrameSampler`：`.mp4` / `.webm` 影片（預設進頁自動播放、可於清單編輯 `autoplay`／`defaultVideoAutoplay`，開黑白幕自動暫停、退場瞬間擷取播放影格粒子化）
   * `CodeClipSampler`：TypeScript `IMotionClip` 與免重編獨立 HTML 短片（離開瞬間即時擷取當前畫面粒子化）
   * `DomRasterSampler`：本機 `modern-screenshot` 互動式 HTML 頁（操作按鈕／滑桿後即時快照粒子化）
   * `VectorPathSampler`：`SVGGeometryElement.getPointAtLength()` 沿路徑比例採樣點雲
   * `MeshSurfaceSamplerAdapter`：Three.js `MeshSurfaceSampler` 3D 模型表面撒點＋即時拖曳旋轉
5. **上台防翻車 6 項護盾**：
   * 攔截 `F5`（簡報筆放映鍵）改為進入全螢幕，徹底杜絕誤重整網頁
   * **Ping-Pong FBO 狀態快照**：轉場中途連按換頁不鎖鍵、不排隊，粒子直接從空中改道飛向新目標
   * 開演前全頁預載 ＋ **Shader 預熱**，消除首下換頁編譯卡頓
   * 16:9 等比黑邊居中與 `DPR <= 2`／`1920×1080` 實體緩衝上限（4K 螢幕不掉幀）
   * `KeyT` 緊急降級開關 ＋ `webglcontextlost` 自動無縫接管淡入淡出
   * PWA Service Worker 斷網快取（線上開演前預載一次，現場 Wi-Fi 斷線仍可放映）

---

## 快速將做好的報告放進系統

### 方法 1：10 秒拖曳測試（檔案完全留在本機瀏覽器，不上傳）
1. 從 **PowerPoint / Canva / Google Slides** 匯出 **標準 PDF**（或 16:9 PNG/WebP 圖片）。
2. 開啟播放器後，直接把 `.pdf`（或多張圖片／`.mp4` 影片／獨立 `.html` 短片）拖進瀏覽器視窗，或按 `O` 選取檔案。

### 方法 2：透過 `upload/` 收件匣上傳，請 AI 自動歸檔與穿插特效（最省事）
1. 在 GitHub 網頁點進根目錄 [upload/](./upload/README.md) 資料夾上傳 `.pdf` 與 `.mp4` 檔案（此資料夾不會被打包進 `dist/`）。
2. 告訴 AI 要建立在哪個場次、哪幾頁要穿插影片／程式碼短片／3D 模型，以及影片是否預設自動播放（預設開，可指定關閉）。
3. AI 會自動搬移至 `public/decks/<場次>/` 或 `public/slides/`、設定 `manifest.json` 與 `public/decks/decks.json`、清理 `upload/` 並自動部署上線。

### 方法 3：手動編輯 `manifest.json`（單一 PDF ＋ 穿插短片／影片／3D）
1. 單場簡報可直接放入 `public/slides/` 並編輯 `public/slides/manifest.json`（詳見 [public/slides/README.md](./public/slides/README.md)）；多場簡報放在 `public/decks/<場次>/` 並於 `public/decks/decks.json` 註冊，透過 `?deck=<場次>` 開啟。
2. 在 `manifest.json` 使用 `insertions`（`afterPage` 穿插或 `replacePage` 取代）與 `defaultVideoAutoplay`：
   ```json
   {
     "title": "年度技術發表",
     "defaultPreset": "sweep",
     "defaultVideoAutoplay": true,
     "pdf": "talk.pdf",
     "insertions": [
       { "afterPage": 3, "kind": "clip", "src": "./clips/neural-pulse.html", "preset": "curl-wind" },
       { "afterPage": 5, "kind": "video", "src": "demo.mp4", "autoplay": false, "loop": false, "preset": "depth-burst" },
       { "replacePage": 7, "kind": "mesh3d", "meshPreset": "torus-knot", "preset": "depth-burst" }
     ]
   }
   ```
   > **提示**：想請 LLM 直接產出相容本系統的單檔 `.html` 動畫短片，請直接複製 [docs/CLIP_PROMPT_GUIDE.md](./docs/CLIP_PROMPT_GUIDE.md) 內的標準提示詞！
   > **隱私提醒**：公開 GitHub 儲存庫內的檔案任何人皆可存取；若為機密簡報請使用「本機拖曳匯入」或本機離線 `dist/` 放映。

---

## 上台快捷鍵與無線簡報筆（Clicker）對照表

| 按鍵／操作 | 功能 |
| :--- | :--- |
| `Space` / `→` / `↓` / `PageDown` / `Enter` / 點擊舞台 / 滾輪下 | 下一頁（轉場中連按直接從空中轉向） |
| `←` / `↑` / `PageUp` / `Backspace` / 滾輪上 | 上一頁 |
| `F5` / `F` | 進入／切換全螢幕（已攔截 `F5` 防止重整） |
| `B` 或 `.` / `W` 或 `,` | 黑幕遮罩 / 白幕遮罩（自動暫停影片防漏音） |
| `0`–`9` + `Enter` | 數字快速跳頁（同步網址 `#頁碼`） |
| `[` / `]` 或 `M` | 切換 9 種粒子轉場風格（含 5 款進階 3D） |
| `Q` | 切換粒子細緻度（中／高／超高） |
| `P` / `R` / `U` | 短片與影片：暫停續播 / 重頭播放 / 靜音開聲切換 |
| `T` | 緊急降級開關（WebGL 粒子 ↔ 輕量淡入淡出） |
| `H`（或滑鼠移至底部邊緣） | 顯示／隱藏底部控制列 |
| `O` | 切換庫內多場次簡報／匯入本機檔案 |
| `Home` / `End` / `Escape` | 首頁 / 末頁 / 關閉遮罩或離開全螢幕 |

---

## 本機開發與離線打包

```bash
npm install
npm run dev      # 啟動本機開發預覽
npm run build    # TypeScript 嚴格檢查並建置 100% 離線 dist/（零 CDN）
npm run preview  # 預覽離線 dist/ 建置產物
```

推送至 `main` 分支時，`.github/workflows/deploy.yml` 會自動執行建置並部署至 GitHub Pages。
