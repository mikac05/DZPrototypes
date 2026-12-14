import type { Event, Outcome } from "../../types/index.js";

export interface DetailComponent<T> {
  readonly element: HTMLElement;
  update(props: T): void;
}

export interface DetailSelection {
  marketId: string;
  side: Outcome;
}

export function formatTime(ms: number, dateTime: Intl.DateTimeFormat): string {
  return Number.isFinite(ms) ? dateTime.format(ms) + " UTC" : "—";
}

export function node<K extends keyof HTMLElementTagNameMap>(
  tag: K, className = "", text?: string,
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

export function markData(element: HTMLElement, event: Event, _field: string, marketId?: string, side?: Outcome, _live = false): void {
  element.dataset.eventId = event.eventId;
  element.dataset.eventSlug = event.slug;
  if (marketId !== undefined) element.dataset.marketId = marketId;
  else delete element.dataset.marketId;
  if (side !== undefined) element.dataset.side = side;
  else delete element.dataset.side;
}

export function setTime(element: HTMLTimeElement, timestamp: string, dateTime: Intl.DateTimeFormat): void {
  element.dateTime = timestamp;
  element.textContent = formatTime(Date.parse(timestamp), dateTime);
}

