import { getPmDisplayCopy } from "../../mocks/locale.js";
import type { EventSummary } from "../../types/index.js";
import type { PmLocale } from "../../types/locale.js";
import { lobbyCopy } from "./copy.js";
import { button, element, isPlainClick, sync, text, identifyEvent } from "./dom.js";

const spotlightCategories = ["sports", "macro-finance", "crypto", "entertainment"] as const;

export function pickSpotlights(events: Iterable<EventSummary>): EventSummary[] {
  const pool = [...events];
  return spotlightCategories.flatMap(category => {
    const event = pool.find(item => item.category === category && item.tags.includes("featured")) ??
      pool.find(item => item.category === category);
    return event ? [event] : [];
  });
}

interface SpotlightProps {
  events: readonly EventSummary[];
  locale: PmLocale;
  activeSlug?: string | null | undefined;
  open: (slug: string) => void;
  href: (slug: string) => string;
  onChange?: ((slug: string) => void) | undefined;
}

export function spotlight(initial: SpotlightProps) {
  let props = initial;
  let selectedSlug: string | null | undefined;
  let pendingSlug: string | undefined;
  const root = element("section", "pm-lobby-featured");
  const track = element("div", "pm-lobby-spotlight-track");
  const paging = element("div", "pm-lobby-paging pm-lobby-spotlight-paging");
  const previous = button("‹", "pm-lobby-chip");
  const next = button("›", "pm-lobby-chip");
  const status = element("span", "pm-lobby-sr-only");
  status.setAttribute("role", "status");
  paging.append(previous, next);
  root.append(track, paging, status);
  const views = new Map<string, ReturnType<typeof create>>();
  const ordered = () => props.events.map(({ slug }) => views.get(slug)!);
  const firstVisible = () => {
    const left = track.getBoundingClientRect().left;
    return ordered().findIndex(({ element: slide }) => slide.getBoundingClientRect().right > left + 8);
  };
  const measure = () => {
    const max = track.scrollWidth - track.clientWidth;
    paging.hidden = max < 2 || props.events.length < 2;
    previous.setAttribute("aria-disabled", String(track.scrollLeft < 2));
    next.setAttribute("aria-disabled", String(track.scrollLeft > max - 2));
  };
  function slideTo(index: number, behavior: ScrollBehavior): void {
    const item = ordered()[index];
    if (!item) return;
    const left = track.scrollLeft + item.element.getBoundingClientRect().left - track.getBoundingClientRect().left;
    track.scrollTo({ left, behavior });
  }
  function turn(step: number): void {
    if ((step < 0 ? previous : next).getAttribute("aria-disabled") === "true") return;
    const index = Math.max(0, Math.min(props.events.length - 1, firstVisible() + step));
    slideTo(index, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth");
  }
  previous.addEventListener("click", () => turn(-1));
  next.addEventListener("click", () => turn(1));
  track.addEventListener("scroll", measure, { passive: true });
  track.addEventListener("scrollend", () => {
    const index = firstVisible();
    const event = props.events[index];
    if (event) text(status, lobbyCopy[props.locale].carouselProgress(index + 1, props.events.length));
    if (!event || event.slug === selectedSlug) return;
    selectedSlug = event.slug;
    props.onChange?.(event.slug);
  });
  root.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || paging.hidden) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    turn(event.key === "ArrowLeft" ? -1 : 1);
  });
  const observer = new ResizeObserver(() => {
    if (pendingSlug && track.clientWidth) {
      slideTo(props.events.findIndex(event => event.slug === pendingSlug), "instant");
      pendingSlug = undefined;
    }
    measure();
  });
  observer.observe(track);

  function create(event: EventSummary) {
    const item = element("article", "pm-lobby-spotlight");
    const title = element("h2", "pm-lobby-spotlight-title");
    const desc = element("p", "pm-lobby-spotlight-desc");
    const link = element("a", "pm-lobby-spotlight-link");
    item.dataset.art = event.category;
    item.append(title, desc, link);
    link.addEventListener("click", click => {
      if (!isPlainClick(click)) return;
      click.preventDefault();
      props.open(event.slug);
    });
    return { element: item, title, desc, link };
  }

  function update(nextProps: SpotlightProps): void {
    props = nextProps;
    const copy = lobbyCopy[props.locale];
    const display = getPmDisplayCopy(props.locale);
    root.hidden = props.events.length === 0;
    root.setAttribute("aria-label", copy.featured);
    root.setAttribute("aria-roledescription", copy.carousel);
    previous.setAttribute("aria-label", copy.previous);
    next.setAttribute("aria-label", copy.next);
    sync(track, views, props.events, event => event.slug, create, (view, event) => {
      const topic = copy.spotlights[event.category as keyof typeof copy.spotlights];
      const eventTitle = display.eventTitle(event.slug, event.title);
      text(view.title, topic?.[0] ?? eventTitle);
      text(view.desc, topic?.[1] ?? display.categoryLabel(event.category, event.categoryLabel));
      text(view.link, `${copy.openMarket} ›`);
      view.link.setAttribute("aria-label", `${copy.openMarket} — ${eventTitle}`);
      view.link.href = props.href(event.slug);
      identifyEvent(view.element, event);
      identifyEvent(view.link, event);
    });
    const activeIndex = props.events.findIndex(event => event.slug === props.activeSlug);
    if (activeIndex >= 0 && props.activeSlug !== selectedSlug) {
      selectedSlug = props.activeSlug;
      if (track.clientWidth) slideTo(activeIndex, "instant");
      else pendingSlug = props.activeSlug ?? undefined;
    }
    const index = Math.max(0, firstVisible());
    text(status, copy.carouselProgress(index + 1, props.events.length));
    measure();
  }
  update(initial);
  return {
    element: root, track, update,
    focusTarget() { return views.get(selectedSlug ?? "")?.link ?? ordered()[Math.max(0, firstVisible())]?.link; },
    linkFor(slug: string) { return views.get(slug)?.link; },
    destroy() { observer.disconnect(); },
  };
}
