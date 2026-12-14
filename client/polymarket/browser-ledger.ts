import { readLocale } from "./locale.js";
import type { WalletSnapshot } from "./types/index.js";
import type { PmLocale } from "./types/locale.js";

import { createBrowserDemoService } from "./mocks/browser.js";

let ready: Promise<ReturnType<typeof createBrowserDemoService>> | undefined;
export function browserDemoService() {
  return ready ??= hydrate();
}

async function hydrate() {
  const service = createBrowserDemoService();
  try {
    await service.migrateDemoLedger();
    if (service.getDemoLedgerStatus() === "BLOCKED") throw new Error("Ledger blocked");
    return service;
  } catch (error) {
    service.close();
    showRestoreNotice();
    throw error;
  }
}

function showRestoreNotice() {
  if (document.getElementById("pm-restore-notice")) return;
  const lang = readLocale(new URL(window.frameElement ? parent.location.href : location.href));
  const notice = document.createElement("p");
  notice.id = "pm-restore-notice";
  notice.lang = lang === "zh-TW" ? "zh-Hant-TW" : lang;
  notice.style.cssText = "position:fixed;inset:0 0 auto;z-index:2147483647;padding:1rem;margin:0;color:#fff;background:#392237";
  notice.setAttribute("role", "alert");
  notice.textContent = lang === "en" ? "Wallet unavailable. Restore the saved demo ledger and reload this page."
    : lang === "zh-TW" ? "錢包無法開啟。請還原已儲存的模擬帳本，再重新載入頁面。" : "钱包无法打开。请恢复已保存的模拟账本，再重新加载页面。";
  for (const child of document.body.children) if (child instanceof HTMLElement) child.inert = true;
  document.body.prepend(notice);
}

export function walletIsBlocked(service: ReturnType<typeof createBrowserDemoService>): boolean {
  if (service.getDemoLedgerStatus() !== "BLOCKED") return false;
  showRestoreNotice();
  return true;
}

export function displayWallet(wallet: WalletSnapshot, locale: PmLocale): string {
  return `${new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(wallet.balance)} ${wallet.currencySymbol}`;
}

