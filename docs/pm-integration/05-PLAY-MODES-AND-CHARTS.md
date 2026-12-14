# Prediction Market 玩法与图表覆盖基线

本轮以 Predictions 玩家可操作闭环为覆盖单位，按结算关系、订单生命周期、标的观测量分类。分类标签本身不能决定概率是否能相加。现有 types 的 BINARY / MULTI_OUTCOME 和 priceHistory 只能表示外形。交易、结算、观察数据须分别建模。以下为研究后的实施与验收基线；各项实测状态由交付者填写。

|结算或交易场景|可操作示例与验收|对应图表（设计建议）|
|---|---|---|
|独立二元、新闻、娱乐|按指定来源与截止时间判定 Yes/No；可单独买两边。多个相关问题可以同时为真|单线概率历史，时间轴标注事件；相关问题小倍图，不强制合计 100%|
|互斥穷尽、多候选人、冠军|选项排行与历史；只有明确标记的 negative-risk 事件可做对应转换。保留 Other/待命名结果规则|排名条＋可选多线；显示真实报价，无强制归一化|
|指定日期、首次发生、多个截止日|同一事件“在某日之前”可多个为真；区分“在这一期间首次发生”的互斥分桶|截止日阶梯点图或独立期间柱，展示实际市场报价|
|涨跌、阈值、触及、价格区间|明确起始值、触及或收盘、观测来源/单位/时区；阈值可同时命中；互斥区间定义端点|标的实测/模拟路径加基准或阈值线；区间概率柱。概率历史另轴或分图|
|利率、气温、计数、提及次数|区间、大小或离散结果，例如利率变动基点、气温和讲话关键词次数；明示判定窗口|有序桶图、参考线或计数阶梯；保留无数据状态|
|体育/电竞|胜负、三项胜平负、让分、大小、准确比分、球员数据、节次/局/地图及系列赛。用官方类型快照逐项映射通用判定器，无法归类列 Open|比分与时间线、让分或大小阈值、准确比分矩阵、球员统计进度；延迟和停赛需显示|
|组合 Combo|多腿选择→请求报价→接受或过期→成交→逐腿结算。买卖以模拟 RFQ 返回价格为准，不以单腿概率乘积充当可执行价|分腿状态、成交成本及组合回收金额；缺报价不能提交|
|即时与限价|FOK 全成或零成交，FAK 部分成交撤余；GTC/GTD 挂单、部分成交、取消/过期、解冻资金或股数；post-only 会立即成交时拒绝|深度阶梯与限价标记；订单历史区分委托和实际成交|
|持仓、转换、最终结算|部分卖出、全部卖出、拆分/合并完整份额、按资格转换、暂停、待判定、争议、结算与领取；模拟常规胜负及规则适用的 50/50。重复领取不重复入账|持仓流水；已实现/未实现损益；每步核对冻结额、现金与剩余股数|

活动榜、关注、排行是发现功能。串关 RFQ 是官方能力；比分矩阵等是本 Demo 的呈现方案。Perps 是官方另列的永续产品，涉及杠杆清算，与本预测市场钱包模拟分开。默认合同的 USDT、平台抽水和 Cash Out 费属于 NGSS3 模拟口径。所有观察序列须标示 synthetic，不能把概率反推为真实比分、气温或资产价格。

## 证据与复核
- 官方目录及产品边界 https://docs.polymarket.com/llms.txt
- 实际市场与体育类型 https://gamma-api.polymarket.com/events?active=true&closed=false&limit=100 和 https://gamma-api.polymarket.com/sports/market-types
- 订单执行 https://docs.polymarket.com/trading/place-orders.md
- 多结果转换 https://docs.polymarket.com/concepts/negative-risk.md
- 拆分、合并及领取 https://docs.polymarket.com/trading/positions/manage.md
- 结算例外 https://docs.polymarket.com/concepts/resolution.md
- 组合与询价 https://docs.polymarket.com/trading/combos/overview.md

验收按原型实例、交易流水、图表数据源、桌面/390px 双语实测及待补项逐行登记。市场类型列表会变化；不可从一个代表性实例推断所有体育规则已实现。
本次读取的官方体育类型共 309 项。

## 本機實施與驗收登記 · Wave 3

