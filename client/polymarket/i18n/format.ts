import type { PmDemoLocale } from "../types/locale.js";
import { PM_DEMO_PRECISION } from "../types/demo.js";

const numberLocale = (locale: PmDemoLocale) => locale === "zh-TW" ? "zh-Hant-TW" : locale;

function fixed(locale: PmDemoLocale, value: number, min: number, max: number): string {
  return new Intl.NumberFormat(numberLocale(locale), { minimumFractionDigits: min, maximumFractionDigits: max }).format(value);
}

/** Wallet, cost and fee amounts: always two places with the demo currency. */
export function formatMoney(locale: PmDemoLocale, value: number | null | undefined, currency = "USDT"): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${fixed(locale, value, 2, PM_DEMO_PRECISION.currency)} ${currency}`;
}

export function formatSignedMoney(locale: PmDemoLocale, value: number | null | undefined, currency = "USDT"): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${formatMoney(locale, Math.abs(value), currency)}`;
}

/** Compact share count for tickets, receipts and holdings (two places). */
export function formatShares(locale: PmDemoLocale, value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return fixed(locale, value, 0, 2);
}

/** Full stored precision (at most eight places) for titles and accessible descriptions. */
export function formatSharesExact(locale: PmDemoLocale, value: number): string {
  return fixed(locale, value, 0, PM_DEMO_PRECISION.shares);
}

export function formatPrice(locale: PmDemoLocale, value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return fixed(locale, value, 2, 4);
}

export function formatProb(locale: PmDemoLocale, price: number | null | undefined): string {
  if (price === null || price === undefined || !Number.isFinite(price)) return "—";
  return `${fixed(locale, price * 100, PM_DEMO_PRECISION.probability, PM_DEMO_PRECISION.probability)}%`;
}

export function formatOdds(locale: PmDemoLocale, price: number | null | undefined, margin = 0.02): string {
  if (price === null || price === undefined || !Number.isFinite(price) || price <= 0) return "—";
  return `${fixed(locale, Math.max(1.01, (1 - margin) / price), 2, PM_DEMO_PRECISION.decimalOdds)}x`;
}

export function formatValue(locale: PmDemoLocale, value: number, unit: string | null): string {
  const digits = Number.isInteger(value) ? 0 : 2;
  const text = fixed(locale, value, digits, 2);
  if (!unit || unit === "COUNT") return text;
  if (unit === "USD") return `$${text}`;
  if (unit === "CELSIUS") return `${text}°C`;
  if (unit === "BASIS_POINTS") return `${value > 0 ? "+" : ""}${text} bp`;
  return `${text} ${unit.toLowerCase()}`;
}

export function formatTime(locale: PmDemoLocale, iso: string | number, timeZone = "UTC", seconds = false): string {
  const date = typeof iso === "number" ? new Date(iso) : new Date(iso);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat(numberLocale(locale), {
    month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", ...(seconds && { second: "2-digit" }), hour12: false, timeZone,
  }).format(date);
}

export function formatDate(locale: PmDemoLocale, iso: string | number, timeZone = "UTC"): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat(numberLocale(locale), { year: "numeric", month: "2-digit", day: "2-digit", timeZone }).format(date);
}
