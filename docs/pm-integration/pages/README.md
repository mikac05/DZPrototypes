# 預測市場頁面收斂（2026-12-17）

poly 分支只發布三頁，其餘頁面移出發布範圍，內容改存為本目錄文件。

## 固定發布

| 用途 | 路徑 |
|---|---|
| 團隊內說明頁 | `client/polymarket/team.html` |
| 用戶端（會員交易） | `client/polymarket/self.html` |
| 後台（市場營運） | `backoffice/polymarket/self.html` |

新增頁面前先確認是否能放進以上三頁或本目錄文件。

## 已移除頁面

原始 HTML 均可從 DZPrototypes `eea6b5f`（2026-12-17 公開版，含 V5 learn/backend）取回；V4 版見 DZPrototypes `817cd8a`，ngss3BOPs 最後提交（V3 頁面與已刪除的瀏覽器腳本）見 `20783d8`。

| 原頁 | 內容 | 文件 |
|---|---|---|
| `client/polymarket/learn.html` | PM-V5 玩法說明與買入試算 | [player-guide.md](player-guide.md) |
| `client/polymarket/backend.html` | PM-V5 後端需求與驗收條件 | [backend-requirements.md](backend-requirements.md) |
| `client/polymarket/meeting.html` | PM-V3 PC 互動簡報（14 頁） | [v3-meeting-deck.md](v3-meeting-deck.md) |
| `client/polymarket/guide.html` | PM-V2 設計與營運說明 | [v2-design-and-ops.md](v2-design-and-ops.md) |
| `backoffice/polymarket/ops.html` | PM-V2 值班工作台 | [v2-design-and-ops.md](v2-design-and-ops.md)、[../v2/03-OPS.md](../v2/03-OPS.md) |
| `client/polymarket/ngss3.html` | NGSS3 遊戲大廳殼層，承載 V2 路由與 V3 自營模式 | [../v2/README.md](../v2/README.md)、[../v3/DELIVERY.md](../v3/DELIVERY.md) |
| `client/polymarket/route.html` | PM-V2 外部路由玩家頁 | [../v2/README.md](../v2/README.md)、[../v2/02-PLAYER.md](../v2/02-PLAYER.md) |
| `client/polymarket/index.html` | 初期預測市場 SPA 入口 | [../02-DEMO_PLAN.md](../02-DEMO_PLAN.md)、[../04-HANDOFF_GUIDE.md](../04-HANDOFF_GUIDE.md) |
| `client/polymarket/view.html` | 初期版位預覽 | [../09-CATEGORY-AND-OPERATIONS.md](../09-CATEGORY-AND-OPERATIONS.md)、[../04-HANDOFF_GUIDE.md](../04-HANDOFF_GUIDE.md) |
| `backoffice/polymarket/index.html` | 初期預測市場管理 | [../09-CATEGORY-AND-OPERATIONS.md](../09-CATEGORY-AND-OPERATIONS.md) |

這些頁面依賴的舊版 TS/JS 模組（`app`、`route`、`ngss3`、`preview`、`components/ops`、`manager` 等）暫留原處，以便 `tsc` 與單元測試照常執行，不再有發布入口。只驗證已移除頁面的瀏覽器腳本已一併刪除，可從同一提交取回。