主要入口為 `/DZPrototypes/client/polymarket/ngss3.html`。[玩家首頁](http://127.0.0.1:8795/DZPrototypes/client/polymarket/ngss3.html?lang=zh-TW)可進原注單或玩法。下表末段接在 `client/polymarket/index.html?lang=zh-TW#/scene/`；英文用 `lang=en`。選案例、載入、確認後操作。每次載入重建案例的 100.00 USDT 起始帳本。原大廳種子則從 2500.00 開始。

### 九個可操作場景

四組主要驗收環境為 1440×900、390×844 各配繁中及英文。另有 1176px 簡中與 1189px 英文。下表金額取自實際 Chromium 控件操作後的服務回讀。各畫面均核對可見的 SYNTHETIC 標記、水平溢位、現金、凍結、持倉、成本與平衡分錄。每個場景都有同名截圖；各案例的完整固定指令序列另由 npm test 跑過 [07 規格](./07-SCENARIO-FIXTURES-SPEC.md)的 31 組預期序列。

| 入口 | 07 原型 ID / case | 畫面與資料來源 | 瀏覽器實測與流水 |
|---|---|---|---|
| independent | fx-01-independent-both-true / both-yes；fx-02-wide-spread-vwap / wide-buy | 目錄事件的模擬機率序列與大單時間標記；案例獨立盤使用 07 買盤深度 | statement、cast 各買 10 股 YES，兩筆未平倉，餘額 90.11。服務測試另驗兩項可同時勝出。 |
| ranked | fx-03-negrisk-other / convert-other | 候選人報價、Other 及資格；種子走勢與案例報價分開 | candidate-a 買 1 股 NO，餘額 99.69。持倉頁另分拆後實際確認轉換，取得 Other，手續費 0。 |
| deadline | fx-04-deadline-inversion / skew-then-both-true；fx-05-first-occurrence / february | 固定截止日買賣報價與首次發生區間；報價倒掛照原值顯示 | by-july 買 10 股 YES，餘額 95.61。07 另驗兩期限皆中與首次發生在二月。 |
| threshold | fx-06-touch-and-close / touch-yes-close-no；fx-07-price-ranges / upper-bound；up-down-tie / tie-at-baseline | 07 觀測時鐘、價格單位與來源；觸價、收盤及區間使用各自規則 | touch、close 各買 5 股，餘額 95.31。服務按時鐘讀 100、112、105 USD，結果 YES / NO。 |
| ordered | fx-08-rate-buckets / minus-25；fx-09-temperature-empty / empty；fx-10-mention-count / five | 有序利率桶、溫度缺值、提及次數。時間序列來自案例觀測 | bp-25 買 6 股，餘額 96.27。服務另驗空資料及提及五次。 |
| sports | fx-11-sports-open-lock / lock；另有下表八個 case | 固定 07 比分、分節、球員與盤口深度；官方映射清單單獨顯示 | 八例均買入、提議結果、確認結算並領取一次。準確比分 2–1 的 0.44 控件選中 syn-score-2-1，10 股含費成本 4.49、現金 95.51。球員實讀 18/20→22/20。 |
| combo | fx-12-combo-half-leg / half；fx-13-combo-void-leg / void；rfq-sell / sell-expire-then-fill | 腿狀態、15 秒倒數、maker RFQ、成交與請領 | 10 股成本 1.84（費 0.04）。HALF 回收 5.00、VOID 移除一腿後回收 10.00。定時賣出最終 100.34。到期按鈕失效，餘額 100。同頁服務驗互斥腿與兩鍵爭同報價，只扣一次。全 VOID 含費退 1.84 由獨立回歸驗證。 |
| orders | fx-14-fok-fak / fok-reject、fok-fill、fak-partial；fx-15-resting-and-post-only / gtc-partial-cancel、gtd-too-soon、gtd-sell-expire、post-only-equal-ask、post-only-rest、post-only-fok；fx-18-whale-prefill / prefill-then-fok | 07 深度簿、訂單及逐筆成交，參考機率另列 | FOK 拒單餘額 100；全成 10 股後 95.10（費 0.10）；FAK 成 4 股後 97.96（費 0.04）。GTC 凍結 5.11→3.07→撤單 0，現金 98.04。GTD 賣 7 股即成 2 股，凍 5 股，到期解凍。只掛單等於賣一拒單。跟隨大單以 FOK 成交，餘額 95.71。 |
| positions | fx-16-positions-claim / dispute-half、full-sell；fx-17-auto-tp-sl / take-profit、stop-loss、inside-band、wide-stop；fx-03 / convert-other | 批次持倉、凍結股、淨損益與流水；TP/SL 讀可執行 bid | 拆 10、合 4，爭議後 HALF，兩腿領回至 100.00；以原 Claim key 重放，流水筆數相同。TP 收尾 102.95，SL 收尾 98.59。 |

### 體育覆蓋分母

[06 完整 309 項清單](./06-SPORTS-309-REGISTRY.json)的 `entries` 逐項保留官方識別碼、狀態與降級方式。體育畫面可展開相同的 309 項。官方 **MAPPED 0、OPEN 309**；其中 `moneyline`、`spreads`、`totals` 三項允許基本報價，其餘 306 項唯讀。正式規則、來源及加時或取消政策尚待核實。

下列 **8 個 SYNTHETIC_DEMO 案例、21 個市場** 獨立於官方計數。資料取自 `fixtureDocument.sportsEvaluators`、案例指定的深度簿及判定器。每列由瀏覽器以第一個市場買 1 股、結算及領取；同列其他市場的判定也由單元測試比對 07 的固定結果。

| 案例 ID | 07 市場與結果（依案例順序） | 實際領取後餘額 |
|---|---|---:|
| MONEYLINE_2WAY | 主 YES、客 NO | 100.36 |
| RESULT_3WAY | 主 NO、平 YES、客 NO | 99.67 |
| HANDICAP_SPREAD | 主 -1.5 NO、主 -1 PUSH（HALF） | 99.63 |
| TOTAL_OVER_UNDER | 大 2.5 YES、大 3 PUSH（HALF） | 100.41 |
| EXACT_SCORE_MATRIX | 2–1 YES；1–0、0–0、1–1、Other 皆 NO。未列格無報價與下單操作，Other 有獨立盤口 | 100.55 |
| PLAYER_PROP_PROGRESS | demo-player-9 達 20 分 YES；18 為中途值，22 為最終值 | 100.52 |
| PERIOD_OR_SERIES | 首局主勝 YES、系列主勝 YES、半場主領先 NO | 100.38 |
| OUTRIGHT_WINNER | A NO、B YES、Other NO | 99.76 |

### 原大廳、宿主與帳本

- 從主要首頁買足球 YES，金額 17。錢包 2500.00→2483.00；取得費 0.34。部分兌現後 2490.98，全部兌現後 2498.96，剩餘取得費 0。返回同一 `ngss3.html`，重進及重新載入保留餘額。原生 IN 另外以案例成交後 95.10 回首頁核對。
- F2 原注單顯示 26.87 股，確認、結果、持倉共用顯示精度。F3 取消還焦點至審核，成交後結果標題取得焦點。F4 同盤同向逐筆列出，批次編號與成本規則可見。F5 無選盤時隱藏額外手機膠囊；F8 原注單和底列在 y=787 相接，Escape 返回選盤按鈕。
- F6 實際 390px 玩法浮鈕 (334,735) 尺寸 44×44，底緣 779，與底列頂 787 相距 8px。實測場景內容 1176 與 1189px，另核對桌面宿主內容寬度及原生卡片與相鄰卡等寬高。F7 的網路檢查包括索引 favicon 及執行時模組。
- 原玩法草稿輸入 17、場景輸入 7.125 時切換雙語，值保留。繁中深連結核對 `zh-Hant-TW` 及「預測市場玩法場景」。取消載入案例不動帳本；已有 v3 權威但資料遺失時，顯示還原提示並鎖定操作。隔離瀏覽器測試還原原 v3 後重新載入，餘額恢復。
- [08 防禦審查](./08-REDTEAM-AUDIT.md)的六項沒有待修帳本缺陷。次分金額掛單會向上預留一分，撤單後退回。07、08 服務測試比對分錄、凍結、費基、HALF 與 Claim 冪等、到期等號、無未來觀測。兩個不同鍵爭同一 RFQ 與重放 Claim 由已開啟頁面的服務執行，UI 在成功或到期後停用相應操作。
- 61 個測試全過；typecheck、lint、build 通過。03 原合約驗證涵蓋 12 個 operations、40 個文件範例、32 個 mock payload。完整額外案例序列由服務測試覆蓋；瀏覽器逐場代表路徑如上。
- 最新執行記錄與截圖位於本機 `.agent/delivery/polymarket-20261211/wave3-evidence/`。例如 `390-zh-TW.json`、`orders-1440-en.png`、`player-390-zh-TW.png`、`primary-390-en.png`。宿主比對與復跑方式見 [04 交接](./04-HANDOFF_GUIDE.md)。手機為 Chromium 視窗模擬。驗收範圍限於合成帳本與本機前端，實站交易、正式幣別及真實體育結算不在本輪證據內。
