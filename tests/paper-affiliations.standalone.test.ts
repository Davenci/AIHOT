import assert from "node:assert/strict";
import { test } from "node:test";
import { arxivHtmlUrl, paperInstitutions } from "@aihot/backend/content/paper-affiliations";

test("paper evidence is read only from an exact HTTPS arXiv abstract URL", () => {
  assert.equal(arxivHtmlUrl("https://arxiv.org/abs/2611.21919v2"), "https://arxiv.org/html/2611.21919v2");
  for (const url of ["https://arxiv.org.evil.example/abs/2611.21919", "http://arxiv.org/abs/2611.21919", "https://arxiv.org/abs/../../admin", "https://user:password@arxiv.org/abs/2611.21919", "https://arxiv.org/abs/not-a-paper"]) assert.equal(arxivHtmlUrl(url), null);
});

test("explicit author affiliations exclude project URLs, empty markers and reference institutions", () => {
  const html = `<article><h1 class="ltx_title_document">Paper</h1><div class="ltx_authors">
    <span class="ltx_role_affiliation"><span class="ltx_contact_name">Affiliation: </span>Stanford University</span>
    <span class="ltx_role_affiliation">https://example.org</span><span class="ltx_role_affiliation">[</span>
    <span class="ltx_role_affiliation">Stanford University</span></div>
    <section class="ltx_bibliography"><span class="ltx_role_affiliation">Unrelated University</span></section></article>`;
  assert.deepEqual(paperInstitutions(html), ["Stanford University"]);
});

test("author-table institutions and numbered affiliation front matter retain all named collaborators", () => {
  assert.deepEqual(paperInstitutions(`<article><div class="ltx_authors"><span class="ltx_colspan">Hub Labs, San Francisco</span><span class="ltx_colspan">https://hub.example</span></div></article>`), ["Hub Labs"]);
  const html = `<article><div class="ltx_para"><p>1]Tsinghua University\n2]Peking University\n3]Shanghai Jiao Tong University\n4]Galbot\n\\contribution[*]Equal contribution</p></div>
    <h1 class="ltx_title_document">Paper</h1><div class="ltx_authors">Named authors</div>
    <section><p>5]Unrelated Institute</p></section></article>`;
  assert.deepEqual(paperInstitutions(html), ["Tsinghua University", "Peking University", "Shanghai Jiao Tong University", "Galbot"]);
});

test("unattributed abstracts and famous author names cannot invent institutions", () => {
  assert.deepEqual(paperInstitutions(`<div class="ltx_authors">Chelsea Finn</div><div class="ltx_abstract">We compare Stanford University results.</div>`), []);
  assert.deepEqual(paperInstitutions(`<p>University author profile</p>`), []);
});


test("shared affiliation lines split superscripts, wide spaces, emails and project buttons", () => {
  const html = `<div class="ltx_authors"><span class="ltx_role_affiliation"><sup>1</sup>Inclusion AI, Ant Group <sup>2</sup>Westlake University <sup>3</sup>Zhejiang University<br><sup>*</sup>Equal contribution</span>
    <span class="ltx_role_affiliation">Brown University University of Oxford Rice University<a href="https://example.org">Website</a><a href="https://example.org/code">Code</a></span>
    <span class="ltx_role_affiliation">Department of Engineering, Purdue University, IN, USA. <span class="ltx_font_typewriter">{author}@example.org</span></span>
    <span class="ltx_personname"><span class="ltx_p"><span class="ltx_text">Beijing Institute of Technology</span></span></span></div>`;
  assert.deepEqual(paperInstitutions(html), ["Inclusion AI, Ant Group", "Westlake University", "Zhejiang University", "Brown University", "University of Oxford", "Rice University", "Purdue University", "Beijing Institute of Technology"]);
});


test("only verified institutions replace generic team names; named people and other claims stay unchanged", async () => {
  const { attributePaperCopy } = await import("@aihot/backend/publication/paper-credit");
  const attribution = { institutions: ["Stanford University"], evidenceUrl: "https://arxiv.org/html/2611.21919", checkedAt: "2026-11-19T00:00:00Z", status: "verified" as const };
  const copy = { title: "研究团队提出新方法", summary: "作者发布代码，数值保持 17.6%。" };
  assert.deepEqual(attributePaperCopy(copy, attribution), { title: "斯坦福大学团队提出新方法", summary: "斯坦福大学团队发布代码，数值保持 17.6%。" });
  assert.deepEqual(attributePaperCopy(copy, { ...attribution, status: "unverified" }), copy);
  const named = { title: "Named Author 提出新方法", summary: "另一机构完成了实验。" };
  assert.deepEqual(attributePaperCopy(named, attribution), named);
});


test("explicit author footnotes and an attached institutional line retain the original institution", () => {
  const footnote = `<div class="ltx_authors"><span class="ltx_note_content">thanks: The authors are with the Department of Aerospace Engineering, The University of Texas at Austin, Austin, TX 78712 USA (e-mail: name@example.org)</span></div>`;
  assert.deepEqual(paperInstitutions(footnote), ["The University of Texas at Austin"]);
  assert.deepEqual(paperInstitutions(`<div class="ltx_authors"><span class="ltx_personname">Alper YilmazThe Ohio State University</span></div>`), ["The Ohio State University"]);
  assert.deepEqual(paperInstitutions(`<div class="ltx_authors"><span class="ltx_personname">Famous Researcher</span><span class="ltx_note_content">This work was supported by Other University.</span></div>`), []);
});

test("official publishers remain distinct from paper author institutions and community account labels", async () => {
  const { paperPublisher } = await import("@aihot/backend/publication/paper-publisher");
  assert.deepEqual(paperPublisher("https://research.google/blog/a-paper/"), { name: "Google Research", kind: "official", evidenceUrl: "https://research.google/blog/a-paper/" });
  assert.deepEqual(paperPublisher("https://huggingface.co/blog/allenai/xybench"), { name: "allenai（Hugging Face）", kind: "community", evidenceUrl: "https://huggingface.co/blog/allenai/xybench" });
  for (const url of ["https://research.google.evil.example/blog/paper", "https://research.google/other/a-paper", "https://arxiv.org/abs/2611.21919"]) assert.equal(paperPublisher(url), null);
});
