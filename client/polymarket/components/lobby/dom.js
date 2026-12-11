export function element(tag, className, label) {
    const node = document.createElement(tag);
    if (className)
        node.className = className;
    if (label !== undefined)
        node.textContent = label;
    return node;
}
export function button(label, className) {
    const node = element("button", className, label);
    node.type = "button";
    return node;
}
export function text(node, label) {
    if (node.textContent !== label)
        node.textContent = label;
}
export function identifyEvent(node, event) {
    node.dataset.eventId = event.eventId;
    node.dataset.eventSlug = event.slug;
    node.dataset.category = event.category;
}
export function isPlainClick(event) {
    return !event.defaultPrevented && event.button === 0 &&
        !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
}
/** Return a native link destination relative to the current document, including on Pages subpaths. */
export function pmLobbyHref(base, target) {
    const raw = String(base);
    const hashAt = raw.indexOf("#");
    const pathAndQuery = hashAt < 0 ? raw : raw.slice(0, hashAt);
    const hash = hashAt < 0 ? "" : raw.slice(hashAt);
    const queryAt = pathAndQuery.indexOf("?");
    const path = queryAt < 0 ? pathAndQuery : pathAndQuery.slice(0, queryAt);
    const params = new URLSearchParams(queryAt < 0 ? "" : pathAndQuery.slice(queryAt + 1));
    params.delete("event");
    params.delete("market");
    params.delete("side");
    if (target.kind === "event") {
        params.set("event", target.eventSlug);
        if (target.selection) {
            params.set("market", target.selection.marketId);
            params.set("side", target.selection.side);
        }
    }
    const query = params.toString();
    return path + (query ? `?${query}` : "") + hash;
}
/** Update keyed nodes in place so refreshes preserve controls, including pressed pointer targets. */
export function sync(parent, views, values, key, create, update) {
    const keys = new Set(values.map(key));
    for (const [id, view] of views) {
        if (keys.has(id))
            continue;
        view.element.remove();
        views.delete(id);
    }
    let cursor = parent.firstElementChild;
    for (const value of values) {
        const id = key(value);
        let view = views.get(id);
        if (!view) {
            view = create(value);
            views.set(id, view);
        }
        update(view, value);
        if (view.element !== cursor)
            parent.insertBefore(view.element, cursor);
        cursor = view.element.nextElementSibling;
    }
}
export function preserveFocus(root, fallback, render) {
    const focused = root.ownerDocument.activeElement;
    const wasInside = focused instanceof HTMLElement && focused !== root && root.contains(focused);
    render();
    if (!wasInside)
        return;
    const expander = focused.closest(".pm-lobby-card")?.querySelector(".pm-lobby-expand");
    const target = root.contains(focused) && !focused.closest("[hidden]") ? focused
        : expander && root.contains(expander) && !expander.closest("[hidden]") ? expander : fallback();
    if (root.ownerDocument.activeElement !== target)
        target.focus({ preventScroll: true });
}
/** Save both document scroll and any host scroll containers when localized content changes size. */
export function preserveScroll(root, inner, render) {
    const nodes = new Set(inner);
    const scrolling = root.ownerDocument.scrollingElement;
    if (scrolling)
        nodes.add(scrolling);
    for (let parent = root; parent; parent = parent.parentElement)
        nodes.add(parent);
    const positions = Array.from(nodes, node => ({ node, top: node.scrollTop, left: node.scrollLeft }));
    render();
    for (const { node, top, left } of positions) {
        if (node.scrollTop !== top || node.scrollLeft !== left)
            node.scrollTo({ top, left, behavior: "instant" });
    }
}
