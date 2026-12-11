export function formatTime(ms, dateTime) {
    return Number.isFinite(ms) ? dateTime.format(ms) + " UTC" : "—";
}
export function node(tag, className = "", text) {
    const element = document.createElement(tag);
    if (className)
        element.className = className;
    if (text !== undefined)
        element.textContent = text;
    return element;
}
export function markData(element, event, _field, marketId, side, _live = false) {
    element.dataset.eventId = event.eventId;
    element.dataset.eventSlug = event.slug;
    if (marketId !== undefined)
        element.dataset.marketId = marketId;
    else
        delete element.dataset.marketId;
    if (side !== undefined)
        element.dataset.side = side;
    else
        delete element.dataset.side;
}
export function setTime(element, timestamp, dateTime) {
    element.dateTime = timestamp;
    element.textContent = formatTime(Date.parse(timestamp), dateTime);
}
