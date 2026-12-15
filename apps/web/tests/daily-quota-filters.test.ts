import assert from "node:assert/strict";
import { test } from "node:test";
import { fakeApi, startWebServer } from "./web-server.ts";

// Exercise the production route: category navigation must preserve its section's candidates.
test("category pages expose daily candidates without mixing in other sections", async () => {
  let quotaReads = 0;
  const api = fakeApi((url) => {
    if (url.pathname === "/api/site/daily-quota/current") {
      quotaReads++;
      return {
        date: "2026-12-03", windowStart: "2026-12-03T00:00:00Z", windowEnd: "2026-12-04T00:00:00Z",
        sections: ["研究", "产品", "产业动态", "方法与观点"].map((label, index) => ({
          label, targetCount: 10, shortfall: 9,
          items: [{ itemId: "candidate" + index, title: "quota-title-" + index, summary: "summary",
            sourceName: "Fixture", sourceUrl: "https://example.org/" + index,
            publishedAt: "2026-12-03T00:00:00Z", selected: false }],
        })),
      };
    }
    if (url.pathname === "/api/site/pool") return {
      items: [], total: 0, todayCount: 0, freshness: "2026-12-03T00:00:00Z", page: 1, pageCount: 1,
      filters: { category: url.searchParams.get("category"), channel: url.searchParams.get("channel") ?? "all",
        tag: url.searchParams.get("tag"), q: url.searchParams.get("q"), tab: "time" },
    };
  });
  const web = await startWebServer(api);
  try {
    for (const [category, index] of [["paper", 0], ["ai-products", 1], ["industry", 2], ["tip", 3]] as const) {
      const response = await fetch(web.origin + "/all?category=" + category);
      assert.equal(response.status, 200, web.logs());
      const html = await response.text();
      assert.ok(html.includes("quota-title-" + index), category);
      assert.ok(!html.includes("quota-title-" + ((index + 1) % 4)), category);
    }
    const readsBefore = quotaReads;
    for (const query of ["q=robot", "channel=firstParty", "tag=VLA"]) {
      const response = await fetch(web.origin + "/all?" + query);
      assert.equal(response.status, 200, web.logs());
      assert.ok(!(await response.text()).includes("quota-title-"));
    }
    assert.equal(quotaReads, readsBefore, "narrow filters must not display unfiltered quota counts");
  } finally {
    await web.stop();
  }
});
