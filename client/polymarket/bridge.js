const host = document.querySelector("body[data-pm-in-host] #app");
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
