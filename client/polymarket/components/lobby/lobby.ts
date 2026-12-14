import { getPmDisplayCopy } from "../../mocks/locale.js";
import { DEFAULT_QUOTE_MODE, EVENT_SORTS } from "../../types/index.js";
import type { CategoriesResponse, Category, EventQuery, EventSort, EventSummary, QuoteMode } from "../../types/index.js";
import { normalizePmLocale } from "../../types/locale.js";
import type { PmLocale } from "../../types/locale.js";
import { createCommunity } from "./community.js";
import type { PmLobbyActivity, PmLobbyWeeklyLeader } from "./community.js";
import { lobbyCopy } from "./copy.js";
import { button, element, pmLobbyHref, preserveFocus, preserveScroll, sync, text } from "./dom.js";
import type { PmSelection } from "./dom.js";
import { createEventCard } from "./event-card.js";
import { OddsModeSwitcher } from "./odds.js";
import { pickSpotlights, spotlight } from "./spotlight.js";

export interface PmLobbyViewProps {
  catalog: CategoriesResponse;
  /** Current listEvents(query) response in server order. */
  events: readonly EventSummary[];
  query: Readonly<EventQuery>;
  /** Existing independent featured response. */
  featuredEvents?: readonly EventSummary[];
  /** Optional unfiltered catalog for spotlights available even on an initially filtered route. */
  spotlightEvents?: readonly EventSummary[];
  /** Host-defined newly listed markets. The New filter is shown when a feed supplies these IDs. */
  newEventSlugs?: ReadonlySet<string>;
  /** Omit to keep the native spotlight scroll position local. */
  featuredEventSlug?: string | null;
  onFeaturedEventChange?: (slug: string) => void;
  expandedEventSlugs?: ReadonlySet<string>;
  onExpandedEventChange?: (slug: string, expanded: boolean) => void;
  /** Omit feed props for deterministic synthetic demo data. Pass [] for a genuine empty state. */
  recentActivity?: readonly PmLobbyActivity[];
  weeklyLeaders?: readonly PmLobbyWeeklyLeader[];
  mode?: QuoteMode;
  locale?: PmLocale;
  selection?: PmSelection | null;
  nowMs?: number;
  onQueryChange: (query: EventQuery) => void;
  onModeChange: (mode: QuoteMode) => void;
  onEventOpen: (eventSlug: string) => void;
  onSelectionChange: (selection: PmSelection) => void;
  /** Optional href for native navigation. Defaults to the current query with event set. */
  getEventHref?: (eventSlug: string) => string;
}

type Placement = "list" | "featured";
type LocalFilter = "live" | "new" | "saved" | null;

export type PmLobbyFocusTarget =
  | { kind: "search" | "featured" }
  | { kind: "event" | "expand"; eventSlug: string; placement?: Placement }
  | ({ kind: "selection"; placement?: Placement } & PmSelection);

export interface PmLobbyViewHandle {
  readonly element: HTMLElement;
  update(props: PmLobbyViewProps): void;
  focus(target: PmLobbyFocusTarget, options?: FocusOptions): boolean;
  destroy(): void;
}

const pageSize = 4;

interface FilterChoice extends Category {
  local?: Exclude<LocalFilter, null>;
  description?: string;
}

function filterBar(field: "category" | "tag", choose: (item: FilterChoice) => void) {
  const root = element("div", `pm-lobby-filter pm-lobby-${field}`);
  root.setAttribute("role", "group");
  const views = new Map<string, { element: HTMLButtonElement; item: FilterChoice }>();
  const update = (items: readonly FilterChoice[], selected: string, label: string) => {
    root.setAttribute("aria-label", label);
    root.dataset[field] = selected;
    sync(root, views, items, item => item.slug, item => {
      const control = button(item.label, "pm-lobby-chip");
      const view = { element: control, item };
      control.addEventListener("click", () => choose(view.item));
      if (item.local) control.dataset.localFilter = item.local;
      else {
        control.dataset[field] = item.slug;
      }
      return view;
    }, (view, item) => {
      view.item = item;
      text(view.element, item.label);
      view.element.title = item.description ?? "";
      view.element.setAttribute("aria-pressed", String(item.slug === selected));
    });
  };
  return { element: root, update };
}

