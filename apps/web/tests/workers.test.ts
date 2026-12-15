import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium, expect } from "@playwright/test";
import { fakeApi, startWebServer, visit } from "./web-server.ts";
import { workersFixture } from "./workers-fixture.ts";
import { mkdir } from "node:fs/promises";
import { itemStage } from "../app/features/workers/state.ts";

test("worker stages distinguish rejection, release, deduplication and errors", () => {
  const base = workersFixture().items[0]!;
  assert.equal(itemStage(base).label, "预筛拦截");
  assert.equal(itemStage({ ...base, processing: "failed", error: "unknown result" }).tone, "bad");
  assert.equal(itemStage({ ...base, processing: "analyzed", relevance: "pass", selected: true, grouping: "pending" }).phase, 4);
  assert.equal(itemStage({ ...base, processing: "analyzed", relevance: "pass", listed: true }).label, "全部动态可见");
  assert.equal(itemStage({ ...base, processing: "analyzed", relevance: "pass", released: true }).label, "已发布精选");
});

test("workers page protects server-rendered telemetry and never caches it", async () => {
  const api = fakeApi((url, res, req) => {
    if (url.pathname !== "/api/admin/workers") return;
    if (req.headers.cookie !== "fixture=session") { res.statusCode = 401; return { error: "unauthorized" }; }
    return workersFixture();
  });
  const web = await startWebServer(api);
  try {
    const denied = await fetch(web.origin + "/workers", { redirect: "manual" });
    assert.equal(denied.status, 302);
    assert.match(denied.headers.get("location")!, /return=%2Fworkers/);
    assert.doesNotMatch(await denied.text(), /test-worker|DNS lookup failed/);
    const allowed = await fetch(web.origin + "/workers", { headers: { cookie: "fixture=session" } });
    assert.equal(allowed.status, 200);
    assert.match(allowed.headers.get("cache-control")!, /private.*no-store/);
    assert.match(await allowed.text(), /核验与审批/);
    const loader = await fetch(web.origin + "/workers.data", { redirect: "manual" });
    assert.doesNotMatch(await loader.text(), /test-worker|DNS lookup failed/);
  } finally { await web.stop(); }
});

test("workers monitor refreshes actual data, handles expiry, pauses and fits mobile", async () => {
  let reads = 0;
  let expired = false;
  const api = fakeApi(url => {
    if (url.pathname === "/api/admin/workers") { reads++; return workersFixture(); }
  });
  const web = await startWebServer(api);
  const browser = await chromium.launch(process.env.WORKERS_BROWSER_EXECUTABLE ? { executablePath: process.env.WORKERS_BROWSER_EXECUTABLE } : { channel: "chromium" });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" });
    await page.clock.install();
    await page.route("**/api/admin/workers", async route => {
      reads++;
      const snapshot = workersFixture();
      snapshot.summary.discovered = 19;
      snapshot.runs.queues = [{ name: "content.analyze", state: "active", n: 2, oldest: snapshot.runs.checkedAt }];
      await route.fulfill({ status: expired ? 401 : 200, contentType: "application/json", body: JSON.stringify(expired ? {} : snapshot) });
    });
    await visit(page, web.origin + "/workers");
    await expect(page.getByText("在线 · 等待任务", { exact: true })).toBeVisible();
    await expect(page.getByText("预筛拦截", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "立即刷新", exact: true }).click();
    await expect(page.getByText("正在处理", { exact: true })).toBeVisible();
    const before = reads;
    await page.clock.fastForward(10_100);
    await expect.poll(() => reads).toBeGreaterThan(before);
    await expect(page.getByRole("button", { name: "立即刷新", exact: true })).toBeEnabled();
    await page.getByRole("button", { name: "暂停刷新", exact: true }).click();
    const pausedReads = reads;
    await page.clock.fastForward(30_000);
    assert.equal(reads, pausedReads);
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await mkdir(".workers-verification", { recursive: true });
      await page.screenshot({ path: `.workers-verification/workers-${width}.png`, fullPage: true });
    }
    await page.emulateMedia({ colorScheme: "dark" });
    await page.evaluate(() => { localStorage.setItem("theme", "dark"); document.documentElement.classList.add("dark"); document.documentElement.setAttribute("data-theme", "dark"); });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.screenshot({ path: ".workers-verification/workers-dark.png", fullPage: true });
    expired = true;
    await page.getByRole("button", { name: "立即刷新", exact: true }).click();
    await expect(page.getByText("登录已过期，请重新登录后台")).toBeVisible();
    await expect(page.getByText("数据已过期", { exact: true })).toBeVisible();
    await visit(page, web.origin + "/more");
    await expect(page.locator('a[href="/workers"]').filter({ visible: true }).first()).toBeVisible();
  } finally { await browser.close(); await web.stop(); }
});
