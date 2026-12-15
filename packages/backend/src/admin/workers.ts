// Administrator-only telemetry. Reading this module never enqueues work or invokes a model.
import type { BeforeJson } from "@aihot/contracts/admin";
import type { WorkersOverview } from "@aihot/contracts/workers";
import { config } from "../config.ts";
import { sql } from "../db.ts";
import { runsOverview } from "./runs.ts";
import { SELECTION } from "@aihot/industry/selection";
import { browsedCondition, selectedCondition } from "../publication/scope.ts";

type Snapshot = BeforeJson<WorkersOverview>;

export async function workersOverview(): Promise<Snapshot> {
  const now = new Date();
  const [runs, [sources], [fetches], [articles], [latest], throughput, steps, items] = await Promise.all([
    runsOverview(),
    sql<Array<Pick<Snapshot["summary"], "sources" | "healthy" | "degraded" | "failing">>>`
      SELECT count(*)::int AS sources,
        count(*) FILTER (WHERE health = 'ok')::int AS healthy,
        count(*) FILTER (WHERE health = 'degraded')::int AS degraded,
        count(*) FILTER (WHERE health = 'failing')::int AS failing
      FROM sources WHERE enabled`,
    sql<Array<Pick<Snapshot["summary"], "fetched" | "fetchFailed">>>`
      SELECT count(*) FILTER (WHERE status = 'ok')::int AS fetched,
        count(*) FILTER (WHERE status = 'failed')::int AS "fetchFailed"
      FROM fetch_runs WHERE started_at >= now() - interval '24 hours'`,
    sql<Array<Pick<Snapshot["summary"], "discovered" | "analyzed" | "blocked" | "passed" | "selected">>>`
      SELECT count(*)::int AS discovered,
        count(a.id)::int AS analyzed,
        count(*) FILTER (WHERE a.relevance = 'block')::int AS blocked,
        count(*) FILTER (WHERE a.relevance IN ('pass', 'unknown'))::int AS passed,
        count(*) FILTER (WHERE ${selectedCondition(now)})::int AS selected
      FROM articles i
      LEFT JOIN LATERAL (SELECT id, relevance FROM analyses WHERE article_id = i.id
        AND input_revision = i.revision ORDER BY id DESC LIMIT 1) a ON true
      LEFT JOIN publications p ON p.article_id = i.id
      WHERE i.discovered_at >= now() - interval '24 hours'`,
    sql<Array<Pick<Snapshot["summary"], "latestFetch" | "latestDiscovery" | "latestPublic" | "latestSelected">>>`
      SELECT (SELECT max(last_ok_at) FROM sources WHERE enabled) AS "latestFetch",
        (SELECT max(discovered_at) FROM articles) AS "latestDiscovery",
        (SELECT max(p.discovered_at) FROM publications p WHERE ${browsedCondition(now)}) AS "latestPublic",
        (SELECT max(p.discovered_at) FROM publications p WHERE ${selectedCondition(now)}) AS "latestSelected"`,
    sql<Snapshot["throughput"]>`
      SELECT hour AS at, count(f.id) FILTER (WHERE f.status = 'ok')::int AS fetched,
        coalesce(sum(f.new_count), 0)::int AS discovered
      FROM generate_series(date_trunc('hour', now()) - interval '23 hours', date_trunc('hour', now()), interval '1 hour') hour
      LEFT JOIN fetch_runs f ON f.started_at >= hour AND f.started_at < hour + interval '1 hour'
      GROUP BY hour ORDER BY hour`,
    sql<Snapshot["steps"]>`
      SELECT purpose, status, count(*)::int AS count, max(created_at) AS latest FROM receipts
      WHERE service = 'llm' AND created_at >= now() - interval '24 hours'
      GROUP BY purpose, status ORDER BY purpose, status`,
    sql<Snapshot["items"]>`
      SELECT i.id, coalesce(p.title, i.title) AS title, s.name AS source, i.discovered_at AS "discoveredAt",
        i.processing_state AS processing, i.body_status AS body, i.grouping_status AS grouping,
        a.relevance, a.score, a.selected, coalesce(p.eligible, false) AS eligible, p.visibility,
        coalesce(${browsedCondition(now)}, false) AS listed,
        coalesce(${selectedCondition(now)}, false) AS released,
        left(coalesce(i.processing_error, i.grouping_error), 240) AS error
      FROM (SELECT * FROM articles ORDER BY discovered_at DESC LIMIT 20) i
      JOIN sources s ON s.id = i.source_id
      LEFT JOIN LATERAL (SELECT relevance, score, selected FROM analyses WHERE article_id = i.id
        AND input_revision = i.revision ORDER BY id DESC LIMIT 1) a ON true
      LEFT JOIN publications p ON p.article_id = i.id
      ORDER BY i.discovered_at DESC`,
  ]);
  return {
    runs,
    switches: { collect: process.env.COLLECT_ENABLED === "true", models: config.modelCallsEnabled },
    policy: { thresholds: SELECTION.thresholds, browseFloor: SELECTION.browseFloor },
    summary: { ...sources!, ...fetches!, ...articles!, ...latest! },
    throughput, steps, items,
  };
}
