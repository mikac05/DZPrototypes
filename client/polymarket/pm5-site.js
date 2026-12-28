// NGSS3 site shell stand-in (Prototype-only). The production site already owns everything in this
// file: left rail, top bar, bottom nav and home page. Prediction Market only adds one entry to the
// side menu; it is not a game category. The live pc-in site already has that menu (checked
// 2026-12-23): 251px rail that collapses to 69px, and a 260px drawer on phones without the 推廣 / 活動
// banners. The drawer shows the member card only after login. pc-in is the layout for both widths
// (User-confirmed 2026-12-23). English menu names follow the live site; the Chinese for Bonus Tasks is ours.
// Game and banner art are placeholders, not real assets.

export const SITE_PAGES = ["lobby", "wallet", "account"];

// Order and visibility come from the back office (home-areas.js).
const CATS = [
  ["hot", "flame", "熱門", "Popular"],
  ["featured", "star", "特色", "Featured"],
  ["rec", "medal", "推薦", "Picks"],
  ["slots", "seven", "電子", "Slots"],
  ["lottery", "ticket", "彩票", "Lottery"],
  ["fishing", "fish", "捕魚", "Fishing"],
  ["live", "chipc", "真人", "Live casino"],
  ["sports", "ball", "體育", "Sports"],
  ["cards", "cards", "棋牌", "Board & cards"],
];
const HUES = [212, 262, 28, 164, 340, 192, 45, 288, 8, 230, 128, 312, 60, 178];

const langSelect = ({ t, lang }, id) =>
  `<select id="${id}" data-no-i18n aria-label="${t("語言", "Language")}">${[
    ["zh-TW", "繁中"],
    ["zh-CN", "简中"],
    ["en", "EN"],
  ]
    .map(([k, x]) => `<option value="${k}" ${k === lang ? "selected" : ""}>${x}</option>`)
    .join("")}</select>`;

export function siteRail(x) {
  const { t, I, guest, member, memberId, page, entry, menuOpen, mini } = x;
  const tip = (s) => (mini ? ` title="${s}"` : ""); // names for the icon-only rail
  const item = (k, ic, zh, en, tag = "") =>
    `<button data-a="sn:${k}"${tip(t(zh, en))}>${I(ic)}<span>${t(zh, en)}</span>${tag ? `<em>${tag}</em>` : ""}</button>`;
  return `${menuOpen ? `<div class="rail-scrim" data-a="menu:close"></div>` : ""}<aside class="rail${menuOpen ? " open" : ""}${mini ? " mini" : ""}" id="side-menu" ${menuOpen ? 'role="dialog" aria-modal="true"' : ""} aria-label="${t("站台導覽", "Site navigation")}">
  <div class="r-head"><button class="r-close" data-a="menu:close" aria-label="${t("關閉選單", "Close menu")}">${I("back")}</button><button class="r-fold" data-a="fold" aria-expanded="${!mini}" aria-label="${mini ? t("展開選單", "Expand menu") : t("收合選單", "Collapse menu")}">${I("menu")}</button>
  <button class="r-logo" data-a="sn:home" aria-label="${t("回首頁", "Home")}" ${page === "lobby" ? 'aria-current="page"' : ""}><b class="logo">NG<span>SS</span></b></button></div>
  <button class="r-user${guest ? " guest" : ""}" data-a="${guest ? "login" : "sn:account"}" ${page === "account" ? 'aria-current="page"' : ""}${tip(member)}>${I("user")}<span><b>${member}</b>${guest ? "" : `<small>ID：${memberId}${I("copy")}</small>`}</span></button>
  <div class="r-cash"><button data-a="sn:withdraw"${tip(t("提款", "Withdraw"))}>${I("trayOut")}<span>${t("提款", "Withdraw")}</span></button><button data-a="sn:deposit"${tip(t("存款", "Deposit"))}>${I("trayIn")}<span>${t("存款", "Deposit")}</span></button></div>
  ${entry ? `<button class="r-ban pm" data-a="sn:market" ${["home", "trade", "my"].includes(page) ? 'aria-current="page"' : ""}${tip(t("預測市場", "Prediction Market"))}>${I("market")}<span>${t("預測市場", "Prediction Market")}</span>${I("back", "r-go")}</button>` : ""}
  <button class="r-ban promo" data-a="sn:promo"${tip(t("推廣", "Promotion"))}>${I("megaphone")}<span>${t("推廣", "Promotion")}</span></button>
  <button class="r-ban event" data-a="sn:activity"${tip(t("活動", "Activity"))}>${I("gift")}<span>${t("活動", "Activity")}</span></button>
  <nav class="r-menu" aria-label="${t("站台功能", "Site features")}">
    <label class="r-lang">${I("globe")}<span>${t("語言", "Language")}</span>${langSelect(x, "rail-lang")}</label>
    ${guest ? "" : item("tasks", "check", "彩金任務", "Bonus Tasks", "NEW")}${item("bonus", "help", "神秘彩金", "Mystery Bonus", "NEW")}${item("wheel", "refresh", "轉盤", "Big Wheel")}${item("chest", "gift", "開寶箱", "Open Treasure")}${item("journey", "star", "Lucky Journey", "Lucky Trip")}${item("vip", "trophy", "VIP", "VIP")}${item("cashback", "swap", "返水", "Cash Back")}${item("agent", "user", "代理", "Agent Center")}
  </nav>
  <button class="r-service" data-a="sn:service"${tip(t("客服", "Support"))}>${I("info")}<span><b>${t("客服", "Customer Service")}</b><small>${t("立即聯絡", "Contact Now")}</small></span>${I("back", "r-go")}</button></aside>`;
}

