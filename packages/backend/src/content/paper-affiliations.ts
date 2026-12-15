// Read affiliations from the paper's author block, never from citations or an author's reputation.
import * as cheerio from "cheerio";
import type { PaperAttribution } from "@aihot/contracts/papers";
import { PAPER_SOURCE_IDS } from "@aihot/industry/papers";
import { sql } from "../db.ts";
import { guardedFetch } from "../lib/http-fetch.ts";
import { collapseWhitespace } from "../lib/text.ts";

const INSTITUTION = /university|institute|laborator|academy|college|research|\blabs?\b|大学|研究院|研究所|实验室/i;

export function arxivHtmlUrl(original: string): string | null {
  const url = URL.parse(original);
  if (!url || url.protocol !== "https:" || url.hostname !== "arxiv.org" || url.username || url.password) return null;
  const id = /^\/abs\/(\d{4}\.\d{4,5}(?:v\d+)?)$/.exec(url.pathname)?.[1];
  return id ? `https://arxiv.org/html/${id}` : null;
}

/** Only explicit affiliation markup, author-table institution rows, and numbered front-matter affiliations. */
export function paperInstitutions(html: string): string[] {
  const $ = cheerio.load(html);
  const authors = $(".ltx_authors").first();
  if (!authors.length) return [];
  const found: string[] = [];
  const add = (raw: string) => {
    let name = collapseWhitespace(raw).replace(/^(?:Affiliation:\s*)?/i, "").replace(/^[*†‡,\s]+/, "").trim();
    const parts = name.split(",").map(part => part.trim());
    const institution = parts.find(part => /university|institute|academy|college|大学|研究院|研究所/i.test(part));
    if (institution) name = institution;
    else if (parts.length > 1 && INSTITUTION.test(parts[0]!)) name = parts[0]!;
    if (name.length >= 3 && name.length <= 180 && /\p{L}/u.test(name) && !/https?:|www\.|@|equal contribution|corresponding author|project lead/i.test(name)) found.push(name);
  };
  authors.find(".ltx_role_affiliation").each((_, node) => {
    const affiliation = $(node).clone();
    affiliation.find(".ltx_contact_name").remove();
    affiliation.find("a").each((_, link) => {
      const anchor = $(link);
      if (/^(?:https?:|www\.|website|code|project)/i.test(anchor.text().trim()) || anchor.attr("href")?.startsWith("mailto:")) anchor.remove();
    });
    affiliation.find(".ltx_font_typewriter").each((_, node) => { if ($(node).text().includes("@")) $(node).remove(); });
    affiliation.find("sup,br").replaceWith("\n");
    for (const part of affiliation.text().split(/[\n\u2002\u2003]+/)) add(part);
  });
  authors.find(".ltx_colspan, .ltx_p .ltx_text").each((_, node) => {
    if ($(node).find(".ltx_text").length) return;
    const row = $(node).text();
    if (INSTITUTION.test(row)) add(row);
  });
  // A conversion may put an explicit "authors are with" statement in an author note.
  authors.find(".ltx_note_content").each((_, node) => {
    const note = collapseWhitespace($(node).text());
    const statement = /(?:the authors|all authors) are (?:with|affiliated with) (.+?)(?:\s*\(|$)/i.exec(note)?.[1];
    if (statement && INSTITUTION.test(statement)) add(statement);
  });
  // Some author names end with a literal institutional name after a dropped line-break.
  authors.find(".ltx_personname").each((_, node) => {
    if ($(node).children().length) return;
    const institution = /(The (?:[A-Z][A-Za-z-]+ ){1,5}University)\s*$/.exec($(node).text())?.[1];
    if (institution) add(institution);
  });
  // Some arXiv conversions emit broken affiliation markup and place its numbered rows before the title.
  const title = authors.prevAll(".ltx_title_document").first();
  title.prevAll(".ltx_para").slice(0, 2).each((_, node) => {
    for (const line of $(node).text().split(/\n/)) {
      const numbered = /^\s*\[?\d{1,2}\]\s*([^\n]+)$/.exec(line);
      if (numbered) add(numbered[1]!);
    }
  });
  return [...new Set(found)].slice(0, 8);
}

/** Inspect only this paper's author block; a failed read is an explicit unavailable result. */
export async function inspectPaperAttribution(original: string): Promise<PaperAttribution | null> {
  const evidenceUrl = arxivHtmlUrl(original);
  if (!evidenceUrl) return null;
  const attribution: PaperAttribution = { parserVersion: 2, institutions: [], evidenceUrl, checkedAt: new Date().toISOString(), status: "unavailable" };
  try {
    const response = await guardedFetch(evidenceUrl, { timeoutMs: 10_000, maxBytes: 4_000_000, headers: { accept: "text/html" } });
    if (response.status === 200 && response.headers.get("content-type")?.includes("text/html")) {
      attribution.institutions = paperInstitutions(response.text());
      attribution.status = attribution.institutions.length ? "verified" : "unverified";
    }
  } catch {
    // Metadata availability cannot justify inventing an institution or dropping the original paper.
  }
  return attribution;
}

/** Read once before an enabled paper source's analysis, saving metadata without re-scoring old content. */
export async function collectPaperAttribution(articleId: string): Promise<PaperAttribution | null> {
  const [paper] = await sql<{ url: string; source_id: string; attribution: PaperAttribution | null }[]>`
    SELECT url, source_id, raw->'paperAttribution' AS attribution FROM articles WHERE id = ${articleId}`;
  if (!paper || !(PAPER_SOURCE_IDS as readonly string[]).includes(paper.source_id)) return null;
  const evidenceUrl = arxivHtmlUrl(paper.url);
  if (!evidenceUrl) return null;
  if (paper.attribution?.evidenceUrl === evidenceUrl && (paper.attribution.status === "verified" || paper.attribution.parserVersion === 2)) return paper.attribution;
  const attribution = await inspectPaperAttribution(paper.url);
  if (!attribution) return null;
  await sql`UPDATE articles SET raw = jsonb_set(coalesce(raw, '{}'::jsonb), '{paperAttribution}', ${sql.json({ ...attribution })}::jsonb)
    WHERE id = ${articleId} AND url = ${paper.url}`;
  return attribution;
}
