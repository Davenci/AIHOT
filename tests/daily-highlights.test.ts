// A thin daily (a weekend's often carries a single entry) still offers four highlights (今日看点): the
// window's best scored reports the issue left out (2026-11-09). Failure cases, specified before the implementation:
// - a thin issue shows no highlights, or fills them with what this issue or the week's issues already carried,
//   two reports of one event, a report scored below what any source needs to be selected, one from outside
//   the window or from a source that is not editorial, or a selected one the next issue carries (released at
//   or after the cutoff);
// - a report filled in becomes the lead, counts among the issue's events or sources, or differs between the
//   page, v1 and the Agent answer; a withdrawn one keeps its link; its own page does not name the daily that
//   lists it;
// - an issue with four highlights of its own, or a quiet day, is given reports it did not carry;
// - what the highlights showed keeps a later selection (one confirmed after the cutoff, an official post on the
//   same news) out of the next issue's body, or comes back in the highlights of the week's next issues, also
//   after its event was merged into another.
import { addDays, beijingDate } from "@aihot/contracts/time";
import { loadHot } from "@aihot/backend/publication/stories";
import { editionAt, tag } from "./setup.ts";
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { closeDb, sql } from "@aihot/backend/db";
import { upsertMaterial } from "@aihot/backend/content/materials";
import { stopBoss } from "@aihot/backend/jobs/queue";
import { publishArticle } from "@aihot/backend/publication/publish";
import { firstDaily, loadReport, v1Daily } from "@aihot/backend/publication/reports";
import { composeDaily } from "@aihot/backend/reports/compose";
import { dailyMemory, periodEntries } from "@aihot/backend/reports/edition";
import { dailySectionAdditions } from "@aihot/backend/reports/additions";
import { mergeStoryInto } from "@aihot/backend/events/merge";
import { buildApp } from "../apps/api/src/app.ts";

const T = tag();
const MEDIA = `highlights-media-${T}`;
const OTHER = `highlights-other-${T}`;
const SIGNAL = `highlights-signal-${T}`;
const app = await buildApp();
let n = 0;

before(async () => {
  await sql`INSERT INTO sources (id, name, kind, tier, participation_mode, next_fetch_at) VALUES
    (${MEDIA}, 'Media', 'rss', 'T2', 'editorial', '2100-01-01'),
    (${OTHER}, 'Other media', 'rss', 'T2', 'editorial', '2100-01-01'),
    (${SIGNAL}, 'Signal', 'rss', 'T2', 'hot_signal', '2100-01-01')`;
});
after(async () => { await app.close(); await stopBoss(); await closeDb(); });

/** `hours` before the edition time of `date`. */
const hoursBefore = (date: string, hours: number) => new Date(editionAt("daily", date).getTime() - hours * 3_600_000);

/** A report that arrived at `at`, scored `score` and selected or not, public from then on (a selection from `releasedAt`). */
async function report(title: string, at: Date, score: number, selected: boolean, source = MEDIA, releasedAt = at, category = "ai-models"): Promise<string> {
  const { articleId } = await upsertMaterial({ sourceId: source, url: `https://example.com/${T}/${++n}`, title,
    bodyText: `${title} 正文`, bodyStatus: "ok", publishedAt: at, discoveredAt: at, via: "fetch" });
  await sql`UPDATE articles SET grouping_status = 'complete' WHERE id = ${articleId}`;
  await sql`INSERT INTO analyses (article_id, input_revision, origin, relevance, category, title_zh, summary_zh, score, selected)
    VALUES (${articleId}, 1, 'rule', 'pass', ${category}, ${title}, ${`${title}的摘要`}, ${score}, ${selected})`;
  const published = await publishArticle(articleId, { now: at, releasedAt });
  if (source !== SIGNAL) assert.deepEqual([published?.selected, published?.visibility], [selected, "public"], title);
  return articleId;
}

/** A fact of an event (a new event unless `story` is given), reported by `members`. */
async function fact(members: string[], story?: number): Promise<number> {
  const id = story ?? (await sql<{ id: number }[]>`INSERT INTO stories (public_id, title) VALUES (${randomUUID()}, '事件') RETURNING id`)[0]!.id;
  const [f] = await sql<{ id: number }[]>`INSERT INTO facts (public_id, story_id, title) VALUES (${randomUUID()}, ${id}, '事实') RETURNING id`;
  for (const m of members) await sql`INSERT INTO fact_articles (fact_id, article_id, role) VALUES (${f!.id}, ${m}, 'primary')`;
  await sql`UPDATE publications SET fact_id = ${f!.id}, story_id = ${id} WHERE article_id = ANY(${members})`;
  return id;
}

