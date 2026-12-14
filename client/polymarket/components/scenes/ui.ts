import { h } from "../../charts/core.js";
import type { SceneContext } from "./context.js";

export { h };

export function button(label: string, onClick: () => void, attrs: Record<string, string | boolean | null | undefined> = {}): HTMLButtonElement {
  const node = h("button", { type: "button", ...attrs }, label);
  node.addEventListener("click", onClick);
  return node;
}

/** Inputs keep their value in the context draft and a stable focus key, so re-rendering keeps caret and focus. */
export function input(ctx: SceneContext, key: string, attrs: Record<string, string | boolean | null | undefined> = {}, onInput?: () => void): HTMLInputElement {
  const node = h("input", { "data-focus-key": key, ...attrs });
  node.value = ctx.draft[key] ?? String(attrs["value"] ?? "");
  node.addEventListener("input", () => { ctx.draft[key] = node.value; onInput?.(); });
  return node;
}

export function field(label: string, control: HTMLElement, hint?: string | null): HTMLElement {
  const id = control.id || `pms-f-${Math.random().toString(36).slice(2, 9)}`;
  control.id = id;
  return h("div", { class: "pms-field" }, h("label", { for: id }, label), control, hint ? h("small", {}, hint) : null);
}

export function segmented<T extends string>(name: string, options: { value: T; label: string; disabled?: boolean }[], current: T, onChange: (value: T) => void): HTMLElement {
  return h("div", { class: "pms-seg", role: "group", "aria-label": name }, ...options.map(option => {
    const node = button(option.label, () => onChange(option.value), { "aria-pressed": String(option.value === current), "data-focus-key": `${name}:${option.value}`, disabled: option.disabled ?? false });
    return node;
  }));
}

export function errorLine(ctx: SceneContext, key: string): HTMLElement | null {
  const message = ctx.error(key);
  return message ? h("p", { class: "pms-error", role: "alert" }, message) : null;
}

export function dl(rows: [string, string | HTMLElement, string?][]): HTMLElement {
  return h("dl", { class: "pms-dl" }, ...rows.flatMap(([term, value, title]) => [h("dt", {}, term), h("dd", title ? { title } : {}, value)]));
}

export function section(title: string, ...children: (Node | string | null | undefined | false)[]): HTMLElement {
  return h("section", { class: "pms-card" }, h("h3", {}, title), ...children);
}

export function newKey(scope: string) {
  return `${scope}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
