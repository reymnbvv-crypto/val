# PROGRESS.md — 粒子轉場網頁簡報系統開發進度

> 最後更新：2026-11-26

## 1. 目前檔案架構

- `AGENTS.md` / `PROGRESS.md`：開發規範與跨對話進度檔。
- `PLAN_ARCHITECTURE.md`：【臨時文件】五階段架構規劃與模組設計書。
- `index.html` / `vite.config.ts` / `tsconfig.json` / `package.json`：離線 Vite + TypeScript + Three.js + `pdfjs-dist` 專案設定。
- `.github/workflows/deploy.yml`：GitHub Actions 自動建置 `dist/` 並部署至 GitHub Pages 工作流程。
- `public/slides/`：`manifest.json`（正式上台資料夾模式設定檔）與 `README.md`（Canva / PowerPoint / Google Slides 轉換指南）。
- `src/main.ts` / `src/styles/main.css`：進入點與零 CDN 設計系統樣式。
- `src/types/presentation.ts`：簡報、取樣器、轉場渲染器、風格與細緻度共用型別契約。
- `src/core/`：`PresentationApp.ts`（總協調器）、`SlideDeckManager.ts`（manifest／PDF／多圖／範例簡報管理）、`StageViewport.ts`（16:9 居中＋DPR 鎖定）、`DemoDeckGenerator.ts`（6 頁範例簡報）。
- `src/input/InputController.ts`：簡報筆／鍵盤操控、F5 防誤重整、滾輪防連跳、數字跳頁、Hash 同步與 `KeyO` 匯入。
- `src/engine/ParticleTransitionManager.ts`：統一粒子轉場調度中心（擷取與渲染解耦＋自動降級）。
- `src/engine/samplers/`：`BaseSampler.ts`、`ImageTextureSampler.ts`、`PdfSlideSampler.ts`（本機離線 PDF 轉 1920×1080 貼圖）。
- `src/engine/renderers/`：`WebGLParticleRenderer.ts`（四大風格＋三段細緻度＋Shader 預熱＋Ping-Pong FBO 中斷）、`CssFadeFallbackRenderer.ts`。
- `src/engine/shaders/`：`noise.glsl.ts`、`trajectory.glsl.ts`、`particle.vert/frag.glsl.ts`、`backdrop.glsl.ts`、`capture.frag.glsl.ts`。
- `src/ui/`：`ScreenCurtain.ts`、`PresentationHud.ts`、`DropzoneOverlay.ts`（全視窗拖曳匯入、匯入彈窗與 GPU 預載進度條）。

## 2. 已完成功能

- **Phase 1 完成**：離線播放器骨架、16:9 舞台、簡報筆／鍵盤全映射、F5 防誤重整、黑白幕、數字跳頁、Hash 同步與 6 頁範例簡報。
- **Phase 2 完成並實測通過**：WebGL 粒子引擎、雙層背景平滑＋前景顯著度合成、四大 GLSL 轉場風格、三段細緻度、Shader 預熱、Ping-Pong FBO 連按中斷重導向、`KeyT` 降級與 `webglcontextlost` 自癒。
- **Phase 3 完成並實測通過**：
  - 本機離線打包 `pdfjs-dist`（Worker 輸出至 `dist/assets/`，零 CDN）。
  - 支援三種載入：全視窗拖曳 PDF／多圖、按 `O` 或控制列匯入、及 `public/slides/manifest.json` 正式資料夾模式（支援單一 PDF 逐頁覆寫風格）。
  - 內建 GPU 預載進度條與完整轉換教學（`public/slides/README.md`）。
- **GitHub Pages 自動部署**：新增 `.github/workflows/deploy.yml` 透過 GitHub Actions 自動建置並部署 `dist/`。

## 3. 進行中與待辦事項（Next Steps）

- **Phase 4**：擴充混合型簡報取樣器（`VideoFrameSampler`、`DomRasterSampler`、`VectorPathSampler` SVG 輪廓、`MeshSurfaceSamplerAdapter` 3D 模型）。
- **Phase 5**：上台壓力測試（4K 降載、極限連按、離線發佈驗證），完成後刪除 `PLAN_ARCHITECTURE.md`。

## 4. 活躍文件導航

- [PLAN_ARCHITECTURE.md](./PLAN_ARCHITECTURE.md) — 詳細架構規劃與模組設計書（Phase 1–3 完成，待續 Phase 4–5）
