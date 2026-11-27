# 如何將做好的報告轉換到此簡報播放器

本播放器完全離線運作，你可以直接沿用 **PowerPoint、Canva 或 Google Slides** 做好簡報，無須重寫任何網頁排版，只要 2 個步驟即可上台放映。

---

## 方法 A：最快速測試／臨時上台（直接拖曳，免改設定檔）

1. 從簡報軟體匯出 **PDF**（最推薦）或 **16:9 PNG/WebP 圖片**：
   - **PowerPoint**：`檔案` → `匯出` → `建立 PDF/XPS 文件`（或另存為 PNG，選「全部投影片」）
   - **Canva**：右上角 `分享` → `下載` → 檔案類型選 `標準 PDF`（若要圖片則選 `PNG`，比例 1920×1080）
   - **Google Slides**：`檔案` → `下載` → `PDF 文件 (.pdf)`
2. 開啟播放器網頁，直接把 `.pdf` 檔（或多張圖片全選）**拖曳進瀏覽器視窗**，或按快捷鍵 `O` / 點擊底部控制列「匯入簡報」選取即可立即預載放映。

---

## 方法 B：正式上台推薦（放入資料夾，開機即直接放映）

將匯出的簡報放進本資料夾 `public/slides/`，並編輯 `public/slides/manifest.json`：

### 1. 使用單一 PDF 檔（最省事，可逐頁客製轉場風格）

把 `my-talk.pdf` 放進 `public/slides/`，修改 `manifest.json`：

```json
{
  "title": "2026 年度技術分享",
  "defaultPreset": "sweep",
  "pdf": "my-talk.pdf",
  "pageOverrides": {
    "1": { "preset": "curl-wind", "durationMs": 1200 },
    "5": { "preset": "depth-burst" },
    "8": { "preset": "pixel-grid" }
  },
  "slides": []
}
```

### 2. 使用 PNG / WebP 圖片序列（開演預載最快）

把 `01.png`、`02.png` ... 放進 `public/slides/`，修改 `manifest.json`（保留 `"pdf": ""`）：

```json
{
  "title": "產品發表會",
  "defaultPreset": "sweep",
  "pdf": "",
  "slides": [
    { "src": "01.png", "title": "封面" },
    { "src": "02.png", "title": "核心架構", "preset": "curl-wind" },
    { "src": "03.png", "title": "關鍵數據", "preset": "pixel-grid" }
  ]
}
```

### 可用轉場風格（`preset`）
**經典粒子**：
- `"sweep"`：方向性掃描解構（預設）
- `"curl-wind"`：微風流體飄散
- `"depth-burst"`：3D 景深爆發重組
- `"pixel-grid"`：高密度像素格點重組

**進階 3D 粒子**：
- `"vortex-spiral"`：3D 螺旋星系
- `"sphere-morph"`：3D 球面旋轉
- `"wave-ripple"`：3D 波浪布幕
- `"prism-flip"`：3D 百葉稜柱翻轉
- `"warp-tunnel"`：3D 星際穿梭