type Content = { leadItemId: string | null; highlights: string[]; picks?: Array<{ itemId: string }>; metrics: Record<string, number>;
  sections: Array<{ label?: string; targetCount?: number; shortfall?: number; items: Array<{ itemId: string; review?: true; reviewCandidate?: true; newCandidate?: true }> }>; flashes: Array<{ itemId: string }> };
async function content(date: string): Promise<Content> {
  const [r] = await sql<{ content: Content }[]>`SELECT content FROM reports WHERE kind = 'daily' AND key = ${date}`;
  return r!.content;
}
const carried = (c: Content) => [...c.sections.flatMap((s) => s.items.filter((item) => !item.review)), ...c.flashes, ...(c.picks ?? [])].map((i) => i.itemId);

test("a thin issue fills its highlights with the window's best reports it left out, the same on every outlet", async () => {
  const day = "2021-03-09";
  // The issue before carried an event; its new development here is not news to this issue's readers.
  const earlier = await report("前一期的头条", hoursBefore(day, 30), 90, true);
  const covered = await fact([earlier]);
  await composeDaily("2021-03-08");
  const lead = await report("本期唯一的大事", hoursBefore(day, 5), 90, true);
  const leadStory = await fact([lead]);
  const sameAsLead = await report("头条事件的另一篇", hoursBefore(day, 4), 88, false);
  await fact([sameAsLead], leadStory);
  const best = await report("最值得看的", hoursBefore(day, 3), 74, false);
  const runnerUp = await report("同一事件的另一篇", hoursBefore(day, 2), 73, false);
  await fact([best, runnerUp]);
  const second = await report("第二值得看的", hoursBefore(day, 6), 71, false);
  await fact([second]);
  const third = await report("刚过门槛的", hoursBefore(day, 7), 61, false);
  const fourth = await report("第四值得看的", hoursBefore(day, 8), 60, false);
  await fact([fourth]);
  const below = await report("差一分的", hoursBefore(day, 2), 59, false);
  const followUp = await report("前一期事件的新进展", hoursBefore(day, 3), 80, false);
  await fact([followUp], covered);
  const outside = await report("窗口之前的", hoursBefore(day, 25), 90, false);
  const signal = await report("热度信源的", hoursBefore(day, 3), 90, false, SIGNAL);
  const nextIssues = await report("到截稿时刻才发布的精选", hoursBefore(day, 1), 95, true, OTHER, hoursBefore(day, 0));
  await fact([nextIssues]);

  await composeDaily(day);
  const c = await content(day);
  assert.equal(c.leadItemId, lead);
  assert.deepEqual(carried(c).filter((id) => id !== lead).filter((id) => !c.picks?.some((p) => p.itemId === id)), [], "the issue itself still carries one entry");
  assert.deepEqual(c.picks?.map((p) => p.itemId), [best, second, third, fourth], "best first, one per event, at least 60");
  assert.deepEqual(c.highlights, [best, second, third, fourth]);
  for (const id of [runnerUp, sameAsLead, below, followUp, outside, signal, nextIssues]) assert.ok(!c.highlights.includes(id), id);
  assert.equal(c.metrics.totalEvents, 1, "a highlight filled in is not one of the issue's events");
  assert.equal(c.metrics.sourcesCount, 1);
  assert.deepEqual(await firstDaily(best), { key: day, lead: false }, "its page names the daily that lists it, never as its lead");

  // Withdrawn after the issue: struck through on the page, gone from v1 and the Agent answer.
  await sql`UPDATE publications SET visibility = 'withdrawn' WHERE article_id = ${second}`;
  const site = (await loadReport("daily", day))!;
  assert.equal(site.leadItemId, lead, "a highlight filled in never leads, not even after a withdrawal");
  assert.deepEqual(site.highlights.map((h) => [h.itemId, h.available]), [[best, true], [second, false], [third, true], [fourth, true]]);
  assert.equal(site.metrics.sourcesCount, 1);
  assert.equal(site.sections.flatMap((s) => s.items).filter((item) => !item.review).length, 1);
  const v1 = (await v1Daily(day))!.report as { highlights?: Array<{ title: string; links: { aihot: string | null } }>; sections: unknown[] };
  assert.deepEqual(v1.highlights?.map((h) => h.title), ["最值得看的", "刚过门槛的", "第四值得看的"]);
  assert.ok(v1.highlights?.[0]?.links.aihot?.endsWith(`/items/${best}`));
  const agent = (await app.inject(`/api/v1/agent/daily/${day}`)).body;
  assert.match(agent, /【今日看点】/);
  assert.ok(agent.includes("最值得看的") && agent.includes("刚过门槛的"));
  assert.ok(!agent.includes("第二值得看的"), "a withdrawn report is not handed to Agents");
});

