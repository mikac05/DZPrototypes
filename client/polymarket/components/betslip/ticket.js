import { sameShares } from "../../engine/trade.js";
import { getPmDisplayCopy } from "../../mocks/locale.js";
import { DEFAULT_QUOTE_MODE } from "../../types/index.js";
import { normalizePmLocale } from "../../types/locale.js";
import { applyCopy, copy, errors } from "./copy.js";
import { betSlipFormat, idempotencyKey, required, serviceError, setAvailable } from "./shared.js";
const metrics = {
    shares: "shares",
    average: "average",
    gross: "gross",
    fee: "fee",
    net: "debit",
    payout: "payout",
    profit: "profit",
    realized: "realized",
    impact: "impact",
    depth: "depth",
    limit: "amountLimit",
};
const markup = `
  <div class="pm-bs-order-body">
    <p class="pm-bs-note" data-copy="noSelection"></p>
    <div class="pm-bs-ticket" hidden>
      <div class="pm-bs-ticket-heading">
        <p class="pm-bs-note" data-event></p>
        <h3 class="pm-bs-market"></h3>
        <p class="pm-bs-note pm-bs-reference" data-reference hidden></p>
      </div>
      <div class="pm-bs-edit">
        <div class="pm-bs-segment" role="group" data-copy-aria="actions">
          <button type="button" data-action="BUY" data-copy="buy" aria-pressed="true"></button>
          <button type="button" data-action="SELL" data-copy="sell" aria-pressed="false"></button>
        </div>
        <label class="pm-bs-position-picker" hidden><span data-copy="holdings"></span><select></select></label>
        <div class="pm-bs-segment" role="group" data-copy-aria="inputType">
          <button type="button" data-kind="AMOUNT" data-copy="amount"></button>
          <button type="button" data-kind="SHARES" data-copy="shares"></button>
        </div>
        <label class="pm-bs-stake">
          <span data-input-label></span>
          <span class="pm-bs-amount"><input type="text" inputmode="decimal" autocomplete="off" maxlength="24" required><span data-unit aria-hidden="true"></span></span>
        </label>
        <div class="pm-bs-chips" data-buy-chips role="group" data-copy-aria="shortcuts">
          <button type="button" data-add="10">+10</button>
          <button type="button" data-add="50">+50</button>
          <button type="button" data-add="100">+100</button>
          <button type="button" data-add="500">+500</button>
          <button type="button" data-max>MAX</button>
        </div>
        <div class="pm-bs-chips" data-sell-chips role="group" data-copy-aria="shortcuts">
          <button type="button" data-fraction="0.25">25%</button>
          <button type="button" data-fraction="0.50">50%</button>
          <button type="button" data-all data-copy="allShares"></button>
        </div>
        <p class="pm-bs-note pm-bs-sell-depth" data-all-note hidden></p>
      </div>
      <section class="pm-bs-quote">
        <h4 class="pm-bs-review-title" tabindex="-1" hidden></h4>
        <dl class="pm-bs-values">
          ${Object.entries(metrics).map(([field, label]) => `<dt data-label="${field}" data-copy="${label}"></dt><dd data-field="${field}"></dd>`).join("")}
        </dl>
        <button class="pm-bs-secondary pm-bs-action" type="button" data-cap data-copy="quoteLimit" hidden></button>
      </section>
      <section class="pm-bs-success" hidden>
        <h4 tabindex="-1"></h4>
        <dl class="pm-bs-values">
          <dt data-copy="shares"></dt><dd data-result="shares"></dd>
          <dt data-copy="average"></dt><dd data-result="average"></dd>
          <dt data-result-label></dt><dd data-result="amount"></dd>
          <dt data-copy="postBalance"></dt><dd data-result="wallet"></dd>
          <dt data-copy="heldShares"></dt><dd data-result="quantity"></dd>
          <dt data-copy="cost"></dt><dd data-result="cost"></dd>
          <dt data-copy="realized"></dt><dd data-result="pnl"></dd>
        </dl>
      </section>
    </div>
  </div>
  <footer class="pm-bs-order-footer" hidden>
    <p class="pm-bs-status" role="status"></p>
    <div class="pm-bs-footer-actions">
      <button class="pm-bs-secondary" type="button" data-cancel data-copy="cancel" hidden></button>
      <button class="pm-bs-secondary" type="button" data-refresh data-copy="refresh" hidden></button>
      <button class="pm-bs-action" type="submit" data-review data-copy="review"></button>
      <button class="pm-bs-action" type="submit" data-confirm hidden></button>
      <button class="pm-bs-secondary" type="button" data-positions data-copy="showPositions" hidden></button>
      <button class="pm-bs-action" type="button" data-next data-copy="nextTrade" hidden></button>
    </div>
  </footer>`;
