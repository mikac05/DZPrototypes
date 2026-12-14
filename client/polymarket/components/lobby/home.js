import { DEFAULT_QUOTE_MODE } from "../../types/index.js";
import { normalizePmLocale } from "../../types/locale.js";
import { lobbyCopy } from "./copy.js";
import { element, isPlainClick, pmLobbyHref, preserveFocus, preserveScroll, sync, text } from "./dom.js";
import { createEventCard } from "./event-card.js";
/** Mount after the existing games section of the IN prototype. */
export function PmHomeSectionWidget(initial) {
    let props = initial;
    const root = element("section", "pm-lobby-root pm-lobby-home");
    const head = element("div", "pm-lobby-heading");
    const heading = element("h2", "pm-lobby-title");
    const lobby = element("a", "pm-lobby-home-link");
    const grid = element("div", "pm-lobby-home-grid");
    const empty = element("p", "pm-lobby-empty");
    head.append(heading, lobby);
    root.append(head, grid, empty);
    const cards = new Map();
    const expanded = new Set();
    const href = (target) => props.getHref?.(target) ?? pmLobbyHref(props.lobbyUrl, target);
    lobby.addEventListener("click", click => {
        if (!props.onNavigate || !isPlainClick(click))
            return;
        click.preventDefault();
        props.onNavigate({ kind: "lobby" }, lobby.href);
    });
    const toggle = (slug) => {
        if (expanded.has(slug))
            expanded.delete(slug);
        else
            expanded.add(slug);
        render();
    };
    const render = () => {
        const locale = normalizePmLocale(props.locale);
        const copy = lobbyCopy[locale];
        const update = () => preserveFocus(root, () => lobby, () => {
            root.lang = locale;
            root.setAttribute("aria-label", copy.title);
            text(heading, copy.title);
            text(lobby, copy.lobbyLink);
            text(empty, copy.empty);
            lobby.href = href({ kind: "lobby" });
            const shown = props.events.slice(0, 4);
            const now = props.nowMs ?? Date.now();
            empty.hidden = shown.length > 0;
            sync(grid, cards, shown, event => event.slug, () => createEventCard("home"), (card, event) => {
                card.update(event, {
                    locale, mode: props.mode ?? DEFAULT_QUOTE_MODE, expanded: expanded.has(event.slug),
                    now, href, navigate: props.onNavigate, toggle,
                });
            });
        });
        if (root.lang && root.lang !== locale)
            preserveScroll(root, [], update);
        else
            update();
    };
    const timer = window.setInterval(() => {
        if (props.nowMs !== undefined)
            return;
        const now = Date.now();
        for (const card of cards.values())
            card.refreshTime(now);
    }, 1000);
    render();
    return {
        element: root,
        update(next) {
            props = next;
            render();
        },
        destroy() {
            window.clearInterval(timer);
            root.remove();
        },
    };
}
