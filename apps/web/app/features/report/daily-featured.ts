import type { ReportCitation, ReportDetail } from "@aihot/contracts/site";

export const DAILY_FEATURED_COUNT = 5;
export type DailyFeaturedReport = Pick<ReportDetail, "kind" | "lead" | "leadItemId" | "highlights" | "sections">;

/** Lead with the issue's picks; a quiet or thin issue fills only from its public section entries. */
export function dailyFeaturedItems(report: DailyFeaturedReport | null): ReportCitation[] {
  if (!report || report.kind !== "daily") return [];
  const sections = report.sections.map((section) => section.items);
  const allItems = sections.flat();
  const lead = report.leadItemId
    ? allItems.find((item) => item.itemId === report.leadItemId)
    : report.lead
      ? allItems.find((item) => item.title === report.lead!.title)
      : undefined;
  const result: ReportCitation[] = [];
  const seen = new Set<string>();
  const add = (item: ReportCitation | undefined) => {
    if (!item?.available || (item.review && !item.newCandidate)) return;
    const key = item.itemId || item.sourceUrl;
    if (!key || seen.has(key)) return;
    seen.add(key);
    result.push(item);
  };

  add(lead);
  for (const item of report.highlights) add(item);
  const longestSection = Math.max(0, ...sections.map((items) => items.length));
  for (let index = 0; index < longestSection && result.length < DAILY_FEATURED_COUNT; index++) {
    for (const section of sections) {
      if (result.length >= DAILY_FEATURED_COUNT) break;
      add(section[index]);
    }
  }
  return result.slice(0, DAILY_FEATURED_COUNT);
}
