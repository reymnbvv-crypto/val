# PROGRESS.md — 粒子轉場網頁簡報系統開發進度

> 最後更新：2026-11-27

## 1. 目前檔案架構

- `README.md` / `AGENTS.md` / `PROGRESS.md`：專案使用手冊、開發與 `upload/` 協作規範、跨對話交接進度。
- `upload/README.md`：一級上傳收件匣資料夾（不打包進 `dist/`），供使用者上傳 PDF／影片後由 AI 整理搬移。
- `.github/workflows/deploy.yml`：GitHub Actions 自動建置離線 `dist/` 並部署至 GitHub Pages。
- `docs/CLIP_PROMPT_GUIDE.md`：LLM 生成獨立 16:9 HTML 程式碼短片標準提示詞範本。
- `public/`：`sw.js`（PWA 斷網快取 v2，相容影片 206 分段請求）、`manifest.webmanifest`、`decks/decks.json`（多場次目錄，預設載入 `disease-vector-demo`）、`decks/disease-vector-demo/`（`black-death.pdf`、`manifest.json`、`clips/black-death-europe-map.html`）、`slides/`（主清單與轉換教學）、`clips/neural-pulse.html`。
- `src/clips/`：`MotionClip.ts`、`builtins/DataWaveClip.ts`。
- `src/core/`：`PresentationApp.ts`、`SlideDeckManager.ts`（多場次 `?deck=`、`defaultDeck`、PDF 穿插與 `defaultVideoAutoplay`）、`StageViewport.ts`、`DemoDeckGenerator.ts`。
- `src/input/InputController.ts`：簡報筆／鍵盤全映射、F5 防誤重整、數字跳頁、Hash 同步、`KeyO` 匯入與 `KeyP`/`KeyR`/`KeyU` 短片影片控制。
- `src/engine/`：`ParticleTransitionManager.ts`、7 種取樣器（`ImageTextureSampler`、`PdfSlideSampler`、`VideoFrameSampler`、`CodeClipSampler`、`DomRasterSampler`、`VectorPathSampler`、`MeshSurfaceSamplerAdapter`＋專屬 3D 微生物模組 `YersiniaPestis3D.ts`）、`WebGLParticleRenderer`、`CssFadeFallbackRenderer` 與 GLSL 著色器群。
- `src/ui/`：`ScreenCurtain.ts`、`PresentationHud.ts`、`DropzoneOverlay.ts`。

## 2. 已完成功能

- **Phase 1–5＋影片／`upload/` 收件匣基礎建設**：核心播放器、WebGL 四大風格＋Ping-Pong FBO 中斷、共用點雲粒子池、離線 PDF／多圖／`.mp4`＆`.webm`／LLM 短片／互動 DOM／SVG 輪廓／3D 網格取樣器、PWA 斷網快取與 GitHub Pages 自動部署（https://reymnbvv-crypto.github.io/val/）。
- **整合「疾病媒介demo」黑死病正式簡報（共 22 頁，零 CDN 離線運作）**：
  - 將 `upload/黑死病_課堂報告_完整版.pdf`（20 頁）搬移至 `public/decks/disease-vector-demo/black-death.pdf`，清除 `upload/` 並保留 `upload/README.md`，於 `public/decks/decks.json` 設為預設載入場次（內建示範仍可由 `?deck=demo` 或 `O` 選單切換）。
  - **第 3 頁後（第 4 頁）插入程式碼動態地圖** `clips/black-death-europe-map.html`：呼應簡報深松綠／羊皮紙／1346–1353 色階，以高精細歐洲／地中海／黑海海岸線、25 個歷史城市、海運／陸路商道、貼合海岸線之擴散熱區波紋與五階段繁中解說動態呈現黑死病擴散路徑（支援 `P` 暫停、`R` 重播，進頁自動由 1346 起跑）。
  - **第 7 頁後（第 9 頁）插入高還原度 3D 鼠疫桿菌模型** `src/engine/samplers/YersiniaPestis3D.ts`：寫實重現革蘭氏陰性短小球桿菌（無鞭毛）、兩極濃染「安全別針狀」外觀、37°C 誘導半透明 Fresnel F1 莢膜、細緻 T3SS 分子針與底座、鄰近分裂中成對球桿菌、即時 3D 投影跟隨標註與四段繁中講解，並以 `MeshSurfaceSampler` 28,000 點雲接入共用粒子轉場池（支援右側 360° 拖曳、`P` 暫停、`R` 重置）。

- **修復數字 `0` 與頁碼跳頁衝突**：頁碼自 1 起算，未輸入頁碼時單按 `0`（或英文字母 `O`）直接開啟簡報切換／匯入選單；先按 `1–9` 後再按 `0` 仍可正常組合跳至第 10、20 頁，並同步更新快捷鍵說明。

## 3. 進行中與待辦事項（Next Steps）

- 待使用者確認現有匯入／切換彈窗體驗後，規劃預設網址進入首頁選擇與匯入大廳（「效果demo」置頂、其餘簡報依最後修改時間由新到舊排序＋網址 `?deck=` 同步）。

## 4. 活躍文件導航

- 目前無執行中之臨時規劃檔。
