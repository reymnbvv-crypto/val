# PROGRESS.md — 粒子轉場網頁簡報系統開發進度

> 最後更新：2026-11-27

## 1. 目前檔案架構

- `README.md` / `AGENTS.md` / `PROGRESS.md`：專案使用手冊、開發與 `upload/` 協作規範、跨對話交接進度。
- `upload/README.md`：一級上傳收件匣資料夾（不打包進 `dist/`），供使用者上傳 PDF／影片後由 AI 整理搬移。
- `.github/workflows/deploy.yml`：GitHub Actions 自動建置離線 `dist/` 並部署至 GitHub Pages。
- `docs/CLIP_PROMPT_GUIDE.md`：LLM 生成獨立 16:9 HTML 程式碼短片標準提示詞範本。
- `public/`：`sw.js`（PWA 斷網快取，已相容影片 206 分段請求）、`manifest.webmanifest`、`decks/decks.json`（多場次目錄）、`slides/`（主清單與轉換教學）、`clips/neural-pulse.html`。
- `src/clips/`：`MotionClip.ts`、`builtins/DataWaveClip.ts`。
- `src/core/`：`PresentationApp.ts`、`SlideDeckManager.ts`（多場次 `?deck=`、PDF 穿插與 `defaultVideoAutoplay`）、`StageViewport.ts`、`DemoDeckGenerator.ts`。
- `src/input/InputController.ts`：簡報筆／鍵盤全映射、F5 防誤重整、數字跳頁、Hash 同步、`KeyO` 匯入與 `KeyP`/`KeyR`/`KeyU` 短片影片控制。
- `src/engine/`：`ParticleTransitionManager.ts`、7 種取樣器（`ImageTextureSampler`、`PdfSlideSampler`、`VideoFrameSampler`、`CodeClipSampler`、`DomRasterSampler`、`VectorPathSampler`、`MeshSurfaceSamplerAdapter`）、`WebGLParticleRenderer`、`CssFadeFallbackRenderer` 與 GLSL 著色器群。
- `src/ui/`：`ScreenCurtain.ts`、`PresentationHud.ts`、`DropzoneOverlay.ts`。

## 2. 已完成功能

- **Phase 1–5 完成並通過無頭 Chrome 壓測（0 錯誤）**：核心播放器、WebGL 四大風格＋Ping-Pong FBO 中斷、共用點雲粒子池、離線 PDF／多圖／LLM 短片／互動 DOM／SVG 輪廓／3D 網格取樣器、PWA 斷網快取與 GitHub Pages 自動部署（https://reymnbvv-crypto.github.io/val/）。
- **新增 `.mp4` / `.webm` 影片支援與 `upload/` 收件匣工作流**：
  - 實作 `VideoFrameSampler`：支援首幀預載進場粒子化、退場瞬間擷取當前播放影格粒子化、預設進頁自動播放（可透過 `manifest.json` 的 `defaultVideoAutoplay` 或單筆 `autoplay` 編輯）、自動靜音降級＋`KeyU` 靜音切換、開黑／白幕自動暫停與恢復、支援本機拖曳 `.mp4`/`.webm`。
  - 修正 `public/sw.js` 僅快取 `status === 200` 回應以相容影片 HTTP 206 Range 串流。
  - 建立根目錄 `upload/`（附 `upload/README.md`），並同步規範至 `AGENTS.md` 第 5 節。

## 3. 進行中與待辦事項（Next Steps）

- 所有已確認功能均已實作並驗證完成，隨時待命接收使用者上傳至 `upload/` 的正式簡報與客製短片／3D 整合需求。

## 4. 活躍文件導航

- 目前無執行中之臨時規劃檔。
