import { markets } from "../../mocks/route-v2.js";
export function recap(s, u, t) {
    const a = s.accounts[u];
    const base = Date.UTC(2027, 0, 1, 12, 0, 0);
    const gm = new Map();
    for (const p of a.picks) {
        const row = { side: p.side, at: p.at, rule: p.rule, ref: p.ref };
        const cur = gm.get(p.m);
        if (cur)
            cur.push(row);
        else
            gm.set(p.m, [row]);
    }
    const ids = [...gm.keys()].sort((x, y) => gm.get(y).at(-1).at - gm.get(x).at(-1).at);
    let cards = "";
    for (const m of ids) {
        const vers = gm.get(m);
        if (!vers || vers.length === 0)
            continue;
        const last = vers[vers.length - 1];
        if (!last)
            continue;
        const mk = markets[m - 1];
        if (!mk)
            continue;
        const b = s.books[m - 1];
        const r = b ? b.result : "";
        const res = r === "Y" || r === "N" || r === "SPLIT" || r === "DISPUTED" ? r : "";
        const side = last.side === "Y"
            ? t("會", "Yes", "会")
            : last.side === "N"
                ? t("不會", "No", "不会")
                : t("未選", "Skipped", "未选");
        const q0 = mk[0].replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        const q1 = mk[1].replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        let hist = "";
        for (const [i, v] of vers.entries())
            hist += `<div class="row"><span>${t("版本", "Version", "版本")} ${i + 1} · ${v.side} · v${v.rule} ${b?.rule !== v.rule ? t("規則已更新", "Rules changed", "规则已更新") : ""}</span><span>${new Date(base + v.at * 1000).toISOString()}</span><span>${v.ref ? v.ref + "%" : "—"}</span></div>`;
        cards += `<div class="card"><div class="row"><strong>${t(q0, q1, q0)}</strong><span class="tag">${res === "" ? t("未定讞", "Pending", "未定") : res}</span></div><div class="row"><span>${side}</span><span>${t("參考", "Reference", "参考")} ${last.ref ? last.ref + "%" : "—"}</span><span>${new Date(base + last.at * 1000).toISOString()}</span></div>${hist}<div class="row"><button data-act="detail" data-m="${m}">${t("查看詳情", "Detail", "查看详情")}</button></div></div>`;
    }
    if (cards === "")
        cards = `<div class="card muted">${t("尚無個人預測", "No picks yet", "尚无个人预测")}</div>`;
    let pos = "";
    for (const e of Object.entries(a.lots)) {
        const k = e[0].replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        const v = e[1];
        pos += `<div class="row"><span>${k}</span><span class="metric">${v.qty}</span><span>${(v.cost / 100).toFixed(2)}</span></div>`;
    }
    if (pos === "")
        pos = `<div class="row muted">${t("尚無持倉", "No positions", "尚无持仓")}</div>`;
    return `<div class="panel"><div class="hero"><h2>${t("結果回顧", "Results recap", "结果回顾")}</h2><p class="muted">${t("看法與判定分開列示，未定讞不計命中。", "Picks and outcomes are listed separately; pending does not count.", "看法与判定分开列示，未定不计命中。")}</p></div><div class="grid"><div class="metric">${ids.length}</div><div class="muted">${t("個市場有看法", "markets picked", "个市场有看法")}</div></div><div class="cards">${cards}</div><h3>${t("持倉", "Positions", "持仓")}</h3><div class="card">${pos}</div><div class="row"><button class="primary" data-act="explore">${t("返回", "Back", "返回")}</button></div></div>`;
}
