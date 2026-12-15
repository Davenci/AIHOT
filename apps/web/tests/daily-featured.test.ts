import assert from "node:assert/strict";
import { test } from "node:test";
import type { ReportCitation } from "@aihot/contracts/site";
import { dailyFeaturedItems, type DailyFeaturedReport } from "../app/features/report/daily-featured.ts";

function citation(id: string, fields: Partial<ReportCitation> = {}): ReportCitation {
  return {
    itemId: id, title: id, summary: null, sourceName: "Fixture", sourceUrl: "https://example.org/" + id,
    sourceIconUrl: null, firstParty: false, publishedAt: null, available: true, ...fields,
  };
}

function report(fields: Partial<DailyFeaturedReport> = {}): DailyFeaturedReport {
  return {
    kind: "daily", lead: null, leadItemId: null, highlights: [],
    sections: ["研究", "产品", "产业动态", "方法与观点"].map((label) => ({ label, summary: null, items: [] })),
    ...fields,
  };
}

test("daily featured uses the lead and four highlights as five distinct items", () => {
  const lead = citation("lead");
  const highlights = ["one", "two", "three", "four"].map((id) => citation(id));
  const value = report({
    lead: { title: lead.title, leadParagraph: "Lead" }, leadItemId: lead.itemId,
    highlights,
    sections: [{ label: "研究", summary: null, items: [lead, ...highlights] }],
  });
  assert.deepEqual(dailyFeaturedItems(value).map((item) => item.itemId), ["lead", "one", "two", "three", "four"]);
});

test("a thin or quiet issue fills featured slots round-robin from available sections only", () => {
  const sections = [
    ["r1", "r2"], ["p1"], ["i1"], ["m1"],
  ].map((ids, index) => ({
    label: String(index), summary: null, items: ids.map((id) => citation(id)),
  }));
  const value = report({ sections });
  assert.deepEqual(dailyFeaturedItems(value).map((item) => item.itemId), ["r1", "p1", "i1", "m1", "r2"]);
  assert.equal(dailyFeaturedItems(report()).length, 0);
});

test("withdrawn and duplicate citations do not occupy a featured slot", () => {
  const unavailable = citation("gone", { available: false });
  const shared = citation("shared");
  const extras = ["a", "b", "c", "d", "e"].map((id) => citation(id));
  const value = report({
    lead: { title: unavailable.title, leadParagraph: "old" }, leadItemId: unavailable.itemId,
    highlights: [unavailable, shared, shared],
    sections: [{ label: "研究", summary: null, items: [unavailable, shared, ...extras] }],
  });
  assert.deepEqual(dailyFeaturedItems(value).map((item) => item.itemId), ["shared", "a", "b", "c", "d"]);
});