export function siteTop(x) {
  const { t, I, guest, balance, currency, menuOpen } = x;
  return `<header class="stop"><button class="s-menu" data-a="menu" aria-label="${t("開啟選單", "Open menu")}" aria-expanded="${!!menuOpen}" aria-controls="side-menu">${I("menu")}</button><button class="logo" data-a="sn:home" aria-label="${t("回首頁", "Home")}">NG<span>SS</span></button><div class="stop-act">${
    guest
      ? `<button class="s-login" data-a="login">${t("登入", "Log in")}</button><button class="s-reg" data-a="sn:register">${t("註冊", "Sign up")}</button>`
      : `<button class="s-bal" data-a="sn:wallet" aria-label="${t("錢包餘額", "Wallet balance")}">${I("wallet")}<b>${balance}</b><small>${currency}</small>${I("plus")}</button><button class="s-face" data-a="sn:account" aria-label="${t("帳戶", "Account")}">${I("user")}</button>`
  }</div></header>`;
}

export function siteBottom({ t, I, guest, page }) {
  const cur = { lobby: "home", wallet: "wallet", account: "account" }[page];
  return `<nav class="bottom" aria-label="${t("站台導覽", "Site navigation")}">${[
    ["sn:home", "home", t("首頁", "Home")],
    ["sn:activity", "gift", t("活動", "Activity")],
    guest ? ["login", "login", t("登入", "Log in"), 1] : ["sn:promo", "megaphone", t("推廣", "Promotion"), 1],
    ["sn:wallet", "wallet", t("錢包", "Wallet")],
    ["sn:account", "user", t("帳戶", "Account")],
  ]
    .map(
      ([a, ic, l, mid]) =>
        `<button data-a="${a}" class="${mid ? "mid" : ""}" ${a === "sn:" + cur ? 'aria-current="page"' : ""}>${I(ic)}<span>${l}</span></button>`,
    )
    .join("")}</nav>`;
}

// x.areas is supplied by the back office; the rest is placeholder.
export function siteHome(x) {
  const { t, I, areas } = x;
  const slides = [t("輪播圖 1", "Banner 1"), t("輪播圖 2", "Banner 2"), t("輪播圖 3", "Banner 3")];
  const game = (label, n) =>
    `<button class="g-card" style="--h:${HUES[n % HUES.length]}" data-a="sn:game"><span class="g-star">${I("star")}</span><span class="g-art" aria-hidden="true">${n + 1}</span><b>${label} ${n + 1}</b></button>`;
  const section = ([k, ic, zh, en]) => {
    const label = t(zh, en);
    return `<section class="g-sec" id="cat-${k}" aria-labelledby="cat-${k}-h"><header>${I(ic)}<h2 id="cat-${k}-h">${label}</h2>
    <button class="g-more" data-a="sn:hall">${t("遊戲大廳", "Game hall")}<i aria-hidden="true">→</i></button></header>
    <div class="g-lane">${Array.from({ length: 14 }, (_, n) => game(label, n)).join("")}</div></section>`;
  };
  const cats = areas.map((key) => CATS.find(([k]) => k === key)).filter(Boolean);
  return `<h1 class="sr-only">${t("首頁", "Home")}</h1>
  <div class="s-car" tabindex="0" role="group" aria-label="${t("輪播圖", "Banners")}">${slides.map((l, n) => `<div class="s-slide" style="--h:${[214, 226, 200][n]}"><span>${l}</span></div>`).join("")}</div>
  <div class="s-dots" aria-hidden="true"><i></i><i></i><i></i></div>
  <div class="s-events"><button data-a="sn:activity">${t("活動圖 1", "Event 1")}</button><button data-a="sn:activity">${t("活動圖 2", "Event 2")}</button></div>
  <nav class="g-menu" aria-label="${t("遊戲分類", "Game categories")}">${cats.map(([k, ic, zh, en]) => `<button data-a="jump:${k}"><i>${I(ic)}</i><span>${t(zh, en)}</span></button>`).join("")}</nav>
  <button class="g-search" data-a="sn:hall"><span>${t("搜尋遊戲", "Search games")}</span>${I("search")}</button>
  ${cats.map(section).join("")}`;
}
