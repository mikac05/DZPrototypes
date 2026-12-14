# 01｜NGSS3 預測市場平台稽核

分支 poly，基準 8f76174。需求依據為 NGSS3 知識庫的 docs/pm-integration/SPEC_POLYMARKET_BFF.md。此工作樹負責玩家展示頁。以下量測區分線上 DOM、本機原型與設計建議。

## 線上版型（Live-observed）

以匿名 Edge Chromium 開啟[指定測試站](https://ngss3test21.ngss.bet/ngss-pc-in/)，分別在 1440×844、390×844 查詢可見固定元素的 clientHeight 與 computed z-index。兩次首頁均回應 HTTP 200，標題 NGSS。

| 視窗 | 水平導覽與側欄 | 手機固定區 |
|---|---|---|
| 1440px | header.top-bar 高 50px、z 160；aside.side-nav 高 844px、z 200 | 未觀察到可見固定 footer |
| 390px | header.top-bar 高 48px、z 160；側欄切換為 drawer、z 300 | nav.app-footer 高 57px、z 210 |

測試站另有 Element 樣式的對話框遮罩與測試工具層。不可直接複製其 z-index 作為產品層級。body 與側欄背景 #020c19、主要文字 #dbe2ef；字型由系統 -apple-system、BlinkMacSystemFont、Helvetica Neue 等依序回退。根節點帶 data-v-app，可辨識 Vue 掛載特徵；套件版本、正式 router/store、會員餘額資料來源、體育注單與登入後首頁順序均未取得原始碼或登入態證據。導覽建議為 Desktop 既有側欄及 Mobile 側欄抽屜的遊戲分類入口，保留手機底列現有項目。實際營運首頁的體育與真人區塊順序待登入後確認。

## 本機交付載體（Prototype-only）

根目錄 index.html 是原型索引，client/ 是玩家頁，backoffice/ 是管理原型，meeting-guide/ 是會議導引。client/source-themes/index.html?theme=IN 是本次建議的本機首頁宿主。index.html 載入 themes.css、themes.js 並以 #app 掛載。README 記載 IN/SF 共用頁、預設模擬登入，auth=loggedOut 可切換。client/crimson-home/index.html 是另一個手機視覺比較頁，其 72px 底列不適用於 IN。

| 項目 | 可複查的本機依據與整合決定 |
|---|---|
| 框架與路由 | 玩家 IN 頁使用原生 HTML/CSS/JS、直接檔案網址與查詢參數。未見此頁使用套件式 UI、圖示庫或集中式狀態庫。圖示來自靜態素材與字元。既有頁面透過 themes.js 產生 DOM、處理互動。沒有根 package.json、應用層 npm typecheck/lint/build 指令；.github/workflows/agent-hygiene.yml 處理作業衛生。 |
| Layout Shell | themes.css 的 .theme-page 寬 280–480px；現有小螢幕微調在 max-width:340px，另有 reduced-motion。完整桌面專區需獨立頁面容器。 |
| 首頁嵌入點 | 在 client/source-themes/themes.js 的 section.games[data-component=games] 結束後、後續內容前掛載，限 IN 展示入口。此處保留遊戲搜尋與清單連續性。首頁標題列附前往大廳連結；索引另加獨立玩家頁入口。SF 和後台共用預覽應保持現況。 |
| 錢包與注單 | themes.js 的 header .header-actions 依 signed 狀態產生 data-go=钱包 的 .balance 按鈕；IN 有圖示，SF 模板有示例數字。此處無可確認的真實餘額訂閱。專區只消費可替換的模擬餘額與異動，既有充值、提款及帳務仍由平台負責。IN 本機 Shell 未提供可掛接的體育右側注單。 |
| 底列與覆蓋 | IN header 高 60px、z 3；.bottom-nav 高 57px、z 8，中央 .center 向上突出 15px。手機注單與膠囊的下緣至少高於底列可見最高點再留 8px。本機基本避讓 80px；實作以實際元素矩形及安全區取最大占位，勿重複加上已含的 safe area。抽屜與背景均不得蓋住底列點擊區。 |

## 色彩與尺寸對照

本機 themes.css 多為直接宣告值。IN 頁 body 基底 #0c0422、一般文字 #fff；header 漸層 #590089 → #410068、底邊 #dbb94e；內層篩選面 #220029、邊線 #b876b4、底列次文字 #dfbaeb、焦點 #ffe27e。內文 Arial 14px/1.4；常見圓角 6、8、12px，間距 4、5、8、12px。建議把角色映射限制在預測模組根節點，獨立頁優先對齊線上深藍與文字，嵌入卡繼承 IN 宿主。未確認正式漲跌 tokens，原型建議漲 #48dc93、跌 #ff7888，搭配方向符號與數值；最終需量測文字對比。桌面 1280px、手機 768px 為本次需求門檻。

## 交接限制

正式會員錢包、正式側欄檔案及右注單原始元件仍為 Open；不得由畫面推定 BFF 的授權或扣帳行為。後續前端可先依本機確切插槽、底列與獨立頁路徑驗證。發佈前應以正式團隊提供之宿主與錢包介面回查。

## v2 指定站台複測

本輪以兩個獨立匿名 Chromium viewport 開啟 [NGSS3 測試站首頁](https://ngss3test21.ngss.bet/ngss-pc-in/#/)。兩次文件回應 HTTP 200，頁籤標題 NGSS。量測採用元素實際邊界及 computed style。匿名預設語言為印地文，亦可見活動資料中原本的中文文字。

| 實測項目 | 1440 × 844 | 390 × 844 |
|---|---|---|
| 導覽 | 251px 側欄，頂欄高 50px、自 x=251 開始。 | 側欄關閉時寬 260px 並移出視窗。頂欄高 48px，底部導覽高約 57px。 |
| 內容與遊戲卡 | 熱門遊戲區距側欄 18px，卡片軌道寬約 1153px，首張遊戲卡 155.25 × 194.58px。 | 熱門遊戲區左右各 10px，卡片軌道寬 370px，首張遊戲卡 85 × 106.53px。 |
| 色彩與資訊順序 | 側欄與頁面基底 #020c19。上方橫幅接橫向遊戲分類，再接遊戲區與等尺寸卡片。 | 延續橫向分類與遊戲卡片，底部保留固定導覽。 |

歷史 `source-themes` IN 原型的紫金卡片尺寸是另一組本機規則。v2 指定站台 Demo 的入口卡與其同一格線內的遊戲卡共用尺寸和樣式，點擊後進入獨立預測市場。獨立頁的版面斷點依可用內容寬度判斷。手機抽屜與注單以實際頂欄和底列矩形留出空間。登入後的正式錢包及權限沒有匿名可觀察證據，本機 Demo 使用同源的合成帳本。
