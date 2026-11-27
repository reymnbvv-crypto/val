# PROGRESS.md — 粒子轉場網頁簡報系統開發進度

> 最後更新：2026-11-27

## 1. 目前檔案架構

- `README.md` / `AGENTS.md` / `PROGRESS.md`：專案使用手冊、開發與 `upload/` 協作規範、跨對話交接進度。
- `upload/README.md`：一級上傳收件匣資料夾（不打包進 `dist/`），供使用者上傳 PDF／影片後由 AI 整理搬移。
- `.github/workflows/deploy.yml`：GitHub Actions 自動建置離線 `dist/` 並部署至 GitHub Pages。
- `docs/CLIP_PROMPT_GUIDE.md`：LLM 生成獨立 16:9 HTML 程式碼短片標準提示詞範本。
- `public/`：`sw.js`（PWA 斷網快取 v2，相容影片 206 分段請求）、`manifest.webmanifest`、`decks/decks.json`（簡報庫清單：`效果demo` 固定置頂、其餘依 `updatedAt` 由新到舊排序）、`decks/disease-vector-demo/`（`black-death.pdf`、`manifest.json`、`clips/black-death-europe-map.html`）、`slides/`、`clips/neural-pulse.html`。
- `src/clips/`：`MotionClip.ts`、`builtins/DataWaveClip.ts`。
- `src/core/`：`PresentationApp.ts`（預設進首頁大廳、`?deck=` 雙向網址同步與返回大廳）、`SlideDeckManager.ts`（`pinned`＋`updatedAt` 自動排序、PDF 穿插與 `defaultVideoAutoplay`）、`StageViewport.ts`、`DemoDeckGenerator.ts`。
- `src/input/InputController.ts`：簡報筆／鍵盤全映射、F5 防誤重整、數字跳頁（與單按 `0`／`O` 開選單零衝突）、Hash＋Query 同步、`KeyP`/`KeyR`/`KeyU` 控制。
- `src/engine/`：`ParticleTransitionManager.ts`、7 種取樣器（含專屬 3D 微生物模組 `YersiniaPestis3D.ts`）、`WebGLParticleRenderer`、`CssFadeFallbackRenderer` 與 GLSL 著色器群。
- `src/ui/`：`ScreenCurtain.ts`、`PresentationHud.ts`、`DropzoneOverlay.ts`（方案 B 風格純色全畫面啟動大廳＋放映中切換彈窗＋同風格自訂深色下拉選單）。

## 2. 已完成功能

- **Phase 1–5＋影片／`upload/` 收件匣基礎建設**：核心播放器、WebGL 四大風格＋Ping-Pong FBO 中斷、共用點雲粒子池、離線 PDF／多圖／`.mp4`＆`.webm`／LLM 短片／互動 DOM／SVG 輪廓／3D 網格取樣器、PWA 斷網快取與 GitHub Pages 自動部署（https://reymnbvv-crypto.github.io/val/）。
- **整合「疾病媒介demo」黑死病報告（共 22 頁）**：20 頁 PDF ＋ 第 3 頁後歐洲擴散動態地圖（`black-death-europe-map.html`）＋ 第 7 頁後高還原度 3D 鼠疫桿菌（`YersiniaPestis3D.ts`）。
- **預設首頁全畫面大廳＋同風格自訂下拉選單＋網址同步**：
  - 根網址 `/` 秒開純色深底方案 B 風格全畫面大廳（零預載），內建簡報改為同風格深色自訂下拉選單（支援鍵盤上下／Enter／Esc，選取後預覽簡介並點「開始放映」），下方保留本機檔案拖曳匯入區。
  - 簡報清單由 `SlideDeckManager` 自動排序：**效果demo**（`pinned: true`）置頂，其餘依 `updatedAt` 越新修改越前面；移除空白 `public/slides` 佔位項。
  - 開播後網址自動同步 `?deck=<id>#頁碼`（重整不遺失進度）；放映中按 `0`／`O` 或點底部「簡報大廳」可以同款彈窗切換簡報或點「回到首頁大廳」清回根網址並釋放資源。

## 3. 進行中與待辦事項（Next Steps）

- 預設首頁大廳與自訂簡報選單已實作完成並驗證上線，隨時待命接收下一份簡報或客製功能需求。

## 4. 活躍文件導航

- 目前無執行中之臨時規劃檔。
