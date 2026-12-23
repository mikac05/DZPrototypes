// NGSS3 site shell stand-in (Prototype-only). The production site already owns everything in this
// file: left rail, top bar, bottom nav and home page. Prediction Market only adds its category and
// cards to the home page. Game and banner art are placeholders, not real assets.

export const SITE_PAGES = ["lobby", "wallet", "account"];

// Order and visibility come from the back office (home-areas.js); by default Prediction Market
// sits after 推薦 and before 電子.
const CATS = [
  ["hot", "flame", "熱門", "Popular"],
  ["featured", "star", "特色", "Featured"],
  ["rec", "medal", "推薦", "Picks"],
  ["pm", "market", "預測市場", "Predictions"],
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
  const { t, I, guest, member, page } = x;
  const item = (k, ic, zh, en, tag = "") =>
    `<button data-a="sn:${k}">${I(ic)}<span>${t(zh, en)}</span>${tag ? `<em>${tag}</em>` : ""}</button>`;
  return `<aside class="rail" aria-label="${t("站台導覽", "Site navigation")}">
  <button class="r-logo" data-a="sn:home" aria-label="${t("回首頁", "Home")}" ${page === "lobby" ? 'aria-current="page"' : ""}>${I("grid")}<b class="logo">NG<span>SS</span></b></button>
  <button class="r-user" data-a="${guest ? "login" : "sn:account"}" ${page === "account" ? 'aria-current="page"' : ""}>${I("user")}<span>${member}</span></button>
  <div class="r-cash"><button data-a="sn:withdraw">${I("trayOut")}<span>${t("提款", "Withdraw")}</span></button><button data-a="sn:deposit">${I("trayIn")}<span>${t("存款", "Deposit")}</span></button></div>
  <button class="r-ban promo" data-a="sn:promo">${t("推廣", "Promotion")}</button>
  <button class="r-ban event" data-a="sn:activity">${t("活動", "Activity")}</button>
  <nav class="r-menu" aria-label="${t("站台功能", "Site features")}">
    <label class="r-lang">${I("globe")}<span>${t("語言", "Language")}</span>${langSelect(x, "rail-lang")}</label>
    ${item("bonus", "help", "神秘彩金", "Mystery bonus", "NEW")}${item("wheel", "refresh", "轉盤", "Wheel")}${item("chest", "gift", "開寶箱", "Treasure")}${item("journey", "star", "Lucky Journey", "Lucky Journey")}${item("vip", "trophy", "VIP", "VIP")}${item("cashback", "swap", "返水", "Cashback")}${item("agent", "user", "代理", "Agent")}
  </nav>
  <button class="r-service" data-a="sn:service">${I("info")}<span><b>${t("客服", "Support")}</b><small>${t("立即聯絡", "Contact now")}</small></span></button></aside>`;
}

export function siteTop(x) {
  const { t, I, guest, balance } = x;
  return `<header class="stop"><button class="logo" data-a="sn:home" aria-label="${t("回首頁", "Home")}">NG<span>SS</span></button><div class="stop-act">${
    guest
      ? `<button class="s-login" data-a="login">${t("登入", "Log in")}</button><button class="s-reg" data-a="sn:register">${t("註冊", "Sign up")}</button>`
      : `<button class="s-bal" data-a="sn:wallet" aria-label="${t("錢包餘額", "Wallet balance")}">${I("wallet")}<b>${balance}</b><small>U</small></button>`
  }<span class="s-lang">${langSelect(x, "top-lang")}</span></div></header>`;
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

// x.pmCards is supplied by the Prediction Market module, x.areas by the back office; the rest is placeholder.
export function siteHome(x) {
  const { t, I, pmCards, areas } = x;
  const slides = [t("輪播圖 1", "Banner 1"), t("輪播圖 2", "Banner 2"), t("輪播圖 3", "Banner 3")];
  const game = (label, n) =>
    `<button class="g-card" style="--h:${HUES[n % HUES.length]}" data-a="sn:game"><span class="g-star">${I("star")}</span><span class="g-art" aria-hidden="true">${n + 1}</span><b>${label} ${n + 1}</b></button>`;
  const section = ([k, ic, zh, en]) => {
    const label = t(zh, en),
      pm = k === "pm";
    if (pm && !pmCards) return "";
    return `<section class="g-sec${pm ? " pm" : ""}" id="cat-${k}" aria-labelledby="cat-${k}-h"><header>${I(ic)}<h2 id="cat-${k}-h">${label}</h2>
    <button class="g-arr" data-a="lane:${k}:-1" aria-label="${t("上一頁", "Previous")}">${I("back")}</button><button class="g-arr next" data-a="lane:${k}:1" aria-label="${t("下一頁", "Next")}">${I("back")}</button>
    <button class="g-more" data-a="${pm ? "sn:market" : "sn:hall"}">${pm ? t("全部市場", "All markets") : t("遊戲大廳", "Game hall")}<i aria-hidden="true">→</i></button></header>
    <div class="g-lane" data-lane="${k}">${pm ? pmCards : Array.from({ length: 14 }, (_, n) => game(label, n)).join("")}</div></section>`;
  };
  const quick = [
    ["vip", "trophy", "VIP", "VIP"],
    ["todo", "receipt", "進行中", "Pending"],
    ["report", "market", "報表", "Report"],
    ["trade", "swap", "交易", "Records"],
  ];
  const cats = areas.map((key) => CATS.find(([k]) => k === key)).filter((c) => c && (c[0] !== "pm" || pmCards));
  return `<h1 class="sr-only">${t("首頁", "Home")}</h1>
  <div class="s-car" tabindex="0" role="group" aria-label="${t("輪播圖", "Banners")}">${slides.map((l, n) => `<div class="s-slide" style="--h:${[214, 226, 200][n]}"><span>${l}</span></div>`).join("")}</div>
  <div class="s-events"><button data-a="sn:activity">${t("活動圖 1", "Event 1")}</button><button data-a="sn:activity">${t("活動圖 2", "Event 2")}</button></div>
  <div class="s-quick"><button class="q-dep" data-a="sn:deposit">${t("存款", "Deposit")}</button><button class="q-wd" data-a="sn:withdraw">${t("提款", "Withdraw")}</button>${quick.map(([k, ic, zh, en]) => `<button class="q-ic" data-a="sn:${k}">${I(ic)}<span>${t(zh, en)}</span></button>`).join("")}</div>
  <nav class="g-menu" aria-label="${t("遊戲分類", "Game categories")}">${cats.map(([k, ic, zh, en]) => `<button data-a="${k === "pm" ? "sn:market" : "jump:" + k}"><i>${I(ic)}</i><span>${t(zh, en)}</span></button>`).join("")}</nav>
  ${cats.map(section).join("")}`;
}
