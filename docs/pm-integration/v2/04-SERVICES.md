# S · 後端準備、責任與契約（Services）

以下為提案。現有 [03 OpenAPI](../03-BFF_OPENAPI.yaml) 是原型契約，不表示正式服務存在。Demo 先以 TypeScript 合成資料與虛擬時間完成，不接真錢、私鑰或正式端點。第一版建議採模組化應用＋背景工作＋事件匣，無須為每列部署一套服務。

## S01 分層與資料所有權

    NGSS3 首頁 / PM 大廳 / 交易單 / 桌面管理
               ↓ 各自授權的 BFF 和查詢模型
    站點與角色 ─ 事件與版位 ─ 會員預測 ─ 行情聚合
                         ↓                  ↓
    資金通道 ← 轉帳核對    個人簽署 → 路由與查單 → 外部 CLOB
              ↓                   ↓ 成交與最終狀態
    NGSS3 主帳分錄 ─ 外部資產鏡像 ─ 訂單/部位 ─ 判定/贖回
              └── 差異案件、稽核、費用、報表、通知 ──┘

- NGSS3 既有 SSO、會員站點、語系、主錢包、權限、活动中心、訊息與客服是待映射依賴。採 adapter 接口，未核實既有 API 名稱。正式主帳是主錢包唯一寫入者；外部資產鏡像只讀，不能把兩個餘額合併可花。舊單錢包演示與 route-v2 完全隔離，不雙寫。
- 外部 [市場資料](https://docs.polymarket.com/market-data/overview) 用於候選題、盤口與行情。保留 eventId、marketId、conditionId、outcomeTokenId、時區、原文、resolutionSource、ruleVersion、tick、minSize、feeParams。每個方向逐一對應，不能靠陣列順序、譯名或外觀猜。309 項正式體育映射仍為 Open，合成例不代表核准。
- 個人控制的 [交易錢包與授權](https://docs.polymarket.com/trading/wallets-auth) 和 NGSS3 身分分離。玩家簽署，可路由既有或嵌入式個人帳戶。帳戶綁定先驗 challenge 的網域、時效與一次性，再驗帳戶、簽署類型和資產。合作方通道須另核資產、限額、轉換成本、最終性、退回、資產公告與贖回能力。

## S02 應準備的程式與 API 目錄

現有 v1 前綴 /api/v1/pm 包含 categories、events、events/{eventSlug}、positions、positions/{positionId}/cashout、wallet、orders/quote、orders/place。現有 v2 有 trades/quote、trades/execute、transactions，另有 /ws/pm/quotes。保留舊路徑回歸。下表均為**擬新增**，相對 /api/v2/pm，避免令舊 execute 直接變成外部交易。花括號為路徑參數。

| 模組及畫面 | HTTP／背景程式 | 輸入 → 回傳與失敗處理 |
|---|---|---|
| S1 站點、權限 A13–14 | GET /capabilities、GET/PUT /admin/settings、GET/PUT /admin/roles、POST /admin/connections/test | 站、角色、區域設定 → 開關、有效值、資產精度、限額、失效門檻、版本。無權 403 |
| S2 事件同步 A02、P01–03 | GET /catalog、GET /markets/{id}、POST /admin/imports、GET/PUT /admin/events/{id}、POST /admin/events/{id}/review | 外部快照原文與雜湊 → 正規化盤口、方向映射、翻譯、規則差異。週期拉取加增量修復 |
| S3 行情 A04 | GET /markets/{id}/book、/markets/{id}/history、GET /admin/health、POST /admin/markets/{id}/moderation | bookSeq、asOf、深度、費表、交易能力。快照＋有序增量，缺口先禁送再補；停買要回執及受影響委託 |
| S4 版位 A03、P01 | GET /placements、GET/PUT /admin/placements/{slot}、POST /admin/placements/preview | 站、裝置、語系、來源與活動窗口 → 可見卡片、替補、排序版。定時上架與過期失效 |
| S5 看法 P04、P08 | GET /picks、PUT/DELETE /picks/{market}、GET /recaps/{event}、PUT /watches/{event} | side、ruleVersion → revision、serverAt、referenceSnapshot。服務端判截止，撤回不抹歷史 |
| S6 身分 P06、A05 | POST /accounts/challenge、/accounts/link、/accounts/create、/accounts/unlink、GET /balances、GET /admin/accounts/{id} | 驗持有人 → accountRef、network、asset、可用／保留／在途、同步時間。切換立即使報價失效 |
| S7 資金 P06、A06 | POST /transfers/quote、POST /transfers、GET /transfers/{id}、GET /admin/transfers、POST /admin/transfers/{id}/verify | source、destination、amount、asset → 預估費、淨到、receiptRef、狀態。背景依原識別查證，禁止超時自退 |
| S8 路由 P05、P07、A07 | POST /route/quotes、POST /route/orders、GET /route/orders/{id}、POST /route/orders/{id}/cancel、GET /route/orders、/route/positions、/admin/orders | 見 S03。簽署後送出。查詢可用 clientOrderId。逐筆對應外部 fill，重連拉重疊區間 |
| S9 判定 P08、A08 | GET /resolutions/{market}、POST /redemptions、GET /admin/resolutions、POST /admin/resolutions/{id}/verify | 原始證據、最終分配、redeemRef、確認狀態。待定／爭議不計收益。外部自動完成時只核對 |
| S10 對帳 A09、A12 | GET /admin/recon/{day}、POST /admin/recon/runs、/admin/diffs/{id}/resolve、GET /admin/statements、POST /admin/statements/{id}/close | 帳日、來源游標、入帳明細、差額、原因、證據。日結可重跑，已關帳只追加更正 |
| S11 活動 A10、P09 | GET/PUT /admin/campaigns/{id}、POST /admin/campaigns/preview、GET/PUT /preferences、GET /notifications | 題組、資格、模板、退訂 → 去重提醒與徽章。定時檢查終局與變更，演示僅本地 |
| S12 數據 A01、A11 | POST /analytics/events、GET /admin/overview、GET /admin/reports/{metric}、POST /admin/exports | 指標版本、維度、期間 → 分子、分母、樣本、截至時間。服務端成交與瀏覽器事件分開 |
| S13 工單與稽核 A14–15 | GET/POST /admin/cases、GET/PATCH /admin/cases/{id}、POST /admin/reviews/{id}/decision、GET /admin/audit | traceId、assignee、evidenceRefs、before、after、reason、reviewer。後端驗非自批，同步回執 |

列表統一 cursor、limit、from、to、status、site 與 data、nextCursor、asOf、version、traceId。角色和站點從授權上下文交叉驗證。寫入含 Idempotency-Key、請求摘要、操作者、預期版本（If-Match）與高影響原因。相同鍵同內容回原結果，不同內容 409；同站並發更新只有一筆成功。錯誤含 code、field、retryable、action、traceId，例 VERSION_CONFLICT→重讀、QUOTE_CHANGED→重報、BOOK_GAP→等快照、EVIDENCE_REQUIRED→補回執。拒絕時不先改 UI 成功。

## S03 可重播交易（合成契約）

    POST /route/quotes
    {"market":"M1","token":"M1-Y","side":"BUY","type":"FOK","maxSpend":"63.49","account":"A","ruleVersion":3}
    200
    {"quote":"Q1","bookSeq":81,"qty":"100","price":"0.62","worstPrice":"0.62","principal":"62.00","marketFee":"1.18","builderFee":"0.31","maxDebit":"63.49","asset":"U","expiresAt":"2027-01-01T12:00:05Z"}
    POST /route/orders    Idempotency-Key = O1
    {"clientOrderId":"O1","quote":"Q1","account":"A","signedIntentRef":"demo-O1"}
    202
    {"order":"O1","state":"SUBMITTED","traceId":"T1"}

範例只用合成簽署引用。正式由簽署適配器核實帳戶、方向代幣、價量、期限、網路、費率及路由參數。送前重新驗交易開關、報價上下文、資金與規則；送出後狀態未知先查外部，不用新鍵再送。[外部委託型態](https://docs.polymarket.com/trading/place-orders) 要按市場能力映射。

- 金錢用明確精度的十進位字串或最小單位整數，保留原始精度，畫面才四捨五入。合成 100 份同檔，按 [市場費](https://docs.polymarket.com/trading/fees) 試算 100×0.05×0.62×0.38=1.178，按 [Builder 費](https://docs.polymarket.com/programs/builders/fees) 試算 62×0.005=0.31。模型 2 位小數合計 63.49，正式按每筆回執、幣種及精度。多檔逐檔計算，不假設均價套非線性費率仍正確。
- 生命週期分離。委託 DRAFT → SIGNING → SUBMITTED／UNKNOWN → OPEN → PARTIAL → FILLED 或 CANCEL_PENDING → CANCELED／EXPIRED，另有拒絕。成交另有 MATCHED → CONFIRMING → CONFIRMED／FAILED／REVERSED。委託全成不等於資金已確認。取消只處理未成餘量，晚到成交按來源序與證據重建，不能復活已撤委託。
- 去重按 venue＋account＋externalOrderId＋tradeId＋legId，狀態事件另加 sourceRevision 或事件 ID。單一訂單雜湊不足以識別多筆成交。鏈上回執另存 chain、txHash、logIndex、blockHash。重播不重計，回滾用反向分錄與差異單，衝突或負部位隔離查證。
- 轉帳 REQUESTED → HELD → IN_TRANSIT → CREDITED，或 UNKNOWN → 查證 → CREDITED／RETURNED。外部已扣未到保留在途，不能再扣或無據退回。撤回須核實拒絕／退回及主帳回執。每筆資產分錄借貸平衡，交易保留只影響出資帳戶。可用額以權威帳戶已扣保留的值為準，鏡像不得再扣。
- 判定 OPEN → CLOSED → PROPOSED／DISPUTED → FINAL → 可贖 → 核實入帳。版本更正保留前版，提醒去重。外部平台全面不可用時無法承諾取消、賣出或取回成功。

## S04 儲存、背景工作與失效

關聯庫按站點分區保存 catalogVersion、mapping、placementVersion、pickRevision、accountLink、transfer、quote、order、fillEvent、lot、ledgerEntry、resolution、redemption、feeEntry、case、audit、outbox、inbox。原始證據受控保存，報表只讀投影。行情快取可棄，不能當帳本。正式服務於同一交易寫入命令、分錄與 outbox，消費端 inbox 去重，重試有上限後進人工佇列。外部提交前保存意圖與可查識別，跨服務失敗做核對補償。

事件建議 market.changed、placement.published、book.stale、transfer.updated、order.updated、fill.updated、resolution.final、case.opened，以 site、entity、seq、eventId、at、traceId 串接。只向被授權會員推播私有事件。背景工作含來源增量與回補、斷線重抓、訂單與轉帳查證、費表更新、判定、通知、帳日對帳、報表重算。監控最後成功時間、延遲、積壓、失敗與未明金額。重啟從持久游標加重疊範圍恢復。

Demo 使用獨立命名空間、IndexedDB 交易或等價單寫機制，BroadcastChannel 僅做版本失效通知，切回視窗重讀；無法取得一致快照時唯讀。嚴禁瀏覽器藏交易私鑰、用 localStorage 權限作真授權或將 demo 轉帳當交易證據。
