# 04｜預測市場 Demo 交接

> 2026-12-15 · [PM-V3 自營規則與產品決策](v3/DELIVERY.md) 已提供獨立合成 Demo。外部 API 僅讀議題與行情，其餘由本站自建。以下 V2 外部路由保留為合成展示紀錄。

## PM-V2 · 2026-12-15

最新合成展示請見 [PM-V2 交接](v2/README.md) 及 [驗證紀錄](v2/05-DELIVERY.md#delivery-20261215)。使用 mode=route-v2 的 NGSS3 分類頁。未帶旗標、玩法頁及以下舊帳本契約繼續保留。

## 入口與路由

本機站根為 `http://127.0.0.1:8795/DZPrototypes/`。可從[玩家首頁](http://127.0.0.1:8795/DZPrototypes/client/polymarket/ngss3.html?lang=zh-TW)點「預測市場」，買入後回首頁查同一筆餘額。

| 相對於站根的路徑 | 入口行為 |
|---|---|
| `index.html?lang=zh-TW` | 原型索引的預測市場卡提供玩家首頁、PM 大廳、玩法與原生 IN 入口。 |
| `client/polymarket/ngss3.html?lang=zh-TW` | 主要驗收入口。完整路徑為 `/DZPrototypes/client/polymarket/ngss3.html`。在 PM 使用首頁連結回到此路徑及目前語言。 |
| `client/source-themes/index.html?theme=IN&lang=en` | 額外的原生 IN 入口。與相鄰遊戲卡同尺寸。從這裡進 PM 會帶 `from=in&host=source-themes`，返回原生 IN。 |
| `client/polymarket/index.html?lang=en` | PM 大廳。事件、盤口、方向使用 `event`、`market`、`side`。例如 `?lang=en&event=football-final-over-two-goals&market=mkt_football_total&side=YES`。 |
| `client/polymarket/index.html?lang=zh-TW#/scene/orders` | 可分享的玩法連結。把末段換成 `independent`、`ranked`、`deadline`、`threshold`、`ordered`、`sports`、`combo`、`orders` 或 `positions`。外層 URL 保存路由，同源 `view.html` 裝載實際元件及樣式。 |

支援 `zh-CN`、`en`、`zh-TW`。順序為 URL、已儲存的語言、預設簡中。繁中頁面及內框文件使用 `zh-Hant-TW`。同頁切換語言保留已選盤口、方向、注單輸入和賠率顯示。重新載入會從 URL 還原路徑、從帳本還原已成交部位；未提交草稿只在當頁保存。

## 共用錢包與切換

- 每份玩家文件透過 `browserDemoService()` 共用一個已完成 `migrateDemoLedger()` 的服務。外層預覽框不建立錢包。原生 IN、玩家首頁及 PM 使用同一 origin 的 `ngss3.pm.ledger.v3`。換連接埠屬於另一個 origin。
- 初次升級從有效 v2 帳本匯入並建立稽核期。取得 v3 權威後，舊 v2 只留備查。舊版頁籤一律重新整理再交易。若權威標記存在但 v3 遺失或損壞，畫面提示還原已儲存的可信 v3 帳本並重新載入。不要刪權威標記或從 v2 補寫。
- 開啟玩法或選擇案例只改畫面。**載入案例或重置帳本需確認**。確認一次即替換該 origin 的模擬現金、持倉與流水，其他同源入口也會讀到新狀態。一般驗證請用獨立瀏覽器 context。
- 舊注單的買入、部分或全部 Cash Out、賠率模式、大單、錢包及持倉使用同一服務。同盤同向的每筆買入各自保留成本與取得手續費，持倉顯示批次及其 ID。股數顯示最多兩位小數，服務保留原始精度。金額單位為 Demo USDT。
- 收據及錢包 snapshot 為權威值。守恆檢查為 `wallet = availableCash + frozenCash`、`wallet + openCost = openingAssets + netRealizedPnl`，每筆分錄借貸相抵。手續費已分攤至成本或淨收入。`grossFormulaIndicator` 只做顯示稽核。
- Combo 使用模擬 maker 的 RFQ。部分 VOID 移除該腿，HALF 乘 0.5，全 VOID 退仍持有的成本（含取得費）。10 股以 0.18 買入，總支出與全作廢退款皆為 1.84。補充案例 20 秒有 0.18 買價、40 秒起有 0.22 賣價，報價最多有效 15 秒。行情與案例時鐘分開顯示。

## 本機建置、合約與瀏覽器驗證

於儲存庫根目錄執行。下列預覽以實際輸出的相對模組圖提供靜態資產；有運行中的 8795 服務時可直接使用。

```powershell
npm.cmd ci --prefix client/polymarket --ignore-scripts
npm.cmd run typecheck --prefix client/polymarket
npm.cmd run lint --prefix client/polymarket
npm.cmd run build --prefix client/polymarket
npm.cmd test --prefix client/polymarket
node tests/polymarket/public-preview.mjs --manifest
node tests/polymarket/public-preview.mjs
```

合約與 E2E 另開終端執行。設定 `PM_PLAYWRIGHT` 為本機 Playwright 或 playwright-core 的絕對路徑，`PM_CHROMIUM` 為本機 Chromium 執行檔，`PM_EVIDENCE` 為本機證據輸出目錄。設定 `PM_YAML` 及 `PM_AJV` 為 js-yaml 4 與 Ajv 6 的模組路徑。

```powershell
node client/polymarket/mocks/verify-contract.mjs
node tests/polymarket/integrated-browser.mjs
```

[03 原始 BFF 合約](./03-BFF_OPENAPI.yaml)保留 request、response、enum、錯誤碼及 WS schema。`http.ts` 將冪等鍵放在 `Idempotency-Key` header，重試由服務端回傳原收據。合約 QA 的 metadata helper 放在 `tests/polymarket`。玩家控制項位於 `components/demo-controls`，可正常用滑鼠與鍵盤交易。公開交付以 runtime manifest 為清單，建置工具、測試、帳號資料、.agent 及 node_modules 均在清單外。

## 畫面比對與界線

主畫面桌面每列七張，390px 每列四張。主管冷擷取的首卡尺寸（寬 × 高，CSS px）為桌面本機 155.28 × 194.09、實站 155.25 × 194.58；手機本機 85 × 106.25、實站 85 × 106.53。本機使用自有圖檔、金紫卡框、較短橫幅與較精簡的側欄及分類。實站訪客畫面使用 hi-IN、₹ / RPL，促銷、分類及底部凸起按鈕的外形不同。本機不連線登入、交易、換匯或外部錢包。實機輸入法與螢幕閱讀器留待裝置驗證。

[05 逐項驗收](./05-PLAY-MODES-AND-CHARTS.md)列出瀏覽器實測、服務層測試與未涵蓋範圍。比對圖留在本機 `.agent/delivery/polymarket-20261211/host-fidelity/final/`，包括 live、local 與 native-in 在 1440×900、390×844 的各一張。玩法截圖與數據在同一 run 的 `wave3-evidence/`。8795 為本機驗收服務，8784 保留舊版；發佈主機及最終放行由 lead 處理。

## Refinement handoff (2026-12-14)

Next design and assignment packet: [PM-V2](v2/README.md) (based on poly 8146ddc). Read the packet before assigning implementation. Its proposed external routing, player and operations flows are not implemented in the existing demo.

Continue on the local poly branch in C:/Users/NGSS/Documents/ngss3BOPs-poly. The accepted public entry is https://mikac05.github.io/DZPrototypes/client/polymarket/ngss3.html . Published runtime commit: d71036197e2b70698bf2802b6342d347147f8cef. The feature branch holds editable TypeScript, browser modules, fixtures, tests and contracts. See 05 for accepted scenarios and Open sports mappings. Local release evidence is in .agent/delivery/polymarket-20261211/RELEASE.md; its historical shutdown instructions have been canceled.

From the worktree root, serve the preview with `python -m http.server 8767 --bind 127.0.0.1` and open http://127.0.0.1:8767/client/polymarket/ngss3.html . From client/polymarket run `npm ci` if dependencies are missing, then `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`. Confirm changes through the NGSS3 entry on desktop and 390px mobile. See [09 — category and operations](09-CATEGORY-AND-OPERATIONS.md) for the local category, desktop manager demo, data responsibilities and cross-tab checks. The previous public commit above predates the category refinement. Verify the current Pages runtime against main.
