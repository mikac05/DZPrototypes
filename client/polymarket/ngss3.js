import { browserDemoService, displayWallet, walletIsBlocked } from "./browser-ledger.js";
import { localePicker, readLocale, saveLocale } from "./locale.js";
const words = {
    "zh-TW": {
        title: "遊戲大廳", hero: "按分類瀏覽，或搜尋遊戲名稱。", browse: "瀏覽遊戲 ↓", nav: "NGSS3 導航",
        all: "全部", popular: "熱門", sports: "體育", slots: "電子遊戲", live: "真人遊戲",
        home: "首頁", activities: "活動", wallet: "錢包", account: "我的",
        find: "搜尋遊戲", empty: "沒有符合條件的遊戲。", prediction: "預測市場",
        dismiss: "關閉", menu: "打開導航", demo: "這是本機示範。", walletNote: "模擬餘額",
    },
    "zh-CN": {
        title: "游戏大厅", hero: "按分类浏览，或搜索游戏名称。", browse: "浏览游戏 ↓", nav: "NGSS3 导航",
        all: "全部", popular: "热门", sports: "体育", slots: "电子游戏", live: "真人游戏",
        home: "首页", activities: "活动", wallet: "钱包", account: "我的",
        find: "搜索游戏", empty: "没有符合条件的游戏。", prediction: "预测市场",
        dismiss: "关闭", menu: "打开导航", demo: "这是本机演示。", walletNote: "模拟余额",
    },
    en: {
        title: "Game Lobby", hero: "Browse by category or search for a game.", browse: "Browse games ↓", nav: "NGSS3 navigation",
        all: "All games", popular: "Popular", sports: "Sports", slots: "Slots", live: "Live games",
        home: "Home", activities: "Activity", wallet: "Wallet", account: "Account",
        find: "Search games", empty: "No games match your search.", prediction: "Prediction Market",
        dismiss: "Close", menu: "Open navigation", demo: "This is a local demo.", walletNote: "Demo balance",
    },
};
const categories = ["popular", "all", "sports", "slots", "live"];
const destinations = ["home", "activities", "wallet", "account"];
const icons = { home: "⌂", activities: "◇", wallet: "▤", account: "♙" };
const games = [
    { id: "prediction", labels: { "zh-TW": "預測市場",
            "zh-CN": "预测市场", en: "Prediction Market" }, src: "./assets/prediction-entry.jpg", type: "sports", popular: true },
    { id: "gladiator", labels: { "zh-TW": "角斗士榮耀",
            "zh-CN": "角斗士荣耀", en: "Gladiator’s Glory" }, src: "../source-themes/assets/in/13.webp", type: "slots", popular: true },
    { id: "caishen", labels: { "zh-TW": "財神到",
            "zh-CN": "财神到", en: "Caishen Wins" }, src: "../source-themes/assets/in/14.webp", type: "slots", popular: true },
    { id: "ice", labels: { "zh-TW": "冰火守護者",
            "zh-CN": "冰火守护者", en: "Guardians of Ice & Fire" }, src: "../source-themes/assets/in/15.webp", type: "slots", popular: true },
    { id: "crab", labels: { "zh-TW": "魚蝦蟹",
            "zh-CN": "鱼虾蟹", en: "Fish Prawn Crab" }, src: "../source-themes/assets/in/16.webp", type: "live", popular: true },
    { id: "mask", labels: { "zh-TW": "面具嘉年華",
            "zh-CN": "面具嘉年华", en: "Mask Carnival" }, src: "../source-themes/assets/in/17.webp", type: "live", popular: true },
    { id: "galaxy", labels: { "zh-TW": "銀河寶石",
            "zh-CN": "银河宝石", en: "Galactic Gems" }, src: "../source-themes/assets/in/18.webp", type: "slots", popular: true },
    { id: "mahjong", labels: { "zh-TW": "麻將胡了 2",
            "zh-CN": "麻将胡了 2", en: "Mahjong Ways 2" }, src: "../source-themes/assets/sf/9.webp", type: "slots", popular: true },
    { id: "fortune", labels: { "zh-TW": "財富寶石",
            "zh-CN": "财富宝石", en: "Fortune Gems" }, src: "../source-themes/assets/sf/15.webp", type: "slots", popular: true },
    { id: "gold", labels: { "zh-TW": "黃金帝國",
            "zh-CN": "黄金帝国", en: "Golden Empire" }, src: "../source-themes/assets/sf/16.webp", type: "slots", popular: true },
    { id: "panda", labels: { "zh-TW": "嘻哈熊貓",
            "zh-CN": "嘻哈熊猫", en: "Hip Hop Panda" }, src: "../source-themes/assets/sf/13.webp", type: "slots", popular: true },
];
const node = (id) => document.getElementById(id);
const currentUrl = () => new URL(location.href);
const service = await browserDemoService();
let locale = readLocale(currentUrl());
let category = "popular";
let dialogIsWallet = false;
const search = node("ng-search");
const grid = node("ng-grid");
const drawer = node("ng-drawer");
const dialog = node("ng-destination");
const menu = node("ng-menu");
const walletButton = node("ng-wallet");
const picker = localePicker(next => {
    locale = next;
    saveLocale(next);
    const url = currentUrl();
    url.searchParams.set("lang", next);
    history.replaceState(null, "", url);
    render();
});
node("ng-language").append(picker.element);
function refreshWallet() {
    if (walletIsBlocked(service))
        return;
    const wallet = service.getWallet();
    const amount = displayWallet(wallet, locale);
    walletButton.querySelector("b").textContent = amount;
    walletButton.setAttribute("aria-label", `${words[locale].wallet} · ${amount}`);
    walletButton.disabled = false;
    walletButton.removeAttribute("aria-busy");
    if (dialogIsWallet && dialog.open)
        node("ng-dialog-copy").textContent = `${words[locale].walletNote} · ${amount}`;
}
function activate(key) {
    if (drawer.open)
        drawer.close();
    if (key === "home") {
        category = "popular";
        search.value = "";
        render();
        window.scrollTo({ top: 0 });
        return;
    }
    dialogIsWallet = key === "wallet";
    node("ng-dialog-title").textContent = words[locale][key];
    node("ng-dialog-copy").textContent = words[locale].demo;
    dialog.showModal();
    refreshWallet();
}
function renderGrid() {
    const term = search.value.trim().toLowerCase();
    const text = words[locale];
    const shown = games.filter(game => (category === "all" || (category === "popular" && game.popular) || category === game.type)
        && (!term || Object.values(game.labels).some(name => name.toLowerCase().includes(term))));
    grid.replaceChildren();
    for (const game of shown) {
        const opensMarket = game.id === "prediction";
        const item = document.createElement(opensMarket ? "a" : "button");
        item.className = "ng-card";
        item.dataset.game = game.id;
        if (item instanceof HTMLAnchorElement)
            item.href = `./index.html?from=in&lang=${locale}`;
        else
            item.addEventListener("click", () => {
                dialogIsWallet = false;
                node("ng-dialog-title").textContent = game.labels[locale];
                node("ng-dialog-copy").textContent = text.demo;
                dialog.showModal();
            });
        const img = document.createElement("img");
        img.src = game.src;
        img.alt = "";
        img.width = 416;
        img.height = 560;
        const name = document.createElement("span");
        name.textContent = game.labels[locale];
        item.append(img, name);
        grid.append(item);
    }
    node("ng-empty").hidden = shown.length > 0;
    node("ng-empty").textContent = text.empty;
}
function render() {
    const text = words[locale];
    document.documentElement.lang = locale === "zh-TW" ? "zh-Hant-TW" : locale;
    document.title = `NGSS3 · ${text.title}`;
    for (const id of ["ng-title", "ng-top-name"])
        node(id).textContent = text.title;
    node("ng-hero-copy").textContent = text.hero;
    node("ng-hero-link").textContent = text.browse;
    node("ng-games-title").textContent = text[category];
    node("ng-drawer-close").textContent = text.dismiss;
    node("ng-done").textContent = text.dismiss;
    menu.setAttribute("aria-label", text.menu);
    search.placeholder = text.find;
    search.setAttribute("aria-label", text.find);
    walletButton.querySelector("span").textContent = text.wallet;
    picker.update(locale);
    refreshWallet();
    for (const id of ["ng-rail-nav", "ng-drawer-nav", "ng-bottom"])
        node(id).setAttribute("aria-label", text.nav);
    for (const name of destinations) {
        for (const button of document.querySelectorAll(`[data-destination="${name}"]`)) {
            button.lastChild.textContent = text[name];
        }
    }
    for (const value of categories) {
        const button = node(`ng-category-${value}`);
        button.textContent = text[value];
        button.setAttribute("aria-pressed", String(category === value));
    }
    node("ng-tabs").setAttribute("aria-label", text.all);
    renderGrid();
}
for (const id of ["ng-rail-nav", "ng-drawer-nav", "ng-bottom"]) {
    for (const name of destinations) {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.destination = name;
        const icon = document.createElement("span");
        icon.className = "ng-nav-icon";
        icon.setAttribute("aria-hidden", "true");
        icon.textContent = icons[name];
        button.append(icon, document.createElement("span"));
        if (name === "home")
            button.setAttribute("aria-current", "page");
        button.addEventListener("click", () => activate(name));
        node(id).append(button);
    }
}
for (const value of categories) {
    const button = document.createElement("button");
    button.type = "button";
    button.id = `ng-category-${value}`;
    button.addEventListener("click", () => {
        category = value;
        render();
    });
    node("ng-tabs").append(button);
}
search.addEventListener("input", renderGrid);
walletButton.addEventListener("click", () => activate("wallet"));
menu.addEventListener("click", () => drawer.showModal());
node("ng-drawer-close").addEventListener("click", () => drawer.close());
node("ng-done").addEventListener("click", () => dialog.close());
window.addEventListener("pageshow", refreshWallet);
window.addEventListener("storage", refreshWallet);
window.addEventListener("focus", refreshWallet);
service.subscribeLedger(refreshWallet);
window.addEventListener("pagehide", event => { if (!event.persisted)
    service.close(); });
render();
