# PROGRESS.md — 粒子轉場網頁簡報系統開發進度

> 最後更新：2026-11-27

## 1. 目前檔案架構

- `AGENTS.md` / `PROGRESS.md` / `PLAN_ARCHITECTURE.md`（【臨時】待 Phase 5 完成後移除）。
- `.github/workflows/deploy.yml`：GitHub Actions 自動建置 `dist/` 並部署至 GitHub Pages。
- `docs/CLIP_PROMPT_GUIDE.md`：LLM 生成獨立 16:9 HTML 程式碼短片標準提示詞規範。
- `public/decks/decks.json` / `public/slides/` / `public/clips/neural-pulse.html`：多場次目錄、主清單與獨立 HTML 短片範本。
- `src/clips/`：`MotionClip.ts`（`IMotionClip` 契約）、`builtins/DataWaveClip.ts`（內建即時數據流程式碼短片）。
- `src/core/`：`PresentationApp.ts`、`SlideDeckManager.ts`、`StageViewport.ts`、`DemoDeckGenerator.ts`（11 頁全元素示範簡報）。
- `src/input/InputController.ts`：簡報筆／鍵盤操控、F5 防誤重整、數字跳頁、Hash 同步、`KeyO` 匯入與 `KeyP`/`KeyR` 短片控制。
- `src/engine/`：`ParticleTransitionManager.ts`、6 種取樣器（`ImageTextureSampler`、`PdfSlideSampler`、`CodeClipSampler`、`DomRasterSampler`、`VectorPathSampler`、`MeshSurfaceSamplerAdapter`）、`WebGLParticleRenderer`（支援 2D 與 3D／SVG 點雲共用粒子池＋Ping-Pong FBO 中斷）、`CssFadeFallbackRenderer` 與 GLSL 著色器群。
- `src/ui/`：`ScreenCurtain.ts`、`PresentationHud.ts`、`DropzoneOverlay.ts`（多場次切換、拖曳匯入、GPU 預載進度條）。

## 2. 已完成功能

- **Phase 1–3 與 GitHub Pages 自動部署完成**：離線播放器核心、WebGL 四大風格＋Ping-Pong FBO 中斷、離線 PDF／圖片預載與線上部署（https://reymnbvv-crypto.github.io/val/）。
- **Phase 4A 完成**：多簡報目錄（`public/decks/decks.json` ＋ `?deck=`）、PDF 穿插程式碼短片（`insertions`/`replacePage`）、`CodeClipSampler`（TS `IMotionClip` 與獨立 HTML 短片＋即時影格擷取）與 `docs/CLIP_PROMPT_GUIDE.md`。
- **Phase 4B 完成並通過無頭 Chrome 全元素實測**：
  - `WebGLParticleRenderer` 升級支援 `PointCloudData` 共用粒子池（循環配對對齊零殘點、零空洞）。
  - `DomRasterSampler`（本機 `modern-screenshot` 互動 HTML 即時快照）、`VectorPathSampler`（SVG `getPointAtLength()` 輪廓點雲）與 `MeshSurfaceSamplerAdapter`（Three.js `MeshSurfaceSampler` 3D 表面點雲＋即時滑鼠旋轉）。
  - 內建示範簡報升級為 11 頁完整展示所有元素互轉。

## 3. 進行中與待辦事項（Next Steps）

- **進行中 — Phase 5**：實作 PWA 斷網快取（Service Worker ＋ `manifest.webmanifest`）、跨元素連按壓測與 `webglcontextlost` 演練、撰寫完整根目錄 `README.md`、補齊 `AGENTS.md` 第 5 節並刪除臨時規劃檔 `PLAN_ARCHITECTURE.md`。

## 4. 活躍文件導航

- [PLAN_ARCHITECTURE.md](./PLAN_ARCHITECTURE.md) — 詳細架構規劃與模組設計書（進入最終 Phase 5，完成後清除）
