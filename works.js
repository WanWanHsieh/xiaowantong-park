/* 小丸童樂園的作品資料：3D 樂園（index.html）和手繪地圖（map.html）共用這一份。
   n 作品名稱、r 路牌副標、tr 門票直排字、u 網址（空字串＝還沒有網址，不能點）、t 狀態標籤、c 顏色、d 一句話說明
   選填（只有 3D 版的作品卡會用到）：k 技術、p 重點、w 等待提示、s 原始碼網址、img 截圖（16:9） */
window.PARK={
/* 主園區：已上線的作品。id 對應兩個版本各自畫好的設施，不要改 */
WORKS:[
 {id:"ferris",n:"English Lens",r:"拍照朗讀摩天輪",tr:"摩天輪",u:"https://english-lens.onrender.com",t:"線上網站",c:"#2b8a8a",d:"拍一頁英文，用自己訓練的 CRNN 模型辨識後整篇朗讀，點單字查音標與中文。",
  k:["CRNN","OpenCV","Docker"],p:["用自己訓練的文字辨識模型","斜拍的書頁會自動拉正再辨識"],w:"久未使用時，辨識要先等 1～2 分鐘",s:"https://github.com/WanWanHsieh/english-lens",img:"img/ferris.webp"},
 {id:"castle",n:"Bedtime Stories",r:"睡前童書城堡",tr:"童書城堡",u:"https://bedtime-stories-6qhd.onrender.com",t:"線上網站",c:"#ec9a96",d:"給孩子的睡前英文繪本朗讀網站，收錄 180 篇故事、每天解鎖新篇，點單字看意思、玩小遊戲。",
  k:["JavaScript","SVG","PWA"],p:["1,221 頁插畫全部用程式畫，沒有圖片檔","朗讀時逐字高亮，中文附注音"],s:"https://github.com/WanWanHsieh/bedtime-stories",img:"img/castle.webp"},
 {id:"coaster",n:"K線研究室",r:"K 線雲霄飛車",tr:"雲霄飛車",u:"https://kline-lab.onrender.com",t:"線上網站",c:"#b8323a",d:"台股／美股即時報價、K 線與技術指標、籌碼、財報、新聞集中在一頁。",
  k:["Node.js","Supabase","ONNX"],p:["整合十多個公開資料來源","AI 走勢模擬直接在瀏覽器裡計算"],w:"平日 07:00–23:00 以外，第一次開啟約等 30～60 秒",s:"https://github.com/WanWanHsieh/kline-lab",img:"img/coaster.webp"},
 {id:"carousel",n:"丸藝手作坊",r:"手作旋轉木馬",tr:"旋轉木馬",u:"https://wan-design-storefront-sable.vercel.app",t:"線上網站",c:"#e9b874",d:"手作商品購物網站，前台購物＋後台管理，已上線接單。",
  k:["FastAPI","Vue 3","TypeScript","PostgreSQL"],p:["已上線實際接單，前台與後台分開","下單時鎖定庫存，避免超賣"],w:"商品資料第一次載入可能要等 30～60 秒",s:"https://github.com/WanWanHsieh/wan-design",img:"img/carousel.webp"},
 {id:"board",n:"白板小老師",r:"AI 白板教室",tr:"白板教室",u:"https://whiteboard-tutor.onrender.com",t:"線上網站",c:"#f3e6c8",d:"選一題數學或英文示範題，AI 老師在白板上一步步寫字、畫圖並旁白講解（線上為示範版）。",
  k:["Vue 3","FastAPI","Claude API","Docker"],p:["AI 產生講解腳本，座標由前端排版","看不懂的步驟可以單獨追問"],w:"第一次提問約等 1 分鐘",s:"https://github.com/WanWanHsieh/whiteboard-tutor",img:"img/board.webp"},
 {id:"tent",n:"Telco 流失預測",r:"顧客預言帳篷",tr:"預言帳篷",u:"https://github.com/WanWanHsieh/telco-churn-predictor",t:"GitHub 原始碼",c:"#8cc7c7",d:"輸入電信顧客資料，預測流失機率與風險等級，列出影響最大的 5 個因素。",
  k:["Keras","FastAPI","Vue 3","Docker"],p:["神經網路與邏輯迴歸比較成效","每筆預測都說明影響原因"],s:"https://github.com/WanWanHsieh/telco-churn-predictor",img:"img/tent.webp"},
 {id:"train",n:"多益單字通",r:"單字小火車",tr:"單字小火車",u:"https://wanwanhsieh.github.io/toeic-vocab/",t:"線上網站",c:"#9fc9d9",d:"多益單字、模擬測驗、閱讀、文法、口說練習，可加到手機主畫面。",
  k:["JavaScript","PWA"],p:["4,044 個核心單字，附音標與例句","依間隔複習安排每天的單字"],s:"https://github.com/WanWanHsieh/toeic-vocab",img:"img/train.webp"},
 {id:"island",n:"單字冒險島",r:"湖心寶藏島",tr:"寶藏島",u:"https://wanwanhsieh.github.io/kids-word-quest/",t:"線上網站",c:"#4f9a4a",d:"課本英文單字闖關遊戲，學習卡、聽音選圖、拼字挑戰，答錯的字會進複習島，可加到手機主畫面。",
  k:["Vue 3","TypeScript","PWA"],p:["每本課本 20 關，走 3D 小島地圖","第一次連網打開後，斷網也能玩"],s:"https://github.com/WanWanHsieh/kids-word-quest",img:"img/island.webp"},
 {id:"cauldron",n:"魔法藥水工廠",r:"冒泡魔藥大釜",tr:"魔藥大釜",u:"https://wanwanhsieh.github.io/potion-factory/",t:"線上網站",c:"#7d5fb0",d:"當一天藥水工廠的廠長，用三關小遊戲體驗製造業的批號追溯、投料防錯與缺料排程（線上為展示版）。",
  k:["FastAPI","PostgreSQL","Vue 3","TypeScript"],p:["把 MES 的工單與批號追溯做成解謎遊戲","答案由資料查詢算出，不是寫死的"],s:"https://github.com/WanWanHsieh/potion-factory",img:"img/cauldron.webp"},
],
/* 湖畔施工區：只放還沒上線的作品，最多 5 個。
   在這裡加一筆，兩個版本都會依序蓋到下一塊空地，門票清單也會自動多一張。
   type 可選 booth（攤位）、balloon（熱氣球）、tower（自由落體塔）、teacup（咖啡杯，會加施工圍欄）。
   例：{n:"作品名稱",r:"路牌副標",tr:"門票直排字",u:"",t:"開發中",c:"#e9b874",d:"一句話說明",type:"booth"} */
MORE:[
],
/* 園長室的自我介紹 */
ME:{n:"園長 WanWan",r:"全端工程師",c:"#e9b874",
  d:"熟悉 Vue 3／TypeScript 前端與 FastAPI／Node.js 後端，習慣把作品從需求、設計、測試一路做到實際上線。",
  k:["Vue 3","TypeScript","FastAPI","Node.js","PostgreSQL","Docker"],s:"https://github.com/WanWanHsieh"},
/* 門票清單的優先順序（用 id），沒列到的排在後面 */
FIRST:["carousel","coaster","board","castle","train","ferris","tent"]
};
