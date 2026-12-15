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
] as const;
export const events = [[1, 2], [3, 4, 5], [6], [7, 8], [9], [10]];
export const market = (id: number) => {
  const m = markets[id - 1];
  if (!m) throw Error("MARKET");
  return m;
};
export const money = (n: number) => (n / 100).toFixed(2);
export type Side = "Y" | "N";
export type Role = "player" | "editor" | "ops" | "finance" | "support" | "reviewer" | "admin";
export type Actor = { id: string; role: Role };
type PickRow = { m: number; side: Side | "-"; at: number; rule: number; ref: number };
type Order = {
  levels: Record<number, number>;
  principal: number;
  key: string;
  m: number;
  side: Side;
  qty: number;
  price: number;
  filled: number;
  held: number;
  state: string;
  fills: string[];
  sell: boolean;
  fee: number;
  until: number;
};
type Account = {
  cash: number;
  available: number;
  linked: boolean;
  auth: number;
  held: number;
  sentAt: number;
  pendingKey: string;
  transit: number;
  picks: PickRow[];
  watch: number[];
  orders: Order[];
  lots: Record<string, { qty: number; cost: number }>;
  log: string[];
  alerts: boolean;
  badges: string[];
  notifications: string[];
};
const account = (linked: boolean): Account => ({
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
export function seed(site: string) {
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
    seen: {} as Record<string, string>,
    audit: [] as string[],
    cases: [] as {
      id: string;
      owner: string;
      reason: string;
      status: string;
      evidence: string;
      receipt?: number;
    }[],
    pending: null as null | { by: string; action: string; value: number; reason: string },
    receipts: [] as { id: string; expected: number; received: number; posted: number; at: number }[],
    income: 0,
    adjustment: 0,
    closed: false,
    round: 0,
    metrics: [] as string[],
  };
}
export type State = ReturnType<typeof seed>;
export type User = keyof State["accounts"];
export const book = (s: State, m: number) => {
  market(m);
  return s.books[m - 1]!;
};
export const ref = (s: State, m: number) => {
  const b = book(s, m);
  return b.ask && b.bid ? (b.ask + b.bid) / 2 : 0;
};
export function check(ok: unknown, code: string): asserts ok {
  if (!ok) throw Error(code);
}
export function fees(price: number, qty: number, bps: number) {
  const principal = price * qty,
    marketFee = Math.round((principal * (100 - price)) / 2000),
    builderFee = Math.round((principal * bps) / 10000);
  return { principal, marketFee, builderFee, total: principal + marketFee + builderFee };
}
export function pick(s: State, u: User, m: number, side: PickRow["side"]) {
  check(s.free && s.now < market(m)[5] && !book(s, m).result, "CLOSED");
  s.accounts[u].picks.push({ m, side, at: s.now, rule: book(s, m).rule, ref: ref(s, m) });
}
export function once(s: State, key: string, body: unknown, apply: () => void) {
  check(/^[a-z0-9-]{1,90}$/i.test(key), "KEY");
  const digest = JSON.stringify(body);
  if (Object.hasOwn(s.seen, key)) {
    check(s.seen[key] === digest, "CONFLICT 409");
    return;
  }
  apply();
  s.seen[key] = digest;
}
export function evolve(s: State, expected: number, change: (next: State) => void) {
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
export function read(site: string): State {
  check(["A", "B"].includes(site), "SITE");
  const raw = localStorage.getItem(prefix + site);
  if (!raw) return seed(site);
  const state = JSON.parse(raw);
  check(
    state.site === site &&
      Number.isInteger(state.version) &&
      state.accounts?.beta &&
      state.books?.length === 10,
    "SNAPSHOT",
  );
  return state;
}
export async function write(site: string, version: number, change: (s: State) => void) {
  check(navigator.locks, "READ_ONLY");
  return navigator.locks.request(prefix + site, () => {
    const next = evolve(read(site), version, change);
    localStorage.setItem(prefix + site, JSON.stringify(next));
    return next;
  });
}
