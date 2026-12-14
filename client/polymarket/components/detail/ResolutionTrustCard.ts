import type { Event, ResolutionCard } from "../../types/index.js";
import { markData, node, setTime, type DetailComponent } from "./dom.js";
import { detailLanguage, type DetailLocaleProps } from "./locale.js";

export interface ResolutionTrustCardProps extends DetailLocaleProps {
  event: Event;
}

export function ResolutionTrustCard(initial: ResolutionTrustCardProps): DetailComponent<ResolutionTrustCardProps> {
  const element = node("section", "pm-detail pm-detail-card pm-detail-trust");
  const rules = node("details", "pm-detail-rule-disclosure");
  const toggle = node("summary");
  const deadlineLabel = node("dt");
  const sourceLabel = node("dt");
  const time = node("time");
  const source = node("a", "pm-detail-source");
  const unavailable = node("span");
  const bullets = node("ul", "pm-detail-rules");
  const facts = node("dl", "pm-detail-facts");
  const deadline = node("dd");
  const sources = node("dd");
  deadline.append(time);
  source.target = "_blank";
  source.rel = "noopener noreferrer";
  sources.append(source, unavailable);
  const deadlineFact = node("div");
  deadlineFact.append(deadlineLabel, deadline);
  const sourceFact = node("div");
  sourceFact.append(sourceLabel, sources);
  facts.append(deadlineFact, sourceFact);
  rules.append(toggle, bullets);
  element.append(facts, rules);

  let previous: ResolutionCard | undefined;
  function update({ event, locale }: ResolutionTrustCardProps): void {
    const { text, copy, format } = detailLanguage(element, locale);
    toggle.textContent = text.resolution;
    deadlineLabel.textContent = text.cutoff;
    sourceLabel.textContent = text.source;
    unavailable.textContent = text.unavailable;
    markData(element, event, "resolutionCard");
    markData(source, event, "resolutionCard.officialSourceUrl");
    const resolution = copy.resolution(event);
    setTime(time, event.resolutionCard.cutoffTime, format.time);
    const sourceUrl = event.resolutionCard.officialSourceUrl;
    if (source.getAttribute("href") !== sourceUrl || previous?.officialSourceName !== resolution.officialSourceName) {
      let officialUrl: URL | undefined;
      try {
        const candidate = new URL(sourceUrl);
        if (candidate.protocol === "https:" || candidate.protocol === "http:") officialUrl = candidate;
      } catch {
        // An omitted or invalid source is displayed as unavailable.
      }
      source.hidden = !officialUrl;
      unavailable.hidden = Boolean(officialUrl);
      if (officialUrl) {
        source.href = officialUrl.href;
        source.textContent = resolution.officialSourceName || officialUrl.hostname;
      } else {
        source.removeAttribute("href");
      }
    }
    if (!source.hidden) source.setAttribute("aria-label", source.textContent + text.newTab);
    if (previous?.summaryBullets.length !== resolution.summaryBullets.length ||
        resolution.summaryBullets.some((bullet, index) => bullet !== previous?.summaryBullets[index])) {
      bullets.replaceChildren(...resolution.summaryBullets.map(bullet => node("li", "", bullet)));
    }
    previous = resolution;
  }

  update(initial);
  return { element, update };
}

