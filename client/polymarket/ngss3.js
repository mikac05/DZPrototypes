import { browserDemoService, displayWallet, walletIsBlocked } from "./browser-ledger.js";
import { localePicker, readLocale, saveLocale } from "./locale.js";
import { getPmDisplayCopy } from "./mocks/locale.js";
import { sparklinePath } from "./components/lobby/event-card.js";
import { tradingNotice } from "./market-state.js";
import { featuredKey, readFeatured } from "./placement.js";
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
const categories = ["popular", "prediction", "all", "sports", "slots", "live"];
const destinations = ["home", "activities", "wallet", "account"];
const icons = { home: "⌂", activities: "◇", wallet: "▤", account: "♙" };
const games = [
    { id: "prediction", labels: { "zh-TW": "預測市場",
            "zh-CN": "预测市场", en: "Prediction Market" }, src: "./assets/prediction-entry.jpg", type: "prediction", popular: true },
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
import { load as loadSelf, free as availableSelf, list as selfList } from "./market3.js";
const v3 = currentUrl().searchParams.get('mode') === 'self-v3';
const v2 = v3 || currentUrl().searchParams.get('mode') === 'route-v2';
const routeSite = currentUrl().searchParams.get('site') === 'B' ? 'B' : 'A';
const routeUser = currentUrl().searchParams.get('user') === 'alpha' ? 'alpha' : 'beta';
const service = v2 ? null : await browserDemoService();
let locale = readLocale(currentUrl());
let category = currentUrl().searchParams.get("category") === "prediction" ? "prediction" : "popular";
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
    if (!service) {
        if (v3) {
            const balance = (availableSelf(loadSelf(routeSite), routeUser) / 100).toFixed(2) + ' U';
            walletButton.querySelector("b").textContent = balance;
            walletButton.setAttribute("aria-label", words[locale].wallet + ' · ' + balance);
            walletButton.disabled = false;
            walletButton.removeAttribute('aria-busy');
            if (dialogIsWallet && dialog.open)
                node('ng-dialog-copy').textContent = words[locale].walletNote + ' · NGSS3 · ' + balance;
            return;
        }
        const a = read(routeSite).accounts[routeUser];
        const amount = (a.cash / 100).toFixed(2) + ' U';
        walletButton.querySelector("b").textContent = amount;
        walletButton.setAttribute("aria-label", words[locale].wallet + ' · ' + amount);
        walletButton.disabled = false;
        walletButton.removeAttribute('aria-busy');
        if (dialogIsWallet && dialog.open)
            node('ng-dialog-copy').textContent = 'NGSS3 · ' + amount + ' / PM-V2 · ' + (a.available / 100).toFixed(2) + ' U';
        return;
    }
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
        changeCategory("popular");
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
    const shown = category === "prediction" ? [] : games.filter(game => (category === "all" || (category === "popular" && game.popular) || category === game.type)
        && (!term || Object.values(game.labels).some(name => name.toLowerCase().includes(term))));
    grid.replaceChildren();
    for (const game of shown) {
        const opensMarket = game.id === "prediction";
        const item = document.createElement(opensMarket ? "a" : "button");
        item.className = "ng-card";
        item.dataset.game = game.id;
        if (item instanceof HTMLAnchorElement)
            item.href = v2 ? `./${v3 ? "self" : "route"}.html?from=ngss3&site=${routeSite}&user=${routeUser}&lang=${locale}` : `./index.html?from=in&lang=${locale}`;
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
const track = document.querySelector(".ng-events");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let rotating = !reduced.matches;
let cutoffTimer = 0;
function changeCategory(value) {
    category = value;
    const url = currentUrl();
    if (category === "prediction")
        url.searchParams.set("category", category);
    else
        url.searchParams.delete("category");
    history.replaceState(null, "", url);
}
function rotate(direction) {
    const cards = [...track.children];
    if (!cards.length || track.scrollWidth <= track.clientWidth + 1)
        return;
    const step = cards[0].offsetWidth + 10;
    const last = track.scrollWidth - track.clientWidth;
    const next = track.scrollLeft + direction * step;
    const left = direction > 0 && track.scrollLeft >= last - 2 ? 0 :
        direction < 0 && track.scrollLeft < 2 ? last : next;
    track.scrollTo({ left, behavior: reduced.matches ? "instant" : "smooth" });
}
function controls() {
    const labels = {
        en: ["Previous event", "Next event", "Pause rotation", "Start rotation"],
        "zh-TW": ["上一個事件", "下一個事件", "暫停輪播", "開始輪播"],
        "zh-CN": ["上一个事件", "下一个事件", "暂停轮播", "开始轮播"]
    };
    const names = labels[locale];
    const disabled = track.scrollWidth <= track.clientWidth + 1 || !!search.value.trim();
    for (const [id, index] of [["ng-prev", 0], ["ng-next", 1], ["ng-play", rotating ? 2 : 3]]) {
        const button = node(id);
        button.hidden = (v2 && category === "prediction") || disabled;
        button.title = names[index];
        button.setAttribute("aria-label", names[index]);
    }
    node("ng-play").textContent = rotating ? "Ⅱ" : "▶";
}
node("ng-prev").onclick = () => rotate(-1);
node("ng-next").onclick = () => rotate(1);
node("ng-play").onclick = () => { rotating = !rotating; controls(); };
reduced.addEventListener("change", () => { rotating = !reduced.matches; controls(); });
new ResizeObserver(controls).observe(track);
window.setInterval(() => {
    if ((v2 && category === "prediction") || !rotating || document.hidden || search.value.trim() || track.matches(":hover, :focus-within, :active") ||
        drawer.open || dialog.open || node("ng-markets").hidden)
        return;
    rotate(1);
}, 6500);
import { events as groups, market, read, ref, book } from "./mocks/route-v2.js";
import { record, observeCards } from './mocks/metrics.js';
let stopObserving;
function renderMarkets() {
    stopObserving?.();
    const section = node("ng-markets");
    const term = search.value.trim();
    const dedicated = category === "prediction";
    node("ng-games").hidden = dedicated;
    if (term && !dedicated)
        grid.before(section);
    else
        node("ng-games").before(section);
    section.hidden = !dedicated && !["popular", "all"].includes(category);
    const text = words[locale];
    const display = getPmDisplayCopy(locale);
    const url = "./index.html?from=in&lang=" + locale;
    for (const link of document.querySelectorAll(".ng-market-link")) {
        link.textContent = text.prediction;
        link.href = "./ngss3.html?category=prediction&lang=" + locale + (v2 ? '&mode=' + (v3 ? 'self-v3' : 'route-v2') + '&site=' + routeSite + '&user=' + routeUser : '');
    }
    node("ng-market-heading").textContent = (dedicated ? { en: "Open events", "zh-TW": "交易中", "zh-CN": "交易中" }[locale] : text.prediction) + " · " + { en: "Demo", "zh-CN": "模拟", "zh-TW": "模擬" }[locale];
    const all = node("ng-all-events");
    all.textContent = { en: "All events", "zh-CN": "全部事件", "zh-TW": "全部事件" }[locale] + " →";
    const lobby = node("ng-lobby-card");
    lobby.hidden = !dedicated;
    lobby.href = url;
    lobby.querySelector("span").textContent = { en: "Lobby →", "zh-CN": "预测大厅 →", "zh-TW": "預測大廳 →" }[locale];
    all.hidden = dedicated;
    const list = track;
    track.classList.toggle("searching", !!term);
    if (v2) {
        const site = currentUrl().searchParams.get('site') === 'B' ? 'B' : 'A';
        if (v3) {
            const state = loadSelf(site), base = './self.html?lang=' + locale + '&site=' + site + '&user=' + routeUser;
            lobby.href = all.href = base;
            if (dedicated)
                node('ng-hero-link').href = base;
            list.replaceChildren();
            section.classList.toggle('route-shelf', dedicated);
            for (const m of [...state.markets].sort((a, b) => Number(b.id === state.featured) - Number(a.id === state.featured))) {
                const info = selfList[m.id];
                if (m.phase !== 'open' || !info.join(' ').toLowerCase().includes(term.toLowerCase()))
                    continue;
                const card = document.createElement('a');
                card.className = 'route-card';
                card.dataset.m = String(m.id);
                card.href = base + '&m=' + m.id;
                card.style.backgroundImage = 'linear-gradient(#08162855,#081628 74%),url(./assets/market-' + info[3] + '.jpg)';
                const title = document.createElement('b'), price = document.createElement('strong'), time = document.createElement('small');
                title.textContent = info[locale === 'en' ? 1 : locale === 'zh-CN' ? 2 : 0];
                price.textContent = (locale === 'en' ? 'Reference ' : locale === 'zh-CN' ? '参考 ' : '參考 ') + m.ref / 10 + '%';
                time.textContent = new Date(Date.UTC(2027, 0, 1, 12) + m.deadline * 1000).toISOString().slice(5, 16).replace('T', ' ') + ' UTC';
                card.append(title, price, time);
                list.append(card);
            }
            return;
        }
        const s = read(site), base = './route.html?lang=' + locale + '&site=' + site + '&from=ngss3&user=' + routeUser;
        lobby.href = all.href = base;
        if (dedicated)
            node('ng-hero-link').href = base;
        list.replaceChildren();
        section.classList.toggle('route-shelf', dedicated);
        const ids = groups.map(group => group.find(id => market(id).slice(0, 2).join(' ').toLowerCase().includes(term.toLowerCase()) && book(s, id).mode === 'open' && s.now < market(id)[5] && !book(s, id).result)).filter((id) => !!id);
        ids.sort((a, b) => Number(b === s.featured) - Number(a === s.featured));
        for (const m of ids) {
            const info = market(m), card = document.createElement('a');
            card.dataset.m = String(m);
            card.href = base + '&m=' + m;
            card.className = 'route-card';
            card.style.backgroundImage = 'linear-gradient(#08162855,#081628 74%),url(./assets/market-' + info[2] + '.jpg)';
            const title = document.createElement('b'), price = document.createElement('strong'), time = document.createElement('small');
            title.textContent = info[locale === 'en' ? 1 : 0];
            price.textContent = ref(s, m) ? (locale === 'en' ? 'Yes ' : '會 ') + ref(s, m) + '%' : (locale === 'en' ? 'No quote' : '暫無報價');
            time.textContent = new Date(Date.UTC(2027, 0, 1, 12) + info[5] * 1000).toLocaleString(locale, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
            card.append(title, price, time);
            list.append(card);
        }
        if (!section.hidden) {
            record(site, routeUser, 'eligible', 0, s.now, 'category');
            stopObserving = observeCards(list, site, routeUser, s.now);
        }
        return;
    }
    const featured = readFeatured();
    all.href = url;
    const events = service.listEvents({ search: term }).sort((a, b) => Number(b.slug === featured) - Number(a.slug === featured));
    const now = Date.now();
    const running = events.filter(e => Date.parse(e.closesAt) > now && e.markets.some(m => !tradingNotice(m, locale)));
    window.clearTimeout(cutoffTimer);
    if (running.length)
        cutoffTimer = window.setTimeout(renderMarkets, Math.min(2147483647, ...running.map(e => Date.parse(e.closesAt) - now + 1)));
    if (!running.length && !dedicated)
        section.hidden = true;
    node("ng-empty").hidden = grid.childElementCount > 0 || !section.hidden;
    list.replaceChildren();
    if (!running.length && dedicated)
        list.textContent = { en: "No events are open. Browse the lobby for details.", "zh-TW": "目前沒有開放交易的事件，可前往預測大廳查看。", "zh-CN": "目前没有开放交易的事件，可前往预测大厅查看。" }[locale];
    for (const event of running) {
        const market = event.markets.filter(m => !tradingNotice(m, locale)).toSorted((a, b) => (b.yesQuote.probPct ?? -1) - (a.yesQuote.probPct ?? -1))[0];
        if (!market)
            continue;
        const card = document.createElement("a");
        card.className = "ng-event";
        card.dataset.topic = event.category;
        card.href = url + "&event=" + encodeURIComponent(event.slug);
        card.innerHTML = '<small></small><strong></strong><svg class="pm-trend" viewBox="0 0 240 50" preserveAspectRatio="none" aria-hidden="true"><path/></svg><footer><span></span><b></b></footer><time></time>';
        card.querySelector("small").textContent = display.categoryLabel(event.category, event.categoryLabel) + "  ·  24h $" +
            event.volume24hUsd.toLocaleString(locale, { maximumFractionDigits: 0 });
        card.querySelector("strong").textContent = display.eventTitle(event.slug, event.title);
        card.querySelector("path").setAttribute("d", sparklinePath(event, market.marketId));
        card.querySelector("span").textContent = display.marketLabel(market.marketId, market.label);
        const pct = market.yesQuote.probPct;
        const time = card.querySelector("time");
        time.dateTime = event.closesAt;
        const closed = Date.parse(event.closesAt) <= Date.now();
        card.toggleAttribute("data-unavailable", closed || !!tradingNotice(market, locale));
        card.querySelector("b").textContent = closed ? { en: "Closed", "zh-TW": "已截止", "zh-CN": "已截止" }[locale]
            : tradingNotice(market, locale) || (pct === null ? "—" : pct + "%");
        time.textContent = (locale === "en" ? "Cutoff " : "截止 ") + new Date(event.closesAt).toLocaleString(locale, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC";
        list.append(card);
    }
    controls();
}
function render() {
    const text = words[locale];
    document.documentElement.lang = locale === "zh-TW" ? "zh-Hant-TW" : locale;
    document.title = `NGSS3 · ${text.title}`;
    for (const id of ["ng-title", "ng-top-name"])
        node(id).textContent = text.title;
    node("ng-hero-copy").textContent = text.hero;
    const heroLink = node("ng-hero-link");
    const dedicated = category === "prediction";
    heroLink.textContent = dedicated ? { en: "All events →", "zh-TW": "全部事件 →", "zh-CN": "全部事件 →" }[locale] : text.browse;
    heroLink.href = dedicated ? "./index.html?from=in&lang=" + locale : "#ng-search";
    if (dedicated) {
        node("ng-title").textContent = text.prediction;
        node("ng-hero-copy").textContent = { en: "Open an event to see its rules and prices.", "zh-TW": "選擇事件，查看結算規則與報價。", "zh-CN": "选择事件，查看结算规则与报价。" }[locale];
    }
    node("ng-games-title").textContent = text[category];
    node("ng-drawer-close").textContent = text.dismiss;
    node("ng-done").textContent = text.dismiss;
    menu.setAttribute("aria-label", text.menu);
    search.placeholder = ["popular", "all"].includes(category)
        ? { en: "Games or events", "zh-TW": "搜尋遊戲或事件", "zh-CN": "搜索游戏或事件" }[locale] : text.find;
    search.setAttribute("aria-label", search.placeholder);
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
    renderMarkets();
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
        changeCategory(value);
        search.value = "";
        track.scrollLeft = 0;
        render();
    });
    node("ng-tabs").append(button);
}
node("ng-category-prediction").className = "ng-market-link";
for (const id of ["ng-drawer-nav", "ng-rail-nav"]) {
    const link = document.createElement("a");
    link.className = "ng-market-link";
    node(id).firstElementChild.after(link);
}
search.addEventListener("input", () => { renderGrid(); renderMarkets(); });
window.addEventListener("storage", event => { if ((v3 && event.key?.startsWith("ngss3.pm.self.v3.")) || event.key === featuredKey || (v2 && event.key?.startsWith("ngss3.pm.route-v2."))) {
    track.scrollLeft = 0;
    renderMarkets();
} });
window.addEventListener("pageshow", renderMarkets);
service?.subscribeLedger(renderMarkets);
walletButton.addEventListener("click", () => activate("wallet"));
menu.addEventListener("click", () => drawer.showModal());
node("ng-drawer-close").addEventListener("click", () => drawer.close());
node("ng-done").addEventListener("click", () => dialog.close());
window.addEventListener("pageshow", refreshWallet);
window.addEventListener("storage", refreshWallet);
window.addEventListener("focus", refreshWallet);
service?.subscribeLedger(refreshWallet);
window.addEventListener("pagehide", event => { if (!event.persisted)
    service?.close(); });
render();
