import { read, write, market, money } from "../../mocks/route-v2.js";
import { operate, permitted } from "../../ledger/operations.js";
import { observed } from "../../mocks/metrics.js";
import { accounts } from "./accounts.js";
import { overview } from "./overview.js";
const $ = (q) => document.querySelector(q);
const labels = [
    "",
    "值班總覽",
    "事件庫",
    "首頁版位",
    "行情與風控",
    "會員與授權",
    "轉帳",
    "訂單與成交",
    "判定與贖回",
    "三方對帳",
    "活動與通知",
    "統計分析",
    "費用與分潤",
    "站點設定",
    "權限與稽核",
    "案件中心",
];
const roles = {
    ops: "值班",
    editor: "編輯",
    support: "客服",
    finance: "財務",
    admin: "管理員",
    reviewer: "覆核",
};
const actions = {
    missing: "模擬回執缺漏",
    restore: "補入回執",
    feature: "設為首推",
    rule: "更新規則",
    pause: "停新買",
    resume: "申請恢復",
    gap: "模擬斷流",
    snapshot: "重抓快照",
    move: "更新至 0.70 / 0.72",
    dispute: "爭議",
    result: "送審終局",
    enabled: "切換交易",
    free: "切換免費預測",
    fee: "變更費率",
    approve: "覆核通過",
    reject: "退回",
    case: "建立案件",
    assign: "接手",
    close: "送審結案",
    reopen: "重開",
    evidence: "補入證據",
    statement: "申請關帳",
    reverse: "沖回本期費收",
    campaign: "切換活動",
    award: "重跑週結",
    message: "模擬結果通知",
    sample: "切換 100 人樣本",
};
let site = "A", s = read(site), page = 1, actor = { id: "D1", role: "ops" };
const modal = $("dialog");
const esc = (v) => v.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const button = (act, v = 0, label = actions[act]) => `<button data-act="${act}" data-m="${v}" ${act !== "nav" && !permitted(actor.role, act) ? 'disabled title="此角色無權操作"' : ""}>${label}</button>`;
const nav = (i) => button("nav", i, labels[i]);
function cases() {
    return `${button("case")} <p>未結 ${s.cases.filter((c) => c.status !== "已關閉").length} 件</p>${s.cases.map((c, i) => `<div class="panel"><h3>${c.id} · ${c.status} · ${c.owner}</h3><p>${esc(c.reason)}</p>證據 · ${esc(c.evidence) || "待補"}<hr>${["assign", "evidence", "close", "reopen"].map((k) => button(k, i)).join(" ")}</div>`).join("")}`;
}
function body() {
    if (page === 1)
        return overview(s);
    if ([2, 3, 4, 8].includes(page))
        return `<table><thead><tr><th>盤口</th><th>規則 / 序號</th><th>買 / 賣</th><th>狀態</th><th>操作</th></tr></thead><tbody>${s.books
            .map((b, i) => {
            const m = i + 1, ops = page === 2
                ? ["rule"]
                : page === 3
                    ? ["feature"]
                    : page === 4
                        ? ["pause", "resume", "gap", "snapshot", "move"]
                        : ["dispute", "result"];
            return `<tr><td>${s.featured === m ? "★ " : ""}M${m} · ${market(m)[0]}</td><td>v${b.rule} / ${b.seq}</td><td>${b.ask ? money(b.bid) + " / " + money(b.ask) : "—"}</td><td>${b.result || b.mode} · ${s.now - b.at}s</td><td>${b.mode === "unmapped" ? "缺少映射" : ops.map((k) => button(k, m)).join("")}</td></tr>`;
        })
            .join("")}</tbody></table>`;
    if ([5, 6, 7].includes(page))
        return accounts(s, page) + button("case") + nav(15);
    if (page === 9)
        return reconciliation() + cases();
    if (page === 15)
        return cases();
    if (page === 13)
        return `<h3>交易 ${s.enabled ? "ON" : "OFF"} · 免費預測 ${s.free ? "ON" : "OFF"}</h3>${button("enabled")} ${button("free")}<hr><label>平台費 · bps <input type="number" id="fee" min="0" max="500" value="${s.fee}"></label>${button("fee")}<p>報價 5 秒 · 行情 10 秒 · 轉帳 120 秒後查證</p>`;
    if (page === 14)
        return (Object.entries(roles)
            .map(([r, l]) => `<p><strong>${l}</strong> · ${Object.keys(actions)
            .filter((k) => permitted(r, k))
            .map((k) => actions[k])
            .join("、")}</p>`)
            .join("") +
            "<hr>" +
            s.audit
                .slice()
                .reverse()
                .map((v) => "<p>" + esc(v) + "</p>")
                .join(""));
    return analytics();
}
function render() {
    $("aside").innerHTML =
        "<strong>NGSS 管理系統</strong><small>游戏管理 / 预测市场</small>" +
            labels
                .map((l, i) => i
                ? `<button data-act="nav" data-m="${i}" aria-pressed="${page === i}">A${String(i).padStart(2, "0")}　${l}</button>`
                : "")
                .join("");
    $("header").innerHTML =
        `<strong>Demo · UTC+8 · U · v${s.version}</strong> <label>站點 <select id="site"><option>A</option><option>B</option></select></label><input type="search" placeholder="搜尋目前清單" aria-label="搜尋目前清單" id="search"><label>操作者 <select id="actor"><option>D1</option><option>D2</option></select></label><select id="role" aria-label="角色">${Object.entries(roles)
            .map(([r, l]) => `<option value="${r}">${l}</option>`)
            .join("")}</select><a href="../../client/polymarket/ngss3.html?mode=route-v2&lang=zh-TW&category=prediction&site=${site}" target="_blank">玩家預覽 ↗</a>`;
    $("#role").value = actor.role;
    $("#actor").value = actor.id;
    $("#site").value = site;
    const p = s.pending;
    $("main").innerHTML =
        `<h1>${labels[page]}</h1>${p ? `<div class="panel">待覆核 · ${p.by} · ${actions[p.action]} #${p.value} · ${esc(p.reason)}　${button("approve")} ${button("reject")}</div>` : ""}<section class="panel">${body()}</section>`;
}
let intent;
document.onchange = (e) => {
    const el = e.target;
    if (el.id === "site") {
        site = el.value;
        s = read(site);
        page = 1;
        history.replaceState({}, "", "#A1");
    }
    else if (el.id === "actor")
        actor.id = el.value;
    else if (el.id === "role")
        actor.role = el.value;
    else
        return;
    render();
};
document.oninput = (e) => {
    const el = e.target;
    if (el.id === "search")
        document
            .querySelectorAll("tbody tr,main section .panel")
            .forEach((row) => (row.hidden = !row.textContent.includes(el.value)));
};
document.onclick = async (e) => {
    const el = e.target.closest("[data-act]");
    if (!el)
        return;
    const act = el.dataset.act, v = Number(el.dataset.m);
    if (act === "nav") {
        history.pushState({ page, site }, "", "#A" + v);
        page = v;
        render();
        return;
    }
    if (act === "back") {
        modal.close();
        return;
    }
    if (act === "confirm" && intent) {
        const { action, value, version } = intent;
        try {
            s = await write(site, version, (x) => operate(x, actor, action, value, $("textarea").value));
            modal.close();
            render();
            $("output").textContent = "已記錄 · v" + s.version;
            setTimeout(() => ($("output").textContent = ""), 2400);
        }
        catch (err) {
            $("#err").textContent = String(err);
            s = read(site);
            render();
        }
        return;
    }
    intent = {
        action: act,
        value: act === "fee" ? $("#fee").valueAsNumber : v,
        version: s.version,
    };
    modal.innerHTML = `<h2>${actions[act]} · ${site} / v${s.version}</h2><p>${actor.id} · ${roles[actor.role]} · #${intent.value}</p>
 <p>${act === "pause" ? "舊報價將失效，既有委託仍需追蹤。" : act === "result" ? (v === 9 ? "特殊分配 50%" : "判定為會，互斥題同步更新。") : "僅影響本站合成資料。"}</p>
 <label>原因／證據<textarea maxlength="120"></textarea></label><p id="err" role="alert"></p><button data-act="back">取消</button> <button class="primary" data-act="confirm">確認</button>`;
    modal.showModal();
};
function refresh() {
    const next = read(site);
    if (next.version !== s.version || page === 11) {
        s = next;
        render();
    }
}
window.addEventListener("popstate", () => {
    modal.close();
    page = Number(location.hash.slice(2)) || 1;
    if (!labels[page])
        page = 1;
    render();
});
window.addEventListener("storage", refresh);
window.addEventListener("focus", refresh);
window.addEventListener("pageshow", refresh);
render();
function reconciliation() {
    return `<h3>成交費用核對 · U</h3><table><thead><tr><th>追蹤碼</th><th>應收</th><th>通道回執</th><th>帳戶入帳</th><th>差額</th><th>查證</th></tr></thead><tbody>${s.receipts.map((r, i) => `<tr><td>${esc(r.id.slice(0, 6))}…${i + 1}</td><td>${money(r.expected)}</td><td>${money(r.received)}</td><td>${money(r.posted)}</td><td>${money(r.expected - r.posted)}</td><td>${r.expected && !s.closed ? button(r.received ? "missing" : "restore", i) : "—"}</td></tr>`).join("")}</tbody></table><hr>`;
}
function analytics() {
    if (page === 10)
        return `<h2>我怎麼看這一局 · ${s.campaign ? "ON" : "OFF"}</h2>
 <div class="grid">${["事件入口", "看法回顧", "跨題材", "個人月報"].map((l, i) => `<article class="card"><strong>Week ${i + 1}</strong><h3>${l}</h3>每週三題 · 個人紀念章</article>`).join("")}</div>
 ${button("campaign")} ${button("award")} ${button("message")}<hr>
 訂閱 ${Object.values(s.accounts).filter((a) => a.alerts).length} · 徽章 ${Object.values(s.accounts).flatMap((a) => a.badges).length} · 模擬通知 ${Object.values(s.accounts).flatMap((a) => a.notifications).length}`;
    if (page === 11) {
        const rows = observed(site);
        const exposed = [...new Set(rows.filter((r) => r.kind === "card_view").map((r) => r.user))];
        const pop = s.metrics.length
            ? s.metrics
            : exposed
                .map((id) => s.accounts[id])
                .map((a) => a.picks.length
                ? a.orders.some((o) => o.filled)
                    ? "both"
                    : "pick"
                : a.orders.some((o) => o.filled)
                    ? "fill"
                    : "none");
        return `<h2>${s.metrics.length ? "合成樣本" : "已曝光示範會員"} · ${pop.length}</h2><div class="grid">${[
            "pick",
            "fill",
            "both",
            "none",
        ]
            .map((k, i) => {
            const n = pop.filter((x) => x === k).length;
            return `<div class="card">${["只預測", "只成交", "兩者", "皆無"][i]}<span class="metric">${n}</span>${pop.length ? ((100 * n) / pop.length).toFixed(1) + "%" : "—"}</div>`;
        })
            .join("")}</div>${button("sample")}<hr><h3>本站實際操作 · 去重會員</h3><table><tbody>${["eligible", "card_view", "event_open", "pick_saved", "quote_ok", "link_ok", "fund_ok", "order_signed", "fill_confirmed", "recap_open"].map((k) => `<tr><td>${k}</td><td>${new Set(rows.filter((r) => r.kind === k).map((r) => r.user)).size}</td></tr>`).join("")}</tbody></table><p>D8–14 回訪 · —　觀察期間不足</p>`;
    }
    return `<h2>${s.closed ? "已關帳" : "待核對"} · ${site}</h2><p>平台費 ${money(s.income)} U · 更正 ${money(s.adjustment)} U</p><div class="metric">${money(s.income + s.adjustment)} U</div>
 <p>示範分潤 65% / 35% · 站方 ${money(Math.round((s.income + s.adjustment) * 0.65))} U · 供應商 ${money(s.income + s.adjustment - Math.round((s.income + s.adjustment) * 0.65))} U</p>
 ${reconciliation()}${button("statement")} ${button("reverse")} <a href="../../client/polymarket/guide.html#cost">站方與供應商試算 ↗</a>`;
}