test("daily sections use same-window relevant additions below selection floor, never old articles", async () => {
  const day = "2025-06-17";
  const oldAt = hoursBefore(day, 27);
  const old = await report("Historical product event", oldAt, 90, false, MEDIA, oldAt, "ai-products");
  const first = await report("Today's low-scored product candidate", hoursBefore(day, 5), 30, false, MEDIA, hoursBefore(day, 5), "ai-products");
  const second = await report("Today's second product candidate", hoursBefore(day, 4), 25, false, OTHER, hoursBefore(day, 4), "ai-products");
  const firstStory = await fact([first]);
  await fact([second]);
  const lead = await report("Today's industry event", hoursBefore(day, 6), 90, true, MEDIA, hoursBefore(day, 6), "industry");
  await fact([lead]);

  await composeDaily(day);
  const contentForDay = await content(day);
  const board = contentForDay.sections.find((section) => section.label === "产品")!;
  assert.equal(board.targetCount, 10);
  assert.equal(board.shortfall, 8);
  assert.deepEqual(board.items.map((item) => item.itemId), [first, second]);
  assert.ok(board.items.every((item) => item.review && item.newCandidate));
  assert.ok(!board.items.some((item) => item.itemId === old), "historical items never count toward today's quota");
  const site = (await loadReport("daily", day))!;
  const siteBoard = site.sections.find((section) => section.label === "产品")!;
  assert.equal(siteBoard.items.filter((item) => item.available).length, 2);
  assert.ok(siteBoard.items.every((item) => item.newCandidate));
  const v1 = (await v1Daily(day))!.report as {
    sections: Array<{ label: string; targetCount?: number; shortfall?: number; items: Array<{ newCandidate?: true; publishedAt: string | null }> }>;
  };
  const v1Board = v1.sections.find((section) => section.label === "产品")!;
  assert.equal(v1Board.items.length, 2);
  assert.ok(v1Board.items.every((item) => item.newCandidate && item.publishedAt));
  const agent = (await app.inject("/api/v1/agent/daily/" + day)).body;
  assert.match(agent, /【产品】（2\/10，缺8）/);
  assert.match(agent, /【当日新增候选/);

  const weekly = await periodEntries(day, day);
  assert.deepEqual(weekly.entries.map((item) => item.itemId), [lead], "supplemental additions do not silently become selected weekly entries");
  const memory = await dailyMemory("2025-06-18", true);
  assert.ok(memory.keys.has("a:" + first), "readers already saw the new addition, so daily memory avoids repeating it");
  await sql`UPDATE publications SET visibility = 'withdrawn' WHERE article_id = ${first}`;
  const afterWithdrawal = (await loadReport("daily", day))!;
  assert.equal(afterWithdrawal.sections.find((section) => section.label === "产品")!.shortfall, 9);
  assert.equal(afterWithdrawal.metrics.totalEvents, 1, "supplemental additions remain outside selected event metrics");

  const withHistoricalReview = await content(day);
  withHistoricalReview.sections.find((section) => section.label === "产品")!.items.push({
    itemId: old, review: true, reviewCandidate: true,
  });
  await sql`UPDATE reports SET content = ${sql.json(withHistoricalReview)} WHERE kind = 'daily' AND key = ${day}`;
  const afterHistoricalReview = (await loadReport("daily", day))!;
  assert.equal(afterHistoricalReview.sections.find((section) => section.label === "产品")!.shortfall, 9);
  const agentWithHistoricalReview = (await app.inject("/api/v1/agent/daily/" + day)).body;
  assert.match(agentWithHistoricalReview, /【产品】（1\/10，缺9）/);

  const repeat = await report("Same story, next day", hoursBefore("2025-06-18", 5), 30, false, MEDIA, hoursBefore("2025-06-18", 5), "ai-products");
  await fact([repeat], firstStory);
  const fresh = await report("New product event", hoursBefore("2025-06-18", 6), 25, false, MEDIA, hoursBefore("2025-06-18", 6), "ai-products");
  await fact([fresh]);
  const nextEnd = editionAt("daily", "2025-06-18");
  const nextAdditions = await dailySectionAdditions({
    date: "2025-06-18", start: new Date(nextEnd.getTime() - 86_400_000), end: nextEnd,
    main: [], leadItemId: null, excluded: [], excludedPicks: [],
  });
  assert.deepEqual(nextAdditions.get("产品")!.items.map((item) => item.itemId), [fresh], "yesterday's supplemental event does not repeat as today's candidate");
});

