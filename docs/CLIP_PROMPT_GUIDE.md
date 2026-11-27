# LLM 程式碼短片生成指南（CLIP_PROMPT_GUIDE）

你可以直接將下方「標準提示詞模板」貼給任何 LLM（Gemini、ChatGPT、Claude），讓它幫你生成輕量（僅數 KB）、4K 永遠銳利、且**完全無縫支援 WebGL 粒子進退場轉場**的簡報動態短片。

---

## 快速整合 3 步驟

1. 複製下方提示詞，將 `【主題描述】` 改成你要呈現的動畫內容。
2. 將 LLM 產出的完整 HTML 存檔至 `public/clips/你的短片名稱.html`。
3. 在 `public/slides/manifest.json`（或你的專屬 `public/decks/<場次>/manifest.json`）用 `insertions` 穿插進 PDF 簡報：

```json
{
  "title": "我的年度報告",
  "defaultPreset": "sweep",
  "pdf": "talk.pdf",
  "insertions": [
    {
      "afterPage": 3,
      "kind": "clip",
      "title": "演算法流程短片",
      "src": "./clips/你的短片名稱.html",
      "preset": "curl-wind"
    }
  ]
}
```

> 也可以用 `"replacePage": 4` 直接將 PDF 第 4 頁（預留空白佔位頁）替換為這支程式碼短片！

---

## 標準 LLM 提示詞模板（直接複製使用）

```text
請幫我撰寫一個「單一獨立 HTML 檔」的 16:9 簡報動態短片，主題為：【在這裡填寫你要呈現的動畫概念，例如：Transformer Attention 權重流動過程】。

請嚴格遵守以下技術與視覺規範：
1. 完全離線、零外部依賴：不可載入任何 CDN（包含 Google Fonts、Three.js CDN 等），全部程式碼寫在同一份 HTML 內。
2. 畫布規格：使用單一 `<canvas id="clip-canvas" width="1920" height="1080"></canvas>`，CSS 設為滿版 `width: 100%; height: 100%; object-fit: contain;`，body 無捲軸、背景色與畫布底色一致。
3. 字體與介面語言：介面文字使用繁體中文（台灣用語），字體使用系統無襯線堆疊 `"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", "SF Pro Display", system-ui, sans-serif`。
4. 視覺美學：深炭或暖白高對比商務演講風格（避免紫色漸層霓虹），留白充足、文字夠大（投影幕清晰可讀），動畫循環自然流暢。
5. 粒子轉場對接橋接（必備）：必須在 `window.__PRESENTATION_CLIP__` 暴露以下介面，讓主簡報播放器在換頁瞬間擷取當前畫面直接粒子化：
   window.__PRESENTATION_CLIP__ = {
     captureCanvas: () => canvas,
     renderAt: (timeSec) => { /* 繪製指定秒數的畫面 */ },
     togglePause: () => { /* 切換暫停並回傳目前 paused 布林值 */ },
     restart: () => { /* 重置時間為 0 並恢復播放 */ }
   };
6. 首幀立即有內容：腳本啟動時立即繪製一個視覺已展開的初始畫面（例如 elapsed = 0.8），避免轉場進場前出現全黑空白。
```

---

## 演講現場短片操作快捷鍵

* `P`：暫停／繼續播放目前程式碼短片
* `R`：從 0 秒重新播放目前程式碼短片
* `Space` / `→` / 簡報筆下一頁：在任意瞬間直接將播放中的畫面打散成粒子，平滑重組為下一頁！
