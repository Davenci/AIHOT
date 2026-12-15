import { tag } from "./setup.ts";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { closeDb, sql } from "@aihot/backend/db";
import { workersOverview } from "@aihot/backend/admin/workers";
import { upsertMaterial } from "@aihot/backend/content/materials";
import { getBoss, stopBoss } from "@aihot/backend/jobs/queue";
import { buildApp } from "../apps/api/src/app.ts";

after(async () => { await stopBoss(); await closeDb(); });

test("workers API rejects anonymous readers without exposing monitoring data", async () => {
  const previous = process.env.DEV_AUTH_ROLE;
  const { config } = await import("@aihot/backend/config");
  const saved = config.devAdmin;
  config.devAdmin = null;
  delete process.env.DEV_AUTH_ROLE;
  const app = await buildApp();
  try {
    const res = await app.inject({ method: "GET", url: "/api/admin/workers" });
    assert.equal(res.statusCode, 401);
    assert.match(res.headers["cache-control"]!, /no-store/);
    assert.equal("runs" in res.json(), false);
  } finally {
    await app.close(); config.devAdmin = saved;
    if (previous !== undefined) process.env.DEV_AUTH_ROLE = previous;
  }
});

test("workers telemetry counts latest revisions once and uses public visibility rules without writing", async () => {
  await getBoss();
  const source = `workers-${tag()}`;
  await sql`INSERT INTO sources (id, name, kind, tier, enabled) VALUES (${source}, 'Telemetry source', 'rss', 'T2', true)`;
  const before = await workersOverview();
  const ids: string[] = [];
  for (let i = 0; i < 3; i++) {
    const { articleId } = await upsertMaterial({ sourceId: source, url: `https://example.org/${source}/${i}`, title: `Telemetry ${i}`,
      bodyText: "A robot research report", bodyStatus: "ok", publishedAt: new Date(), via: "fetch" });
    ids.push(articleId);
  }
  const [blocked, lowScore, released] = ids;
  for (const id of ids) {
    await sql`INSERT INTO analyses (article_id, input_revision, origin, relevance, score, selected)
      VALUES (${id!}, 1, 'rule', 'pass', 80, true)`;
  }
  await sql`INSERT INTO analyses (article_id, input_revision, origin, relevance, selected)
    VALUES (${blocked!}, 1, 'rule', 'block', false)`;
  for (const id of [lowScore!, released!]) {
    await sql`INSERT INTO publications (article_id, visibility, eligible, selected, title, source_id, channel, url,
      discovered_at, timeline_at, sort_at, score, visible_after)
      VALUES (${id}, 'public', true, ${id === released}, 'Test publication', ${source}, 'news', 'https://example.org/paper',
        now(), now(), now(), ${id === released ? 80 : 20}, ${id === released ? new Date() : null})`;
  }
  const [state] = await sql`SELECT (SELECT count(*) FROM receipts) AS receipts, (SELECT count(*) FROM pgboss.job) AS jobs`;
  const snapshot = await workersOverview();
  assert.equal(snapshot.summary.discovered - before.summary.discovered, 3);
  assert.equal(snapshot.summary.analyzed - before.summary.analyzed, 3);
  assert.equal(snapshot.summary.blocked - before.summary.blocked, 1);
  assert.equal(snapshot.summary.passed - before.summary.passed, 2);
  assert.equal(snapshot.items.find(i => i.id === lowScore)?.listed, false);
  assert.equal(snapshot.items.find(i => i.id === released)?.released, true);
  assert.equal(snapshot.throughput.length, 24);
  const [afterRead] = await sql`SELECT (SELECT count(*) FROM receipts) AS receipts, (SELECT count(*) FROM pgboss.job) AS jobs`;
  assert.deepEqual(afterRead, state);
});
