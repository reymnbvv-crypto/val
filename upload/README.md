# `upload/` — 簡報與素材上傳收件匣

這個一級資料夾專門用來讓你直接在 GitHub 網頁版上傳簡報檔案與影片素材（**不會被 Vite 打包進 `dist/`**），上傳後只要在對話中告知 AI，由 AI 幫你完成歸檔、穿插特效與部署。

---

## 使用步驟

1. 在 GitHub 網頁點進本資料夾 `upload/` → 右上角 `Add file` → `Upload files`。
2. 拖入你的檔案並 Commit：
   * PowerPoint / Canva / Google Slides 匯出的 `.pdf` 或 16:9 圖片
   * 想穿插的 `.mp4` / `.webm` 影片短片（GitHub 網頁上傳單檔上限 **25 MB**；建議壓在 5–15 MB 以內放映最順）
3. 回到對話直接告訴 AI，例如：
   > 「我剛把 `talk.pdf` 和 `demo.mp4` 上傳到 `upload/` 了，請幫我建立新簡報 `2026-ai-talk`，把 `demo.mp4` 插在第 4 頁後面（先不要自動播放，等我按 P 再播），再在第 7 頁後面生成一段解釋神經網路的程式碼短片。」
4. AI 會自動：
   * `git pull` 讀取 `upload/` 內的檔案
   * 搬移至對應的 `public/decks/<場次>/` 或 `public/slides/`
   * 更新 `manifest.json` 與 `public/decks/decks.json`
   * 清理 `upload/` 內已處理的檔案（僅保留本 `README.md`）並 push 自動部署上線

---

> **隱私提醒**：目前儲存庫為公開（Public），上傳至此處的檔案在網路上皆可存取。若簡報內容含機密資訊，請勿上傳至 GitHub，改在線上播放頁按 `O` 或直接拖曳本機檔案離線開啟。
