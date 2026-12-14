import type { ImpactLevel, Outcome, PmErrorBody } from "../../types/index.js";
import type { PmLocale } from "../../types/locale.js";
import { errors } from "./copy.js";

export interface BetSlipSelection {
  eventSlug: string;
  marketId: string;
  side: Outcome;
}

const makeFormatters = (locale: PmLocale) => ({
  money: new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  number: new Intl.NumberFormat(locale, { maximumFractionDigits: 4 }),
  exact: new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }),
  percent: new Intl.NumberFormat(locale, { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2 }),
});
const formatters = { "zh-TW": makeFormatters("zh-TW"),
"zh-CN": makeFormatters("zh-CN"), en: makeFormatters("en") };

export function betSlipFormat(locale: PmLocale) {
  const format = formatters[locale];
  const sign = (value: number, signed: boolean) => signed && value > 0 ? "+" : "";
  const percent = (value: number | null, signed = false) =>
    value === null ? "—" : `${sign(value, signed)}${format.percent.format(value / 100)}`;
  return {
    money: (amount: number, currency: string, signed = false) => `${sign(amount, signed)}${format.money.format(amount)} ${currency}`,
    number: (value: number | null) => value === null ? "—" : format.number.format(value),
    exact: (value: number | null) => value === null ? "—" : format.exact.format(value),
    odds: (value: number | null) => value === null ? "—" : `${format.money.format(value)}x`,
    percent,
    impact(value: number | null, level: ImpactLevel) {
      const label = percent(value);
      const threshold = level === "RED" ? 5 : level === "YELLOW" ? 2 : null;
      return value !== null && threshold !== null && value > threshold && label === percent(threshold)
        ? `>${label}` : label;
    },
  };
}

export function setAvailable(button: HTMLButtonElement, available: boolean): void {
  button.setAttribute("aria-disabled", String(!available));
}

export function idempotencyKey(action: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return `pm-${action}-${Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("")}`;
}

export function serviceError(error: unknown): PmErrorBody {
  const body = error !== null && typeof error === "object" ? error : {};
  const code = "code" in body ? body.code : "";
  const recognized = typeof code === "string" && Object.hasOwn(errors.en, code)
    ? code as PmErrorBody["code"] : "INVALID_REQUEST";
  return {
    code: recognized,
    message: "message" in body && typeof body.message === "string" ? body.message : errors.en[recognized],
  };
}

export function required<T extends Element>(parent: ParentNode, selector: string): T {
  const element = parent.querySelector<T>(selector);
  if (!element) throw new Error(`Missing bet slip element: ${selector}`);
  return element;
}
