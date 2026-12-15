import { localePicker, readLocale, saveLocale } from "./locale.js";
const host = document.querySelector("body[data-pm-in-host] #app");
const rootCard = document.querySelector("#pm-index-card");
if (host) {
    if (document.body.dataset.theme === "IN" && !document.getElementById('v2-in')) {
        const entry = document.createElement('a');
        entry.id = 'v2-in';
        entry.href = '../polymarket/route.html?from=in&lang=' + readLocale(new URL(location.href));
        entry.textContent = 'NGSS3 · PM-V2';
        entry.style.cssText = 'display:block;text-align:center;padding:14px;color:#ffcf70;background:#101e35';
        document.body.append(entry);
    }
    document.body.toggleAttribute("data-pm-standalone", window === window.top);
    const reconcile = async () => {
        if (document.body.dataset.theme !== "IN" || !host.querySelector(".games"))
            return;
        const { syncInWallet } = await import("./home.js");
        await syncInWallet(host).catch(() => {
            const balance = host.querySelector(".header-actions .balance");
            if (balance)
                balance.textContent = "— USDT";
        });
    };
    new MutationObserver(() => { void reconcile(); }).observe(host, { childList: true });
    void reconcile();
}
if (rootCard) {
    const url = new URL(location.href);
    let locale = readLocale(url);
    const link = rootCard.querySelector("a:has(h3)");
    const direct = rootCard.querySelector("[data-pm-direct]");
    const picker = localePicker(next => {
        locale = next;
        saveLocale(locale);
        url.searchParams.set("lang", locale);
        history.replaceState(null, "", url);
        render();
    });
    rootCard.prepend(picker.element);
    function render() {
        rootCard.lang = locale;
        link.querySelector("h3").textContent = locale === "en" ? "NGSS3 Game Lobby Demo" : "NGSS3 游戏大厅演示";
        link.querySelector("p").textContent = locale === "en"
            ? "Browse local games and open Prediction Market."
            : "浏览游戏，进入预测市场。";
        direct.textContent = locale === "en" ? "Open Prediction Market" : "进入预测市场";
        const scenes = rootCard.querySelector("[data-pm-scenes]");
        const native = rootCard.querySelector("[data-pm-host]");
        scenes.textContent = locale === "en" ? "Market scenarios" : locale === "zh-TW" ? "市場玩法" : "市场玩法";
        native.textContent = locale === "en" ? "IN game lobby" : locale === "zh-TW" ? "IN 遊戲大廳" : "IN 游戏大厅";
        if (locale === "zh-TW") {
            link.querySelector("h3").textContent = "NGSS3 遊戲大廳";
            link.querySelector("p").textContent = "瀏覽遊戲，進入預測市場。";
            direct.textContent = "進入預測市場";
        }
        for (const entry of [link, direct, scenes, native, ...rootCard.querySelectorAll("a[href*=route-v2]")]) {
            const href = new URL(entry.href);
            href.searchParams.set("lang", locale);
            entry.href = href.href;
        }
        picker.update(locale);
    }
    render();
    window.addEventListener("pageshow", () => {
        locale = readLocale(new URL(location.href));
        render();
    });
}
