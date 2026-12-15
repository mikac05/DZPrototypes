import { book, market, check, fees, once } from "../mocks/route-v2.js";
function recordFee(s, id, fee) {
    s.receipts.push({ id, expected: fee, received: fee, posted: fee, at: s.now });
    s.income += fee;
    if (s.closed)
        s.closed = false;
}
export function quote(s, u, m, side, input, sell = false, limit = 0, ttl = 0) {
    const b = book(s, m), a = s.accounts[u];
    check(a.linked, "LINK");
    check(Number.isSafeInteger(input) && input > 0, "AMOUNT");
    check(s.enabled && b.mode === "open" && !b.result && s.now < market(m)[5] && s.now - b.at <= 10, "QUOTE_CHANGED");
    const top = side === "Y" ? (sell ? b.bid : b.ask) : 100 - (sell ? b.ask : b.bid);
    check(b.ask && top && top < 100, "NO_DEPTH");
    check(Number.isInteger(limit) && limit >= 0 && limit < 100, "PRICE");
    const price = limit || top;
    const amount = (qty) => {
        const q2 = !limit && !sell && side === "Y" && m === 1 ? Math.max(0, qty - 100) : 0;
        const f = fees(price, qty - q2, s.fee), g = fees(price + 2, q2, s.fee);
        const principal = f.principal + g.principal, marketFee = f.marketFee + g.marketFee, builderFee = f.builderFee + g.builderFee;
        return {
            principal,
            marketFee,
            builderFee,
            total: principal + (sell ? -1 : 1) * (marketFee + builderFee),
            worst: q2 ? price + 2 : price,
        };
    };
    let qty = input;
    if (!sell && !limit) {
        qty = 0;
        while (qty < 151 && amount(qty + 1).total <= input)
            qty++;
    }
    const max = m === 1 && side === "Y" && !sell ? 150 : 100;
    check(qty > 0 && qty < 1000000, "SIZE");
    check(limit || qty <= max, "DEPTH " + max);
    const costs = amount(qty);
    check(sell ? (a.lots[m + side]?.qty || 0) >= qty : a.available >= costs.total, "BALANCE");
    check(!sell || !limit, "SELL_FOK");
    return {
        site: s.site,
        u,
        m,
        side,
        input,
        sell,
        limit,
        ttl,
        price,
        qty,
        ...costs,
        seq: b.seq,
        rule: b.rule,
        fee: s.fee,
        version: s.generation,
        auth: a.auth,
        expires: s.now + 5,
    };
}
export function sign(s, q, key, unknown = false) {
    once(s, key, q, () => {
        check(!unknown || (!q.sell && !q.limit && q.price === q.worst), "UNKNOWN_MODE");
        check(q.site === s.site && q.version === s.generation && s.now < q.expires, "QUOTE_CHANGED");
        const current = quote(s, q.u, q.m, q.side, q.input, q.sell, q.limit, q.ttl);
        check(JSON.stringify({ ...current, expires: q.expires }) === JSON.stringify(q) &&
            q.expires <= current.expires, "QUOTE_CHANGED");
        const a = s.accounts[q.u];
        const o = {
            levels: {},
            principal: 0,
            fee: s.fee,
            key,
            m: q.m,
            side: q.side,
            qty: q.qty,
            price: q.price,
            filled: 0,
            held: q.sell ? 0 : q.total,
            state: unknown ? "UNKNOWN" : q.limit ? "OPEN" : "FILLED",
            fills: [],
            sell: q.sell,
            until: q.ttl ? s.now + q.ttl : 0,
        };
        a.orders.push(o);
        a.available -= o.held;
        a.held += o.held;
        if (!q.limit && !unknown) {
            const k = q.m + q.side, lot = (a.lots[k] ??= { qty: 0, cost: 0 });
            if (q.sell) {
                const cost = Math.round((lot.cost * q.qty) / lot.qty);
                lot.qty -= q.qty;
                lot.cost -= cost;
                a.available += q.total;
                a.log.push("P/L " + ((q.total - cost) / 100).toFixed(2));
            }
            else {
                lot.qty += q.qty;
                lot.cost += q.total;
                a.held -= o.held;
                o.held = 0;
            }
            o.principal = q.principal;
            o.filled = q.qty;
            o.fills.push(key + "-1");
            if (q.price !== q.worst)
                o.fills.push(key + "-2");
            recordFee(s, key, q.builderFee);
        }
        a.log.push(key + " " + o.state + " " + (q.total / 100).toFixed(2));
    });
}
export function settle(s, u, key, trade, qty, cancel = false, fillPrice) {
    const a = s.accounts[u], o = a.orders.find((v) => v.key === key);
    check(o, "ORDER");
    const price = fillPrice ?? o.price;
    check(Number.isSafeInteger(qty) && (qty > 0 || cancel), "SIZE");
    if (qty)
        once(s, "fill-" + u + "-" + key + "-" + trade, { qty, price }, () => {
            check(["UNKNOWN", "OPEN", "PARTIAL"].includes(o.state) && o.filled + qty <= o.qty, "ORDER");
            check(Number.isInteger(price) && price > 0 && price <= o.price, "PRICE");
            const prior = o.levels[price] ?? 0, first = fees(price, prior, o.fee), last = fees(price, prior + qty, o.fee);
            const cost = last.total - first.total;
            check(o.held >= cost, "HOLD");
            const lot = (a.lots[o.m + o.side] ??= { qty: 0, cost: 0 });
            lot.qty += qty;
            lot.cost += cost;
            o.filled += qty;
            o.fills.push(trade);
            o.levels[price] = prior + qty;
            o.principal += price * qty;
            o.held -= cost;
            a.held -= cost;
            recordFee(s, key + "-" + trade, last.builderFee - first.builderFee);
            o.state = o.filled === o.qty ? "FILLED" : "PARTIAL";
            if (o.state === "FILLED") {
                a.available += o.held;
                a.held -= o.held;
                o.held = 0;
            }
            a.log.push(key + " " + o.state + " " + o.filled + "/" + o.qty);
        });
    if (cancel)
        once(s, "cancel-" + u + "-" + key, { filled: o.filled }, () => {
            check(["OPEN", "PARTIAL", "FILLED"].includes(o.state), "ORDER");
            if (o.state === "FILLED")
                return;
            o.state = "CANCELED";
            a.available += o.held;
            a.held -= o.held;
            o.held = 0;
            a.log.push(key + " CANCELED " + (o.qty - o.filled));
        });
}
export function advance(s, seconds) {
    s.now += seconds;
    for (const a of Object.values(s.accounts))
        for (const o of a.orders) {
            if ((o.state === "OPEN" || o.state === "PARTIAL") &&
                s.now >= Math.min(o.until || Infinity, market(o.m)[5])) {
                a.available += o.held;
                a.held -= o.held;
                o.held = 0;
                o.state = "EXPIRED";
                a.log.push(o.key + " EXPIRED");
            }
        }
}
export function transfer(s, u, amount, out, key) {
    const a = s.accounts[u];
    once(s, key, { u, amount, out }, () => {
        check(a.linked && !a.transit && Number.isSafeInteger(amount) && amount > 30, "TRANSFER");
        check((out ? a.available : a.cash) >= amount, "BALANCE");
        if (out)
            a.available -= amount;
        else
            a.cash -= amount;
        a.sentAt = s.now;
        a.pendingKey = key;
        a.transit = amount;
        a.log.push(key + " UNKNOWN " + (out ? "OUT" : "IN"));
    });
}
export function receipt(s, u, key, returned = false) {
    const a = s.accounts[u];
    once(s, "receipt-" + key, { u, returned }, () => {
        const pending = a.log.find((v) => v.startsWith(key + " UNKNOWN "));
        check(pending && key === a.pendingKey && a.transit, "EVIDENCE_REQUIRED");
        const out = pending.endsWith("OUT"), net = a.transit - (returned ? 0 : 30);
        if (out !== returned)
            a.cash += net;
        else
            a.available += net;
        a.pendingKey = "";
        a.transit = 0;
        a.log.push(key + (returned ? " RETURNED " : " CREDITED ") + (net / 100).toFixed(2));
    });
}
export function redeem(s, u, m, side) {
    const a = s.accounts[u], lot = a.lots[m + side], r = book(s, m).result;
    check(["Y", "N", "SPLIT"].includes(r) && lot?.qty, "NOT_FINAL");
    const value = lot.qty * (r === "SPLIT" ? 50 : r === side ? 100 : 0);
    a.available += value;
    lot.qty = 0;
    lot.cost = 0;
    a.log.push("M" + m + " REDEEM " + (value / 100).toFixed(2));
}
