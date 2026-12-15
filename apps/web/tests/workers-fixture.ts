import type { WorkersOverview } from "@aihot/contracts/workers";

const at = "2026-11-23T02:00:00.000Z" as WorkersOverview["runs"]["checkedAt"];

export function workersFixture(): WorkersOverview {
  return {
    switches: { collect: true, models: true },
    policy: { thresholds: { T1: 60, T1_5: 65, T2: 76 }, browseFloor: 40 },
    summary: { sources: 24, healthy: 22, degraded: 0, failing: 2, fetched: 518, fetchFailed: 17,
      discovered: 16, analyzed: 16, blocked: 16, passed: 0, selected: 0,
      latestFetch: at, latestDiscovery: at, latestPublic: "2026-11-21T20:44:00.000Z", latestSelected: "2026-11-20T05:00:00.000Z" },
    runs: { checkedAt: at, processes: [{ role: "worker", pid: 1, host: "test-worker", release: "fixture", startedAt: at, at, alive: true }],
      jobs: [{ job: "reports.compose", started_at: at, finished_at: at, status: "failed", error: "daily: nothing judged in its window", failed_24h: 2, runs_24h: 48 }],
      timeline: [{ id: 1, job: "sources.schedule", started_at: at, finished_at: at, status: "ok", error: null }],
      queues: [], failedJobs: [], grouping: { waiting: 0, needsAttention: 0, items: [] }, lagging: [{ id: "rss-test", name: "测试异常信源", kind: "rss", health: "failing", fail_count: 5, last_ok_at: null, last_fetch_at: at, next_fetch_at: at, interval_minutes: 60, last_error: "DNS lookup failed" }],
      receipts: { counts: { completed: 16 }, issues: [] }, deliveries: [], errors: [], retrying: { count: 0, next: null }, ingest: [],
    },
    throughput: Array.from({ length: 24 }, (_, i) => ({ at: new Date(Date.parse(at) - (23 - i) * 3600_000).toISOString(), fetched: i % 5 === 0 ? 15 : 24, discovered: i === 20 ? 16 : 0 })),
    steps: [{ purpose: "prefilter_article", status: "completed", count: 16, latest: at }],
    items: [{ id: "fixture-blocked", title: "通用软件更新，与具身智能无关", source: "测试信源", discoveredAt: at, processing: "blocked", body: "ok", grouping: "pending", relevance: "block", score: null, selected: false, eligible: false, visibility: "public", listed: false, released: false, error: null }],
  };
}
