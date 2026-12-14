import { PREVIEW_MODES } from "../../preview.js";
const copy = {
    "zh-TW": {
        tools: "示範工具", preview: "預覽尺寸", responsive: "自適應", desktop: "強制桌面", phone: "手機 390 × 844",
        trade: "模擬大單", reset: "重置模擬帳本", cancel: "取消", confirm: "確認重置",
        reminder: "將恢復初始餘額和持倉，清除交易記錄。",
    },
    "zh-CN": {
        tools: "演示工具", preview: "预览尺寸", responsive: "自适应", desktop: "强制桌面", phone: "手机 390 × 844",
        trade: "模拟大单", reset: "重置模拟账本", cancel: "取消", confirm: "确认重置",
        reminder: "将恢复初始余额和持仓，清除交易记录。",
    },
    en: {
        tools: "Demo tools", preview: "Preview size", responsive: "Responsive", desktop: "Force desktop", phone: "Phone 390 × 844",
        trade: "Simulate large trade", reset: "Reset demo ledger", cancel: "Cancel", confirm: "Reset ledger",
        reminder: "This restores the starting balance and positions and clears trade history.",
    },
};
export function DemoControls(options) {
    const element = document.createElement("div");
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "pm-tool-toggle";
    toggle.setAttribute("aria-haspopup", "dialog");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("popovertarget", "pm-tool-panel");
    const icon = document.createElement("span");
    icon.textContent = "⚙";
    icon.setAttribute("aria-hidden", "true");
    toggle.append(icon);
    const panel = document.createElement("div");
    panel.id = "pm-tool-panel";
    panel.setAttribute("popover", "auto");
    panel.setAttribute("role", "dialog");
    const label = document.createElement("label");
    const labelText = document.createElement("span");
    const preview = document.createElement("select");
    for (const mode of PREVIEW_MODES)
        preview.add(new Option("", mode));
    label.append(labelText, preview);
    preview.addEventListener("change", () => {
        const mode = PREVIEW_MODES.find(candidate => candidate === preview.value);
        if (mode)
            options.changePreview(mode);
    });
    panel.addEventListener("toggle", () => {
        toggle.setAttribute("aria-expanded", String(panel.matches(":popover-open")));
    });
    const trade = document.createElement("button");
    trade.type = "button";
    const reset = document.createElement("button");
    reset.type = "button";
    const scenes = document.createElement("button");
    scenes.type = "button";
    scenes.addEventListener("click", () => { panel.hidePopover(); options.openScenes(); });
    panel.append(label, scenes, trade, reset);
    const confirmDialog = document.createElement("dialog");
    confirmDialog.className = "pm-reset-dialog";
    confirmDialog.setAttribute("aria-labelledby", "pm-reset-title");
    confirmDialog.setAttribute("aria-describedby", "pm-reset-note");
    const title = document.createElement("h2");
    title.id = "pm-reset-title";
    const note = document.createElement("p");
    note.id = "pm-reset-note";
    const actions = document.createElement("div");
    const cancel = document.createElement("button");
    cancel.type = "button";
    const confirm = document.createElement("button");
    confirm.type = "button";
    actions.append(cancel, confirm);
    confirmDialog.append(title, note, actions);
    trade.addEventListener("click", async () => {
        trade.disabled = true;
        try {
            await options.simulateTrade();
        }
        finally {
            trade.disabled = false;
        }
    });
    reset.addEventListener("click", () => {
        panel.hidePopover();
        confirmDialog.showModal();
        cancel.focus();
    });
    cancel.addEventListener("click", () => confirmDialog.close());
    confirm.addEventListener("click", async () => {
        confirm.disabled = true;
        try {
            await options.resetLedger();
            confirmDialog.close();
        }
        finally {
            confirm.disabled = false;
        }
    });
    confirmDialog.addEventListener("close", () => toggle.focus({ preventScroll: true }));
    confirmDialog.addEventListener("keydown", event => {
        if (event.key !== "Tab")
            return;
        if (confirm.disabled || document.activeElement === (event.shiftKey ? cancel : confirm)) {
            event.preventDefault();
            (event.shiftKey && !confirm.disabled ? confirm : cancel).focus();
        }
    });
    element.append(toggle, panel, confirmDialog);
    return {
        element,
        update(locale, mode, sheetOpen) {
            const labels = copy[locale];
            if (sheetOpen && panel.matches(":popover-open"))
                panel.hidePopover();
            element.hidden = sheetOpen;
            toggle.setAttribute("aria-label", labels.tools);
            toggle.title = labels.tools;
            panel.setAttribute("aria-label", labels.tools);
            labelText.textContent = labels.preview;
            for (const option of preview.options)
                option.text = labels[option.value];
            preview.value = mode;
            scenes.textContent = locale === "en" ? "Market scenarios" : locale === "zh-TW" ? "市場玩法" : "市场玩法";
            trade.textContent = labels.trade;
            reset.textContent = title.textContent = labels.reset;
            note.textContent = labels.reminder;
            cancel.textContent = labels.cancel;
            confirm.textContent = labels.confirm;
        },
    };
}
