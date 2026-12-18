# PROGRESS.md — 粒子轉場網頁簡報系統開發進度

> 最後更新：2026-12-18

## 1. 目前檔案架構

- `README.md` / `AGENTS.md` / `PROGRESS.md`：專案使用手冊、開發與 `upload/` 協作規範、跨對話交接進度。
- `upload/README.md`：一級上傳收件匣資料夾（不打包進 `dist/`），供使用者上傳 PDF／影片後由 AI 整理搬移。
- `.github/workflows/deploy.yml`：GitHub Actions 自動建置離線 `dist/` 並部署至 GitHub Pages。
- `docs/CLIP_PROMPT_GUIDE.md`：LLM 生成獨立 16:9 HTML 程式碼短片標準提示詞範本。
- `public/`：`sw.js`（PWA 斷網快取 v2，相容影片 206 分段請求）、`manifest.webmanifest`、`decks/decks.json`（簡報庫清單：`效果demo` 固定置頂、其餘依 `updatedAt` 由新到舊排序）、`decks/disease-vector-demo/`（`black-death.pdf`、`manifest.json`、`clips/black-death-europe-map.html`）、`slides/`、`clips/neural-pulse.html`。
- `src/clips/`：`MotionClip.ts`、`builtins/DataWaveClip.ts`。
- `src/core/`：`PresentationApp.ts`（預設進首頁大廳、`?deck=` 雙向網址同步與返回大廳）、`SlideDeckManager.ts`（`pinned`＋`updatedAt` 自動排序、PDF 穿插與 `defaultVideoAutoplay`）、`StageViewport.ts`、`DemoDeckGenerator.ts`。
- `src/input/InputController.ts`：簡報筆／鍵盤全映射、F5 防誤重整、數字跳頁（與單按 `0`／`O` 開選單零衝突）、Hash＋Query 同步、`KeyP`/`KeyR`/`KeyU` 控制。
- `src/engine/`：`ParticleTransitionManager.ts`、7 種取樣器（含專屬 3D 微生物模組 `YersiniaPestis3D.ts`）、`WebGLParticleRenderer`（9 種轉場預設索引）、`CssFadeFallbackRenderer` 與 GLSL 著色器群（`trajectory.glsl.ts` 含 4 款經典＋5 款進階 3D 粒子軌跡）。
- `src/ui/ImageGuide.ts`、`src/styles/image-guide.css` 負責圖片簡報的縮圖總覽、章節連結與原圖縮放。
- `src/ui/`：`ScreenCurtain.ts`、`PresentationHud.ts`（底部控制列分組彈出轉場選單：經典粒子／進階 3D 粒子）、`DropzoneOverlay.ts`（方案 B 風格純色全畫面啟動大廳＋放映中切換彈窗＋同風格自訂深色下拉選單）。

## 2. 已完成功能

- **電纜組報告**：新增 `public/decks/cable-1210/` 與大廳項目，`?deck=cable-1210` 直接開啟 10 頁 16:9 WebP 簡報。第 10 頁已移除內網網址，原始 PDF 未納入部署。
- 電纜組報告可按 G 開啟總覽、Z 放大、Esc 關閉。第 2 頁可跳至第 3、9 頁。工程圖提供區域定位與拖曳。僅包含 `guide` 設定的全圖片簡報啟用導覽。

- **Phase 1–5＋影片／`upload/` 收件匣基礎建設**：核心播放器、WebGL 粒子引擎＋Ping-Pong FBO 中斷、共用點雲粒子池、離線 PDF／多圖／`.mp4`＆`.webm`／LLM 短片／互動 DOM／SVG 輪廓／3D 網格取樣器、PWA 斷網快取與 GitHub Pages 自動部署（https://reymnbvv-crypto.github.io/val/）。
- **整合「疾病媒介demo」黑死病報告（共 22 頁）**：20 頁 PDF ＋ 第 3 頁後歐洲擴散動態地圖（`black-death-europe-map.html`）＋ 第 7 頁後 3D 鼠疫桿菌（`YersiniaPestis3D.ts`）。
- **預設首頁全畫面大廳＋同風格自訂下拉選單＋網址同步**：根網址 `/` 秒開純色深底全畫面大廳（零預載），內建簡報依 `pinned`（效果demo 置頂）＋`updatedAt` 由新到舊排序，開播後同步 `?deck=<id>#頁碼`，放映中按 `0`／`O` 切換或返回大廳。
- **擴充 5 款進階 3D 粒子轉場＋HUD 分組彈出選單**：
  - 於既有 WebGL 粒子引擎擴充 5 款 3D 粒子轉場（共 9 種），全數支援 Ping-Pong FBO 空中無縫轉向、3D 點雲／SVG 互轉與 `manifest.json` 逐頁覆寫：`vortex-spiral`（3D 螺旋星系）、`sphere-morph`（3D 球面旋轉，含立體光影與全像前後景深）、`wave-ripple`（3D 波浪布幕）、`prism-flip`（3D 百葉稜柱 8 條柱 180° 實景翻轉）、`warp-tunnel`（3D 星際穿梭）。
  - 底部控制列改為「轉場風格分組彈出選單（經典粒子／進階 3D 粒子）」，支援點擊外部或按 `Esc` 關閉且不誤觸翻頁，保留 `[` / `]` / `M` 快速循環；同步更新「效果demo」中段頁展示新 3D 轉場。

## 3. 進行中與待辦事項（Next Steps）

- 9 種粒子轉場（4 經典＋5 進階 3D）與 HUD 分組彈出選單已實作完成並通過建置與實機 WebGL 驗證，隨時待命接收下一份簡報或新需求。

## 4. 活躍文件導航

- 目前無執行中之臨時規劃檔。