test("all daily sections reach ten from same-window relevant additions when supply exists", async () => {
  const day = "2019-06-17";
  const at = hoursBefore(day, 8);
  for (const category of ["ai-models", "ai-products", "industry", "tip"]) {
    for (let i = 0; i < 11; i++) await report(category + " new " + i, at, 20 + i, false, MEDIA, at, category);
  }
  const end = editionAt("daily", day);
  const selected = await report("selected product omitted from the daily main list", at, 90, true, MEDIA, at, "ai-products");
  const input = { date: day, start: new Date(end.getTime() - 86_400_000), end, main: [], leadItemId: null, excluded: [], excludedPicks: [] };
  const first = await dailySectionAdditions(input);
  assert.equal(first.size, 4);
  assert.equal(first.get("产品")!.items[0]!.itemId, selected, "an already-selected report omitted from main gets a section slot first");
  for (const section of first.values()) {
    assert.equal(section.items.length, 10);
    assert.equal(section.shortfall, 0);
    assert.equal(new Set(section.items.map((item) => item.itemId)).size, 10);
    assert.ok(section.items.every((item) => item.review && item.newCandidate));
  }
  assert.equal(new Set([...first.values()].flatMap((section) => section.items.map((item) => item.itemId))).size, 40);
  assert.deepEqual(await dailySectionAdditions(input), first, "a retry of the same issue chooses the same additions");

  const nextEnd = editionAt("daily", "2019-06-18");
  const next = await dailySectionAdditions({ ...input, date: "2019-06-18", start: new Date(nextEnd.getTime() - 86_400_000), end: nextEnd });
  assert.ok([...next.values()].every((section) => section.items.length === 0 && section.shortfall === 10), "prior-day articles cannot fill a later day's quota");
});

test("hot board fills its ten-card display with clearly separate same-day candidates when heat evidence is thin", async () => {
  const now = new Date();
  const today = beijingDate(now);
  const todayEnd = editionAt("daily", today);
  const day = now >= todayEnd ? addDays(today, 1) : today;
  const end = editionAt("daily", day);
  const at = new Date(end.getTime() - 5 * 3_600_000);
  for (let i = 0; i < 10; i++) await report("Hot fallback candidate " + i, at, 30 + i, false, MEDIA, at, "ai-models");

  const hot = await loadHot();
  assert.equal(hot.entries.length, 0, "no genuine multi-source heat event was created");
  assert.equal(hot.candidates.length, 10);
  assert.equal(hot.candidateTarget, 10);
  assert.equal(hot.candidateShortfall, 0);
  assert.ok(hot.candidates.every((item) => item.section === "研究" && item.itemId && !item.selected));
  const live = await app.inject("/api/site/daily-quota/current");
  assert.equal(live.statusCode, 200);
  const liveQuota = live.json() as { sections: Array<{ label: string; items: Array<{ itemId: string }>; shortfall: number }> };
  assert.equal(liveQuota.sections.find((section) => section.label === "研究")!.items.length, 10);
  assert.equal(liveQuota.sections.find((section) => section.label === "产品")!.shortfall, 10);
});

test("same-day additions exclude withdrawn, late, backfilled and out-of-window items", async () => {
  const day = "2018-06-17";
  const start = hoursBefore(day, 24);
  const end = editionAt("daily", day);
  const good = await report("Same-day low-score method", hoursBefore(day, 10), 30, false, MEDIA, hoursBefore(day, 10), "tip");
  const removed = await report("Withdrawn method", hoursBefore(day, 9), 80, false, MEDIA, hoursBefore(day, 9), "tip");
  await sql`UPDATE publications SET visibility = 'withdrawn' WHERE article_id = ${removed}`;
  const outside = await report("Outside the window", hoursBefore(day, 26), 90, false, MEDIA, hoursBefore(day, 26), "tip");
  const late = await report("Released after cutoff", hoursBefore(day, 8), 90, true, MEDIA, hoursBefore(day, -1), "tip");
  const notDiscovered = await report("Arrived after cutoff", hoursBefore(day, 8), 80, false, MEDIA, hoursBefore(day, 8), "tip");
  await sql`UPDATE publications SET discovered_at = ${new Date(end.getTime() + 3_600_000)} WHERE article_id = ${notDiscovered}`;
  const backfill = await report("Historical backfill", hoursBefore(day, 8), 70, false, MEDIA, hoursBefore(day, 8), "tip");
  await sql`UPDATE publications SET backfill = true WHERE article_id = ${backfill}`;

  const additions = await dailySectionAdditions({ date: day, start, end, main: [], leadItemId: null, excluded: [], excludedPicks: [] });
  const methods = additions.get("方法与观点")!;
  assert.deepEqual(methods.items.map((item) => item.itemId), [good]);
  assert.equal(methods.shortfall, 9);
  assert.ok(methods.items[0]!.newCandidate);
  for (const id of [removed, outside, late, notDiscovered, backfill]) assert.ok(!methods.items.some((item) => item.itemId === id), id);
  for (const [label, section] of additions) if (label !== "方法与观点") {
    assert.deepEqual(section.items, []);
    assert.equal(section.shortfall, 10);
  }
});

