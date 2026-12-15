import { money } from "../../mocks/route-v2.js";
const esc = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const mask = (id) => esc(id.slice(0, 1) + "***" + id.slice(-1));
export function accounts(s, page) {
    const rows = Object.entries(s.accounts).flatMap(([id, a]) => page === 5
        ? [
            [
                mask(id),
                money(a.cash),
                money(a.available),
                money(a.held),
                money(a.transit),
                a.linked ? "已連結" : "未連結",
            ],
        ]
        : page === 6
            ? [
                [
                    mask(id),
                    a.pendingKey ? mask(a.pendingKey) : "—",
                    money(a.transit),
                    a.transit ? "待查證" : "無在途款項",
                    a.log
                        .filter((x) => /UNKNOWN|CREDITED|RETURNED/.test(x))
                        .map((x) => esc(x.slice(x.indexOf(" "))))
                        .join("<br>"),
                ],
            ]
            : a.orders.map((o) => [
                mask(id),
                mask(o.key),
                "M" + o.m,
                esc(o.state),
                o.filled + "/" + o.qty,
                money(o.held),
                o.fills.map(mask).join(" · "),
            ]));
    const headings = page === 5
        ? "會員 主錢包 交易可用 保留 在途 授權"
        : page === 6
            ? "會員 追蹤碼 在途 狀態 歷程"
            : "會員 委託 盤口 狀態 已成/總量 保留 成交";
    return `<table><thead><tr>${headings
        .split(" ")
        .map((x) => "<th>" + x + "</th>")
        .join("")}</tr></thead><tbody>${rows.map((row) => "<tr><td>" + row.join("</td><td>") + "</td></tr>").join("")}</tbody></table>${rows.length ? "" : "尚無紀錄"}`;
}
