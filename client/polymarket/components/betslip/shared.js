import { errors } from "./copy.js";
const makeFormatters = (locale) => ({
    money: new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    number: new Intl.NumberFormat(locale, { maximumFractionDigits: 4 }),
    exact: new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }),
    percent: new Intl.NumberFormat(locale, { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2 }),
});
const formatters = { "zh-TW": makeFormatters("zh-TW"),
    "zh-CN": makeFormatters("zh-CN"), en: makeFormatters("en") };
export function betSlipFormat(locale) {
    const format = formatters[locale];
    const sign = (value, signed) => signed && value > 0 ? "+" : "";
    const percent = (value, signed = false) => value === null ? "—" : `${sign(value, signed)}${format.percent.format(value / 100)}`;
    return {
        money: (amount, currency, signed = false) => `${sign(amount, signed)}${format.money.format(amount)} ${currency}`,
        number: (value) => value === null ? "—" : format.number.format(value),
        exact: (value) => value === null ? "—" : format.exact.format(value),
        odds: (value) => value === null ? "—" : `${format.money.format(value)}x`,
        percent,
        impact(value, level) {
            const label = percent(value);
            const threshold = level === "RED" ? 5 : level === "YELLOW" ? 2 : null;
            return value !== null && threshold !== null && value > threshold && label === percent(threshold)
                ? `>${label}` : label;
        },
    };
}
export function setAvailable(button, available) {
    button.setAttribute("aria-disabled", String(!available));
}
export function idempotencyKey(action) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return `pm-${action}-${Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("")}`;
}
export function serviceError(error) {
    const body = error !== null && typeof error === "object" ? error : {};
    const code = "code" in body ? body.code : "";
    const recognized = typeof code === "string" && Object.hasOwn(errors.en, code)
        ? code : "INVALID_REQUEST";
    return {
        code: recognized,
        message: "message" in body && typeof body.message === "string" ? body.message : errors.en[recognized],
    };
}
export function required(parent, selector) {
    const element = parent.querySelector(selector);
    if (!element)
        throw new Error(`Missing bet slip element: ${selector}`);
    return element;
}
