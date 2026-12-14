export type PmLocale = "zh-CN" | "en" | "zh-TW";
export type PmDemoLocale = PmLocale | "zh-TW";

export const DEFAULT_PM_LOCALE: PmLocale = "zh-CN";

export function normalizePmLocale(value: unknown): PmLocale {
  return value === "en" || value === "zh-TW" ? value : DEFAULT_PM_LOCALE;
}

export function normalizePmDemoLocale(value: unknown): PmDemoLocale {
  return value === "zh-TW" ? value : normalizePmLocale(value);
}
