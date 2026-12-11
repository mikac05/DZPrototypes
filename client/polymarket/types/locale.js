export const DEFAULT_PM_LOCALE = "zh-CN";
export function normalizePmLocale(value) {
    return value === "en" || value === "zh-TW" ? value : DEFAULT_PM_LOCALE;
}
export function normalizePmDemoLocale(value) {
    return value === "zh-TW" ? value : normalizePmLocale(value);
}
