// Synthetic accounts, integer micro-units of the site currency, prices in percent of the face value. No remote calls.
export const U = 1000000,
  // Every amount is in the site's own currency, never converted. face = what one correct share pays (R1228.2).
  // lang = the only language question text comes in. listed = questions on show at the start; seeded = with demo offers.
  // RULE is not a site: it is the 1-per-share arithmetic the trading rules, the lab and the engine tests are written in.
  SITES = {
    A: { currency: "INR", face: 10, zone: "Asia/Taipei", lang: "zh-TW", listed: [0, 1, 2], seeded: true },
    B: { currency: "IDR", face: 1000, zone: "America/New_York", lang: "en", listed: [3] },
    C: { currency: "INR", face: 10, zone: "Asia/Kolkata", lang: "en", listed: [0, 1, 2], seeded: true },
    RULE: { currency: "U", face: 1, zone: "Asia/Taipei", lang: "zh-TW", listed: [0, 1, 2], seeded: true },
  },
  siteId = (v) => (v !== "RULE" && Object.hasOwn(SITES, v) ? v : "A"),
  siteUnit = (s) => SITES[s.site] || SITES.A,
  currencyOf = (s) => siteUnit(s).currency,
  // Screens show the currency symbol in front of the amount, after any sign: −₹30.00 (R1228.6).
  SYMBOL = { INR: "₹", IDR: "Rp" },
  symbolOf = (s) => SYMBOL[currencyOf(s)] ?? currencyOf(s),
  withSymbol = (amount, s) => SYMBOL[currencyOf(s)] ? String(amount).replace(/^([+−-]|< )?/, (sign) => sign + symbolOf(s)) : `${amount} ${currencyOf(s)}`,
  // Quick buy amounts follow the face value of the question; there is nothing to set (R1228.6).
  quickAmounts = (face) => [10, 50, 100, 200].map((n) => n * face),
  // Takes a market, or anything that carries its face value: terms, an order or a fill.
  faceOf = (x) => (x?.terms ?? x)?.face ?? 1,
  amountOf = (p, q, x) => p * 10000 * faceOf(x) * q,
  termsOf = (cfg) => ({ model: cfg.feeModel, k: cfg.feeK, r: cfg.feeR, face: cfg.faceValue ?? 1 }),
  // Fee terms and the face value are fixed when a market is first listed (13.11). Missing terms mean the demo default.
  TERMS = { model: "curve", k: 0.04, r: 0.02, face: 1 },
  // Fees are computed to 8 decimals. Money only moves in wallet units of 0.0001 U (R1228.1).
  WALLET_UNIT = 100,
  to8 = (n) => +n.toFixed(2),
  walletUnits = (n) => +(n / WALLET_UNIT).toFixed(4),
  toWallet = (n) => Math.round(walletUnits(n)) * WALLET_UNIT,
  exactFee = (p, q, t = TERMS) =>
    to8(faceOf(t) * (t.model === "fixed" ? t.r * 10000 * p * q : t.k * 100 * p * (100 - p) * q)),
  fee = (p, q, t) => toWallet(exactFee(p, q, t)),
  // The curve peaks at 0.50, a fixed rate peaks at the limit. Order charges round up.
  peakBuyFee = (p, q, t = TERMS) => Math.ceil(walletUnits(exactFee(t.model === "fixed" ? p : Math.min(p, 50), q, t))) * WALLET_UNIT,
  peakBuyFreeze = (p, q, t) => amountOf(p, q, t) + peakBuyFee(p, q, t);
