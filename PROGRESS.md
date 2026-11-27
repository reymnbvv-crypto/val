# PROGRESS.md — 粒子轉場網頁簡報系統開發進度

> 最後更新：2026-11-26

## 1. 目前檔案架構

- `AGENTS.md` / `PROGRESS.md`：開發規範與跨對話進度檔。
- `PLAN_ARCHITECTURE.md`：【臨時文件】五階段架構規劃與模組設計書。
- `index.html` / `vite.config.ts` / `tsconfig.json` / `package.json`：離線 Vite + TypeScript + Three.js 專案基礎設定。
- `src/main.ts` / `src/styles/main.css`：進入點與零 CDN 設計系統樣式。
- `src/types/presentation.ts`：簡報、取樣器、轉場渲染器、風格與細緻度共用型別契約。
- `src/core/PresentationApp.ts`：簡報狀態機、預載排程、轉場調度與緊急降級協調器。
- `src/core/StageViewport.ts`：16:9 居中縮放（黑邊補齊）與 `DPR <= 2` / 1080p 渲染上限控制。
- `src/core/DemoDeckGenerator.ts`：程式動態產生 6 頁 1920×1080 內建範例簡報。
- `src/input/InputController.ts`：鍵盤／無線簡報筆操控、F5 全螢幕防誤重整、滾輪防連跳、數字跳頁與 Hash 同步。
- `src/engine/ParticleTransitionManager.ts`：統一粒子轉場調度中心（擷取與渲染解耦＋自動降級防護）。
- `src/engine/samplers/`：`BaseSampler.ts`（邊緣主背景色估測與註冊表）、`ImageTextureSampler.ts`（圖片／Canvas 轉 GPU Texture）。
- `src/engine/renderers/`：`WebGLParticleRenderer.ts`（Three.js 粒子池、Shader 預熱、Ping-Pong FBO 連按中斷快照）、`CssFadeFallbackRenderer.ts`（輕量降級渲染器）。
- `src/engine/shaders/`：`noise.glsl.ts`（3D Simplex/Curl Noise）、`trajectory.glsl.ts`（四大風格共用軌跡）、`particle.vert/frag.glsl.ts`、`backdrop.glsl.ts`、`capture.frag.glsl.ts`。
- `src/ui/ScreenCurtain.ts` / `src/ui/PresentationHud.ts`：黑／白幕遮罩、隱藏式控制列、Toast 與快捷鍵彈窗。

## 2. 已完成功能

- **Phase 1 完成**：離線專案骨架、16:9 舞台、無線簡報筆與鍵盤全映射、F5 防誤重整、黑／白幕、數字跳頁、Hash 同步、隱藏式控制列與 6 頁範例簡報。
- **Phase 2 完成並通過無頭 Chrome WebGL 實測（0 錯誤／0 警告）**：
  - `ParticleTransitionManager` 解耦架構與 `ImageTextureSampler`（含邊緣主背景色偵測）。
  - `WebGLParticleRenderer` 雙層合成（平滑背景與銳利端點交接 ＋ 前景顯著度粒子場）。
  - 完整實作 4 大預設風格（方向性掃描、微風 Curl 流體、3D 景深爆發、高密度像素格點）與 3 段細緻度（32K / 73K / 130K 粒子）。
  - 實作開演前 Shader 預熱、Ping-Pong FBO 連按中斷即時轉向、`KeyT` 緊急降級與 `webglcontextlost` 自動自癒。

## 3. 進行中與待辦事項（Next Steps）

- **進行中 — Phase 3**：整合本機離線 `pdfjs-dist` 支援 Canva / PowerPoint / Google Slides 匯出之 `.pdf` 與多圖拖曳匯入、`public/slides/manifest.json` 載入與預載進度條。
- **Phase 4**：擴充混合型簡報取樣器（影片、DOM 快照、SVG 路徑與 3D 網格）。
- **Phase 5**：上台壓力測試、離線發佈驗證，完成後移除 `PLAN_ARCHITECTURE.md`。

## 4. 活躍文件導航

- [PLAN_ARCHITECTURE.md](./PLAN_ARCHITECTURE.md) — 詳細架構規劃與模組設計書（實作進行中）
