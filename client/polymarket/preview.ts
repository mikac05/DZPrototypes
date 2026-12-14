import { readLocale } from "./locale.js";

export const PREVIEW_MODES = ["responsive", "desktop", "phone"] as const;
export type PreviewMode = typeof PREVIEW_MODES[number];

export function setPreview(mode: PreviewMode, language: "zh-CN" | "en" | "zh-TW"): void {
  const frame = document.querySelector<HTMLIFrameElement>("#pm-viewport");
  if (!frame) return;
  document.body.dataset.preview = mode;
  document.documentElement.lang = language === "zh-TW" ? "zh-Hant-TW" : language;
  document.title = language === "en" ? "Prediction Markets" : language === "zh-TW" ? "預測市場" : "预测市场";
  frame.title = language === "en" ? "Prediction Markets preview" : language === "zh-TW" ? "預測市場預覽" : "预测市场预览";
}

const frame = document.querySelector<HTMLIFrameElement>("#pm-viewport");
if (frame) {
  setPreview("responsive", readLocale(new URL(location.href)));
  window.addEventListener("pm:preview", event => {
    const { preview, locale } = (event as CustomEvent<{ preview: PreviewMode; locale: "zh-CN" | "en" | "zh-TW" }>).detail;
    setPreview(preview, locale);
  });
  frame.src = new URL("./view.html", location.href).href;
  // Propagate physical keyboard viewport changes to the responsive iframe.
  // Fixed-size previews continue to use their explicit dimensions.
  const fit = () => {
    if (!visualViewport || visualViewport.scale !== 1) return;
    frame.style.blockSize = document.body.dataset.preview === "responsive" ? `${visualViewport.height}px` : "";
  };
  visualViewport?.addEventListener("resize", fit);
  new MutationObserver(fit).observe(document.body, { attributeFilter: ["data-preview"] });
}

