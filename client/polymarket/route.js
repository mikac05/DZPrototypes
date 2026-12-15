import { read, write, events, market, book, ref, money, pick, } from "./mocks/route-v2.js";
import { explore } from "./components/lobby/explore.js";
import { recap } from "./components/detail/recap.js";
const params = new URLSearchParams(location.search);
const site = params.get("site") === "B" ? "B" : "A";
let lang = params.get("lang") || "zh-TW";
const t = (tw, en, cn = tw) => (lang === "en" ? en : lang === "zh-CN" ? cn : tw);
document.documentElement.lang = t("zh-Hant-TW", "en", "zh-CN");
const $ = (q) => document.querySelector(q);
let s = read(site), u = params.get("user") === "alpha" ? "alpha" : "beta";
import { record } from "./mocks/metrics.js";
const trace = (kind) => record(site, u, kind, m, s.now, params.get("from") === "in" ? "in" : "pm");
const account = () => s.accounts[u];
const modal = $("dialog");
let timer = 0;
function notice(msg) {
    clearTimeout(timer);
    $("output").textContent = msg;
    timer = window.setTimeout(() => ($("output").textContent = ""), 3800);
}
const update = async (fn) => {
    s = await write(site, s.version, fn);
};
const btn = (act, label, m = 0, primary = false, disabled = false) => `<button data-act="${act}" data-m="${m}" class="${primary ? "primary" : ""}" ${disabled ? "disabled" : ""}>${label}</button>`;
const title = (m) => market(m)[lang === "en" ? 1 : 0];
const direction = (v) => v === "Y" ? t("會", "Yes", "会") : v === "N" ? t("不會", "No", "不会") : v;
const date = (sec) => new Date(Date.UTC(2027, 0, 1, 12) + sec * 1000).toLocaleString(document.documentElement.lang, {
    timeZoneName: "short",
});
const home = () => params.get("from") === "in"
    ? `../source-themes/index.html?theme=IN&lang=${encodeURIComponent(lang)}`
    : `ngss3.html?category=prediction&mode=route-v2&lang=${encodeURIComponent(lang)}&site=${site}&user=${u}`;
let page = params.has("m")
    ? "detail"
    : ["orders", "watchlist", "recap"].includes(location.hash.slice(1))
        ? location.hash.slice(1)
        : "explore", m = Number(params.get("m") || 1), q = "", sort = "hot";