test("an issue's own entries come first; a thin issue fills its fifth slot, a quiet day does not", async () => {
  const day = "2021-04-06";
  const lead = await report("头条", hoursBefore(day, 9), 92, true);
  const next = await report("第二件大事", hoursBefore(day, 8), 90, true);
  const pick = await report("正文以外最好的", hoursBefore(day, 3), 75, false);
  const nextPick = await report("正文以外第二", hoursBefore(day, 4), 70, false);
  for (const id of [lead, next, pick, nextPick]) await fact([id]);
  await composeDaily(day);
  const c = await content(day);
  assert.equal(c.leadItemId, lead);
  assert.deepEqual(c.highlights, [next, pick, nextPick]);

  const full = "2021-04-13";
  const own: string[] = [];
  for (const [i, source] of [MEDIA, MEDIA, OTHER, OTHER, MEDIA].entries()) own.push(await report(`大事 ${i}`, hoursBefore(full, 9 - i), 90 - i, true, source));
  const left = await report("没收进来的", hoursBefore(full, 3), 75, false);
  for (const id of [...own, left]) await fact([id]);
  await composeDaily(full);
  const f = await content(full);
  assert.deepEqual(f.highlights, [...own.slice(1, 4), left]);
  assert.deepEqual(f.picks?.map((pick) => pick.itemId), [left]);

  const quiet = "2021-04-20";
  const scored = await report("没有入选的", hoursBefore(quiet, 3), 75, false);
  await fact([scored]);
  await composeDaily(quiet);
  const q = await content(quiet);
  assert.equal(q.leadItemId, null, "a quiet day");
  assert.deepEqual(q.highlights, []);
  assert.equal(q.picks, undefined, "a quiet day says nothing new happened: nothing is filled in");
});

test("the highlights never keep a selection out of the next issue, and never show an event twice in a week", async () => {
  const day = "2021-05-04";
  const lead = await report("周日的头条", hoursBefore(day, 5), 90, true);
  await fact([lead]);
  const shown = await report("周日看点第一", hoursBefore(day, 3), 75, false);
  const shownStory = await fact([shown]);
  const alsoShown = await report("周日看点第二", hoursBefore(day, 4), 74, false);
  const alsoShownStory = await fact([alsoShown]);
  const merged = await report("周日看点第三", hoursBefore(day, 5), 73, false);
  const mergedStory = await fact([merged]);
  await composeDaily(day);
  assert.deepEqual((await content(day)).highlights, [shown, alsoShown, merged]);

  const next = "2021-05-05";
  const monday = await report("周一的头条", hoursBefore(next, 5), 90, true);
  await fact([monday]);
  // The same news, now from its official source and selected: the body carries it in full.
  const official = await report("同一件事的官方消息", hoursBefore(next, 4), 95, true, OTHER);
  const [f] = await sql<{ fact_id: number }[]>`SELECT fact_id FROM publications WHERE article_id = ${shown}`;
  await sql`INSERT INTO fact_articles (fact_id, article_id, role) VALUES (${f!.fact_id}, ${official}, 'primary')`;
  await sql`UPDATE publications SET fact_id = ${f!.fact_id}, story_id = ${shownStory} WHERE article_id = ${official}`;
  const echo = await report("周日看点第二的新进展", hoursBefore(next, 3), 80, false);
  await fact([echo], alsoShownStory);
  const fresh = await report("周一新的值得看的", hoursBefore(next, 6), 70, false);
  await fact([fresh]);
  // The third highlight's event has since been merged into an event with a new report.
  const joined = await report("合并进来的事件的新报道", hoursBefore(next, 2), 79, false);
  await mergeStoryInto(mergedStory, await fact([joined]), "test", "test");
  await composeDaily(next);
  const c = await content(next);
  assert.ok(c.sections.flatMap((s) => s.items).some((i) => i.itemId === official), "shown only as a highlight the day before");
  assert.deepEqual(c.picks?.map((p) => p.itemId), [fresh], "an event the week's highlights showed is not shown again");
});
