import { book, check, market } from "../mocks/route-v2.js";
const grants = {
    editor: ["feature", "rule"],
    ops: [
        "pause",
        "gap",
        "snapshot",
        "resume",
        "move",
        "dispute",
        "result",
        "case",
        "assign",
        "reopen",
        "evidence",
    ],
    finance: [
        "missing",
        "restore",
        "case",
        "assign",
        "evidence",
        "close",
        "reverse",
        "reopen",
        "statement",
        "fee",
    ],
    support: ["case", "assign", "evidence"],
    admin: ["enabled", "free", "fee", "campaign", "award", "message", "sample", "resume"],
    reviewer: ["approve", "reject"],
};
export function permitted(role, action) {
    return !!grants[role]?.includes(action);
}
export function operate(s, a, act, v, reason) {
    check(permitted(a.role, act), "403 · 無權操作");
    check(reason.trim().length >= 2 && reason.length <= 120, "請填寫原因");
    const before = JSON.stringify([
        s.featured,
        s.fee,
        s.enabled,
        s.free,
        s.closed,
        s.income,
        s.adjustment,
        s.pending,
        s.books[v - 1]?.mode,
    ]);
    const requested = act;
    if (act === "approve" || act === "reject") {
        const p = s.pending;
        check(p && p.by !== a.id, "禁止自批");
        s.pending = null;
        if (act === "approve") {
            act = p.action;
            v = p.value;
        }
    }
    else if (["fee", "rule", "resume", "result", "close", "statement", "reverse", "enabled"].includes(act)) {
        check(!s.pending, "請先處理待覆核申請");
        if (act === "fee")
            check(Number.isInteger(v) && v >= 0 && v <= 500, "0–500 bps");
        s.pending = { by: a.id, action: act, value: v, reason };
        act = "pending";
    }
    if (["feature", "pause", "gap", "snapshot", "resume", "move", "rule", "dispute", "result"].includes(act)) {
        const b = book(s, v);
        check(b.mode !== "unmapped", "缺少方向映射");
        if (act === "feature") {
            check(b.mode === "open" && !b.result && s.now < market(v)[5], "不可推薦");
            s.featured = v;
        }
        else {
            b.seq++;
            if (act === "pause")
                b.mode = "paused";
            if (act === "gap")
                b.mode = "gap";
            if (act === "snapshot" || act === "resume") {
                b.at = s.now;
                if (act === "resume" || b.mode === "gap")
                    b.mode = "open";
            }
            if (act === "move") {
                check(b.ask, "無報價");
                b.bid = 70;
                b.ask = 72;
                b.at = s.now;
            }
            if (act === "rule")
                b.rule++;
            if (act === "dispute") {
                check(!b.result, "已有判定");
                b.result = "DISPUTED";
            }
            if (act === "result") {
                check(!b.result || b.result === "DISPUTED", "已有終局");
                check(![3, 4, 5].includes(v) || ![3, 4, 5].some((i) => book(s, i).result === "Y"), "互斥題已判定");
                b.result = v === 9 ? "SPLIT" : "Y";
                if ([3, 4, 5].includes(v))
                    for (const i of [3, 4, 5])
                        if (v !== i)
                            book(s, i).result = "N";
            }
        }
    }
    else if (act === "fee") {
        s.fee = v;
        s.generation++;
    }
    else if (act === "free")
        s.free = !s.free;
    else if (act === "enabled") {
        s.enabled = !s.enabled;
        s.generation++;
    }
    else if (act === "missing") {
        const r = s.receipts[v];
        check(!s.closed && r?.received && r.posted, "無已入帳費用");
        s.income -= r.posted;
        r.posted = 0;
        r.received = 0;
        s.cases.push({
            id: "C-" + (s.cases.length + 1),
            owner: "財務",
            reason,
            status: "待核對",
            evidence: "",
            receipt: v,
        });
    }
    else if (act === "restore") {
        const r = s.receipts[v], c = s.cases.find((c) => c.receipt === v && c.status !== "已關閉");
        check(r && c && !r.received, "回執已核對");
        r.received = r.expected;
        r.posted = r.received;
        s.income += r.posted;
        c.evidence = reason;
        c.status = "待覆核";
    }
    else if (act === "case")
        s.cases.push({ id: "C-" + (s.cases.length + 1), owner: "—", reason, evidence: "", status: "待查" });
    else if (["assign", "close", "reopen", "evidence"].includes(act)) {
        const c = s.cases[v];
        check(c, "案件不存在");
        if (act === "assign") {
            c.owner = a.id;
            c.status = "處理中";
        }
        if (act === "evidence") {
            c.evidence = reason;
            c.status = "待覆核";
        }
        if (act === "close") {
            if (c.receipt !== undefined)
                check(s.receipts[c.receipt]?.received, "缺少回執");
            check(c.evidence && c.status === "待覆核", "缺少證據");
            c.status = "已關閉";
        }
        if (act === "reopen") {
            c.status = "重開";
            c.evidence = "";
        }
    }
    else if (act === "statement") {
        check(!s.cases.some((c) => c.status !== "已關閉") && !s.closed, "尚有未結案件或已關帳");
        s.closed = true;
    }
    else if (act === "reverse") {
        check(s.closed && s.income + s.adjustment > 0, "無可沖回費用");
        s.round++;
        s.adjustment = -s.income;
        s.closed = false;
        s.cases.push({
            id: "C-" + (s.cases.length + 1),
            owner: "財務",
            reason,
            status: "重開",
            evidence: "",
        });
    }
    else if (act === "campaign")
        s.campaign = !s.campaign;
    else if (act === "sample")
        s.metrics = s.metrics.length
            ? []
            : Array.from({ length: 100 }, (_, i) => i < 3 ? "both" : i < 20 ? "pick" : i < 25 ? "fill" : "none");
    else if (act === "award" || act === "message") {
        check(s.campaign, "活動已停用");
        const week = Math.floor(s.now / 604800) + 1;
        for (const user of Object.values(s.accounts)) {
            const revision = new Map(user.picks.filter((p) => Math.floor(p.at / 604800) + 1 === week).map((p) => [p.m, p]));
            if (act === "award" &&
                [...revision.values()].filter((p) => p.side !== "-" && p.rule === book(s, p.m).rule).length >=
                    3 &&
                !user.badges.includes("W" + week))
                user.badges.push("W" + week);
            if (act === "message" && user.alerts)
                for (const p of revision.values()) {
                    const r = book(s, p.m).result, msg = "M" + p.m + " · " + r;
                    if (p.side !== "-" && r && r !== "DISPUTED" && !user.notifications.includes(msg))
                        user.notifications.push(msg);
                }
        }
    }
    s.audit.push(`v${s.version} → ${s.version + 1} · ${a.id} / ${a.role} · ${requested} → ${act} #${v} · ${reason} · ${before} → ${JSON.stringify([s.featured, s.fee, s.enabled, s.free, s.closed, s.income, s.adjustment, s.pending, s.books[v - 1]?.mode])}`);
}