function isLive(event: EventSummary, now: number): boolean {
  return Date.parse(event.closesAt) > now &&
    event.markets.some(market => market.yesQuote.bestAsk !== null || market.noQuote.bestAsk !== null);
}

/** Build the standalone lobby. The host owns its service, routes, query, mode and selected outcome. */
export function PmLobbyView(initial: PmLobbyViewProps): PmLobbyViewHandle {
  let props = initial;
  let localFilter: LocalFilter = null;
  let visibleLimit = pageSize;
  let lastViewKey = "";
  let activeCount = 0;
  const localExpanded = new Set<string>();
  const saved = new Set<string>();
  const knownEvents = new Map<string, EventSummary>();
  const listCards = new Map<string, ReturnType<typeof createEventCard>>();
  const root = element("section", "pm-lobby-root pm-lobby-view");
  const heading = element("h1", "pm-lobby-title");
  const body = element("div", "pm-lobby-body");
  const search = element("input", "pm-lobby-search");
  search.type = "search";
  const searchField = element("div", "pm-lobby-search-field");
  const magnifier = element("span", "pm-lobby-search-icon");
  magnifier.setAttribute("aria-hidden", "true");
  searchField.append(magnifier, search);
  const sort = element("select", "pm-lobby-sort");
  const sortOptions = EVENT_SORTS.map(key => {
    const option = element("option");
    option.value = key;
    sort.append(option);
    return { key, option };
  });
  const category = filterBar("category", chooseCategory);
  const tags = filterBar("tag", choice => changeFilter("tag", choice.slug));
  const mode = OddsModeSwitcher({ onModeChange: value => props.onModeChange(value) });
  const tools = element("div", "pm-lobby-tools");
  tools.append(sort, searchField, mode.element);

  const list = element("div", "pm-lobby-list");
  const empty = element("div", "pm-lobby-results-empty");
  const emptyText = element("p", "pm-lobby-empty");
  emptyText.setAttribute("role", "status");
  const clear = button("", "pm-lobby-chip");
  empty.append(emptyText, clear);
  const pages = element("div", "pm-lobby-pages");
  const count = element("p", "pm-lobby-count");
  count.setAttribute("role", "status");
  const showMore = button("", "pm-lobby-chip");
  pages.append(count, showMore);

  const href = (slug: string) => props.getEventHref?.(slug) ??
    pmLobbyHref(root.ownerDocument.location.search, { kind: "event", eventSlug: slug });
  const open = (slug: string) => props.onEventOpen(slug);
  const featured = spotlight({ events: [], locale: normalizePmLocale(initial.locale), href, open });
  const community = createCommunity({
    locale: normalizePmLocale(initial.locale), now: initial.nowMs ?? Date.now(), href, open,
    activity: initial.recentActivity, leaders: initial.weeklyLeaders,
  });
  body.append(heading, category.element, featured.element, tools, tags.element, list, empty, pages, community.element);
  root.append(body);

  function changeFilter(field: "category" | "tag", slug: string): void {
    if (slug === (props.query[field] ?? "")) { render(); return; }
    const query = { ...props.query };
    if (slug) query[field] = slug;
    else delete query[field];
    props.onQueryChange(query);
  }
  function chooseCategory(choice: FilterChoice): void {
    localFilter = choice.local ?? null;
    changeFilter("category", choice.local ? "" : choice.slug);
  }
  let seenSearch: string | undefined;
  let composing = false;
  function reportSearch(): void {
    if (search.value === (props.query.search ?? "")) return;
    const query = { ...props.query };
    if (search.value) query.search = search.value;
    else delete query.search;
    props.onQueryChange(query);
  }
  search.addEventListener("compositionstart", () => { composing = true; });
  search.addEventListener("compositionend", () => {
    composing = false;
    reportSearch();
  });
  search.addEventListener("input", () => { if (!composing) reportSearch(); });
  sort.addEventListener("change", () => {
    if (EVENT_SORTS.includes(sort.value as EventSort)) {
      props.onQueryChange({ ...props.query, sort: sort.value as EventSort });
    }
  });
  clear.addEventListener("click", () => {
    if (props.query.search) {
      search.value = "";
      reportSearch();
    } else {
      localFilter = null;
      const { sort: currentSort } = props.query;
      if (props.query.category || props.query.tag) {
        props.onQueryChange(currentSort === undefined ? {} : { sort: currentSort });
      } else render();
    }
    search.focus({ preventScroll: true });
  });
  showMore.addEventListener("click", () => {
    const firstNew = getResults(props.nowMs ?? Date.now())[visibleLimit];
    visibleLimit += pageSize;
    render();
    if (firstNew) listCards.get(firstNew.slug)?.element.querySelector<HTMLElement>(".pm-lobby-event-link")?.focus();
  });

  function toggle(slug: string): void {
    const controlled = props.expandedEventSlugs !== undefined;
    const expanded = !(props.expandedEventSlugs ?? localExpanded).has(slug);
    if (!controlled) {
      if (expanded) localExpanded.add(slug);
      else localExpanded.delete(slug);
    }
    props.onExpandedEventChange?.(slug, expanded);
    if (!controlled) render();
  }

  function toggleSaved(slug: string): void {
    if (saved.has(slug)) saved.delete(slug);
    else saved.add(slug);
    render();
  }

  function getResults(now: number): readonly EventSummary[] {
    if (localFilter === "live") return props.events.filter(event => isLive(event, now));
    if (localFilter === "new") return props.events.filter(event => props.newEventSlugs?.has(event.slug));
    if (localFilter === "saved") return props.events.filter(event => saved.has(event.slug));
    return props.events;
  }

  function renderContent(locale: PmLocale): void {
    const { query } = props;
    const copy = lobbyCopy[locale];
    const display = getPmDisplayCopy(locale);
    const localize = ({ slug, label }: Category): Category => ({ slug, label: display.categoryLabel(slug, label) });
    const now = props.nowMs ?? Date.now();
    root.lang = locale;
    root.setAttribute("aria-label", copy.title);
    text(heading, copy.title);
    search.placeholder = copy.search;
    search.setAttribute("aria-label", copy.search);
    sort.setAttribute("aria-label", copy.sort);
    for (const { key, option } of sortOptions) text(option, copy.sorts[key]);
    if (localFilter === "new" && props.newEventSlugs === undefined) localFilter = null;
    if (!composing && seenSearch !== query.search) {
      seenSearch = query.search;
      if (search.value !== (query.search ?? "")) search.value = query.search ?? "";
    }
    search.dataset.search = query.search ?? "";
    sort.value = query.sort ?? "trending";
    sort.dataset.sort = sort.value;
    const categories: FilterChoice[] = [
      { slug: "$live", label: copy.live, local: "live", description: copy.liveDescription },
      { slug: "", label: copy.allCategories },
    ];
    if (props.newEventSlugs) categories.push({ slug: "$new", label: copy.newMarkets, local: "new" });
    categories.push(...props.catalog.categories.map(localize), { slug: "$saved", label: copy.saved, local: "saved" });
    category.update(categories, localFilter ? `$${localFilter}` : query.category ?? "", copy.category);
    tags.update([{ slug: "", label: copy.allTags }, ...props.catalog.popularTags.map(localize)], query.tag ?? "", copy.tag);
    mode.update({ locale, mode: props.mode ?? DEFAULT_QUOTE_MODE, onModeChange: value => props.onModeChange(value) });

    for (const event of props.featuredEvents ?? []) knownEvents.set(event.slug, event);
    for (const event of props.events) knownEvents.set(event.slug, event);
    featured.update({
      events: pickSpotlights(props.spotlightEvents ?? knownEvents.values()), locale, open, href,
      activeSlug: props.featuredEventSlug, onChange: props.onFeaturedEventChange,
    });
    const viewKey = JSON.stringify([query.category, query.tag, query.search, query.sort, localFilter]);
    if (viewKey !== lastViewKey) {
      lastViewKey = viewKey;
      visibleLimit = pageSize;
    }
    for (const field of ["search", "category", "tag"] as const) {
      const value = query[field];
      if (value === undefined) delete list.dataset[field];
      else list.dataset[field] = value;
    }
    list.dataset.sort = sort.value;
    const results = getResults(now);
    activeCount = results.length;
    const shown = results.slice(0, visibleLimit);
    const filtered = Boolean(query.search || query.category || query.tag || localFilter);
    empty.hidden = results.length > 0;
    clear.hidden = !filtered;
    text(emptyText, filtered ? copy.noResults : copy.empty);
    text(clear, query.search ? copy.clearSearch : copy.clearFilters);
    pages.hidden = results.length === 0;
    showMore.hidden = shown.length === results.length;
    text(count, copy.browseCount(shown.length, results.length));
    text(showMore, copy.showMore);
    sync(list, listCards, shown, event => event.slug, () => createEventCard("list"), (card, event) => {
      card.update(event, {
        locale, now, toggle, selection: props.selection,
        expanded: (props.expandedEventSlugs ?? localExpanded).has(event.slug),
        mode: props.mode ?? DEFAULT_QUOTE_MODE,
        href: target => target.kind === "event" ? href(target.eventSlug) : "",
        navigate: target => { if (target.kind === "event") open(target.eventSlug); },
        select: selection => props.onSelectionChange(selection), saved: saved.has(event.slug), toggleSaved,
      });
    });
    community.update({ now, locale, href, open, activity: props.recentActivity, leaders: props.weeklyLeaders });
  }

  function render(): void {
    const locale = normalizePmLocale(props.locale);
    const inSpotlight = featured.element.contains(root.ownerDocument.activeElement);
    const update = () => preserveFocus(root, () => inSpotlight ? featured.focusTarget() ?? search : search,
      () => renderContent(locale));
    if (root.lang && root.lang !== locale) preserveScroll(root, [category.element, tags.element, featured.track], update);
    else update();
  }

  const timer = window.setInterval(() => {
    if (props.nowMs !== undefined || !root.isConnected) return;
    const now = Date.now();
    if (localFilter === "live" && activeCount !== getResults(now).length) render();
    else for (const card of listCards.values()) card.refreshTime(now);
    community.refreshTime(now);
  }, 1000);
  render();
  return {
    element: root,
    update(next) { props = next; render(); },
    focus(target, options) {
      let control: HTMLElement | null | undefined;
      if (target.kind === "search") control = search;
      if (target.kind === "featured") control = featured.focusTarget();
      if ("eventSlug" in target) {
        const card = target.placement === "featured" ? undefined : listCards.get(target.eventSlug);
        if (target.kind === "event") {
          control = card?.element.querySelector(".pm-lobby-event-link") ??
            (target.placement === "list" ? undefined : featured.linkFor(target.eventSlug));
        }
        if (target.kind === "expand") control = card?.element.querySelector(".pm-lobby-expand");
        if (target.kind === "selection") {
          control = Array.from(card?.element.querySelectorAll<HTMLElement>(".pm-lobby-quick") ?? [])
            .find(node => node.dataset.marketId === target.marketId && node.dataset.side === target.side);
        }
      }
      if (!control?.isConnected || control.closest("[hidden]")) return false;
      control.focus(options);
      return root.ownerDocument.activeElement === control;
    },
    destroy() {
      window.clearInterval(timer);
      featured.destroy();
      root.remove();
    },
  };
}
