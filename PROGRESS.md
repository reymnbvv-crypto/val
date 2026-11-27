# PROGRESS.md — 粒子轉場網頁簡報系統開發進度

> 最後更新：2026-11-26

## 1. 目前檔案架構

- `AGENTS.md`：專案通用開發與協作規範（工作流程、文件維護、安全邊界）。
- `PROGRESS.md`：本檔，跨對話交接用之專案進度與模組總覽。
- `PLAN_ARCHITECTURE.md`：【臨時文件】完整架構規劃、路線評比、模組介面設計與五階段開發路線圖。

## 2. 已完成功能

- 完成專案交接吸收與需求對齊：
  - 簡報製作來源鎖定為 **Canva、PowerPoint、Google Slides / PDF 匯出**。
  - 粒子轉場風格鎖定為 **內建多種預設風格即時切換（掃描解構、微風流體、3D 景深爆發、像素重組）＋ 粒子細緻度檔位（中／高／超高）**。
- 完成詳細架構規劃與模組設計書（`PLAN_ARCHITECTURE.md`），涵蓋：
  - 路線評比（推薦 Image/PDF-First 混合型架構與雙層前景顯著度粒子合成）。
  - 技術棧定案草案（Vite + TypeScript + Three.js + 本機離線 `pdfjs-dist`）。
  - 完整目錄架構、Sampler/Renderer 解耦介面、FBO 連按中斷重導向機制、6 項上台防護與 5 階段開發規劃。

## 3. 進行中與待辦事項（Next Steps）

- **進行中**：等待使用者審閱並確認 `PLAN_ARCHITECTURE.md` 內的架構路線、技術棧與快捷鍵配置。
- **待辦（確認後啟動）**：
  1. **Phase 1**：建立 Vite + TypeScript + Three.js 離線專案骨架、16:9 舞台、簡報筆／鍵盤防誤觸控制層、黑／白幕與內建範例簡報。
  2. **Phase 2**：實作 `ParticleTransitionManager`、WebGL 粒子引擎、四大預設 GLSL 轉場風格、三段細緻度與 FBO 連按中斷重導向。
  3. **Phase 3**：整合離線 `pdfjs-dist` 支援 PDF／圖片拖曳匯入、預載進度條與隱藏式控制列。
  4. **Phase 4**：擴充混合型簡報取樣器（影片、DOM 快照、SVG 路徑與 3D 網格）。
  5. **Phase 5**：上台極限與離線壓力測試，完成後刪除 `PLAN_ARCHITECTURE.md`。

## 4. 活躍文件導航

- [PLAN_ARCHITECTURE.md](./PLAN_ARCHITECTURE.md) — 粒子轉場網頁簡報系統詳細架構規劃與模組設計書（審閱確認中）
