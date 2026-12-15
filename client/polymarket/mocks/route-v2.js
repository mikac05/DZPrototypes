// Synthetic only. Amounts are integer cents, timestamps in simulated seconds.
export const markets = [
    ["海港隊會在 90 分鐘內獲勝嗎？", "Will Harbour win in 90 minutes?", "sports", 60, 62, 3600],
    ["總進球大於 2.5？", "Over 2.5 goals?", "sports", 44, 46, 3600],
    ["晨光會拿下最佳影片嗎？", "Will Daybreak win best picture?", "entertainment", 41, 43, 86400],
    ["深藍會拿下最佳影片嗎？", "Will Deep Blue win best picture?", "entertainment", 30, 32, 86400],
    ["其他影片獲獎？", "Another film wins?", "entertainment", 26, 28, 86400],
    ["首週下載達百萬次嗎？", "At least 1M downloads in week one?", "crypto", 72, 74, 604800],
    ["音樂節會宣布加場嗎？", "Will the festival add a show?", "entertainment", 34, 36, 7200],
    ["音樂節會更換場地嗎？", "Will the festival move?", "entertainment", 45, 47, 7200],
    ["全明星主隊勝？", "Will the home team win?", "sports", 51, 53, 5400],
    ["月底前發售嗎？", "Release by month end?", "rates", 0, 0, 2592000],
];
export const events = [[1, 2], [3, 4, 5], [6], [7, 8], [9], [10]];
export const market = (id) => {
    const m = markets[id - 1];
    if (!m)
        throw Error("MARKET");
    return m;
};
export const money = (n) => (n / 100).toFixed(2);
const account = (linked) => ({
    cash: 10000,
    available: linked ? 15000 : 0,
    linked,
    auth: 0,
    held: 0,
    sentAt: 0,
    pendingKey: "",
    transit: 0,
    picks: [],
    watch: [],
    orders: [],
    lots: {},
    log: [],
    alerts: false,
    badges: [],
    notifications: [],
});
export function seed(site) {
    return {
        site,
        generation: 0,
        version: 0,
        now: 0,
        featured: site === "A" ? 1 : 3,
        enabled: true,
        free: true,
        campaign: true,
        fee: 50,
        accounts: { alpha: account(false), beta: account(true) },
        books: markets.map((m, i) => ({
            ask: Number(m[4]),
            bid: Number(m[3]),
            seq: 81,
            at: 0,
            rule: 3,
            mode: i === 7 ? "unmapped" : "open",
            result: "",
            paid: false,
        })),
        seen: {},
        audit: [],
        cases: [],
        pending: null,
        receipts: [],
        income: 0,
        adjustment: 0,
        closed: false,
        round: 0,
        metrics: [],
    };
}
export const book = (s, m) => {
    market(m);
    return s.books[m - 1];
};
export const ref = (s, m) => {
    const b = book(s, m);
    return b.ask && b.bid ? (b.ask + b.bid) / 2 : 0;
};
export function check(ok, code) {
    if (!ok)
        throw Error(code);
}
export function fees(price, qty, bps) {
    const principal = price * qty, marketFee = Math.round((principal * (100 - price)) / 2000), builderFee = Math.round((principal * bps) / 10000);
    return { principal, marketFee, builderFee, total: principal + marketFee + builderFee };
}
export function pick(s, u, m, side) {
    check(s.free && s.now < market(m)[5] && !book(s, m).result, "CLOSED");
    s.accounts[u].picks.push({ m, side, at: s.now, rule: book(s, m).rule, ref: ref(s, m) });
}
export function once(s, key, body, apply) {
    check(/^[a-z0-9-]{1,90}$/i.test(key), "KEY");
    const digest = JSON.stringify(body);
    if (Object.hasOwn(s.seen, key)) {
        check(s.seen[key] === digest, "CONFLICT 409");
        return;
    }
    apply();
    s.seen[key] = digest;
}
export function evolve(s, expected, change) {
    check(expected === s.version, "VERSION_CONFLICT 409");
    const next = structuredClone(s);
    change(next);
    for (const a of Object.values(next.accounts))
        for (const v of [a.cash, a.available, a.held, a.transit])
            check(Number.isSafeInteger(v) && v >= 0, "BALANCE");
    next.version++;
    return next;
}
// One origin-wide exclusive writer. Notifications never carry authoritative state.
const prefix = "ngss3.pm.route-v2.";
export function read(site) {
    check(["A", "B"].includes(site), "SITE");
    const raw = localStorage.getItem(prefix + site);
    if (!raw)
        return seed(site);
    const state = JSON.parse(raw);
    check(state.site === site &&
        Number.isInteger(state.version) &&
        state.accounts?.beta &&
        state.books?.length === 10, "SNAPSHOT");
    return state;
}
export async function write(site, version, change) {
    check(navigator.locks, "READ_ONLY");
    return navigator.locks.request(prefix + site, () => {
        const next = evolve(read(site), version, change);
        localStorage.setItem(prefix + site, JSON.stringify(next));
        return next;
    });
}
