# 08｜機制紅隊

Wave 2 只查六項帳務機制。型別、圖表、結算經濟與介面標籤不在這份。Lead 記錄的全新構建是 58/58，本輪沒有重跑。三項已經核過的缺陷不另開：異鍵同報價重複扣款、0.01 完整套 HALF 多付 0.01、`grossFormulaIndicator` 與錢包分列。

補測用本機 `createMockPolymarketService`，時鐘 `2027-01-01T00:00:00Z`，`loadDemoFixture` 帶 `confirmReset: true`。沒有改產品碼。

| 檢查 | 嚴重程度 | 結論 |
| --- | --- | --- |
| 拆合與部分成交後的凍結 | 無 | 沒有留下 0.0000001 的凍結現金 |
| Post-Only 等於對手價 | 無 | 買價等於最優賣價、賣價等於最優買價都拒絕 |
| 部分成交 GTC 撤單 | 無 | 退回的現金與股數等於當時凍結 |
| HALF 累計與連點 Claim | 無 | 多筆 0.01 合計等於抵押；異鍵第二次是 `NOT_FOUND` |
| RFQ 到期當下與異鍵重試 | 無 | 到期毫秒直接呼叫成交函式也不入帳 |
| 機率倒推觀測 | 無 | 觀測點來自案例路徑，目錄盤沒有觀測序列 |

## 凍結

`mocks/lifecycle.js` 的拆分先過 `collateralShares`。0.01、0.03、1.01 股拆開再按原股數合併，中間與結束的凍結現金都是 0，錢包回到 100.00，`conservationDifferenceCents` 為 0。`1e-7` 股拆分回 `INVALID_STAKE`。

0.3 股 GTC 買入，賣盤 0.1 股、價 0.40。成交 0.1，剩餘記成 `0.19999999999999998`，凍結 0.11。撤單後凍結 0，差額 0。股數有二進位餘數，現金仍落在整分上。

`1e-7` 股的買單會先凍結 1 分。`ceilCents` 把不足 1 分的名義金額抬到 1 分，撤單把這 1 分退回。Wave 1 契約寫明委託保留內部全精度，這次不改這條。

65 組部分成交買單裡，撤單退回的可用現金分等於撤前凍結分。先凍滿 1 分的只有上面的 `1e-7` 股。

## Post-Only

`lifecycle.js` 在 `postOnly && plan.shares > 0` 時以 `POST_ONLY_CROSS` 停單。買入條件是檔位價格 `<= limitPrice`，限價等於最優賣價會計入可成交量。

`07` 的 `post-only-equal-ask` 用簿 `b22`，賣一 `0.4200`，限價 42 分，跑手會驗 `POST_ONLY_CROSS`。本輪另下兩筆：買入限價 `0.42` 對賣一 `0.42`，賣出限價 `0.40` 對買一 `0.40`。兩筆都是 `REJECTED` / `POST_ONLY_CROSS`，凍結 0，錢包 100.00。賣出限價 `0.41` 留在簿上，凍結 1 股。

## GTC 撤單

`fx-15` / `gtc-partial-cancel` 已在案例跑手裡。掛出凍結 5.11，吃進 4 股後凍結 3.07、錢包 98.04，撤單後凍結 0、可用 98.04。

賣出補測：拆 10 股，買一 0.40 只有 3 股。GTC 賣 7 股、限價 0.40，成交 3、凍結剩 4 股，現金凍結 0。撤單後 `reservedShares` 為空，持倉剩 7，差額 0。

## HALF 與 Claim

`tests/polymarket/gates.test.mjs` 已覆蓋單套 0.01 的雙向領取與同鍵重放。本輪把同一市場拆成 1、2、3、7 套 0.01，正反兩種領取順序。入帳合計分別是 1、2、3、7 分，錢包回到 100.00，差額 0。單筆可以是 0 或 0.01。7 套裡，較早的一套 YES 加 NO 可以是 0，較後的倉位補上那 1 分；市場合計仍等於拆出的抵押。

同一倉位兩個鍵同時 `claimPosition`：一筆入帳，另一鍵 `NOT_FOUND`。`claimCombo` 同鍵重放回原收據 5.00，另一鍵 `NOT_FOUND`。Combo 那筆 5.00 的派彩歸結算經濟那一側看。

## RFQ

`combos.js` 在 `now >= expiresAt` 時丟 `QUOTE_EXPIRED`，檢查放在動錢包之前。`fx-12` 報價價 0.18，三腿參考機率乘積 0.12。

時鐘推到 `expiresAt` 當毫秒。兩個不同鍵，再加上同鍵重試，三次都是 `QUOTE_EXPIRED`。錢包維持 100.00，持倉 0。早 1 毫秒的那次：一鍵成交，另一鍵 `STALE_QUOTE`，錢包 98.16，持倉 1。到期後重新 `quoteCombo` 仍可執行，TTL 再給 15 秒。

## 觀測

`getObservableSeries` 只讀案例定義，並丟掉時鐘還沒到的點。目錄盤 `mkt_football_total` 沒有載入案例時，序列是空陣列，判定是 `null`。

`fx-06-touch-and-close` 推到 `2027-03-20T02:00:00+08:00` 後，點是 100、112、105，單位 USD，`isSynthetic: true`，來源 `NGSS3_DEMO_FIXTURE_07`。同市場參考價 0.47，沒有出現在這些點裡。`mocks/fixtures.js` 的 `priceHistory` 繞著中間價擺動，只進機率圖，不進 `evaluateObservation`。

## Wave 3

這六項沒有要改的帳本程式。百分股以下的買單會先多凍 1 分，撤單退回；依 Wave 1 的全精度約定，先留著。
