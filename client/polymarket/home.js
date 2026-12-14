import { browserDemoService, displayWallet, walletIsBlocked } from "./browser-ledger.js";
import { readLocale } from "./locale.js";
let watching = false;
export async function syncInWallet(host) {
    if (document.body.dataset.theme !== "IN")
        return;
    const balance = host.querySelector(".header-actions [data-go='钱包'] .balance");
    if (!balance)
        return;
    const service = await browserDemoService();
    if (walletIsBlocked(service))
        return;
    const amount = displayWallet(service.getWallet(), readLocale(new URL(location.href)));
    balance.textContent = amount;
    balance.dataset.pmBalance = "";
    const funds = host.querySelector(".money-balance b");
    if (funds)
        funds.textContent = amount;
    if (!watching) {
        watching = true;
        const sync = () => syncInWallet(host);
        window.addEventListener("pageshow", sync);
        window.addEventListener("storage", sync);
        window.addEventListener("focus", sync);
        service.subscribeLedger(sync);
        window.addEventListener("pagehide", event => {
            if (!event.persisted)
                service?.close();
        });
    }
}
