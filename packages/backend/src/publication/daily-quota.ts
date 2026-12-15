// The current in-progress daily window shown above the live all-dynamics feed.
import { addDays, beijingAt, beijingDate } from "@aihot/contracts/time";
import type { DailyQuotaResponse } from "@aihot/contracts/site";
import { EDITION_TIMES } from "@aihot/site";
import { DAILY_SECTION_TARGET, dailySectionAdditions } from "../reports/additions.ts";
import { SECTION_ORDER } from "../reports/edition.ts";
import { itemAvailability } from "./availability.ts";

const DAY_MS = 86_400_000;

function currentWindow(now: Date) {
  const today = beijingDate(now);
  const cutoff = beijingAt(today, EDITION_TIMES.daily);
  const issueDate = now >= cutoff ? addDays(today, 1) : today;
  const end = beijingAt(issueDate, EDITION_TIMES.daily);
  return { today, issueDate, start: new Date(end.getTime() - DAY_MS), end };
}

export async function currentDailyQuota(now = new Date()): Promise<DailyQuotaResponse> {
  const window = currentWindow(now);
  const additions = await dailySectionAdditions({
    date: window.issueDate,
    start: window.start,
    end: window.end,
    main: [],
    leadItemId: null,
    excluded: [],
    excludedPicks: [],
  });
  const allItems = [...additions.values()].flatMap((section) => section.items);
  const availability = await itemAvailability(allItems.map((item) => item.itemId));
  const sections = SECTION_ORDER.map((label) => {
    const found = additions.get(label)!;
    const items = found.items.flatMap((item) => {
      const source = availability[item.itemId];
      if (!source || source.status === "unavailable") return [];
      return [{
        itemId: item.itemId,
        title: item.title,
        summary: item.summary,
        sourceName: source.sourceName ?? item.sourceName,
        sourceUrl: item.sourceUrl,
        publishedAt: item.publishedAt,
        selected: item.selected,
      }];
    });
    return {
      label,
      targetCount: DAILY_SECTION_TARGET,
      shortfall: Math.max(0, DAILY_SECTION_TARGET - items.length),
      items,
    };
  });
  return {
    date: window.today,
    windowStart: window.start.toISOString(),
    windowEnd: window.end.toISOString(),
    sections,
  };
}
