# PROGRESS.md — 粒子轉場網頁簡報系統開發進度

> 最後更新：2026-11-27

## 1. 目前檔案架構

- `README.md` / `AGENTS.md` / `PROGRESS.md`：專案使用手冊、開發規範與跨對話交接進度。
- `.github/workflows/deploy.yml`：GitHub Actions 自動建置離線 `dist/` 並部署至 GitHub Pages。
- `docs/CLIP_PROMPT_GUIDE.md`：LLM 生成獨立 16:9 HTML 程式碼短片標準提示詞範本。
- `public/`：`sw.js`（PWA 斷網快取）、`manifest.webmanifest`、`decks/decks.json`（多場次目錄）、`slides/`（主清單與轉換教學）、`clips/neural-pulse.html`（獨立 HTML 短片範本）。
- `src/clips/`：`MotionClip.ts`（`IMotionClip` 契約與註冊表）、`builtins/DataWaveClip.ts`（內建即時數據流短片）。
- `src/core/`：`PresentationApp.ts`、`SlideDeckManager.ts`（多場次 `?deck=` ＋ PDF 穿插 `insertions`/`replacePage`）、`StageViewport.ts`（16:9 居中＋4K 降載上限）、`DemoDeckGenerator.ts`（11 頁全元素示範簡報）。
- `src/input/InputController.ts`：無線簡報筆／鍵盤全映射、F5 全螢幕防誤重整、滾輪防連跳、數字跳頁、Hash 同步、`KeyO` 切換匯入與 `KeyP`/`KeyR` 短片控制。
- `src/engine/`：`ParticleTransitionManager.ts`、6 種取樣器（`ImageTextureSampler`、`PdfSlideSampler`、`CodeClipSampler`、`DomRasterSampler`、`VectorPathSampler`、`MeshSurfaceSamplerAdapter`）、`WebGLParticleRenderer`（四大 GLSL 風格、三段細緻度、Shader 預熱、Ping-Pong FBO 連按中斷、點雲共用粒子池）、`CssFadeFallbackRenderer` 與 GLSL 著色器群。
- `src/ui/`：`ScreenCurtain.ts`、`PresentationHud.ts`、`DropzoneOverlay.ts`（多場次切換、拖曳匯入、GPU 預載進度條）。

## 2. 已完成功能

- **Phase 1–5 全部完成並通過無頭 Chrome 端對端壓測（0 錯誤）**：
  - 核心播放器與上台防翻車 6 項護盾（F5 攔截全螢幕、16:9 ＋ 1080p 渲染上限、Ping-Pong FBO 連按中斷、Shader 預熱、`KeyT` 降級 ＋ `webglcontextlost` 自動自癒、PWA Service Worker 斷網快取）。
  - WebGL 粒子轉場引擎：雙層前景顯著度合成、四大預設風格（`sweep` / `curl-wind` / `depth-burst` / `pixel-grid`）、三段細緻度（32K / 73K / 130K），並支援 SVG 輪廓與 3D 表面點雲共用粒子池互轉。
  - 完整多元素與實戰工作流：本機離線 PDF／多圖拖曳匯入、GitHub 多場次目錄（`?deck=`）、PDF 穿插程式碼短片（`insertions`/`replacePage`）、LLM 程式碼短片系統與提示詞指南、互動 DOM 快照、SVG 路徑採樣、3D 模型表面撒點。
  - 線上自動部署：https://reymnbvv-crypto.github.io/val/

## 3. 進行中與待辦事項（Next Steps）

- 初始規劃之 Phase 1–5 均已實作並驗證完成，目前無阻塞待辦。
- 後續可視實際上台體驗自由擴充：
  - 新增個人正式簡報場次至 `public/decks/<場次>/` 或 `public/slides/`。
  - 依 `docs/CLIP_PROMPT_GUIDE.md` 產出更多專屬主題 LLM 程式碼短片。
  - 若需講者雙螢幕備忘稿視窗（Speaker Notes + 計時器），可作為下一階段新功能獨立擴充。

## 4. 活躍文件導航

- 目前無執行中之臨時規劃檔（`PLAN_ARCHITECTURE.md` 已於全階段完成後依規範清除）。
