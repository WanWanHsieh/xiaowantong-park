# 小丸童樂園

**🎡 進入樂園：<https://wanwanhsieh.github.io/xiaowantong-park/>**

手繪風格的 3D 遊樂園作品集，點設施或門票就能開啟各個作品。

## 兩個版本

- `map.html`：手繪地圖
- `index.html`＋`park3d.js`：首頁，3D 樂園（Three.js，從 CDN 載入，不用安裝），可旋轉、縮放、切換白天／夜晚

## 新增作品

作品資料都在 `works.js`，兩個版本共用。

- **還沒上線的作品**：在 `MORE` 陣列加一筆，兩個版本都會蓋到湖畔施工區的下一塊空地（最多 6 個）。
- **已上線的作品**：改名稱、網址、說明只要改 `WORKS`；要新增設施，除了在 `WORKS` 加一筆，還要在 `map.html` 和 `park3d.js` 各畫一個。
