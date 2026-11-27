# PROGRESS.md — 粒子轉場網頁簡報系統開發進度

> 最後更新：2026-11-26

## 1. 目前檔案架構

- `AGENTS.md` / `PROGRESS.md`：開發規範與跨對話進度檔。
- `PLAN_ARCHITECTURE.md`：【臨時文件】五階段架構規劃與模組設計書。
- `index.html` / `vite.config.ts` / `tsconfig.json` / `package.json`：離線 Vite + TypeScript + Three.js 專案基礎設定。
- `src/main.ts` / `src/styles/main.css`：進入點與零 CDN 設計系統樣式。
- `src/types/presentation.ts`：簡報、取樣器、轉場渲染器、風格與細緻度共用型別契約。
- `src/core/PresentationApp.ts`：簡報狀態機與各子系統主協調器。
- `src/core/StageViewport.ts`：16:9 居中縮放（黑邊補齊）與 `DPR <= 2` / 1080p 渲染上限控制。
- `src/core/DemoDeckGenerator.ts`：程式動態產生 6 頁 1920×1080 內建範例簡報。
- `src/input/InputController.ts`：鍵盤／無線簡報筆操控、F5 全螢幕防誤重整、滾輪防連跳、數字跳頁與 Hash 同步。
- `src/engine/renderers/CssFadeFallbackRenderer.ts`：輕量淡入淡出降級渲染器（支援中斷重導向）。
- `src/ui/ScreenCurtain.ts` / `src/ui/PresentationHud.ts`：黑／白幕遮罩、隱藏式控制列、Toast 與快捷鍵彈窗。

## 2. 已完成功能

- **架構定案**：已獲確認採用「Image/PDF-First 混合型架構」、Vite + TypeScript + Three.js + 本機 `pdfjs-dist`。
- **Phase 1 完成並通過 `tsc --noEmit && vite build`**：
  - 離線專案骨架與 16:9 舞台自適應黑邊縮放＋高 DPI 降載保護。
  - 完整簡報筆與鍵盤對齊（含 `F5` 攔截轉全螢幕、黑白幕、數字跳頁、Hash 同步、靜止隱藏游標）。
  - 隱藏式底部控制列、快捷鍵速查與 6 頁高對比範例簡報。

## 3. 進行中與待辦事項（Next Steps）

- **進行中 — Phase 2**：實作 `ParticleTransitionManager`、`ImageTextureSampler`（含主背景色與前景顯著度計算）、`WebGLParticleRenderer`、四大 GLSL 轉場風格、三段粒子細緻度、Shader 預熱與 FBO 連按中斷重導向。
- **Phase 3**：整合本機離線 `pdfjs-dist` 支援 PDF 與多圖拖曳匯入、`slides/manifest.json` 載入與預載進度條。
- **Phase 4**：擴充影片、DOM 快照、SVG 路徑與 3D 網格取樣器。
- **Phase 5**：壓力測試、離線發佈驗證，完成後移除 `PLAN_ARCHITECTURE.md`。

## 4. 活躍文件導航

- [PLAN_ARCHITECTURE.md](./PLAN_ARCHITECTURE.md) — 詳細架構規劃與模組設計書（實作進行中）
