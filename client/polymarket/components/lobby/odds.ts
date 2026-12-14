import { DEFAULT_QUOTE_MODE, QUOTE_MODES } from "../../types/index.js";
import type { DisplayQuote, QuoteMode } from "../../types/index.js";
import { normalizePmLocale } from "../../types/locale.js";
import type { PmLocale } from "../../types/locale.js";
import { lobbyCopy } from "./copy.js";
import { button, element, text } from "./dom.js";

export interface OddsModeSwitcherProps {
  mode?: QuoteMode;
  locale?: PmLocale;
  onModeChange: (mode: QuoteMode) => void;
}

export interface OddsModeSwitcherHandle {
  readonly element: HTMLElement;
  update(props: OddsModeSwitcherProps): void;
}

const modeIcons: Record<QuoteMode, string> = { PROB: "%", DECIMAL: "1×", DUAL: "%/×" };

const percent: Record<PmLocale, Intl.NumberFormat> = {
  "zh-TW": new Intl.NumberFormat("zh-TW", { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
  "zh-CN": new Intl.NumberFormat("zh-CN", { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
  en: new Intl.NumberFormat("en", { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
};

export function formatLobbyQuote(quote: DisplayQuote, mode: QuoteMode, locale: PmLocale): string {
  const probability = quote.probPct === null ? "—" : `${percent[locale].format(quote.probPct)}%`;
  const odds = quote.decimalOdds === null ? "—" : `${quote.decimalOdds.toFixed(2)}x`;
  if (mode === "PROB") return probability;
  if (mode === "DECIMAL") return odds;
  return `${probability} · ${odds}`;
}

/** The parent supplies the current mode after onModeChange. Native buttons support Tab, Enter and Space. */
export function OddsModeSwitcher(initial: OddsModeSwitcherProps): OddsModeSwitcherHandle {
  let props = initial;
  const root = element("div", "pm-lobby-mode");
  root.setAttribute("role", "group");
  const choices = QUOTE_MODES.map(mode => {
    const choice = button("", "pm-lobby-chip pm-lobby-mode-button");
    const icon = element("span", "pm-lobby-mode-icon", modeIcons[mode]);
    const tooltip = element("span", "pm-lobby-mode-tooltip");
    icon.setAttribute("aria-hidden", "true");
    tooltip.setAttribute("aria-hidden", "true");
    choice.append(icon, tooltip);
    choice.dataset.quoteMode = mode;
    choice.addEventListener("click", () => {
      if ((props.mode ?? DEFAULT_QUOTE_MODE) !== mode) props.onModeChange(mode);
    });
    root.append(choice);
    return { choice, mode, tooltip };
  });
  const update = (next: OddsModeSwitcherProps) => {
    props = next;
    const locale = normalizePmLocale(next.locale);
    const copy = lobbyCopy[locale];
    root.lang = locale;
    root.setAttribute("aria-label", copy.modesLabel);
    for (const { choice, mode, tooltip } of choices) {
      choice.setAttribute("aria-label", copy.modes[mode]);
      text(tooltip, copy.modes[mode]);
      choice.setAttribute("aria-pressed", String(mode === (props.mode ?? DEFAULT_QUOTE_MODE)));
    }
  };
  update(initial);
  return { element: root, update };
}
