import type { Event, PmService, QuoteMode, TradeReceipt, UserPosition, WalletSnapshot } from "../../types/index.js";
import { normalizePmLocale, type PmLocale } from "../../types/locale.js";
import { getPmDisplayCopy } from "../../mocks/locale.js";
import { applyCopy, copy } from "./copy.js";
import { tradeHistory } from "./history.js";
import { MyPositionsCashOutList } from "./positions.js";
import { betSlipFormat, required, type BetSlipSelection } from "./shared.js";
import { tradeTicket } from "./ticket.js";

export { MyPositionsCashOutList } from "./positions.js";
export type { PositionsHandle, PositionsOptions, PositionsState } from "./positions.js";
export type { BetSlipSelection } from "./shared.js";

export type BetSlipTab = "order" | "positions" | "history";
export type BetSlipTransaction = TradeReceipt;

export interface BetSlipState {
  event: Event | null;
  selection: BetSlipSelection | null;
  wallet: WalletSnapshot;
  positions: readonly UserPosition[];
  transactions?: readonly TradeReceipt[];
  quoteMode?: QuoteMode;
  locale?: PmLocale;
}

export interface AdaptiveBetSlipOptions {
  service: PmService;
  state: BetSlipState;
  bottomNav?: HTMLElement | null;
  onSelect: (selection: BetSlipSelection, trigger: HTMLElement) => void;
  onTransaction: (result: BetSlipTransaction) => void;
  onRefresh: () => void;
  /** True while the phone sheet is open. Use this to clear floating host tools. */
  onOpenChange?: (open: boolean) => void;
  onBrowse?: (trigger: HTMLElement) => void;
}

export interface AdaptiveBetSlipHandle {
  update(state: BetSlipState): void;
  open(tab: BetSlipTab, trigger?: HTMLElement): void;
  openSell(positionId: string, trigger?: HTMLElement): void;
  close(): void;
  isOpen(): boolean;
  setBottomNav(element: HTMLElement | null): void;
  destroy(): void;
}

const markup = `
  <button type="button" class="pm-bs-launcher" hidden></button>
  <div class="pm-bs-backdrop" hidden></div>
  <section class="pm-bs-sheet" data-copy-aria="sheet">
    <header class="pm-bs-header">
      <span class="pm-bs-wallet"></span>
      <button class="pm-bs-close" type="button" data-copy-aria="close" hidden>×</button>
    </header>
    <div class="pm-bs-tabs" role="tablist" data-copy-aria="sheet">
      <button type="button" role="tab" data-tab="order" data-copy="order"></button>
      <button type="button" role="tab" data-tab="positions" data-copy="positions"></button>
      <button type="button" role="tab" data-tab="history" data-copy="history"></button>
    </div>
    <form class="pm-bs-order" role="tabpanel" data-panel="order" novalidate></form>
    <div class="pm-bs-positions-panel" role="tabpanel" data-panel="positions" hidden></div>
    <div class="pm-bs-history-panel" role="tabpanel" data-panel="history" hidden></div>
  </section>`;
let nextPanelId = 0;
const tabNames: readonly BetSlipTab[] = ["order", "positions", "history"];

