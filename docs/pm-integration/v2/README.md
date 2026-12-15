# PM-V2｜NGSS3 預測市場 Demo 改版交接

> 2026-12-15 · [PM-V3 自營規則與產品決策](../v3/DELIVERY.md) 已提供獨立合成 Demo。外部 API 僅讀議題與行情，其餘由本站自建。以下 V2 外部路由保留為合成展示紀錄。

## 2026-12-15 · PM-V2 Demo 交付

已在 poly 8146ddc 上完成 D0–D5 的合成展示與自動檢查。以 [交付紀錄及未驗項目](05-DELIVERY.md#delivery-20261215) 為本次範圍。以下 12/14 原始方案及分派說明保留作歷史基準。請勿再次執行舊分派。

- [分類入口](../../../client/polymarket/ngss3.html?mode=route-v2&category=prediction&lang=zh-TW) · [玩家](../../../client/polymarket/route.html?lang=zh-TW) · [說明](../../../client/polymarket/guide.html) · [管理](../../../backoffice/polymarket/ops.html)
- 以同一個 HTTP origin 開啟。預設 A 站乙帳。玩家頁最下方 Demo 可切換站點、帳戶及時間。未指定 mode 的原 NGSS3 首頁沿用舊版。另有 [新版擬議契約](route.openapi.yaml)，無正式 API。
- 角色切換、簽署、入帳及回執全為本地模擬。站點單寫採 Web Locks。請使用 localhost 或 HTTPS。公開靜態頁不具備真實身分驗證能力。
- 下一步優先補齊真機軟鍵盤、讀屏、人因驗收及完整營運流程。合作方依賴及正式體育映射保持 Open。

## 2026-12-14 原始交接

2026-12-14，**規劃完成，實作尚未開始**。此為同機接手入口，不依賴舊對話、代理工作階段或私人記憶。作者已釋出文件寫入權。建議接手者先確認工作樹再分派。

## 新對話可直接貼上

> 在 C:/Users/NGSS/Documents/ngss3BOPs-poly 的 poly 分支接手 PM-V2。先讀 docs/pm-integration/04-HANDOFF_GUIDE.md 的 Refinement handoff，再讀 docs/pm-integration/v2/README.md 與其連結。先核對 git status、HEAD、現有規格與未提交文件，回報接手範圍。依我本輪分派進行，若授權完整實作就從 D0 開始，按 05 的階段與測例推進。Herdr 按主題建分頁，同題多代理用面板。Claude Opus 5.5 High 與 Agy Gemini 4 Neon High 協作決策，Grok、Muse 分區製作，Codex 唯一整合。管理端只做桌面，玩家 PC＋手機。使用合成資料，勿接正式交易；保留既有 Demo 路由與其他變更。未經本輪指定不發布。

## 閱讀路線

1. [分鏡與版面](boards.html) 可直接在瀏覽器打開，靜態參考，非功能驗收。先看首頁、事件、手機、值班。
2. [E 說明頁與營運](01-EXPLAIN.md) 包含選型、教學、活動、損平與成功標準。
3. [P 玩家體驗](02-PLAYER.md) 涵蓋 P01–P10、資訊層級、交易和延伸玩法。
4. [A 桌面後台](03-OPS.md) 含 A01–A15、權限、設定、報表與值班劇本。
5. [S 後端與 API](04-SERVICES.md) 是擬議服務邊界、時序與契約範例，未產生新版 OpenAPI 或服務。
6. [D 分工與驗收](05-DELIVERY.md) 含六事件十盤口、兩站兩帳戶、D0–D5、T01–T22 與測試指令。

## 本輪交付驗證

本機合併閱讀版 C:/Users/NGSS/Documents/NGSS3/outputs/prediction-market/PM-V2.html。2026-12-14 檢查文件連結、HTML 分鏡與合併手冊在 320、390、1280、1440 寬度沒有整頁水平溢出，手冊導覽可定位分工。驗證只涵蓋文件，未執行擬議 T01–T22。內容若有更新以本目錄 Markdown 為準。

## 現況與決策

- **User-confirmed** 玩家從 NGSS3 分類固定大廳卡或進行中的單一事件卡進入，PC 與手機都要方便。管理端只做桌面。理論可行性評估，不設指定地區情境。這輪交付計畫，新對話另分派。
- **Prototype-only** 本機 poly 8146ddc 繼承 0002cd7。[09](../09-CATEGORY-AND-OPERATIONS.md) 是既有分類、單帳本及四種管理流程。以根站 8767 的 client/polymarket/ngss3.html?lang=zh-TW、backoffice/polymarket/ 為驗收起點。歷史 [Pages](https://mikac05.github.io/DZPrototypes/client/polymarket/ngss3.html) 不含本計畫，本輪未重驗線上版本。
- **Recommendation** 內容、免費預測、授權交易並行。小卡整張進事件，大版焦點給兩條參與路，只有 PM 內明確方向鍵可填單，絕不自送。Agy 建議避免小卡擠雙鈕與新舊手切換，限時修改留版本；延後公開競賽。Claude 建議分離站方盈虧與供應商盈虧、轉帳不能逾時自退、委託與成交分開；複核後以多筆成交識別取代訂單雜湊去重。外部深度進階可查，首版不建本地訂單簿。
- **Open** 真實 NGSS3 會員、後台權限、資金通道、外部簽署方式、費表、事件映射、最終回執與資料存取需合作方驗證。只影響正式串接，不阻擋合成 Demo。舊 309 項體育對應不能當已完成。
- **本機補充** C:/Users/NGSS/Documents/NGSS3/outputs/prediction-market/NGSS3-External-Routing.html 與同名 PDF 是上輪商業試算。重要決策和數字已內嵌於 E、A、S，缺該檔也可接手。
- **第一個驗收切片** D0 固定 M1 市場參考 61%／立即買價 0.62，合成資料隔離，定義持有人、錢包、報價與成交。D1 先讓玩家從同一分類進兩題，免費記錄並回顧；D2 才串交易；D3 管理端停買後同一舊報價必須失效。避免先做多套互不相通的介面。
- 同機文件未提交，勿清理未追蹤 v2/。跨機需另行同步。後續更新本頁狀態與 D 的交付證據，勿覆寫歷史現況。