export const catalog = [
  [
    "體育",
    "足球",
    "港灣盃決賽",
    "藍隊會贏得冠軍嗎？",
    "Will Blue win the cup?",
    "2027-01-01T22:00:00+08:00",
    0,
  ],
  [
    "體育",
    "足球",
    "港灣盃決賽",
    "全場會有至少三球嗎？",
    "At least three goals?",
    "2027-01-01T22:00:00+08:00",
    1,
  ],
  [
    "娛樂",
    "電影",
    "城市影展",
    "晨光會拿下最佳影片嗎？",
    "Will Daybreak win Best Picture?",
    "2027-01-02T00:30:00+08:00",
    1,
  ],
  [
    "科技",
    "應用",
    "年度榜單",
    "首週下載量會達百萬嗎？",
    "One million downloads in week one?",
    "2027-01-04T01:00:00Z",
    0,
  ],
  [
    "體育",
    "足球",
    "春季聯賽",
    "開幕戰會平手嗎？",
    "Opening game draw?",
    null,
    0,
  ],
  [
    "娛樂",
    "音樂",
    "年度單曲",
    "新歌會登頂嗎？",
    "Will the new single rank first?",
    "2027-01-04T15:00:00Z",
    1,
  ],
  [
    "體育",
    "足球",
    "冬季盃",
    "白隊會晉級嗎？",
    "Will White advance?",
    "2027-01-03T18:00:00+09:00",
    0,
  ],
].map(([group, sub, event, title, en, endDate, w], i) => ({
  eventId: i < 2 ? "cup" : "event-" + i,
  group,
  sub,
  event,
  title,
  en,
  endDate,
  options: ["YES", "NO"].map((outcome, d) => ({
    outcome,
    id: i + "-" + (i === 5 ? 0 : d),
  })),
  result: i + "-" + w,
  special: i === 6,
}));
// A tenant may list the revised question as a separate market (2.3). Its entry is saved with the site state.
const BASE = catalog.length;
export function syncCatalog(s) {
  catalog.length = BASE;
  catalog.push(...(s?.extraCatalog || []));
  return s;
}
export function block(c) {
  if (!c.endDate) return "缺結束時間";
  if (
    !/(Z|[+-]\d\d:\d\d)$/.test(c.endDate) ||
    !Number.isFinite(Date.parse(c.endDate))
  )
    return "時間格式待查";
  if (c.special) return "特殊事件另傳";
  if (
    c.options.length !== 2 ||
    new Set(c.options.map((x) => x.id)).size !== 2 ||
    c.options.some((x) => !x.id || !x.outcome)
  )
    return "選項待核對";
  return "";
}
export const now0 = Date.parse("2027-01-01T12:00:00Z");
export function initial(site = "A") {
  const { currency, face, zone, listed, seeded } = SITES[site], opening = 1000 * face * U;
  const s = {
    site, currency, opening, cases: [],
    now: now0,
    zone,
    seq: 0,
    cash: [opening, opening, opening, opening],
    ledger: [],
    fees: 0,
    log: [],
    ms: catalog.slice(0, BASE).map((c, i) => ({
      id: i,
      optionMap: structuredClone(c.options),
      question: c.title,
      on: !block(c) && listed.includes(i),
      pos: Array.from({ length: 4 }, () => [0, 0]),
      pot: 0,
      orders: [],
      fills: [],
      visible: !block(c) && listed.includes(i),
      paused:false, hold:false, source:sourceFor(c,i),
      participantSource:"member", fundingAccount:null, poolId:null, poolVersion:null,
      paid: null,
      sync: 0,
    })),
  };
  if (face !== 1) for (const m of s.ms) if (m.on) m.terms = { ...TERMS, face };
  if (seeded) {
    // A separate demo participant provides real, cancellable depth.
    order(s, 0, 2, 1, false, 40, 100);
    order(s, 0, 2, 0, false, 55, 80);
    order(s, 1, 2, 0, false, 63, 50);
    order(s, 1, 2, 1, false, 32, 90);
  }
  return s;
}
// These fixtures represent one validated supplier mapping, not actual vendor fields.
function sourceFor(c, i) {
  const end = c.endDate ? Date.parse(c.endDate) : null;
  return {
    revision: 1, receivedAt: now0, enabled: true, closed: false,
    ongoing: false, featured: i === 0, fresh: true,
    start: i === 3 ? now0 + 3600000 : now0 - 3600000,
    eventStart: end && end - 3600000, eventEnd: end, officialEnd: end,
    tradeClose: i === 2 ? end - 1800000 : end,
    allowEndFallback: true, allowInPlay: true, voidAllowed: true,
  };
}

