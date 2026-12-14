import { localePicker, readLocale, saveLocale } from "./locale.js";
const host = document.querySelector("body[data-pm-in-host] #app");
const rootCard = document.querySelector("#pm-index-card");
if (host) {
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
    const link = rootCard.querySelector("a");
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
        for (const entry of [link, direct, scenes, native]) {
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
