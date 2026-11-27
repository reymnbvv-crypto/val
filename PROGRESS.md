# PROGRESS.md — 粒子轉場網頁簡報系統開發進度

> 最後更新：2026-11-27

## 1. 目前檔案架構

- `AGENTS.md` / `PROGRESS.md` / `PLAN_ARCHITECTURE.md`（【臨時】待 Phase 5 完成後移除）。
- `.github/workflows/deploy.yml`：GitHub Actions 自動建置 `dist/` 並部署至 GitHub Pages。
- `docs/CLIP_PROMPT_GUIDE.md`：LLM 生成獨立 16:9 HTML 程式碼短片標準提示詞規範。
- `public/decks/decks.json` / `public/slides/` / `public/clips/neural-pulse.html`：多場次目錄、主清單與獨立 HTML 短片範本。
- `src/clips/`：`MotionClip.ts`（`IMotionClip` 契約與註冊表）、`builtins/DataWaveClip.ts`（內建即時數據流程式碼短片）。
- `src/core/`：`PresentationApp.ts`、`SlideDeckManager.ts`（多場次 `?deck=` ＋ PDF 穿插 `insertions`/`replacePage`）、`StageViewport.ts`、`DemoDeckGenerator.ts`。
- `src/input/InputController.ts`：簡報筆／鍵盤操控、F5 防誤重整、數字跳頁、Hash 同步、`KeyO` 匯入與 `KeyP`/`KeyR` 短片播放控制。
- `src/engine/`：`ParticleTransitionManager.ts`、`samplers/`（`BaseSampler`、`ImageTextureSampler`、`PdfSlideSampler`、`CodeClipSampler`）、`renderers/`（`WebGLParticleRenderer`、`CssFadeFallbackRenderer`）、`shaders/`。
- `src/ui/`：`ScreenCurtain.ts`、`PresentationHud.ts`、`DropzoneOverlay.ts`（多場次切換、拖曳匯入、GPU 預載進度條）。

## 2. 已完成功能

- **Phase 1–3 與 GitHub Pages 自動部署完成**：離線播放器核心、WebGL 四大粒子轉場＋Ping-Pong FBO 中斷、離線 PDF／圖片預載與線上部署（https://reymnbvv-crypto.github.io/val/）。
- **Phase 4A 完成**：
  - 多簡報目錄管理（`public/decks/decks.json` ＋ `?deck=<id>`）與複合清單（單一 PDF ＋ `insertions`/`replacePage` 穿插程式碼短片）。
  - LLM 程式碼短片系統（`CodeClipSampler`）：同時支援 TypeScript `IMotionClip` 與免重編獨立 `public/clips/*.html` 短片，提供 `P`/`R` 控制與離開瞬間即時擷取當前畫面送入粒子場，並附上 `docs/CLIP_PROMPT_GUIDE.md`。

## 3. 進行中與待辦事項（Next Steps）

- **進行中 — Phase 4B**：實作 `DomRasterSampler`（互動 HTML 頁）、`VectorPathSampler`（SVG `getPointAtLength()` 輪廓點雲）與 `MeshSurfaceSamplerAdapter`（Three.js 3D 網格表面點雲），並於 `WebGLParticleRenderer` 支援共用粒子池點雲變形。
- **Phase 5**：實作 PWA 斷網快取（Service Worker）、跨類型極限壓測、完整根目錄 `README.md` 並刪除 `PLAN_ARCHITECTURE.md`。

## 4. 活躍文件導航

- [PLAN_ARCHITECTURE.md](./PLAN_ARCHITECTURE.md) — 詳細架構規劃與模組設計書（Phase 4B 進行中）