function floor(value, digits) {
    const scale = 10 ** digits;
    const scaled = value * scale;
    return Math.floor(scaled + Number.EPSILON * Math.abs(scaled) * 4) / scale;
}
function parseValue(text, kind) {
    const match = /^(\d+)(?:[.,](\d*))?$/.exec(text.trim());
    if (!match || (kind === "AMOUNT" && (match[2]?.length ?? 0) > 2))
        return null;
    const value = Number(text.trim().replace(",", "."));
    if (kind === "AMOUNT" && !Number.isSafeInteger(Math.round(value * 100)))
        return null;
    return Number.isFinite(value) && value > 0 ? value : null;
}
const decimalInput = new Intl.NumberFormat("en", { useGrouping: false, maximumFractionDigits: 20 });
function matchPosition(positions, marketId, side) {
    return positions.filter(item => item.marketId === marketId && item.side === side);
}
export function tradeTicket(form, options) {
    form.innerHTML = markup;
    const ticket = required(form, ".pm-bs-ticket");
    const noSelection = required(form, '[data-copy="noSelection"]');
    const editor = required(form, ".pm-bs-edit");
    const preview = required(form, ".pm-bs-quote");
    const reviewHeading = required(form, ".pm-bs-review-title");
    const success = required(form, ".pm-bs-success");
    const successHeading = required(success, "h4");
    const input = required(form, "input");
    const positionPicker = required(form, "select");
    const pickerLabel = required(form, ".pm-bs-position-picker");
    const footer = required(form, "footer");
    const status = required(form, "[role=status]");
    const reviewButton = required(form, "[data-review]");
    const submit = required(form, "[data-confirm]");
    const cancel = required(form, "[data-cancel]");
    const refresh = required(form, "[data-refresh]");
    const showPositions = required(form, "[data-positions]");
    const next = required(form, "[data-next]");
    const cap = required(form, "[data-cap]");
    const all = required(form, "[data-all]");
    const allNote = required(form, "[data-all-note]");
    const buy = required(form, "[data-action=BUY]");
    const sell = required(form, "[data-action=SELL]");
    const buttonKinds = Array.from(form.querySelectorAll("[data-kind]"));
    const fractions = Array.from(form.querySelectorAll("[data-fraction]"));
    let state = options.state;
    let locale = normalizePmLocale(state.locale);
    let action = "BUY";
    let kind = "AMOUNT";
    let step = "edit";
    let positionId = null;
    let sellingTarget = null;
    let quote = null;
    let receipt = null;
    let execution = null;
    let failure = null;
    let refreshNeeded = false;
    let timer;
    let disposed = false;
    let pickerRevision = "";
    status.id = `${options.id}-status`;
    input.setAttribute("aria-describedby", status.id);
    reviewButton.setAttribute("aria-describedby", status.id);
    submit.setAttribute("aria-describedby", status.id);
    reviewHeading.id = `${options.id}-review`;
    preview.removeAttribute("aria-labelledby");
    const sellPosition = () => state.positions.find(item => item.positionId === positionId);
    const pending = () => step === "pending";
    const sellCandidates = () => {
        const selected = action === "SELL" ? sellingTarget : state.selection;
        return matchPosition(state.positions, selected?.marketId, selected?.side);
    };
    const market = () => state.event?.slug === state.selection?.eventSlug
        ? state.event?.markets.find(item => item.marketId === state.selection?.marketId) : undefined;
    const activeVersion = () => action === "BUY" ? market()?.bookVersion : sellPosition()?.bookVersion;
    const expired = () => !!quote && (Date.now() >= Date.parse(quote.expiresAt) || (activeVersion() ?? 0) > quote.bookVersion);
    function clearQuote() {
        quote = null;
        execution = null;
        failure = null;
        refreshNeeded = false;
    }
    function reset(nextAction, position) {
        step = "edit";
        receipt = null;
        sellingTarget = position ?? null;
        positionId = position?.positionId ?? null;
        action = nextAction;
        kind = nextAction === "BUY" ? "AMOUNT" : "SHARES";
        input.value = "";
        clearQuote();
    }
    function formInput() {
        if (kind === "ALL")
            return { kind };
        const value = parseValue(input.value, kind);
        return value === null ? null : { kind, value };
    }
    function validation() {
        if (kind === "ALL" || !input.value.trim())
            return "";
        const value = parseValue(input.value, kind);
        if (value === null)
            return copy(locale, kind === "AMOUNT" ? "invalidAmount" : "invalidShares");
        const format = betSlipFormat(locale);
        if (action === "BUY" && kind === "AMOUNT" && market() && state.event) {
            const { minStake, maxStakePerOrder, currencySymbol } = state.event.platformConfig;
            if (value < minStake || value > maxStakePerOrder) {
                return `${copy(locale, "stakeRange")} · ${format.number(minStake)}–${format.number(maxStakePerOrder)} ${currencySymbol}`;
            }
        }
        const holding = sellPosition();
        if (action === "SELL" && kind === "SHARES" && holding && value > holding.heldShares && !sameShares(value, holding.heldShares)) {
            return `${copy(locale, "sellRange")} · ${format.exact(holding.heldShares)}`;
        }
        return "";
    }
    function request(input) {
        if (action === "SELL")
            return positionId && sellPosition() ? { action, positionId, input } : null;
        const selection = state.selection;
        return selection && market() && input.kind !== "ALL"
            ? { action, marketId: selection.marketId, side: selection.side, input } : null;
    }
    function getQuote() {
        clearQuote();
        const value = formInput();
        if (!value || validation())
            return;
        const order = request(value);
        if (!order)
            return;
        try {
            quote = options.service.quoteTrade(order);
        }
        catch (error) {
            const errorBody = serviceError(error);
            failure = errorBody.code;
        }
    }
    function changeDraft(nextKind, value) {
        if (step !== "edit")
            return;
        kind = nextKind;
        input.value = value;
        getQuote();
        render();
    }
    function renderPicker() {
        const candidates = sellCandidates();
        const { exact } = betSlipFormat(locale);
        pickerLabel.hidden = action !== "SELL" || candidates.length < 2;
        const signature = JSON.stringify([locale, candidates.map(item => [item.positionId, item.heldShares])]);
        if (signature !== pickerRevision) {
            pickerRevision = signature;
            positionPicker.replaceChildren(...candidates.map((item, index) => {
                const itemOption = document.createElement("option");
                itemOption.value = item.positionId;
                itemOption.textContent = `${index + 1} · ${exact(item.heldShares)} ${copy(locale, "shares")}`;
                return itemOption;
            }));
        }
        if (positionId)
            positionPicker.value = positionId;
    }
    function render() {
        window.clearTimeout(timer);
        const selected = action === "SELL" ? sellingTarget : state.selection;
        const currentMarket = market();
        const hasTarget = action === "SELL" ? !!selected : !!currentMarket;
        const showingSuccess = step === "success" && !!receipt;
        const editing = step === "edit";
        const review = step === "review" || pending();
        const active = document.activeElement;
        const { currencySymbol: currency } = state.wallet;
        const format = betSlipFormat(locale);
        const display = getPmDisplayCopy(locale);
        noSelection.hidden = hasTarget || showingSuccess || pending();
        ticket.hidden = !noSelection.hidden;
        footer.hidden = ticket.hidden;
        editor.hidden = !editing;
        preview.hidden = showingSuccess;
        success.hidden = !showingSuccess;
        reviewHeading.hidden = !review;
        if (review)
            preview.setAttribute("aria-labelledby", reviewHeading.id);
        else
            preview.removeAttribute("aria-labelledby");
        if (form.lang !== locale) {
            applyCopy(form, locale);
            form.lang = locale;
        }
        if (ticket.hidden)
            return;
        const marketId = receipt?.quote.marketId ?? selected?.marketId;
        const eventSlug = receipt?.quote.eventSlug ?? selected?.eventSlug;
        const outcome = receipt?.quote.side ?? selected?.side;
        const marketFallback = action === "SELL" ? sellingTarget?.marketLabel : currentMarket?.label;
        const marketLabel = marketId ? display.marketLabel(marketId, marketFallback ?? receipt?.position?.marketLabel ?? marketId) : "";
        const eventTitle = eventSlug ? display.eventTitle(eventSlug, state.event?.slug === eventSlug ? state.event.title : marketLabel) : "";
        required(ticket, "[data-event]").textContent = eventTitle === marketLabel ? "" : eventTitle;
        required(ticket, "h3").textContent = `${marketLabel} · ${copy(locale, outcome === "YES" ? "yes" : "no")}`;
        const marketSnapshot = state.event?.slug === eventSlug
            ? state.event?.markets.find(item => item.marketId === marketId) : undefined;
        const odds = outcome === "YES" ? marketSnapshot?.yesQuote : marketSnapshot?.noQuote;
        const mode = state.quoteMode ?? DEFAULT_QUOTE_MODE;
        const valuesForMode = [
            ...(mode !== "DECIMAL" && odds?.probPct != null ? [`${format.number(odds.probPct)}%`] : []),
            ...(mode !== "PROB" && odds?.decimalOdds != null ? [format.odds(odds.decimalOdds)] : []),
        ];
        const reference = required(ticket, "[data-reference]");
        reference.hidden = !valuesForMode.length || !editing;
        reference.textContent = `${copy(locale, "reference")} · ${valuesForMode.join(" · ")}`;
        const selling = action === "SELL";
        const holding = sellPosition();
        buy.setAttribute("aria-pressed", String(!selling));
        sell.setAttribute("aria-pressed", String(selling));
        setAvailable(sell, sellCandidates().length > 0);
        setAvailable(buy, !!currentMarket);
        renderPicker();
        for (const button of buttonKinds)
            button.setAttribute("aria-pressed", String(button.dataset.kind === (kind === "ALL" ? "SHARES" : kind)));
        all.setAttribute("aria-pressed", String(kind === "ALL"));
        const sellBook = holding?.cashOutQuote;
        const canSellAll = !!holding && !sellBook?.isLiquidityInsufficient;
        setAvailable(all, canSellAll);
        allNote.hidden = !selling || !sellBook?.isLiquidityInsufficient;
        allNote.textContent = selling && sellBook?.isLiquidityInsufficient
            ? `${copy(locale, "depth")} · ${format.exact(sellBook.filledShares)}` : "";
        allNote.id = `${options.id}-sell-depth`;
        if (allNote.hidden)
            all.removeAttribute("aria-describedby");
        else
            all.setAttribute("aria-describedby", allNote.id);
        for (const chip of fractions) {
            const value = holding ? holding.heldShares * Number(chip.dataset.fraction) : null;
            chip.setAttribute("aria-pressed", String(value !== null && kind === "SHARES" && value === parseValue(input.value, kind)));
        }
        required(form, "[data-buy-chips]").hidden = selling || kind !== "AMOUNT";
        required(form, "[data-sell-chips]").hidden = !selling;
        required(form, "[data-input-label]").textContent = copy(locale, kind !== "AMOUNT" ? "shares" : selling ? "receiveAmount" : "stake");
        required(form, "[data-unit]").textContent = kind === "AMOUNT" ? currency : "";
        input.readOnly = kind === "ALL";
        const invalid = editing ? validation() : "";
        if (invalid || (editing && quote?.errorCode === "INVALID_STAKE"))
            input.setAttribute("aria-invalid", "true");
        else
            input.removeAttribute("aria-invalid");
        const stale = expired();
        const blocked = selling && !holding;
        const paused = (selling ? holding : marketSnapshot)?.tradingStatus === "PAUSED";
        editor.inert = paused;
        form.toggleAttribute("data-paused", paused);
        const canTrade = !paused && !!quote?.executable && !stale && !refreshNeeded && !blocked;
        const problem = failure ?? quote?.errorCode;
        const fullSale = selling && (quote?.input.kind === "ALL" || (!!holding && !!quote && sameShares(quote.shares, holding.heldShares)));
        reviewHeading.textContent = fullSale && quote
            ? `${copy(locale, "fullSell")} · ${format.exact(quote.shares)} ${copy(locale, "shares")}`
            : copy(locale, selling ? "reviewSell" : "reviewBuy");
        const amountLimit = quote?.maxAmount ?? null;
        const sharesLimit = quote?.maxShares ?? null;
        const impact = quote ? format.impact(quote.priceImpactPct, quote.impactLevel) : "—";
        const values = {
            shares: format.exact(quote?.shares ?? null),
            average: format.number(quote?.averagePrice ?? null),
            gross: quote ? format.money(quote.grossAmount, currency) : "—",
            fee: quote ? format.money(quote.feeAmount, currency) : "—",
            net: quote ? format.money(quote.netAmount, currency) : "—",
            payout: quote?.executable ? format.money(quote.shares, currency) : "—",
            profit: quote?.executable ? format.money(quote.shares - quote.netAmount, currency, true) : "—",
            realized: quote?.executable ? format.money(quote.netAmount - quote.allocatedCost, currency, true) : "—",
            impact, depth: format.exact(sharesLimit), limit: amountLimit === null ? "—" : format.money(amountLimit, currency),
        };
        for (const [name, value] of Object.entries(values)) {
            const datum = required(preview, `[data-field=${name}]`);
            const label = required(preview, `[data-label=${name}]`);
            datum.textContent = value;
            const quantity = name === "shares" ? quote?.shares : name === "depth" ? sharesLimit : null;
            if (quantity != null)
                datum.title = new Intl.NumberFormat(locale, { maximumFractionDigits: 8 }).format(quantity);
            else
                datum.removeAttribute("title");
            datum.hidden = label.hidden = (selling && (name === "payout" || name === "profit")) ||
                (!selling && name === "realized") || (review && (name === "depth" || name === "limit"));
        }
        required(preview, "[data-label=net]").textContent = copy(locale, selling ? "credit" : "debit");
        preview.dataset.impact = quote?.impactLevel ?? "NONE";
        for (const element of [preview, submit]) {
            element.dataset.action = action;
            element.dataset.marketId = marketId ?? "";
            element.dataset.side = outcome ?? "";
            element.dataset.quoteId = quote?.quoteId ?? "";
            element.dataset.bookVersion = quote ? String(quote.bookVersion) : "";
            element.dataset.positionId = positionId ?? "";
        }
        cap.hidden = !editing || quote?.errorCode !== "INSUFFICIENT_LIQUIDITY" ||
            !(kind === "AMOUNT" ? amountLimit : sharesLimit);
        refresh.hidden = paused || pending() || showingSuccess || blocked || problem === "EVENT_CLOSED" || !(stale || refreshNeeded);
        cancel.hidden = !review;
        setAvailable(cancel, !pending());
        showPositions.hidden = !showingSuccess && !paused;
        next.hidden = !showingSuccess;
        reviewButton.hidden = !editing;
        submit.hidden = !review;
        submit.textContent = copy(locale, pending() ? "pending" : fullSale ? "confirmAll" : selling ? "confirmSell" : "confirmBuy");
        form.setAttribute("aria-busy", String(pending()));
        setAvailable(reviewButton, editing && canTrade);
        setAvailable(submit, !pending() && canTrade);
        if ((active === cap && cap.hidden) || (active === refresh && refresh.hidden)) {
            (review ? submit : reviewButton).focus({ preventScroll: true });
        }
        const message = pending() ? ""
            : showingSuccess ? ""
                : paused ? { en: "Trading paused. You can still view your positions.", "zh-TW": "暫停交易，仍可查看持倉。", "zh-CN": "暂停交易，仍可查看持仓。" }[locale]
                    : invalid ? invalid
                        : blocked ? errors[locale].NOT_FOUND
                            : problem === "EVENT_CLOSED" ? errors[locale].EVENT_CLOSED
                                : stale || refreshNeeded ? errors[locale][failure ?? "STALE_QUOTE"]
                                    : problem ? errors[locale][problem]
                                        : !quote ? copy(locale, "quotePrompt")
                                            : quote.impactLevel === "NONE" ? ""
                                                : `${copy(locale, quote.impactLevel === "RED" ? "highImpact" : "shownImpact")} · ${impact}`;
        if (status.textContent !== message)
            status.textContent = message;
        if (showingSuccess && receipt)
            renderSuccess(receipt);
        if (!stale && quote && !pending() && !showingSuccess) {
            timer = window.setTimeout(render, Math.max(1, Math.min(2_147_483_647, Date.parse(quote.expiresAt) - Date.now())));
        }
    }
    function renderSuccess(result) {
        const selling = result.quote.action === "SELL";
        const { wallet } = result;
        const format = betSlipFormat(locale);
        successHeading.textContent = copy(locale, selling ? "sellSuccess" : "buySuccess");
        required(success, "[data-result-label]").textContent = copy(locale, selling ? "credit" : "debit");
        const values = {
            shares: format.exact(result.quote.shares),
            average: format.number(result.quote.averagePrice),
            amount: format.money(result.quote.netAmount, wallet.currencySymbol),
            wallet: format.money(wallet.balance, wallet.currencySymbol),
            quantity: format.exact(result.position?.heldShares ?? 0),
            cost: format.money(result.position?.costBasis ?? 0, wallet.currencySymbol),
            pnl: result.realizedPnl === null ? "—" : format.money(result.realizedPnl, wallet.currencySymbol, true),
        };
        for (const [name, value] of Object.entries(values)) {
            const field = required(success, `[data-result=${name}]`);
            field.textContent = value;
            field.hidden = !selling && name === "pnl";
            if (field.previousElementSibling instanceof HTMLElement)
                field.previousElementSibling.hidden = field.hidden;
        }
    }
    function startSell(id) {
        const position = state.positions.find(item => item.positionId === id);
        if (!position || pending())
            return false;
        reset("SELL", position);
        render();
        return true;
    }
    function startBuy(force = false) {
        if (pending() || (!force && action === "BUY" && step === "edit"))
            return;
        reset("BUY");
        render();
    }
    function useLimit() {
        if (!quote || step !== "edit")
            return;
        if (kind === "AMOUNT")
            changeDraft("AMOUNT", String(floor(quote.maxAmount, 2)));
        else
            changeDraft("SHARES", decimalInput.format(quote.maxShares));
        input.focus({ preventScroll: true });
    }
    async function commit() {
        if (!execution || pending())
            return;
        const restore = form.contains(document.activeElement);
        const outgoing = execution;
        step = "pending";
        failure = null;
        render();
        options.onPendingChange();
        let result;
        try {
            result = await options.service.executeTrade(outgoing);
        }
        catch (error) {
            const body = serviceError(error);
            failure = body.code;
            refreshNeeded = ["STALE_QUOTE", "IDEMPOTENCY_CONFLICT", "INSUFFICIENT_LIQUIDITY", "INSUFFICIENT_BALANCE"].includes(body.code);
            step = "review";
            if (!disposed) {
                render();
                options.onPendingChange();
                if (body.code === "NOT_FOUND" || body.code === "STALE_QUOTE")
                    options.onRefresh();
            }
            return;
        }
        receipt = result;
        step = "success";
        if (!disposed) {
            render();
            if (restore && form.getClientRects().length && (form.contains(document.activeElement) || document.activeElement === document.body))
                successHeading.focus({ preventScroll: true });
            options.onPendingChange();
        }
        options.onTransaction(result);
    }
    form.addEventListener("submit", event => {
        event.preventDefault();
        if (form.hasAttribute("data-paused") || !quote?.executable || expired() || refreshNeeded || pending() || step === "success" ||
            (action === "SELL" && !sellPosition()))
            return;
        if (step === "edit") {
            if (event.submitter === submit)
                return;
            execution = { quoteId: quote.quoteId, idempotencyKey: idempotencyKey(action.toLowerCase()) };
            step = "review";
            render();
            reviewHeading.focus({ preventScroll: true });
        }
        else if (event.submitter === submit) {
            void commit();
        }
    });
    submit.addEventListener("click", event => {
        if (event.detail > 1)
            event.preventDefault();
    });
    cancel.addEventListener("click", () => {
        if (pending())
            return;
        execution = null;
        step = "edit";
        render();
        reviewButton.focus({ preventScroll: true });
    });
    refresh.addEventListener("click", () => {
        if (pending())
            return;
        step = "edit";
        getQuote();
        render();
        input.focus({ preventScroll: true });
    });
    showPositions.addEventListener("click", options.onPositions);
    next.addEventListener("click", () => {
        startBuy(true);
        if (!ticket.hidden)
            input.focus({ preventScroll: true });
        else
            options.onPositions();
    });
    buy.addEventListener("click", () => { if (market())
        startBuy(); });
    sell.addEventListener("click", () => {
        const candidate = sellCandidates()[0];
        if (candidate && action !== "SELL" && startSell(candidate.positionId))
            sell.focus({ preventScroll: true });
    });
    positionPicker.addEventListener("change", () => startSell(positionPicker.value));
    for (const button of buttonKinds) {
        button.addEventListener("click", () => {
            const nextKind = button.dataset.kind === "SHARES" ? "SHARES" : "AMOUNT";
            if (nextKind !== kind)
                changeDraft(nextKind, "");
        });
    }
    input.addEventListener("input", () => {
        if (step !== "edit" || kind === "ALL")
            return;
        getQuote();
        render();
    });
    for (const chip of Array.from(form.querySelectorAll("[data-add]"))) {
        chip.addEventListener("click", () => {
            const cents = Math.round((parseValue(input.value, "AMOUNT") ?? 0) * 100) + Number(chip.dataset.add) * 100;
            changeDraft("AMOUNT", String(cents / 100));
        });
    }
    for (const chip of fractions) {
        chip.addEventListener("click", () => {
            const position = sellPosition();
            if (position)
                changeDraft("SHARES", decimalInput.format(position.heldShares * Number(chip.dataset.fraction)));
        });
    }
    required(form, "[data-max]").addEventListener("click", () => {
        const maximum = floor(Math.min(state.wallet.balance, state.event?.platformConfig.maxStakePerOrder ?? 0), 2);
        changeDraft("AMOUNT", String(maximum));
        if (quote?.errorCode === "INSUFFICIENT_LIQUIDITY" && quote.maxAmount > 0 && quote.maxAmount < maximum)
            useLimit();
    });
    all.addEventListener("click", () => {
        const position = sellPosition();
        if (position && !position.cashOutQuote.isLiquidityInsufficient)
            changeDraft("ALL", String(position.heldShares));
    });
    cap.addEventListener("click", useLimit);
    function update(nextState) {
        const priorVersion = activeVersion();
        const previous = state.selection;
        const nextSelection = nextState.selection;
        const changedPick = previous?.marketId !== nextSelection?.marketId || previous?.side !== nextSelection?.side ||
            previous?.eventSlug !== nextSelection?.eventSlug;
        const walletChanged = state.wallet.sequence !== nextState.wallet.sequence;
        state = nextState;
        locale = normalizePmLocale(state.locale);
        if (changedPick && action === "BUY" && step !== "success" && !pending())
            reset("BUY");
        else if (step === "edit" && !refreshNeeded &&
            (priorVersion !== activeVersion() || (action === "BUY" && walletChanged)))
            getQuote();
        render();
    }
    update(state);
    return {
        update, startSell, startBuy, pending,
        destroy() { disposed = true; window.clearTimeout(timer); },
    };
}
