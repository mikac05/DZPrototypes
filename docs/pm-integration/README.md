# PM-V5｜官方場次與會員交易

規格見 NGSS3-poly 的 docs/pm-integration/PM-V5.md。發布固定三頁：[團隊手冊](../../client/polymarket/team.html) · [玩家端](../../client/polymarket/self.html) · [租戶後台](../../backoffice/polymarket/self.html)。其餘頁面已轉為文件，見 [pages/](pages/README.md)。玩家端使用 pm5.js、pm5.css，後台使用 ops.js、reports.js，兩邊共用引擎 pm5-book.js；作廢、更正與限額規則在 pm5-rules.js。發布時這些檔案須一起帶上。團隊手冊的交易實驗室由 pm5-lab.js 與 pm5-lab-cases.js 產生，程式已內嵌在 team.html；改動引擎後須在 NGSS3-poly 重跑 tools/pm5_design.py。資料在同來源 localStorage，以站點區分。原型用合成時鐘及本機資料。

A 站首題可立即交易，第三題可用甲乙兩個帳號測試空簿互補。後台題庫可新增年度榜單，首期沒有租戶庫存或造市。模擬漏接後逐場補開獎，查看對帳。

驗證使用 node --test tests/polymarket/ 、node tests/polymarket/pm5-browser.mjs 與 node tests/polymarket/pm5-rules-ui.mjs。PM_PLAYWRIGHT 可指定 Playwright 模組，PM_URL 可指向已發布的站點根路徑。瀏覽器測試同時確認已移除的頁面不再發布。
## 歷史基線 PM-V4｜本機合成演示

平台負責交易與履約，租戶可選擇是否提供額外流動性。兩個儲存庫都在 poly，產品範圍以 NGSS3-poly 的 docs/pm-integration/PM-V4.md 為準。

原五頁中的玩法說明與後端需求已轉為 [player-guide.md](pages/player-guide.md)、[backend-requirements.md](pages/backend-requirements.md)；V4 頁面版本見 DZPrototypes `817cd8a`。

1. 從同一瀏覽器開玩家端與後台，選同一站第一題。三題均為已審合成題。A02 可查看被擋下的網球列表樣本。
2. 玩家切手動，甲買是 100 份，乙買否 70 份，各限價 0.500，按下一批。甲乙各付 35 U，甲釋放 15 U，履約款 70 U。
3. 後台 A04 值班可推進休市與復市，A08 截止、提案、覆核與公示。玩家可提異議，覆核處理後等公示結束由財務派付。
4. B 站財務可在 A04 選 10 份補量，首題預鎖 693.15 U。切回關閉不解除既有履約責任。此為第二階段試算。

沿用 market3.js，單手 10 份，3 秒批次。示範時鐘隨封批或快轉推進。新版使用獨立瀏覽器儲存鍵，舊示範資料保留。角色與站點隔離只供演示，沒有正式授權、外部 API 或原錢包。

測試 `node --test tests/polymarket/self.test.mjs` 及 `node docs/pm-integration/v4/quote-baseline.mjs`。V4 瀏覽器腳本 self-browser.mjs 已移除，可從 ngss3BOPs `20783d8` 取回（V3/V4 共用）。

## V3 歷史合成原型



- [交付與現有規則](v3/DELIVERY.md) · [持倉、撮合與退出](v3/SECONDARY.md)
- [玩家](../../client/polymarket/self.html) · [營運方](../../backoffice/polymarket/self.html) · [交易引擎](../../client/polymarket/market3.js)
- [PC 互動簡報文字版](pages/v3-meeting-deck.md) · 原頁見 `20783d8:client/polymarket/meeting.html`
- [單元測試](../../tests/polymarket/self.test.mjs)
- [V2 歷史設計](v2/README.md) · [初期平台盤點](01-PLATFORM_AUDIT.md)