export function closeAt(s,m) {
  const a=m.source, ceiling=a.officialEnd;
  if (!Number.isFinite(ceiling)) return null;
  const end=a.tradeClose ?? (a.allowEndFallback ? ceiling : null);
  if (!Number.isFinite(end)) return null;
  if (!a.allowInPlay && !Number.isFinite(a.eventStart)) return null;
  return Math.min(end,ceiling,a.allowInPlay ? Infinity : a.eventStart);
}
export const closed = (s,m) => {
  const t=closeAt(s,m);
  return t !== null && s.now>=t;
};
function sourceIssue(s,m) {
  const a=m.source, end=closeAt(s,m);
  if (block(catalog[m.id]) || !validMap(m,catalog[m.id])) return "來源規則待核對";
  if (!a.fresh) return "來源更新中斷";
  if (a.closed===true) return a.ongoing===true ? "來源狀態衝突" : "來源已關閉";
  if (a.enabled===false) return "來源已停用";
  if (a.closed!==false || a.enabled!==true) return "來源狀態待確認";
  if (a.earlyResult) return "提前收到結果";
  if (end===null || !Number.isFinite(a.start)) return "交易時間待確認";
  if (a.start>=end || a.tradeClose>a.officialEnd) return "交易時間衝突";
  if (!a.allowInPlay && a.ongoing!==false) return "賽前交易已停止";
  return "";
}
// "held": no longer listed, but members still hold shares. No trading; the shares wait for settlement (D1).
export function marketGate(s,m) {
  const {start,officialEnd}=m.source, close=closeAt(s,m);
  const listed=!!(m.on && m.visible);
  const issue=sourceIssue(s,m), hold=m.paused || m.hold;
  const code=m.paid ? "settled" : !m.on && !m.fills.length ? "off" : closed(s,m) ? "pending" : !m.on ? "off"
    : hold ? "paused" : issue ? "unverified" : !listed ? "held" : s.now<start ? "preopen" : "open";
  return {code,listed,start,close,officialEnd,issue};
}

export function setHold(s,m,value) {
  if(m.paid || closed(s,m)) throw Error("已截止，不能切換停盤狀態");
  if(!value && sourceIssue(s,m)) throw Error(sourceIssue(s,m));
  if(value) cancelOrders(s,m,()=>true,"halt");
  m.hold=!!value;
  m.paused=!!value;
}
export function setDisplay(s,m,on) {
  if (m.paid || closed(s,m)) throw Error("已截止，不可變更展示");
  if (on) {
    if (m.source.enabled!==true || m.source.closed!==false || !m.source.fresh ||
        closeAt(s,m)===null || block(catalog[m.id]) || !validMap(m,catalog[m.id]))
      throw Error("來源或時間待核對");
    const cfg=s.ops?.cfg;
    if(!m.terms && !m.wasShown && !m.fills.length && (cfg || siteUnit(s).face!==1)) m.terms=cfg ? termsOf(cfg) : {...TERMS,face:siteUnit(s).face};
    m.wasShown=true;
    m.on=true;
    m.visible=true;
  } else {
    if(m.on)m.wasShown=true;
    cancelOrders(s,m,()=>true,"hidden");
    m.visible=false;
    m.on=m.pot>0;
    for(const sc of s.ops?.schedules||[]) if(sc.status==="pending" && sc.marketIds.includes(m.id)){
      sc.marketIds=sc.marketIds.filter(id=>id!==m.id);
      if(!sc.marketIds.length) sc.status="cancelled";
    }
  }
}

// Demo only: adds a synthetic question to the example.
export function addQuestion(s,m,title) {
  const id=s.ms.length, c=structuredClone(catalog[m.id]);
  c.title=title.zh; c.en=title.en;
  c.options=c.options.map((o,d)=>({...o,id:id+"-"+d}));
  c.result=id+"-"+["YES","NO"].indexOf(catalog[m.id].options.find(o=>o.id===catalog[m.id].result)?.outcome);
  (s.extraCatalog ??= []).push(c);
  catalog.push(c);
  s.ms.push({id,optionMap:structuredClone(c.options),question:c.title,on:false,visible:false,
    pos:s.cash.map(()=>[0,0]),pot:0,orders:[],fills:[],paused:false,hold:false,
    source:{...structuredClone(m.source),revision:1,receivedAt:s.now},
    participantSource:"member",fundingAccount:null,poolId:null,poolVersion:null,paid:null,sync:s.now});
  return id;
}

