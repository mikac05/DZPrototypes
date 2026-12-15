import { money } from "../../mocks/route-v2.js";
export function overview(s) {
    const a = Object.values(s.accounts);
    const recent = a.flatMap((u) => u.picks).filter((p) => s.now - p.at <= 86400);
    const delta = recent.filter((p) => s.now - p.at <= 43200).length -
        recent.filter((p) => s.now - p.at > 43200).length;
    const notional = a.flatMap((u) => u.orders).reduce((t, o) => t + o.principal, 0);
    const oldest = Math.max(0, ...a.filter((u) => u.transit).map((u) => s.now - u.sentAt));
    return ('<div class="grid">' +
        [
            [15, "未結案件", s.cases.filter((c) => c.status !== "已關閉").length],
            [4, "行情異常", s.books.filter((b) => b.mode !== "open" || s.now - b.at > 10).length],
            [6, "轉帳在途", money(a.reduce((t, u) => t + u.transit, 0)) + " U"],
            [7, "委託未明", a.flatMap((u) => u.orders).filter((o) => o.state === "UNKNOWN").length],
            [14, "待覆核", Number(!!s.pending)],
            [6, "最久在途", oldest + " s"],
            [12, "有效成交名目", money(notional) + " U"],
            [11, "前後各 12h 預測差", delta],
            [12, "平台費", money(s.income + s.adjustment) + " U"],
        ]
            .map(([id, label, n]) => `<button class="card" data-act="nav" data-m="${id}">${label}<span class="metric">${n}</span></button>`)
            .join("") +
        "</div>");
}
