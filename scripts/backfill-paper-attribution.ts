// Audit existing paper affiliations first; --apply writes only evidence metadata, without model calls.
import { sql, closeDb } from "@aihot/backend/db";
import { PAPER_SOURCE_IDS } from "@aihot/industry/papers";
import { arxivHtmlUrl, inspectPaperAttribution } from "@aihot/backend/content/paper-affiliations";

async function main() {
  if (process.argv.slice(2).some(arg => arg !== "--apply")) throw new Error("Usage: node scripts/backfill-paper-attribution.ts [--apply]");
  const apply = process.argv.includes("--apply");
  // Load only the configured paper discovery sources; keep all published copy and scores unchanged.
  const papers = await sql<{ id: string; title: string; url: string }[]>`
    SELECT id, title, url FROM articles WHERE source_id = ANY(${[...PAPER_SOURCE_IDS]}::text[])
      AND (raw->'paperAttribution' IS NULL OR (raw->'paperAttribution'->>'status' <> 'verified'
        AND coalesce(raw->'paperAttribution'->>'parserVersion', '') <> '2')) ORDER BY discovered_at`;
  let verified = 0;
  // Read one bounded author page at a time to avoid a memory or network burst.
  for (const paper of papers) {
    if (!arxivHtmlUrl(paper.url)) continue;
    const attribution = await inspectPaperAttribution(paper.url);
    if (!attribution) continue;
    if (attribution.status === "verified") verified += 1;
    console.log(JSON.stringify({ id: paper.id, title: paper.title, ...attribution }));
    if (apply) await sql`UPDATE articles SET raw = jsonb_set(coalesce(raw, '{}'::jsonb), '{paperAttribution}', ${sql.json({ ...attribution })}::jsonb)
      WHERE id = ${paper.id} AND url = ${paper.url}`;
  }
  console.log(JSON.stringify({ apply, considered: papers.length, verified }));
}

try { await main(); } finally { await closeDb(); }