// Changes from older provider snapshots never undo a safety hold or reopen a market.
export function updateSource(s,m,patch,revision) {
  if (m.paid || !Number.isSafeInteger(revision) || revision<=m.source.revision) return false;
  const wasClosed=closed(s,m), old=closeAt(s,m);
  const next={...m.source,...patch,revision,receivedAt:s.now};
  const newClose=closeAt(s,{...m,source:next});
  if(wasClosed && (newClose===null || newClose>old)) return false;
  const extension=old!==null && newClose>old && (m.orders.length || m.fills.length);
  m.source=next;
  const delayedStart=s.now<next.start && (m.orders.length>0 || m.fills.length>0);
  if(extension || sourceIssue(s,m) || delayedStart || closed(s,m)){
    cancelOrders(s,m,()=>true,closed(s,m)?"closed":"source");
    if(m.on && !closed(s,m)) m.paused=m.hold=true;
  }
  return true;
}

// Interpret a datetime-local value in the site zone, rejecting DST gaps and repeated times.
export function localInstant(value,zone) {
  if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)) throw Error("請選擇完整時間");
  const naive=Date.parse(value+":00Z");
  if(!Number.isFinite(naive)) throw Error("日期無效");
  const fmt=new Intl.DateTimeFormat("sv-SE",{timeZone:zone,year:"numeric",month:"2-digit",
    day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
  const matches=[];
  for(let shift=-14*60;shift<=14*60;shift+=15){
    const candidate=naive+shift*60000;
    if(fmt.format(candidate).replace(" ","T")===value) matches.push(candidate);
  }
  if(matches.length!==1) throw Error("站點時間不存在或重複，請改選其他時間");
  return matches[0];
}
export function scheduleDisplay(s,ids,at) {
  s.ops ??= {};
  s.ops.schedules ??= [];
  const markets=[...new Set(ids)].map(i=>s.ms[i]);
  if(!Number.isSafeInteger(at)||at<=s.now||!markets.length) throw Error("請選擇未來的展示時間");
  for(const m of markets) {
    if(!m || m.on || block(catalog[m.id]) || at>=closeAt(s,m) || !m.source.fresh ||
       m.source.enabled!==true || m.source.closed!==false) throw Error("場次已展示、來源異常或預約時間超過交易截止");
    if(s.ops.schedules.some(sc=>sc.status==="pending" && sc.marketIds.includes(m.id))) throw Error("已有預約");
  }
  const sc={id:"S"+(++s.seq),runAt:at,createdAt:s.now,status:"pending",
    marketIds:markets.map(m=>m.id),terms:s.ops.cfg&&termsOf(s.ops.cfg),versions:Object.fromEntries(markets.map(m=>[m.id,m.source.revision]))};
  s.ops.schedules.unshift(sc);
  return sc;
}
export function runSchedules(s) {
  const out=[];
  for(const sc of s.ops?.schedules||[]){
    if(sc.status!=="pending" || s.now<sc.runAt) continue;
    sc.results=sc.marketIds.map(id=>{
      const m=s.ms[id];
      let reason="";
      if(m.on) reason="已展示";
      else if(closed(s,m)) reason="已截止";
      else if(m.source.revision!==sc.versions[id]) reason="來源異動，請重選";
      else if(m.hold || m.paused) reason="暫停中";
      else if(sourceIssue(s,m)) reason=sourceIssue(s,m);
      else {
        // Scheduling is publishing: fees come from that moment, not from the display time (13.11).
        const old=m.terms;
        if(sc.terms && !m.terms && !m.wasShown && !m.fills.length) m.terms={...sc.terms};
        try {publish(s,id,true)} catch {m.terms=old;reason="來源待核對"}
      }
      return {id,reason};
    });
    sc.status=sc.results.some(r=>r.reason)?"skipped":"executed";
    sc.executedAt=s.now;
    out.push(sc);
    s.ops.timeline ??= [];
    for (const r of sc.results) {
      s.ops.timeline.unshift({
        time: s.now,
        mid: r.id,
        source: "排程",
        text: r.reason ? `預約未執行：${r.reason}` : "預約展示已執行",
        ref: sc.id,
      });
    }
  }
  return out;
}
// The wallet is charged on submit (R1222.9), so its balance is simply what can still be spent.
export const available = (s, u) => s.cash[u];
export const orderCharge = (o) => (o.sell ? 0 : amountOf(o.p, o.q, o));
export const chargedOpen = (s, u) =>
  s.ms.flatMap((m) => m.orders).reduce((v, o) => v + (o.u === u ? orderCharge(o) : 0), 0);
export const orderNo = (s, n) => s.site + "-O" + n;
// Why money moved or an order ended. The code is stored, both pages show the words.
export const WHY = {
  fill: ["多扣金額退回", "Overcharge refunded"],
  ioc: ["未成交部分立即撤銷", "Unfilled part canceled"],
  user: ["會員撤單", "Canceled by member"],
  expired: ["掛單到期", "Order expired"],
  closed: ["交易截止", "Trading closed"],
  halt: ["停盤", "Trading halted"],
  hidden: ["關閉展示", "Market no longer listed"],
  source: ["來源異動停盤", "Halted by a source change"],
  limit: ["限額調低", "Limit lowered"],
  day: ["跨日後超過每日額度", "Over the new day's limit"],
  fee: ["作廢退手續費", "Fee refund on void"],
  win: ["正常結算", "Settlement"],
  void: ["作廢結算", "Void settlement"],
  adjust: ["更正補款", "Correction credited"],
  consent: ["會員同意返還", "Returned with your consent"],
};
// Every cancellation goes through here: refund once, unlock, and keep a record with its reason.
export function cancelOrders(s, m, test, why) {
  const gone = m.orders.filter(test);
  if (!gone.length) return gone;
  m.orders = m.orders.filter((o) => !gone.includes(o));
  for (const o of gone) endOrder(s, m, o, why, orderCharge(o));
  return gone;
}
function endOrder(s, m, o, why, refund) {
  if (refund) post(s, m, o.u, "退款", refund, orderNo(s, o.n), { why, order: o.n });
  (m.canceled ??= []).unshift({ n: o.n, u: o.u, d: o.d, sell: o.sell, p: o.p, q: o.q, qty0: o.qty0, face: faceOf(o), refund, why,
    time: why === "expired" ? o.exp : s.now });
}
export const free = (m, u, d) =>
  m.pos[u][d] -
  m.orders.reduce(
    (v, o) => v + (o.u === u && o.sell && o.d === d ? o.q : 0),
    0,
  );
// Confirmed same controller or beneficiary (04.3). Their resting orders are skipped, not cancelled.
const linked = (m, a, b) => (m.links || []).some((g) => g.includes(a) && g.includes(b));
export function depth(m, u, d, sell) {
  return m.orders
    .filter(
      (o) =>
        o.u !== u && !linked(m, o.u, u) && o.q && (o.d === d ? o.sell !== sell : !o.sell && !sell),
    )
    .map((o) => ({ o, p: o.d === d ? o.p : 100 - o.p }))
    .sort((a, b) => (sell ? b.p - a.p : a.p - b.p) || a.o.n - b.o.n);
}
// Wallet entry types: 下單, 退款, 賣出 (net of fee), 派付, 補派, 追回. YES and NO never cancel out (R1223.21).
export function post(s, m, u, type, delta, ref, extra = {}) {
  if (!delta) return;
  const before = s.cash[u];
  s.cash[u] += delta;
  s.ledger.unshift({ u, type, delta, before, after:s.cash[u], ref, time:s.now, market:m.id, ...extra });
}
function validMap(m,c) {
  return m.question === c.title && m.optionMap?.length===2 && new Set(m.optionMap.map(x=>x.id)).size===2 && m.optionMap.every(x =>
    c.options.some(o => o.id === x.id && o.outcome === x.outcome));
}
// A buyer's money left the wallet on submit, so only a seller is credited at the fill.
function transfer(s, m, o, q, p, cost, ref) {
  m.pos[o.u][o.d] += o.sell ? -q : q;
  if (o.sell) post(s,m,o.u,"賣出",amountOf(p, q, m) - cost,ref,{order:o.n});
  o.q -= q;
}
// cap: a quick buy is never charged more than its budget including the fee.
export function order(s, i, u, d, sell, p, q, ioc = false, cap = Infinity) {
  const m = s.ms[i];
  expireOrders(s);
  if (
    marketGate(s,m).code !== "open" ||
    closed(s, m) ||
    block(catalog[i]) ||
    ![0, 1, 2].includes(u) ||
    ![0, 1].includes(d) ||
    ![q, p].every(Number.isInteger) ||
    q < 1 ||
    q > 10000 ||
    p < 1 ||
    p > 99
  )
    throw Error("invalid");
  if (sell && free(m, u, d) < q)
    throw Error("balance");
  const charge = sell ? 0 : Math.min(peakBuyFreeze(p, q, m.terms), cap);
  if (charge > available(s, u)) throw Error("balance");
  let exact = 0;
  const a = { n: ++s.seq, u, d, sell, p, q, qty0: q, face: faceOf(m), time: s.now, exp: orderExpiry(s, m) },
    r = { q: 0, cost: 0, fees: 0, left: 0, charge, refund: 0 };
  post(s, m, u, "下單", -charge, orderNo(s, a.n), { order: a.n });
  for (const { o, p: v } of depth(m, u, d, sell)) {
    if (!a.q || (sell ? v < p : v > p)) break;
    const n = Math.min(o.q, a.q),
      // Round the running total of this order, then charge the difference (06.4).
      f = toWallet(exact = to8(exact + exactFee(v, n, m.terms))) - r.fees;
    if (o.d !== d) m.pot += amountOf(100, n, m);
    const ref = "F" + a.n + "-" + o.n;
    transfer(s, m, o, n, o.p, 0,ref);
    transfer(s, m, a, n, v, f,ref);
    s.fees += f;
    r.q += n;
    r.cost += amountOf(v, n, m);
    r.fees += f;
    m.fills.unshift({
      ref, makerOrder:o.n, revision:m.source.revision, source:"member", fundingAccount:null, poolId:null, poolVersion:null,
      maker: o.u,
      makerSide: o.d,
      makerSell: o.sell,
      taker: u,
      d,
      sell,
      p: v,
      q: n,
      face: faceOf(m),
      f,
      seq: a.n,
      time: s.now,
    });
  }
  m.orders = m.orders.filter((o) => o.q);
  if (a.q && !ioc) {
    m.orders.push(a);
    r.left = a.q;
  }
  // Give back what neither the fills nor the resting order needs.
  r.refund = sell ? 0 : charge - r.cost - r.fees - orderCharge({ ...a, q: r.left });
  if (r.refund < 0) throw Error("balance");
  const unfilled = a.q - r.left, back = !unfilled ? 0 : r.q ? Math.min(r.refund, amountOf(p, unfilled, m)) : r.refund;
  if (r.refund > back) post(s, m, u, "退款", r.refund - back, orderNo(s, a.n), { why: "fill", order: a.n });
  if (unfilled) endOrder(s, m, a, "ioc", back);
  return r;
}
export function publish(s,i,on,budget=0) {
  if(budget!==0) throw Error("首期未開放造市");
  setDisplay(s,s.ms[i],on);
}
// High-risk in-play markets: resting orders live m.riskMinutes, counted from the event start at the earliest (14.13).
export function orderExpiry(s,m) {
  if(!m.riskMinutes) return null;
  return Math.min(Math.max(s.now,m.source.eventStart||0)+m.riskMinutes*60000, closeAt(s,m)??Infinity);
}
export function expireOrders(s) {
  for(const m of s.ms) {
    cancelOrders(s,m,o=>o.exp && o.exp<=s.now,"expired");
  }
}
export function advance(s,time) {
  if(time<s.now || !Number.isFinite(time)) throw Error("time");
  s.now=time;
  expireOrders(s);
  for(const m of s.ms) {
    if(m.source.eventStart && time>=m.source.eventStart && !m.source.closed)
      m.source.ongoing=time<m.source.eventEnd;
    if(closed(s,m) || sourceIssue(s,m)) cancelOrders(s,m,()=>true,closed(s,m)?"closed":"source");
  }
  return runSchedules(s);
}
function credit(s,m,u) {
  const p=m.paid, value=p.due[u];
  if(!value || p.amounts[u] || p.states[u]==="paid") return false;
  if(m.pot<value) throw Error("履約款不足");
  post(s,m,u,"派付",value,p.refs[u],{why:"win"});
  p.amounts[u]=value;
  p.states[u]="paid";
  p.creditedAt[u]=s.now;
  m.pot-=value;
  return true;
}
export function retryPayout(s,m,u,action) {
  const p=m.paid;
  if(!p || p.void || !p.due[u]) return false;
  if(p.states[u]==="unknown" && action==="not_credited"){p.states[u]="failed";return true}
  if(p.states[u]==="unknown" && action==="confirmed") return credit(s,m,u);
  // An open case holds the rest of the batch until a person decides.
  if(quarantined(s,m)) return false;
  if(p.states[u]==="failed" && action==="retry") return credit(s,m,u);
  return false;
}
// One open case per market. While it holds the market, nothing trades and nothing is paid.
export const openCase = (s,m) => (s.cases||[]).find(c=>c.market===m.id && !c.closedAt);
export const quarantined = (s,m) => !!openCase(s,m)?.hold;
export function settle(s,m,id,faults={}) {
  // Display and provider availability never erase settlement rights.
  if(!Number.isFinite(m.source.officialEnd) || s.now<m.source.officialEnd || !closed(s,m)
    || (!m.on && !m.fills.length) || block(catalog[m.id])) throw Error("blocked");
  if(!id) return false;
  if(m.paid) {
    if(m.paid.id!==id) throw Error("conflict");
    return false;
  }
  if(!validMap(m,catalog[m.id]) || !m.source.fresh ||
    quarantined(s,m))
    throw Error("conflict");
  // Positions are indexed by outcome. The order of the option list never decides who is paid.
  const d=["YES","NO"].indexOf(m.optionMap.find(o=>o.id===id)?.outcome);
  if(d<0) throw Error("conflict");
  const due=m.pos.map(pos=>amountOf(100,pos[d],m));
  if(m.orders.length || ![0,1].every(side=>m.pos.reduce((a,x)=>a+amountOf(100,x[side],m),0)===m.pot))
    throw Error("audit");
  const ids=due.map((_,u)=>[s.site,m.id,s.ops?.markets?.[m.id]?.version||1,"P",u].join("-"));
  m.paid={id,d,due,at:s.now,amounts:due.map(()=>0),refs:ids,creditedAt:due.map(()=>null),
    states:due.map((v,u)=>!v?"paid":["failed","unknown"].includes(faults[u])?faults[u]:"pending")};
  due.forEach((v,u)=>{if(m.paid.states[u]==="pending")credit(s,m,u)});
  return true;
}
const sumOf = (items) => items.reduce((a, x) => a + x, 0);
// Tenant reserve used by this market: credits, less returns, less the unpaid money of a replaced batch.
export const reserveUsed = (m) =>
  (m.adjust ? sumOf(m.adjust.credits) - sumOf(m.adjust.recovered) : 0) - (m.toReserve?.amount || 0);
// A refund the wallet has not confirmed yet is in neither the balance nor an open order.
export const refundsPending = (s, u) =>
  s.ms.flatMap((m) => m.canceled || []).reduce((v, o) => v + (o.refundPending && o.u === u ? o.refund : 0), 0);
export function audit(s) {
  const opening=s.opening??1000*U, balances=s.cash.map(()=>opening);
  for (let i=s.ledger.length-1;i>=0;i--) {
    const e=s.ledger[i];
    if(!Number.isSafeInteger(e.delta) || balances[e.u]!==e.before || e.before+e.delta!==e.after)return false;
    balances[e.u]=e.after;
  }
  return (
    s.cash.every((v,u)=>balances[u]===v && available(s,u)>=0) &&
    s.ms.reduce((n,m)=>n+marketAccounting(m).netFees,0)===s.fees &&
    s.ms.every(m=>marketAccounting(m).difference===0) &&
    s.ms.every(
      (m) =>
        m.pot>=0 && (!m.paid || (m.paid.void || m.final ? m.pot===0 :
          m.paid.due.every((v,u)=>v===amountOf(100,m.pos[u][m.paid.d],m) &&
            m.paid.amounts[u]===(m.paid.states[u]==="paid"?v:0)) &&
          m.paid.due.reduce((v,x,u)=>v+x-m.paid.amounts[u],0)===m.pot)) &&
        m.pos.every((pos, u) => pos.every((_, d) => free(m, u, d) >= 0)) &&
        [0, 1].every(
          (d) => m.paid || m.pos.reduce((a, x) => a + amountOf(100, x[d], m), 0) === m.pot,
        ),
    ) &&
    s.cash.reduce((a, v, u) => a + v + chargedOpen(s, u) + refundsPending(s, u), s.fees) +
      s.ms.reduce((a, m) => a + m.pot, 0) ===
      // Corrections move tenant reserve into wallets, authorised recoveries move it back.
      4 * opening + s.ms.reduce((a, m) => a + reserveUsed(m), 0)
  );
}

// A market fill is counted once. Each member sees their own side, price and cash flow.
export function memberLeg(f,u) {
  if(u!==f.maker && u!==f.taker) return null;
  const maker=u===f.maker, opening=f.makerSide!==f.d;
  const sell=maker?f.makerSell:f.sell, p=maker && opening?100-f.p:f.p;
  const principal=amountOf(p,f.q,f), fee=maker?0:f.f;
  return {x:maker?f.makerSide:f.d,p,q:f.q,face:faceOf(f),sell,fee,principal,
    type:opening?"開倉買入":sell?"轉讓賣出":"轉讓買入",
    seq:maker?f.makerOrder:f.seq,netCash:(sell?principal:-principal)-fee};
}

export function positionSummary(m,u) {
  const S=[{q:0,c:0},{q:0,c:0}];
  let resale=0, grossSales=0, netSales=0, purchases=0;
  const out=(x,q)=>{
    const pos=S[x];
    if(q>pos.q) throw Error("持倉流水缺漏");
    const cost=q===pos.q?pos.c:to8(pos.c*q/pos.q); // cost keeps 8 decimals
    pos.q-=q;pos.c=to8(pos.c-cost);
    return cost;
  };
  for(const ev of [...m.fills].reverse().sort((a,b)=>a.seq-b.seq)) {
    const l=memberLeg(ev,u);
    if(!l)continue;
    if(l.sell){
      grossSales+=l.principal;
      netSales+=l.netCash;
      resale=to8(resale+l.netCash-out(l.x,l.q));
    } else {
      purchases+=l.principal;
      S[l.x].q+=l.q;S[l.x].c-=l.netCash;
    }
  }
  const p=m.paid, pending=!!p?.states && p.states[u]!=="paid";
  const receivable=pending?p.due[u]:0;
  const cost=to8(S[0].c+S[1].c);
  const settlement=p&&!pending?to8(p.amounts[u]-cost):null;
  const a=m.adjust, refund=p?.feeRefunds?.[u]||0;
  const adjusted=a?a.credits[u]-a.recovered[u]:0;
  return {S,resale,purchases,grossSales,netSales,receivable,pending,cost,
    settlement,refund,adjusted,realized:resale,settle:(settlement??0)+refund+adjusted};
}
export function marketAccounting(m) {
  const sum=(items,fn)=>items.reduce((a,x)=>a+fn(x),0);
  const opening=sum(m.fills,f=>f.d===f.makerSide?0:amountOf(100,f.q,f));
  const payouts=sum(m.paid?.amounts||[],v=>v);
  const refunds=sum(m.paid?.feeRefunds||[],v=>v);
  const adjusted=m.toReserve?.amount||0; // left the collateral for the tenant reserve
  const buyFees=sum(m.fills,f=>f.sell?0:f.f), sellFees=sum(m.fills,f=>f.sell?f.f:0);
  const awaiting=m.paid?m.pot:0;
  return {opening,payouts,refunds,buyFees,sellFees,awaiting,locked:m.pot-awaiting,
    netFees:buyFees+sellFees-refunds,adjusted,difference:opening-payouts-adjusted-m.pot};
}
// Collateral in and out with its time, so any site day can show an opening and closing balance.
export function marketFlows(m) {
  const p=m.paid, out=[];
  for(const f of m.fills) if(f.d!==f.makerSide) out.push({time:f.time,kind:"opening",amount:amountOf(100,f.q,f)});
  (p?.amounts||[]).forEach((v,u)=>{if(v)out.push({time:p.creditedAt?.[u]??p.at,kind:"payouts",amount:-v})});
  if(m.toReserve) out.push({time:m.toReserve.at,kind:"adjusted",amount:-m.toReserve.amount});
  return out;
}
