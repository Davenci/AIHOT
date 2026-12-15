import { useCallback, useEffect, useRef, useState } from "react";
import type { WorkersOverview } from "@aihot/contracts/workers";

const refreshMs = 10_000;

/** One in-flight read at a time; hidden tabs stop polling, and errors retain the last known snapshot. */
export function useWorkers(initial: WorkersOverview) {
  const [snapshot, setSnapshot] = useState(initial);
  const [paused, setPaused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    if (controller.current) return;
    const request = new AbortController();
    controller.current = request;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/workers", {
        cache: "no-store", credentials: "same-origin",
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(15_000)]),
      });
      if (!res.ok) throw new Error(res.status === 401 ? "登录已过期，请重新登录后台" : "状态读取失败，当前显示上次成功数据");
      const next = await res.json() as WorkersOverview;
      if (!request.signal.aborted) { setSnapshot(next); setError(null); }
    } catch (e) {
      if (!request.signal.aborted) setError(e instanceof Error ? e.message : "读取失败");
    } finally {
      if (!request.signal.aborted) setBusy(false);
      controller.current = null;
    }
  }, []);
  useEffect(() => {
    if (paused) return;
    const visibleRefresh = () => { if (document.visibilityState === "visible") void refresh(); };
    const timer = setInterval(visibleRefresh, refreshMs);
    document.addEventListener("visibilitychange", visibleRefresh);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", visibleRefresh); };
  }, [paused, refresh]);
  useEffect(() => () => controller.current?.abort(), []);
  return { snapshot, paused, setPaused, busy, error, refresh };
}
