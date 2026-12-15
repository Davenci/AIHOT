// Adds current-window, topic-relevant material omitted from the daily main list when a section is thin.
// Existing selections are preferred; other additions stay marked and do not become selected events.
import { CATEGORIES } from "@aihot/industry/taxonomy";
import { sql } from "../db.ts";
import { listedCondition, ownFactEvidenceCondition } from "../publication/scope.ts";
import { dailyMemory, SECTION_ORDER, sectionOf, type EditionEntry, type ReportEntry } from "./edition.ts";

export const DAILY_SECTION_TARGET = 10;

interface AdditionRow {
  id: string;
  title: string;
  summary: string | null;
  url: string;
  category: string;
  score: number;
  selected: boolean;
  first_party: boolean;
  source_id: string;
  source_name: string;
  source_kind: string;
  fact_public_id: string | null;
  story_id: number | null;
  story_public_id: string | null;
  timeline_at: Date;
  published_at: Date;
}

interface AdditionEntry extends ReportEntry {
  category: string;
  selected: boolean;
  review: true;
  newCandidate: true;
}

interface AdditionSection {
  items: AdditionEntry[];
  shortfall: number;
}

interface AdditionInput {
  date: string;
  start: Date;
  end: Date;
  main: EditionEntry[];
  leadItemId: string | null;
  excluded: EditionEntry[];
  excludedPicks: ReportEntry[];
}

const SECTION_CATEGORIES = new Map<string, string[]>(
  SECTION_ORDER.map((label) => [label, CATEGORIES.filter((category) => category.section === label).map((category) => category.key)]),
);

function eventKey(row: AdditionRow): string {
  if (row.story_id !== null) return "story:" + row.story_id;
  return row.fact_public_id ? "fact:" + row.fact_public_id : "article:" + row.id;
}

function excludedMaterial(entries: EditionEntry[], picks: ReportEntry[]) {
  const citations = [...entries.flatMap((entry) => [entry.entry, ...(entry.entry.related ?? [])]), ...picks];
  return {
    itemIds: [...new Set(citations.map((entry) => entry.itemId))],
    factIds: [...new Set(citations.map((entry) => entry.factId).filter((id): id is string => !!id))],
    storyIds: [...new Set(entries.map((entry) => entry.storyId).filter((id): id is number => id !== null))],
    storyPublicIds: [...new Set(citations.map((entry) => entry.storyPublicId).filter((id): id is string => id !== null))],
  };
}

function toAddition(row: AdditionRow): AdditionEntry {
  return {
    itemId: row.id,
    factId: row.fact_public_id,
    storyPublicId: row.story_public_id,
    title: row.title,
    summary: row.summary ?? "",
    sourceName: row.source_name,
    sourceUrl: row.url,
    sourceId: row.source_id,
    firstParty: row.first_party,
    role: row.first_party ? "官方" : row.source_kind === "x_search" ? "X·KOL" : "媒体",
    score: row.score,
    category: row.category,
    publishedAt: row.published_at.toISOString(),
    review: true,
    newCandidate: true,
    selected: row.selected,
  };
}

/**
 * Fill each daily section from distinct public items first discovered or released in the issue window.
 * Selection score is not a gate here; relevance, publication eligibility, source scope and current dates are.
 */
export async function dailySectionAdditions(input: AdditionInput): Promise<Map<string, AdditionSection>> {
  const counts = new Map<string, number>();
  for (const entry of input.main.filter((candidate) => candidate.entry.itemId !== input.leadItemId)) {
    const label = sectionOf(entry.category);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const needed = new Map(SECTION_ORDER.map((label) => [label, Math.max(0, DAILY_SECTION_TARGET - (counts.get(label) ?? 0))]));
  const wanted = SECTION_ORDER.filter((label) => needed.get(label)! > 0);
  const result = new Map(SECTION_ORDER.map((label) => [label, { items: [], shortfall: needed.get(label)! } as AdditionSection]));
  if (!wanted.length) return result;

  const categories = wanted.flatMap((label) => SECTION_CATEGORIES.get(label) ?? []);
  const memory = await dailyMemory(input.date, true);
  const rememberedItems = [...memory.keys].filter((key) => key.startsWith("a:")).map((key) => key.slice(2));
  const rememberedFacts = [...memory.keys].filter((key) => !key.startsWith("a:"));
  const excluded = excludedMaterial(input.excluded, input.excludedPicks);
  const rows = await sql<AdditionRow[]>`
    SELECT p.article_id AS id, p.title, p.summary, p.url, p.category, p.score, p.selected, (s.tier = 'T1') AS first_party,
      s.id AS source_id, s.name AS source_name, s.kind AS source_kind, f.public_id AS fact_public_id,
      st.id AS story_id, st.public_id::text AS story_public_id, p.timeline_at, coalesce(p.published_at, p.discovered_at) AS published_at
    FROM publications p
    JOIN sources s ON s.id = p.source_id
    LEFT JOIN facts f ON f.id = p.fact_id AND ${ownFactEvidenceCondition()}
    LEFT JOIN stories st ON st.id = f.story_id
    WHERE p.category = ANY(${categories}::text[])
      AND ${listedCondition(input.end)}
      AND greatest(p.timeline_at, coalesce(p.visible_after, p.discovered_at)) >= ${input.start}
      AND greatest(p.timeline_at, coalesce(p.visible_after, p.discovered_at)) < ${input.end}
      AND p.timeline_at >= ${input.start}::timestamptz - interval '24 hours'
      AND NOT p.backfill
      AND NOT p.suppress_original
      AND p.score IS NOT NULL AND p.score >= 0
      AND s.participation_mode = 'editorial'
      AND s.tier <> 'EXCLUDE_MP'
      AND p.article_id <> ALL(${[...excluded.itemIds, ...rememberedItems]}::text[])
      AND (f.public_id IS NULL OR f.public_id::text <> ALL(${[...excluded.factIds, ...rememberedFacts]}::text[]))
      AND (st.id IS NULL OR st.id <> ALL(${[...excluded.storyIds, ...memory.stories.keys()]}::bigint[]))
      AND (st.public_id IS NULL OR st.public_id::text <> ALL(${excluded.storyPublicIds}::text[]))
    ORDER BY p.selected DESC, p.score DESC, p.timeline_at DESC, p.article_id`;

  const seen = new Set<string>();
  const bySection = new Map(SECTION_ORDER.map((label) => [label, [] as AdditionRow[]]));
  for (const row of rows) {
    const label = sectionOf(row.category);
    if (!needed.get(label) || seen.has(eventKey(row))) continue;
    seen.add(eventKey(row));
    bySection.get(label)!.push(row);
  }
  for (const label of wanted) {
    const picked = bySection.get(label)!.slice(0, needed.get(label)!);
    result.set(label, { items: picked.map(toAddition), shortfall: needed.get(label)! - picked.length });
  }
  return result;
}
