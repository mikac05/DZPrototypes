import { book, market, money, ref, type State, type User } from "../../mocks/route-v2.js";

const ent: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ent[c] ?? c);
const simp = "队会内吗总于蓝获奖周载达万节场换发钟胜进乐";
const trad = "隊會內嗎總於藍獲獎週載達萬節場換發鐘勝進樂";
const hans = (s: string) => [...trad].reduce((a, ch, i) => a.replaceAll(ch, simp[i] ?? ch), s);

type Tr = (tw: string, en: string, cn: string) => string;

const topic = (c: string, t: Tr) =>
  c === "sports"
    ? t("體育", "Sports", "体育")
    : c === "entertainment"
      ? t("娛樂", "Entertainment", "娱乐")
      : c === "crypto"
        ? t("數位", "Digital", "数字")
        : c === "rates"
          ? t("發行", "Rates", "发行")
          : t("其他", "Other", "其他");

function tile(s: State, u: User, t: Tr, m: number, wide: boolean): string {
  const row = market(m);
  const b = book(s, m);
  const L = (tw: string, en: string, cn: string) => esc(t(tw, en, cn));
  const kind = row[2];
  const slug =
    kind === "sports" || kind === "entertainment" || kind === "crypto" || kind === "rates"
      ? kind
      : "sports";
  const name = esc(topic(slug, t));
  const title = L(row[0], row[1], hans(row[0]));
  const remain = row[5] - s.now;
  const closed = b.result !== "" || remain <= 0;
  const quoted = b.mode !== "unmapped" && b.ask > 0 && b.bid > 0;
  const depth = s.enabled && s.now - b.at <= 10 && !closed && b.mode === "open" && quoted;
  const mid = ref(s, m);
  const pct = Number.isInteger(mid) ? String(mid) : mid.toFixed(1);
  const on = s.accounts[u].watch.includes(m);
  const span =
    remain <= 0
      ? L("已截止", "Closed", "已截止")
      : remain >= 86400
        ? L(
            `${Math.floor(remain / 86400)} 天`,
            `${Math.floor(remain / 86400)}d`,
            `${Math.floor(remain / 86400)} 天`,
          )
        : remain >= 3600
          ? L(
              `${Math.floor(remain / 3600)} 小時`,
              `${Math.floor(remain / 3600)}h`,
              `${Math.floor(remain / 3600)} 小时`,
            )
          : L(
              `${Math.max(1, Math.floor(remain / 60))} 分`,
              `${Math.max(1, Math.floor(remain / 60))}m`,
              `${Math.max(1, Math.floor(remain / 60))} 分`,
            );
  const ago = Math.max(0, s.now - b.at);
  const stamp = L(`${ago} 秒前`, `${ago}s ago`, `${ago} 秒前`);
  const head =
    quoted && mid > 0
      ? `<p class="metric">${L(`參考 ${pct}%`, `Ref ${pct}%`, `参考 ${pct}%`)} <span class="muted">${L("本站試算", "Site estimate", "本站试算")}</span></p>`
      : `<p class="metric muted">${L("暫無報價", "No quote", "暂无报价")}</p>`;
  const band =
    wide && quoted
      ? `<p class="muted">${L(`本站區間 ${money(b.bid)}–${money(b.ask)}`, `Site band ${money(b.bid)}–${money(b.ask)}`, `本站区间 ${money(b.bid)}–${money(b.ask)}`)}</p>`
      : "";
  const flag = closed
    ? `<span class="tag">${b.result === "Y" ? L("判定 會", "Resolved yes", "判定 会") : b.result === "N" ? L("判定 不會", "Resolved no", "判定 不会") : L("已截止", "Closed", "已截止")}</span>`
    : !depth
      ? `<span class="tag">${L("無深度", "No depth", "无深度")}</span>`
      : "";
  const y = depth
    ? `<button type="button" class="primary" data-act="Y" data-m="${m}">${L(`會 ${money(b.ask)}`, `Yes ${money(b.ask)}`, `会 ${money(b.ask)}`)}</button>`
    : "";
  const n = depth
    ? `<button type="button" data-act="N" data-m="${m}">${L(`不會 ${money(100 - b.bid)}`, `No ${money(100 - b.bid)}`, `不会 ${money(100 - b.bid)}`)}</button>`
    : "";
  const predict =
    !closed && s.free
      ? `<button type="button"${depth ? "" : ` class="primary"`} data-act="predict" data-m="${m}">${L("記下預測", "Save pick", "记下预测")}</button>`
      : "";
  const detail = `<button type="button"${closed ? ` class="primary"` : ""} data-act="detail" data-m="${m}">${L(depth ? "詳情" : "看詳情", depth ? "Detail" : "Details", depth ? "详情" : "看详情")}</button>`;
  const watch = `<button type="button" aria-pressed="${on}" data-act="watch" data-m="${m}">${on ? L("已關注", "Watching", "已关注") : L("關注", "Watch", "关注")}</button>`;
  const cls = wide ? "hero" : "card";
  return `<article class="${cls}"><img src="./assets/market-${slug}.jpg" alt="${name}"><p class="tag">${name}</p>${flag}<h2>${title}</h2>${head}${band}<p class="muted">${span} · ${stamp}</p><div class="row">${detail}${watch}${y}${n}${predict}</div></article>`;
}

export function explore(s: State, u: User, t: Tr, ids: number[]): string {
  const lead = ids[0];
  if (lead === undefined) {
    return `<section class="panel"><p class="muted">${esc(t("目前沒有市場", "No markets", "目前没有市场"))}</p></section>`;
  }
  const cards = ids
    .slice(1)
    .map((id) => tile(s, u, t, id, false))
    .join("");
  const note = !s.enabled
    ? `<p class="muted">${esc(t("全市場暫停新買", "New buys are paused", "全市场暂停新买"))}</p>`
    : "";
  const grid = cards ? `<div class="cards grid">${cards}</div>` : "";
  return `<section class="panel">${note}${tile(s, u, t, lead, true)}${grid}</section>`;
}