function go(p, id = m) {
    const overlay = history.state?.modal;
    modal.close();
    page = p;
    m = id;
    if (p === "detail")
        params.set("m", String(m));
    else
        params.delete("m");
    history[overlay ? "replaceState" : "pushState"]({ p, id }, "", "?" + params.toString() + "#" + p);
    render();
    scrollTo(0, 0);
}
history.replaceState({ p: page, id: m }, "");
modal.oncancel = (e) => {
    if (history.state?.modal) {
        e.preventDefault();
        history.back();
    }
};
window.onpopstate = (e) => {
    if (modal.open && $("[data-act=sign]")) {
        history.pushState({ p: page, id: m, modal: true }, "");
        ticket();
        return;
    }
    modal.close();
    page = e.state?.p || "explore";
    m = e.state?.id || 1;
    render();
};
function detail() {
    if (!events.flat().includes(m))
        return (t("此連結已失效", "Link unavailable", "链接已失效") +
            btn("explore", t("回大廳", "Explore", "回大厅")));
    const b = book(s, m), group = events.find((g) => g.includes(m));
    const open = s.enabled && b.mode === "open" && !b.result && s.now < market(m)[5] && s.now - b.at <= 10;
    const rule = m === 1
        ? t("含傷停補時，延長賽和點球不計。平手判為不會。", "Includes stoppage time. Extra time and penalties excluded. Draw counts as No.", "含伤停补时，不计加时和点球，平局为否。")
        : m === 6
            ? t("含 100 萬次", "Includes exactly one million", "含 100 万次")
            : m >= 3 && m <= 5
                ? t("三選一，僅一項成立", "Only one film wins", "三选一")
                : t("各題獨立判定", "Independent outcomes", "独立判定");
    return `<nav>${btn("explore", "← " + t("探索", "Explore"))}${group.map((i) => btn("detail", "M" + i + " · " + title(i), i, i === m)).join("")}</nav>
 <div class="split"><div><section class="hero"><small>M${m} · ${t("截止", "Closes")} ${date(market(m)[5])}</small><h1>${title(m)}</h1><p>${rule}</p>
 ${s.free ? btn("predict", t("記下預測 · 不扣款", "Save a pick · Free", "记录预测 · 免费"), m, true, !!b.result || s.now >= market(m)[5]) : ""}
 ${btn("watch", account().watch.includes(m) ? "★" : "☆ " + t("關注", "Watch", "关注"), m)}</section>
 <section class="panel"><small>${t("市場參考值 · 買賣中點", "Reference · Bid/ask midpoint", "市场参考值 · 买卖中点")}</small>
 <div class="metric">${ref(s, m) ? ref(s, m) + "%" : "—"}</div>
 <select id="period" aria-label="Period"><option>24h</option><option>1h</option><option>7d</option><option>All</option></select>
 <div id="chart"></div><small>Demo · ${date(b.at)} · #${b.seq}</small></section>
 <details><summary>${t("判定規則與來源", "Resolution rules", "判定规则与来源")} v${b.rule}</summary>${rule} · Demo M${m} · ${t("延期或爭議期間暫不結算", "No payout while postponed or disputed", "延期或争议期间暂不结算")} · ${b.result || "—"}</details>
 <details><summary>${t("訂單簿", "Order book", "订单簿")}</summary>${b.ask ? `Bid ${money(b.bid)} × 100 · Ask ${money(b.ask)} × 100 ${m === 1 ? "+ 0.64 × 50" : ""}` : "—"}</details></div>
 <aside class="panel"><h2>${t("交易", "Trade")}</h2><p>${t("交易可用", "Available")} ${money(account().available)} U</p>
 <div class="row dock">${["Y", "N"].map((side) => btn(side, direction(side) + " " + (b.ask ? (side === "Y" ? money(b.ask) : money(100 - b.bid)) : "—"), m, side === "Y", !open || !b.ask)).join("")}</div>
 ${!open || !b.ask ? t("目前無法報價，請查看行情或規則", "Quote unavailable. Check market status.", "暂无报价") : ""}
 <p class="muted">${t("選方向後試算，簽署後才送單。", "Preview before signing.", "选择方向后试算，签署后才提交。")}</p>
 ${btn("fund", t("帳戶與資金", "Funding", "账户与资金"))}</aside></div>`;
}
function chart() {
    const target = $("#chart");
    if (!target)
        return;
    const r = ref(s, m), period = $("#period").value;
    if (!r) {
        target.textContent = "—";
        return;
    }
    const points = [-6, -4, -8, -2, 1, -3, 2, 0]
        .slice(period === "1h" ? -3 : period === "24h" ? -5 : period === "7d" ? -7 : 0)
        .map((n) => r + n);
    target.innerHTML = `<svg viewBox="0 0 500 120" role="img" aria-label="${period} ${points.join("% ")}%"><polyline points="${points.map((v, i) => [(i * 490) / (points.length - 1), 50 + (r - v) * 7].join(",")).join(" ")}" stroke="var(--up)" stroke-width="3" fill="none"/></svg><small>${period} · ${points[0]}% → ${r}% · min ${Math.min(...points)}% / max ${Math.max(...points)}%</small>`;
}
function listing() {
    let ids = events
        .flat()
        .filter((i) => title(i).toLowerCase().includes(q.toLowerCase()) &&
        (page !== "watchlist" || account().watch.includes(i)));
    ids.sort((a, b) => sort === "close"
        ? market(a)[5] - market(b)[5]
        : sort === "new"
            ? b - a
            : sort === "depth"
                ? Number(!!book(s, b).ask) - Number(!!book(s, a).ask)
                : Number(b === s.featured) - Number(a === s.featured));
    $("#cards").innerHTML = ids.length
        ? explore(s, u, t, ids)
        : btn("explore", t("清除篩選", "Clear filters", "清除筛选"));
}
function render() {
    if (page === "detail" && events.flat().includes(m))
        trace("event_open");
    if (page === "recap")
        trace("recap_open");
    const openDetails = [...document.querySelectorAll("main details")].map((el) => el.hasAttribute("open"));
    const period = $("#period")?.value;
    document.body.classList.toggle("detail", page === "detail");
    const a = account();
    $("header").innerHTML =
        `<a href="${home()}">← NGSS3</a><strong>${t("預測市場", "Prediction markets", "预测市场")} / ${site} · Demo</strong><div class="row">
 <select id="lang" aria-label="Language">${["zh-TW", "zh-CN", "en"].map((l) => `<option ${l === lang ? "selected" : ""}>${l}</option>`).join("")}</select>${btn("fund", money(a.available) + " U")}${btn("help", "?")}</div>`;
    $("main").innerHTML = `<nav>${[
        ["explore", t("探索", "Explore")],
        ["watchlist", t("關注", "Watching", "关注")],
        ["recap", t("我的預測", "My picks", "我的预测")],
        ["orders", t("訂單與持倉", "Portfolio", "订单与持仓")],
    ]
        .map(([k, v]) => btn(k, v, 0, k === page))
        .join("")}</nav>
 ${page === "detail" ? detail() : page === "recap" ? recap(s, u, t) : page === "orders" ? portfolio() : `<div class="row"><input id="search" type="search" aria-label="Search" placeholder="${t("搜尋事件", "Search", "搜索事件")}"><select id="sort" aria-label="Sort"><option value="hot">${t("熱門", "Popular", "热门")}</option><option value="close">${t("即將截止", "Closing soon", "即将截止")}</option><option value="new">${t("最新", "Latest")}</option><option value="depth">${t("流動性", "Liquidity", "流动性")}</option></select></div><hr><div id="cards"></div>`}
 <details><summary>Demo · ${site} / ${u} · ${date(s.now)}</summary>${btn("user", "α / β")} ${btn("site", "A / B")} ${btn("tick", "+ 6s")} ${btn("timeout", "+ 120s")} ${btn("deadline", "+ 1h")} ${btn("reset", t("重設本站示範", "Reset site demo", "重置本站演示"))}</details>`;
    if ($("#cards")) {
        $("#search").value = q;
        $("#sort").value = sort;
        listing();
    }
    if (period && $("#period"))
        $("#period").value = period;
    document
        .querySelectorAll("main details")
        .forEach((el, i) => el.toggleAttribute("open", !!openDetails[i]));
    chart();
}
function show(html, heading = "M" + m + " · " + title(events.flat().includes(m) ? m : 1)) {
    modal.innerHTML =
        `<div class="row"><button data-act="back" aria-label="Close">×</button><strong>${heading}</strong></div><hr>` +
            html;
    if (!modal.open) {
        history.pushState({ p: page, id: m, modal: true }, "");
        modal.showModal();
    }
    modal.setAttribute("aria-label", heading);
}
document.oninput = (e) => {
    const el = e.target;
    if (el.id === "search") {
        q = el.value;
        listing();
    }
};
document.onchange = (e) => {
    const el = e.target;
    if (el.id === "period")
        chart();
    if (el.id === "sort") {
        sort = el.value;
        listing();
    }
    if (el.id === "lang") {
        lang = el.value;
        params.set("lang", lang);
        document.documentElement.lang = t("zh-Hant-TW", "en", "zh-CN");
        history.replaceState({ p: page, id: m }, "", "?" + params.toString() + "#" + page);
        render();
    }
};
document.onclick = async (e) => {
    const el = e.target.closest("[data-act]");
    if (!el)
        return;
    const act = el.dataset.act, id = Number(el.dataset.m) || m;
    try {
        if (act === "back") {
            if ($("[data-act=sign]")) {
                ticket();
                return;
            }
            if ($("#amount"))
                draft = $("#amount").value;
            if (history.state?.modal)
                history.back();
            else
                modal.close();
            return;
        }
        if (act === "help") {
            show(`<iframe title="Guide" style="border:none;width:100%;height:60dvh" src="guide.html?public=1#learn"></iframe>`, "NGSS3");
            return;
        }
        if (act === "site") {
            params.set("site", site === "A" ? "B" : "A");
            location.search = params.toString();
            return;
        }
        if (act === "user") {
            u = u === "alpha" ? "beta" : "alpha";
            params.set("user", u);
            params.delete("m");
            location.href = "?" + params.toString();
            return;
        }
        if (["detail", "explore", "watchlist", "recap", "orders"].includes(act)) {
            if (act === "explore" && page === "explore") {
                q = "";
                render();
                return;
            }
            go(act, id);
            return;
        }
        if (act === "watch")
            await update((x) => {
                const a = x.accounts[u];
                a.watch = a.watch.includes(id) ? a.watch.filter((i) => i !== id) : [...a.watch, id];
            });
        else if (act === "predict") {
            if (page !== "detail" || m !== id)
                go("detail", id);
            m = id;
            show(`<h2>${t("保存看法 · 不扣款", "Free pick", "保存看法 · 免费")}</h2>${["Y", "N", "-"].map((v) => btn("save" + v, v === "-" ? t("撤回", "Withdraw") : direction(v))).join(" ")}`);
            return;
        }
        else if (act.startsWith("save")) {
            await update((x) => pick(x, u, m, act.slice(4)));
            trace("pick_saved");
            modal.close();
            go("recap");
            return;
        }
        else if (act === "tick" || act === "timeout" || act === "deadline")
            await update((x) => {
                advance(x, act === "tick" ? 6 : act === "timeout" ? 120 : 3600);
            });
        else if (act === "reset") {
            if (confirm("Reset Demo " + site + "?")) {
                await update((x) => Object.assign(x, seed(site), { version: x.version, generation: x.generation + 1 }));
                for (const k of Object.keys(localStorage))
                    if (k.startsWith("ngss3.pm.route-v2.metrics." + site + "."))
                        localStorage.removeItem(k);
                draft = "";
                quoted = undefined;
            }
        }
        else {
            await trading(act, id, el);
            return;
        }
        render();
    }
    catch (err) {
        s = read(site);
        render();
        if (modal.open) {
            modal.querySelector("[role=alert]")?.remove();
            const p = document.createElement("p");
            p.role = "alert";
            p.textContent = String(err);
            modal.append(p);
        }
        else
            notice(String(err));
    }
};
import { seed } from "./mocks/route-v2.js";
document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && modal.open && $("#amount") && e.target instanceof HTMLInputElement) {
        e.preventDefault();
        $('[data-act="preview"]')?.click();
    }
    if (e.key === "Escape" && modal.open && $('[data-act="sign"]')) {
        e.preventDefault();
        ticket();
    }
});
function refresh() {
    const next = read(site);
    if (next.version !== s.version) {
        s = next;
        render();
    }
}
window.addEventListener("storage", refresh);
window.addEventListener("pageshow", refresh);
window.addEventListener("focus", refresh);
import { advance, quote, sign, settle, receipt, transfer, redeem } from "./ledger/route.js";
import { check } from "./mocks/route-v2.js";
let side = "Y", sell = false, draft = "", limit = 0, ttl = 0, key = "", quoted;
const amount = (id) => $(id).valueAsNumber;
const cents = (id) => {
    const v = $(id).value;
    check(/^\d+(\.\d{1,2})?$/.test(v), "0.01 U");
    return Math.round(Number(v) * 100);
};
const field = (id, label, value = "", step = "0.01") => `<label>${label}<br><input id="${id}" type="number" min="0" step="${step}" inputmode="decimal" value="${value}"></label>`;
function ticket() {
    const a = account();
    show(`<h2>${sell ? t("賣出", "Sell", "卖出") : t("買入", "Buy", "买入")} · ${direction(side)}</h2>
 <small>${t("交易可用", "Available")} ${money(a.available)} U</small>
 ${sell ? "" : `<div class="row">${btn("immediate", t("立即", "FOK"), 0, !limit)}${btn("limit", t("限價", "Limit", "限价"), 0, !!limit)}</div>`}
 ${limit ? field("price", t("每份最高買價", "Limit price", "最高买价"), money(limit)) + '<select aria-label="Expiry" id="ttl"><option value="0">GTC</option><option value="3600">GTD · 1h</option></select>' : ""}
 ${field("amount", sell || limit ? t("份數", "Shares", "份数") : t("總支出上限 · 含費用 U", "Max spend incl. fees · U", "总支出含费 U"), draft, sell || limit ? "1" : "0.01")}
 <div class="row">${(sell ? [25, 50, 100] : [10, 25, 50]).map((n) => btn("quick" + n, n + (sell ? "%" : ""))).join("")}</div><hr>
 ${a.linked ? btn("preview", t("預覽", "Preview", "预览"), 0, true) : ""} ${btn("fund", t("帳戶與資金", "Funding", "账户与资金"))}`);
    if (!matchMedia("(pointer:coarse)").matches)
        $("#amount").focus();
}
function funding() {
    const a = account();
    show(`<h2>${t("帳戶與資金", "Funding", "账户与资金")}</h2>
 <p>NGSS3 · ${money(a.cash)} U<br>Demo · ${u} · ${money(a.available)} U<br>${t("保留", "Held")} ${money(a.held)} U · ${t("在途", "In transit")} ${money(a.transit)} U</p>
 ${a.transit ? `<p>${a.pendingKey} · ${s.now - a.sentAt >= 120 ? t("待查證", "Verify", "待核实") : "UNKNOWN"}</p>${btn("receipt", t("核對到帳", "Verify credit", "核实到账"))} ${btn("returned", t("核對退回", "Verify return", "核实退回"))}` : a.linked ? field("funds", t("轉帳金額", "Amount", "转账金额")) + btn("in", t("轉入", "Deposit", "转入")) + " " + btn("out", t("轉出", "Withdraw", "转出")) : btn("link", t("授權連結個人交易帳戶", "Link demo account", "授权关联账户"), 0, true)}
 <hr>${a.linked ? btn("unlink", t("解除授權", "Unlink", "解除授权")) : ""} ${draft ? btn("ticket", t("回草稿", "Return to draft")) : ""}`, "NGSS3 / " + u);
}
function portfolio() {
    const a = account();
    return `<h2>${t("持倉", "Positions", "持仓")}</h2><div class="cards">${Object.entries(a.lots)
        .map(([k, l]) => {
        const i = parseInt(k), d = k.slice(-1), b = book(s, i);
        return `<article class="card"><h3>${title(i)} · ${direction(d)}</h3>${l.qty} × · ${t("成本", "Cost")} ${money(l.cost)} U
 <p>${t("可售估值", "Market value", "可售估值")} ${b.mode === "open" && b.bid && s.now - b.at <= 10 && !b.result ? money(Math.min(100, l.qty) * (d === "Y" ? b.bid : 100 - b.ask)) + " U" + (l.qty > 100 ? t("（部分）", " (partial)", "（部分）") : "") : "—"}</p><hr>
 ${l.qty ? (["Y", "N", "SPLIT"].includes(b.result) ? btn("redeem" + d, t("核對贖回", "Redeem", "赎回"), i) : btn("sell" + d, t("賣出", "Sell", "卖出"), i, false, !!b.result || !b.bid)) : ""} ${btn("detail", "M" + i, i)}</article>`;
    })
        .join("") || "—"}</div>
 <h2>${t("委託", "Orders", "委托")}</h2>${a.orders
        .slice()
        .reverse()
        .map((o, i) => `<div class="panel">M${o.m} · ${o.key} · ${o.state} · ${o.filled}/${o.qty} · ${money(o.held)} U
 <p>${o.fills.join(" / ")}</p>${o.state === "UNKNOWN" ? btn("verify", t("查單", "Verify", "查单"), a.orders.length - i) : ["OPEN", "PARTIAL"].includes(o.state) ? btn("partial", "Demo +40", a.orders.length - i) + " " + btn("race", "Demo +10 / Cancel", a.orders.length - i) + " " + btn("cancel", t("取消餘量", "Cancel", "取消余量"), a.orders.length - i) : ""}</div>`)
        .join("") || "—"}
 <h2>${t("資金紀錄與通知", "History & alerts", "资金与通知")}</h2>${btn("alerts", a.alerts ? t("退訂", "Unsubscribe", "退订") : t("訂閱結果", "Subscribe", "订阅结果"))}
 <p>${a.badges.join(" · ")}</p>${[...a.notifications, ...a.log]
        .reverse()
        .map((v) => `<p>${v}</p>`)
        .join("")}`;
}
let fundingIntent;
async function trading(act, id, _el) {
    if (act === "Y" || act === "N" || act.startsWith("sell")) {
        if (page !== "detail" || id !== m)
            go("detail", id);
        sell = act.startsWith("sell");
        side = act.at(-1);
        m = id;
        limit = 0;
        draft = "";
        ticket();
        return;
    }
    if (act === "fund") {
        if ($("#amount"))
            draft = $("#amount").value;
        funding();
        return;
    }
    if (act === "limit" || act === "immediate" || act === "ticket") {
        if (act !== "ticket") {
            draft = "";
            limit = act === "limit" ? book(s, m).bid : 0;
        }
        ticket();
        return;
    }
    if (act.startsWith("quick")) {
        const n = Number(act.slice(5));
        $("#amount").value = String(sell ? Math.floor(((account().lots[m + side]?.qty || 0) * n) / 100) : n);
        return;
    }
    if (act === "preview") {
        draft = $("#amount").value;
        if (limit) {
            const price = cents("#price");
            check(price > 0, "PRICE");
            limit = price;
            ttl = Number($("#ttl").value);
        }
        quoted = quote(s, u, m, side, sell || limit ? amount("#amount") : cents("#amount"), sell, limit, limit ? ttl : 0);
        trace("quote_ok");
        key = crypto.randomUUID();
        const v = quoted;
        show(`<h2>${direction(side)} · ${v.qty} × ${money(v.price)} U</h2>
 <p>${t("最差價", "Worst price", "最差价")} ${money(v.worst)} · ${t("本金", "Principal")} ${money(v.principal)}<br>${t("市場費＋平台費", "Fees", "市场费＋平台费")} ${money(v.marketFee)} + ${money(v.builderFee)}</p>
 <p>${t("交易可用", "Available")} ${money(account().available)} → ${money(account().available + (sell ? v.total : -v.total))} U</p><p class="metric">${sell ? t("可收", "Net") : t("最多損失", "Max loss", "最大损失")} ${money(v.total)} U</p>
 ${sell ? "" : `<p>${t("判對收回", "Payout", "判对收回")} ${v.qty} U · ${t("淨收益", "Profit", "净收益")} ${money(v.qty * 100 - v.total)} U</p>`}
 <small>Demo · ${u} · ${date(v.expires)} · ${limit ? (ttl ? "GTD" : "GTC") : "FOK"}</small><hr>
 ${btn("sign", t("簽署", "Sign", "签署") + " " + money(v.total) + " U", 0, true)} ${btn("ticket", t("修改", "Edit"))}
 ${!limit && !sell && v.price === v.worst ? btn("unknown", "Demo · " + t("簽署後斷線", "Sign & disconnect", "签署后断线")) : ""}`);
        return;
    }
    if (act === "sign" || act === "unknown") {
        const v = quoted;
        check(v && v.u === u, "QUOTE_CHANGED");
        if (v.version !== s.generation ||
            v.seq !== book(s, m).seq ||
            v.auth !== account().auth ||
            s.now >= v.expires ||
            book(s, m).result) {
            show(`<h2>${t("報價失效", "Quote expired", "报价失效")}</h2>${money(v.price)} → ${money(side === "Y" ? book(s, m).ask : 100 - book(s, m).bid)} · ${book(s, m).mode} · ${v.fee} → ${s.fee} bps<hr>${btn("ticket", t("重新試算", "Refresh", "重新试算"))}`);
            return;
        }
        await update((x) => sign(x, v, key, act === "unknown"));
        trace("order_signed");
        if (act === "sign" && !limit)
            trace("fill_confirmed");
        quoted = undefined;
        draft = "";
        go("orders");
        return;
    }
    if (act === "in" || act === "out") {
        const n = cents("#funds");
        check(n > 30, "> 0.30 U");
        fundingIntent = { n, out: act === "out", key: crypto.randomUUID(), v: s.version };
        show(`<h2>${act === "in" ? "NGSS3 → Demo" : "Demo → NGSS3"}</h2>${money(n)} − 0.30 = ${money(n - 30)} U<hr>${btn("fund", "←")} ${btn("transfer", t("確認轉帳", "Confirm transfer", "确认转账"))}`, "NGSS3 / " + u);
        return;
    }
    if (act === "transfer") {
        const f = fundingIntent;
        check(f && f.v === s.version, "VERSION");
        await update((x) => transfer(x, u, f.n, f.out, f.key));
        fundingIntent = undefined;
    }
    else if (act === "link" || act === "unlink") {
        await update((x) => {
            x.accounts[u].auth++;
            x.accounts[u].linked = act === "link";
        });
        quoted = undefined;
    }
    else if (act === "receipt" || act === "returned") {
        const k = account().pendingKey;
        await update((x) => receipt(x, u, k, act === "returned"));
    }
    else if (act === "alerts")
        await update((x) => {
            x.accounts[u].alerts = !account().alerts;
        });
    else if (act.startsWith("redeem"))
        await update((x) => redeem(x, u, id, act.at(-1)));
    else if (["partial", "race", "cancel", "verify"].includes(act)) {
        const o = account().orders[id - 1];
        await update((x) => settle(x, u, o.key, "T" + (o.fills.length + 1), Math.min(o.qty - o.filled, act === "partial" ? 40 : act === "race" ? 10 : act === "verify" ? o.qty : 0), act === "race" || act === "cancel"));
    }
    if (act === "link")
        trace("link_ok");
    if (act === "receipt")
        trace("fund_ok");
    if (["partial", "race", "verify"].includes(act))
        trace("fill_confirmed");
    render();
    if (modal.open)
        funding();
}
render();
