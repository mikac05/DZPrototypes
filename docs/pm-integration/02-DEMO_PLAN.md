# 02｜預測市場 Demo 實作與驗收計畫

## v2｜NGSS3 站內進入與完整交易

本輪以 [01 的指定站台複測](./01-PLATFORM_AUDIT.md#v2-指定站台複測) 為宿主依據。原型索引指向本機 NGSS3 瀏覽體驗。站內分類與遊戲搜尋可操作，IN 格線中的「预测市场」使用與相鄰遊戲相同的尺寸及點擊結構。點卡才進獨立遊戲，遊戲頂欄提供清楚的返回 NGSS3 動作。站台與遊戲讀取同一份同源 Demo 帳本。SF 保留原本頁面。

獨立遊戲依可用內容寬度排列橫向分類、焦點橫幅、搜尋與標籤、等尺寸事件卡、近期活動與本週交易量榜。事件卡以 1440／1024／768px 容器門檻排列 4／3／2／1 欄。橫幅以 1280／768px 切換 4／2／1 張可見卡。近期活動和週榜在 1024px 起並排。1189px 可用寬度列入回歸。搜尋區使用有鍵盤名稱的圖示段控切換機率、歐賠與雙顯。預設簡體中文，英文切換保留瀏覽及交易草稿。文字與圖像皆使用本機 Demo 資料與原創素材。

玩家介面的開發工具收進浮動入口。保留預覽與行情模擬，移除可見 API X-Ray、開發用收據入口、標記樣式與點擊攔截。交易收據和交易紀錄留在玩家流程。手機底列提供大廳、持倉與交易紀錄。以實際頂欄、底列及 VisualViewport 量測避讓，注單開啟時工具按鈕不得遮擋輸入、確認或底列。

| 寫入者 | v2 範圍與交付 |
|---|---|
| Phase 1 | `types/`、`engine/`、`mocks/`、03。買賣報價與提交、錢包／持倉／交易紀錄同帳本持久化、冪等收據及部分賣出成本分攤。 |
| Phase 2A | `components/lobby/`。橫分類、焦點圖、等尺寸二元／多選卡、搜尋、標籤、賠率段控、活動及週榜。 |
| Phase 2B | `components/detail/`。詳情、結算規則、機率圖、雙向報價及五檔深度，支援鍵盤及手機觸控。 |
| Phase 2C | `components/betslip/`。買入／賣出、金額／股數、報價與確認步驟、取消／失敗／收據、部分與全額賣出、持倉及可篩選交易紀錄。 |
| Phase 3 | 模組外殼、入口與匯出、站台與索引、浮動工具、建置與 04。整合持久帳本、實際瀏覽器與回歸驗證。 |

### v2 驗收條件

- 從本機 NGSS3 搜尋並點入等尺寸卡，經由返回、重新進入及刷新核對同一餘額、持倉及紀錄。先預覽再確認買入。取消保留金額且帳本零變動。買入價以賣盤、賣出價以買盤計算，顯示實際股數、均價、手續費、滑價、深度上限及預計扣款或入帳。
- 選 YES 和 NO 各完成操作。以金額和股數分別報價。以持倉中的一半股數完成部分賣出，再 Cash Out 餘額。按已賣股數比例分攤成本，分攤加剩餘成本守恆。全額完成後移除持倉。深度或餘額不足、過期、買盤變動及取消時驗證帳本狀態。重複確認、重試及回到頁面時同一筆交易只生效一次。
- Chromium 覆蓋 390、768、1189、1279、1280、1440px，另以較短手機可視區測試確認鍵。檢查中英切換、手機底列命中、圖表觸控／鍵盤、焦點回復、浮動工具與無 API 攔截。使用冷快取、節流及行情更新核對核心區塊與控件是否位移。
- 重跑模組 typecheck、lint、build、引擎與帳本測試、OpenAPI 範例及線路驗證。04 記錄實測數字、可重跑步驟、正式 BFF 與實機待驗項。

## v1｜已交付基準

以下記錄前一輪驗收的架構與規格。v2 使用上方的入口、介面與交易驗收。

## 頁面與資料流

以 client/polymarket/index.html 為獨立玩家頁。首頁入口用相對網址，事件詳情用同頁 ?event=<slug>；直接進入、重新整理與瀏覽器返回均可在 GitHub Pages 子路徑運作。只在 IN 展示頁掛首頁元件，保留既有登入、钱包與遊戲互動。以可獨立 import 的原生 ES modules 及強型別契約交付，避免既有靜態頁新增框架相依。若採 TS 原始碼，建置範圍限本模組，驗收實際部署輸出。

頁面外殼持有單一服務實例。分類、排序、搜尋、事件、選中方向及報價模式驅動畫面；報價更新按 marketId 與方向更新 book、行情、圖表與當前試算。錢包與持倉共享同一交易結果，首頁快選透過事件網址帶入有效 market/side；服務層負責驗證與重算。X-Ray 從同一回應與最新訂閱快照擷取實際使用欄位。全流程使用合成資料，正式錢包僅預留餘額、交易結果及失敗回報介面。

## Demo 語言

預設簡體中文（`zh-CN`），可切換英文（`en`）。宿主已有這兩種可操作的語言選擇時沿用宿主設定。獨立展示頁及無對應宿主控制的首頁入口提供語言切換，首頁連至大廳或事件詳情時帶入目前語言。切換同步更新可見介面與無障礙名稱。

Phase 1 提供共用 `PmLocale` 與展示用的事件、分類、標籤、盤口和結算規則翻譯。Phase 2 各 owner 在原目錄補齊首頁元件、大廳、事件詳情、圖表、注單與持倉的控制、提示、錯誤與空狀態。Phase 3 統一管理目前語言，補齊導覽和開發工具。API keys、enum 值、資料識別碼、公式及 X-Ray 原始 request／response payload 維持原樣。

## 磁碟交接與單一寫入者

下表相對路徑以 client/polymarket/ 為模組根；docs/ 自儲存庫根起算。每階段核對檔案存在、實際匯出與相對 import，記錄可重跑的驗證結果後才交接。

| 階段與獨佔目錄 | 必須交付的內容與通過條件 |
|---|---|
| 0｜docs/pm-integration/01、02 | 平台稽核與本計畫；規格位於 NGSS3/docs/pm-integration/SPEC_POLYMARKET_BFF.md。 |
| 1｜types/、engine/、mocks/、docs/pm-integration/03-BFF_OPENAPI.yaml | Event、Market、NormalizedOrderBook、QuoteMode、VwapQuoteResult、UserPosition、CashOutQuoteResult、DevXRayMetadata；三個指定純函式、可訂閱 mock service、OpenAPI 3.0 與 WS 訊息。驗證契約範例與強型別零錯誤才放行三路 UI。 |
| 2A｜components/lobby/ | PmHomeSectionWidget、OddsModeSwitcher、PmLobbyView。首頁 3–4 卡與快選；大廳分類、熱門標籤、輪播與 sparkline、搜尋及三排序；二元快選、多選前三名與原地展開。預設 DUAL，可切 PROB、DECIMAL。 |
| 2B｜components/detail/ | ResolutionTrustCard、ProbabilityHistoryChart、OutcomeMarketRows、OrderBookAndWhalesAccordion。截止時間、官方來源與規則；多線 SVG 支援 1H/1D/1W/ALL、十字線、機率與賠率。水平拖曳查價、垂直手勢捲頁；子盤雙向報價；深度及大戶交易預設收合。 |
| 2C｜components/betslip/ | AdaptiveBetSlipContainer、MyPositionsCashOutList。注單與持倉分頁、籌碼 +10/+50/+100/+500/MAX、成本與滑價、總派彩與淨利、可填入流動性上限。成交轉持倉；兌現同步入帳。 |
| 3｜devtools/、模組入口、共用匯出、宿主與索引、docs/pm-integration/04-HANDOFF_GUIDE.md | PrototypeDevToolbar、ApiXRayDrawer、路由與首頁接線；檢查所有 Phase 2 實際輸出才開始。前後端交接記錄 mock 替換點、base URL、WS 訂閱、錯誤處理與驗證命令。 |

Phase 2 三人各自 import Phase 1 公開型別與服務，透過傳入回呼選盤及導覽；元件標註 data-xray-endpoint 與資料識別。共用 barrel、CSS 全域、測試設定及首頁只由整合者修改。

## 雙端操作與驗收

- ≥1280px 使用 200px 分類／minmax(0,1fr) 內容／340px sticky 注單。768–1279px 建議將分類移至頂部，依內容寬度保留或折疊注單。<768px 單欄分類膠囊與 Bottom Sheet；空選擇時底部膠囊顯示持倉數及損益。依 01 的實際底列占位測試安全區與鍵盤升起後的確認鍵。
- 自適應、強制桌面、390×844 手機框均使用同一份資料。建議用真正獨立 viewport 的 iframe，驗證媒體查詢、fixed 定位與觸控命中；切換預覽不遺失當前訂單與餘額。手機檢查左右查價、垂直捲頁、關閉抽屜後焦點返回。
- 每一事件提供 YES/NO 各自的五檔買賣盤、各範圍可繪製的時間序列（至少 30 點）、判定來源與條件；至少六個事件覆蓋體育、加密、利率、全球政經、娛樂，含二元與多選。依較完整的需求，每事件準備至少兩筆未結算合成持倉。
- 模擬大戶掃單後更新訂單簿、漲跌閃爍與 Cash Out 淨額；reduced-motion 保留方向與數字。檢查重新選盤、過期事件、空盤、報價過期、餘額不足、重複按確認時，資金與股數一致。
- X-Ray 開關啟用後，分類、列表、規則、走勢、深度、quote、持倉等區塊顯示 method 與可聚焦邊框；點擊開抽屜，顯示 endpoint、request、當前 payload、上游欄位及公式，可複製 JSON。攔截檢視點擊，避免同時選盤或送單。
- 驗收預設簡體中文與中英雙向切換，覆蓋首頁元件、大廳、事件與結算規則、圖表、注單、持倉、錯誤、空狀態、開發工具及其無障礙名稱。輸入金額並建立持倉後切換，核對目前盤口與方向、輸入金額、持倉、餘額和原始 payload。以 390×844 檢查英文標題、標籤、按鈕、圖表與抽屜無截斷或水平溢位。將實測步驟、結果與宿主語言接線方式記入 04。

## 後端交付驗收

| 契約 | 驗收資料與判定 |
|---|---|
| GET /api/v1/pm/categories、/events、/events/{eventSlug} | 白名單標籤、三種排序、slug 詳情；Gamma 三個字串陣列二次解析並對齊方向，價格轉數值，標籤與超長 token ID 保留字串。兼容 clobTokenIds/positionIds。CLOB asks 升冪、bids 降冪；價差 ≤0.10 用中價，超過用 lastTradePrice 並顯示提示。依規格映射 Data /v2/trades，正式端點可用性須另驗。 |
| POST /api/v1/pm/orders/quote、/orders/place | 顯示機率依參考價取一位，歐賠依 (1−margin)/bestAsk 取兩位、下限 1.01。預設 margin 2%。用淨預算逐檔吃 asks，檢查成交均價、滑價、股數等值派彩、淨利與有效賠率。剛好 2% 無警示，剛好 5% 黃色，超過 5% 紅色。深度不足顯示總檔位成本/(1−margin)，用上限重算後才可下單。 |
| GET /api/v1/pm/positions、POST /api/v1/pm/positions/{positionId}/cashout | 按 bids 深度由高到低累加，預設費率 1%。例：持有 20 股、成本 10，以 0.60 全數賣出，淨額 11.88、損益 +1.88、ROI +18.8%。成功後餘額只增加一次、持倉消失。買盤不足以全數兌現時，建議先停用全額兌現，部分成交政策列 Open。 |
| WS /ws/pm/quotes | 依 marketId 訂閱；斷線、舊訊息、快速切換與重連不得用舊行情覆寫新行情。畫面與 X-Ray 可核對同一快照。 |

後端須對照規格釐清深度不足時 avgExecPrice 的分子：規格寫 netBudget，仍有未花預算時無法代表已成交均價。示範頁將不足視為不可提交，重新報價後展示可執行數字。正式 BFF 另須確認訂單重試識別與報價有效期。

## 九個指定來源的採用決定

| 來源 | 在本案採用的做法 |
|---|---|
| [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | 採介面檢查項目，逐一量測高密度卡片的字級、對比與手機命中區。沿用宿主色盤。 |
| [Taste Skill](https://github.com/Leonxlnx/taste-skill) | 以宿主首頁作視覺參照，並排檢查 IN 首頁嵌入前後的標題、圓角與留白。 |
| [Impeccable](https://github.com/pbakaus/impeccable) | 在 Phase 3 視覺稽核檢查數值層級、溢位、鍵盤操作與窄螢幕。 |
| [Emil Kowalski Skills](https://github.com/emilkowalski/skills) | 將抽屜、行情閃爍與手勢中斷列入動效檢查；降低動態時仍可識別漲跌。 |
| [Penpot](https://github.com/penpot/penpot) | 設計協作工具，本次交付以可操作 HTML 為準；若需另交設計稿，可引用同一組 tokens 與狀態。 |
| [shadcn/ui](https://github.com/shadcn-ui/ui) | 參考可分拆的卡片、分頁與抽屜組合；現有靜態頁無 React 元件鏈，採原生實作。 |
| [Tailwind CSS](https://github.com/tailwindlabs/tailwindcss) | 參考響應式與狀態變體，用模組作用域 CSS 實作本案指定斷點。 |
| [Radix Primitives](https://github.com/radix-ui/primitives) | 參考 dialog、tabs 的焦點管理、Escape 與方向鍵行為，納入瀏覽器驗收。 |
| [Lucide](https://github.com/lucide-icons/lucide) | 優先沿用宿主圖示；缺少的走勢、深度與檢視控制可挑單一 SVG，保留授權並提供可讀名稱。 |

## 最後交付門檻

前端應交付限定模組的可重跑 typecheck、lint 與靜態 build，列出實際命令，檢查輸出可在 Pages 子路徑直接開啟。以 390、768、1279、1280 與寬桌面驗收；返回首頁後回歸遊戲搜尋、分類、錢包入口、原有底列與 SF 預覽。後端以同一事件對照 OpenAPI、X-Ray、買入扣款與 Cash Out 入帳。交接指南須標明原型測過的狀態、正式宿主仍待確認事項及發佈前檢查。
