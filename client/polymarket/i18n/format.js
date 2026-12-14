import { PM_DEMO_PRECISION } from "../types/demo.js";
const numberLocale = (locale) => locale === "zh-TW" ? "zh-Hant-TW" : locale;
function fixed(locale, value, min, max) {
    return new Intl.NumberFormat(numberLocale(locale), { minimumFractionDigits: min, maximumFractionDigits: max }).format(value);
}
/** Wallet, cost and fee amounts: always two places with the demo currency. */
export function formatMoney(locale, value, currency = "USDT") {
    if (value === null || value === undefined || !Number.isFinite(value))
        return "—";
    return `${fixed(locale, value, 2, PM_DEMO_PRECISION.currency)} ${currency}`;
}
export function formatSignedMoney(locale, value, currency = "USDT") {
    if (value === null || value === undefined || !Number.isFinite(value))
        return "—";
    const sign = value > 0 ? "+" : value < 0 ? "−" : "";
    return `${sign}${formatMoney(locale, Math.abs(value), currency)}`;
}
/** Compact share count for tickets, receipts and holdings (two places). */
export function formatShares(locale, value) {
    if (value === null || value === undefined || !Number.isFinite(value))
        return "—";
    return fixed(locale, value, 0, 2);
}
/** Full stored precision (at most eight places) for titles and accessible descriptions. */
export function formatSharesExact(locale, value) {
    return fixed(locale, value, 0, PM_DEMO_PRECISION.shares);
}
export function formatPrice(locale, value) {
    if (value === null || value === undefined || !Number.isFinite(value))
        return "—";
    return fixed(locale, value, 2, 4);
}
export function formatProb(locale, price) {
    if (price === null || price === undefined || !Number.isFinite(price))
        return "—";
    return `${fixed(locale, price * 100, PM_DEMO_PRECISION.probability, PM_DEMO_PRECISION.probability)}%`;
}
export function formatOdds(locale, price, margin = 0.02) {
    if (price === null || price === undefined || !Number.isFinite(price) || price <= 0)
        return "—";
    return `${fixed(locale, Math.max(1.01, (1 - margin) / price), 2, PM_DEMO_PRECISION.decimalOdds)}x`;
}
export function formatValue(locale, value, unit) {
    const digits = Number.isInteger(value) ? 0 : 2;
    const text = fixed(locale, value, digits, 2);
    if (!unit || unit === "COUNT")
        return text;
    if (unit === "USD")
        return `$${text}`;
    if (unit === "CELSIUS")
        return `${text}°C`;
    if (unit === "BASIS_POINTS")
        return `${value > 0 ? "+" : ""}${text} bp`;
    return `${text} ${unit.toLowerCase()}`;
}
export function formatTime(locale, iso, timeZone = "UTC", seconds = false) {
    const date = typeof iso === "number" ? new Date(iso) : new Date(iso);
    if (!Number.isFinite(date.getTime()))
        return "—";
    return new Intl.DateTimeFormat(numberLocale(locale), {
        month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", ...(seconds && { second: "2-digit" }), hour12: false, timeZone,
    }).format(date);
}
export function formatDate(locale, iso, timeZone = "UTC") {
    const date = new Date(iso);
    if (!Number.isFinite(date.getTime()))
        return "—";
    return new Intl.DateTimeFormat(numberLocale(locale), { year: "numeric", month: "2-digit", day: "2-digit", timeZone }).format(date);
}
