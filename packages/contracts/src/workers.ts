import type { AdminRuns } from "./admin.ts";

/** Private, read-only worker telemetry. Counts describe the trailing 24 hours. */
export interface WorkersOverview {
  runs: AdminRuns;
  switches: { collect: boolean; models: boolean };
  policy: { thresholds: Record<string, number>; browseFloor: number };
  summary: {
    sources: number; healthy: number; degraded: number; failing: number;
    fetched: number; fetchFailed: number; discovered: number;
    analyzed: number; blocked: number; passed: number; selected: number;
    latestFetch: string | null; latestDiscovery: string | null;
    latestPublic: string | null; latestSelected: string | null;
  };
  throughput: Array<{ at: string; fetched: number; discovered: number }>;
  steps: Array<{ purpose: string; status: string; count: number; latest: string }>;
  items: Array<{
    id: string; title: string; source: string; discoveredAt: string;
    processing: string; body: string; grouping: string | null;
    relevance: string | null; score: number | null; selected: boolean | null;
    eligible: boolean; visibility: string | null; listed: boolean; released: boolean; error: string | null;
  }>;
}
