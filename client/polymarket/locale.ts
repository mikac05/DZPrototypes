import { DEFAULT_PM_LOCALE, normalizePmLocale, type PmLocale } from "./types/locale.js";

const localeKey = "ngss3.pm.locale";

export function readLocale(url: URL): PmLocale {
  const value = url.searchParams.get("lang");
  if (value !== null) return normalizePmLocale(value);
  try {
    return normalizePmLocale(localStorage.getItem(localeKey));
  } catch {
    return DEFAULT_PM_LOCALE;
  }
}

export function saveLocale(locale: PmLocale): void {
  try {
    localStorage.setItem(localeKey, locale);
  } catch {
    // The current URL still carries the language when storage is unavailable.
  }
}

export function localePicker(onChange: (locale: PmLocale) => void) {
  const select = document.createElement("select");
  for (const [value, text] of [["zh-TW", "繁體中文"], ["zh-CN", "简体中文"], ["en", "English"]] as const) {
    const option = new Option(text, value);
    option.lang = value;
    select.add(option);
  }
  select.addEventListener("change", () => onChange(normalizePmLocale(select.value)));
  return {
    element: select,
    update(locale: PmLocale) {
      select.value = locale;
      select.setAttribute("aria-label", locale === "en" ? "Demo language" : locale === "zh-TW" ? "示範語言" : "演示语言");
    },
  };
}