export function AdaptiveBetSlipContainer(host: HTMLElement, options: AdaptiveBetSlipOptions): AdaptiveBetSlipHandle {
  const root = document.createElement("div");
  root.className = "pm-bs";
  root.innerHTML = markup;
  const launcher = required<HTMLButtonElement>(root, ".pm-bs-launcher");
  const sheet = required<HTMLElement>(root, ".pm-bs-sheet");
  const backdrop = required<HTMLElement>(root, ".pm-bs-backdrop");
  const wallet = required<HTMLElement>(root, ".pm-bs-wallet");
  const closeButton = required<HTMLButtonElement>(root, ".pm-bs-close");
  const order = required<HTMLFormElement>(root, "[data-panel=order]");
  const positionsPanel = required<HTMLElement>(root, "[data-panel=positions]");
  const historyPanel = required<HTMLElement>(root, "[data-panel=history]");
  const tabs = {
    order: required<HTMLButtonElement>(root, "[data-tab=order]"),
    positions: required<HTMLButtonElement>(root, "[data-tab=positions]"),
    history: required<HTMLButtonElement>(root, "[data-tab=history]"),
  };
  const panels = { order, positions: positionsPanel, history: historyPanel };
  const mobile = matchMedia("(max-width: 767px)");
  const viewport = window.visualViewport;
  const listeners = new AbortController();
  const listen = { signal: listeners.signal };
  let state = options.state;
  let activeTab: BetSlipTab = state.selection ? "order" : "positions";
  let sheetOpen = false;
  let reportedOpen = false;
  let returnFocus: HTMLElement | null = null;
  let bottomNav: HTMLElement | null = null;

  const id = `pm-bs-${++nextPanelId}`;
  sheet.id = id;
  launcher.setAttribute("aria-controls", id);
  for (const name of tabNames) {
    tabs[name].id = `${id}-tab-${name}`;
    panels[name].id = `${id}-${name}`;
    tabs[name].setAttribute("aria-controls", panels[name].id);
    panels[name].setAttribute("aria-labelledby", tabs[name].id);
  }
  host.append(root);

  const history = tradeHistory(historyPanel, options.onBrowse ? trigger => {
    close();
    options.onBrowse?.(trigger);
  } : undefined);
  const ticket = tradeTicket(order, {
    service: options.service, state, id, onRefresh: options.onRefresh,
    onPositions: () => setTab("positions", true),
    onPendingChange: () => updatePositions(),
    onTransaction(result) {
      if (root.isConnected) updateHistory(options.service.getTransactions());
      options.onTransaction(result);
    },
  });
  const positions = MyPositionsCashOutList(positionsPanel, {
    state: { positions: state.positions, currencySymbol: state.wallet.currencySymbol, locale: normalizePmLocale(state.locale) },
    onSelect: options.onSelect,
    onSell: openSell,
  });

  function setTab(tab: BetSlipTab, focus = false): void {
    activeTab = tab;
    for (const name of tabNames) {
      const active = tab === name;
      tabs[name].tabIndex = active ? 0 : -1;
      tabs[name].setAttribute("aria-selected", String(active));
      panels[name].hidden = !active;
    }
    if (focus) tabs[tab].focus({ preventScroll: true });
  }

  function measureViewport(): void {
    if (!mobile.matches) return;
    const layoutHeight = window.innerHeight;
    const viewportTop = viewport?.offsetTop ?? 0;
    const viewportBottom = viewportTop + (viewport?.height ?? layoutHeight);
    const covered = Math.max(0, layoutHeight - viewportBottom);
    let navClearance = 0;
    if (bottomNav?.isConnected && getComputedStyle(bottomNav).visibility !== "hidden") {
      for (const element of [bottomNav, ...Array.from(bottomNav.querySelectorAll("*"))]) {
        const box = element.getBoundingClientRect();
        if (!box.height || !box.width || box.bottom <= viewportTop || box.top >= viewportBottom ||
            getComputedStyle(element).visibility !== "visible") continue;
        navClearance = Math.max(navClearance, layoutHeight - box.top + 8);
      }
    }
    root.style.setProperty("--pm-bs-viewport-offset", `${covered}px`);
    root.style.setProperty("--pm-bs-visible-height", `${viewport?.height ?? layoutHeight}px`);
    const navTop = bottomNav?.getBoundingClientRect();
    const sheetClearance = navTop?.height ? Math.max(0, layoutHeight - navTop.top) : 0;
    root.style.setProperty("--pm-bs-sheet-bottom", `${Math.max(covered, sheetClearance)}px`);
    root.style.setProperty("--pm-bs-nav-clearance", `${navClearance}px`);
  }

  const navObserver = new ResizeObserver(measureViewport);
  function setBottomNav(element: HTMLElement | null): void {
    navObserver.disconnect();
    bottomNav = element;
    if (element) navObserver.observe(element);
    measureViewport();
  }

  function isOpen(): boolean {
    return mobile.matches && sheetOpen;
  }

  function syncLayout(): void {
    const phone = mobile.matches;
    sheet.hidden = phone && !sheetOpen;
    backdrop.hidden = !phone || !sheetOpen;
    launcher.hidden = !phone || sheetOpen || !state.selection;
    launcher.setAttribute("aria-expanded", String(isOpen()));
    closeButton.hidden = !phone;
    if (phone) sheet.setAttribute("role", "dialog");
    else sheet.removeAttribute("role");
    measureViewport();
    if (reportedOpen !== isOpen()) {
      reportedOpen = isOpen();
      options.onOpenChange?.(reportedOpen);
    }
  }

  function reveal(tab: BetSlipTab, trigger?: HTMLElement): void {
    if (mobile.matches && !sheetOpen) {
      returnFocus = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    }
    if (mobile.matches) sheetOpen = true;
    syncLayout();
    setTab(tab, true);
  }

  function open(tab: BetSlipTab, trigger?: HTMLElement): void {
    if (tab === "order") ticket.startBuy();
    if (tab === "history") updateHistory();
    reveal(tab, trigger);
  }

  function openSell(positionId: string, trigger?: HTMLElement): void {
    if (ticket.startSell(positionId)) reveal("order", trigger);
  }

  function close(): void {
    if (!isOpen()) return;
    sheetOpen = false;
    syncLayout();
    const previous = returnFocus;
    returnFocus = null;
    if (previous?.isConnected && previous !== document.body && !sheet.contains(previous)) {
      previous.focus({ preventScroll: true });
      if (document.activeElement === previous) return;
    }
    launcher.focus({ preventScroll: true });
  }

  function updatePositions(): void {
    positions.update({
      positions: state.positions, currencySymbol: state.wallet.currencySymbol,
      locale: normalizePmLocale(state.locale), pending: ticket.pending(),
    });
  }

  function updateHistory(transactions = state.transactions ?? options.service.getTransactions()): void {
    history.update(transactions, normalizePmLocale(state.locale));
  }

  function update(next: BetSlipState): void {
    state = next;
    const locale = normalizePmLocale(state.locale);
    if (root.lang !== locale) {
      root.lang = locale;
      applyCopy(root, locale);
    }
    const currency = state.wallet.currencySymbol;
    const format = betSlipFormat(locale);
    wallet.textContent = `${copy(locale, "wallet")} ${format.money(state.wallet.balance, currency)}`;
    wallet.dataset.walletSequence = String(state.wallet.sequence);
    const selected = state.selection;
    const market = state.event?.markets.find(item => item.marketId === selected?.marketId);
    if (market && selected) {
      const label = getPmDisplayCopy(locale).marketLabel(market.marketId, market.label);
      launcher.textContent = [copy(locale, "order"), label, copy(locale, selected.side === "YES" ? "yes" : "no")].join(" · ");
    } else {
      launcher.textContent = `${copy(locale, "positions")} · ${format.number(state.positions.length)}`;
    }
    ticket.update(state);
    updatePositions();
    updateHistory();
  }

  for (const [index, name] of tabNames.entries()) {
    tabs[name].addEventListener("click", () => setTab(name), listen);
    tabs[name].addEventListener("keydown", event => {
      let target: BetSlipTab | undefined;
      if (event.key === "Home") target = tabNames[0];
      else if (event.key === "End") target = tabNames.at(-1);
      else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        const offset = event.key === "ArrowLeft" ? -1 : 1;
        target = tabNames[(index + offset + tabNames.length) % tabNames.length];
      }
      if (target) {
        event.preventDefault();
        setTab(target, true);
      }
    }, listen);
  }
  launcher.addEventListener("click", () => reveal(activeTab, launcher), listen);
  closeButton.addEventListener("click", close, listen);
  backdrop.addEventListener("click", close, listen);
  document.addEventListener("keydown", event => {
    const target = event.target;
    if (!isOpen() || event.defaultPrevented || !(target instanceof Node) ||
        (!sheet.contains(target) && !bottomNav?.contains(target))) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Tab") {
      const controls = Array.from(sheet.querySelectorAll<HTMLElement>("button, input, select, [tabindex]"))
        .filter(element => element.tabIndex >= 0 && !element.matches(":disabled") &&
          element.getClientRects().length > 0 && getComputedStyle(element).visibility === "visible");
      const index = controls.indexOf(document.activeElement as HTMLElement);
      if (index === -1 || (event.shiftKey ? index === 0 : index === controls.length - 1)) {
        event.preventDefault();
        const fallback = event.shiftKey ? controls.at(-1) : controls[0];
        const fromHeading = index === -1 && sheet.contains(target) && !event.shiftKey;
        if (fromHeading) {
          const nextControl = controls.find(control =>
            Boolean(target.compareDocumentPosition(control) & Node.DOCUMENT_POSITION_FOLLOWING));
          (nextControl ?? fallback)?.focus();
        } else {
          fallback?.focus();
        }
      }
    }
  }, listen);
  mobile.addEventListener("change", () => {
    if (mobile.matches && sheet.contains(document.activeElement)) sheetOpen = true;
    syncLayout();
  }, listen);
  window.addEventListener("resize", measureViewport, listen);
  viewport?.addEventListener("resize", measureViewport, listen);
  viewport?.addEventListener("scroll", measureViewport, listen);
  setBottomNav(options.bottomNav ?? null);
  update(state);
  setTab(activeTab);
  syncLayout();

  return {
    update, open, openSell, close, isOpen, setBottomNav,
    destroy() {
      listeners.abort();
      navObserver.disconnect();
      ticket.destroy();
      positions.destroy();
      if (reportedOpen) options.onOpenChange?.(false);
      root.remove();
    },
  };
}
