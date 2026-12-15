// Failure mode: WeChat's in-app browser cannot save downloads, so the article offers "复制 Markdown" there
// instead; it copied with the async clipboard, which that browser does not have, and always failed.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { chromium, expect, webkit } from "@playwright/test";
import { fakeApi, feedItem, itemDetail, FIXTURE_AT, startWebServer, visit, type WebServer } from "./web-server.ts";

const markdown = "# 复制检查\n\n固定正文";

test("article actions support keyboard navigation and return focus on Escape", async () => {
  const api = fakeApi((url, res) => {
    if (url.pathname === "/api/site/items/keyboard-menu") return itemDetail({ id: "keyboard-menu", title: "键盘菜单检查" });
    if (url.pathname === "/items/keyboard-menu/markdown") {
      res.setHeader("Content-Type", "text/markdown; charset=utf-8");
      return res.end(markdown);
    }
  });
  const browser = await chromium.launch({ channel: "chromium" });
  let web: WebServer | undefined;
  try {
    web = await startWebServer(api);
    const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
    await visit(page, web.origin + "/items/keyboard-menu");
    const trigger = page.getByRole("button", { name: "更多操作", exact: true }).filter({ visible: true });
    const first = page.getByRole("menuitem", { name: "分享链接", exact: true });
    const second = page.getByRole("menuitem", { name: "生成分享海报", exact: true });
    const last = page.getByRole("menuitem", { name: "导出 Markdown", exact: true });
    await trigger.press("Enter");
    await expect(first).toBeFocused();
    await first.press("ArrowDown");
    await expect(second).toBeFocused();
    await second.press("End");
    await expect(last).toBeFocused();
    await last.press("ArrowDown");
    await expect(first).toBeFocused();
    await first.press("ArrowUp");
    await expect(last).toBeFocused();
    await last.press("Home");
    await expect(first).toBeFocused();
    await first.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await trigger.press("ArrowUp");
    await expect(last).toBeFocused();
    await last.press("Shift+Tab");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await trigger.press("Space");
    await expect(first).toBeFocused();
    await first.press("Tab");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(trigger).not.toBeFocused();
    await trigger.click();
    await expect(first).toBeFocused();
    await page.getByRole("heading", { name: "键盘菜单检查", exact: true }).click();
    await expect(page.getByRole("menu")).toHaveCount(0);
    await trigger.press("ArrowDown");
    await expect(first).toBeFocused();
    await first.press("ArrowUp");
    await expect(last).toBeFocused();
    const download = page.waitForEvent("download");
    await last.press("Enter");
    assert.equal(await readFile((await (await download).path())!, "utf8"), markdown);
    await expect(trigger).toBeFocused();
    await trigger.press("Enter");
    await first.press("ArrowDown");
    await second.press("Enter");
    const poster = page.getByRole("dialog", { name: "分享海报", exact: true });
    await expect(poster).toBeVisible();
    await poster.getByRole("button", { name: "关闭", exact: true }).click();
    await expect(poster).toHaveCount(0);
    await expect(trigger).toBeFocused();
  } finally {
    await browser.close();
    await web?.stop();
  }
});

// Safari does not focus a button when it is pressed, so pressing the open menu's trigger takes focus to nothing.
test("in Safari, pressing the trigger of an open menu closes it", async () => {
  const api = fakeApi((url) => {
    if (url.pathname === "/api/site/items/safari-menu") return itemDetail({ id: "safari-menu", title: "菜单检查" });
  });
  const browser = await webkit.launch();
  let web: WebServer | undefined;
  try {
    web = await startWebServer(api);
    const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
    await visit(page, web.origin + "/items/safari-menu");
    const trigger = page.getByRole("button", { name: "更多操作", exact: true }).filter({ visible: true });
    await trigger.click();
    await expect(page.getByRole("menuitem", { name: "分享链接", exact: true })).toBeFocused();
    await trigger.click();
    await expect(page.getByRole("menu")).toHaveCount(0);
  } finally {
    await browser.close();
    await web?.stop();
  }
});

test("in WeChat, 复制 Markdown copies the article without the async clipboard", async () => {
  const api = fakeApi((url, res) => {
    if (url.pathname === "/api/site/items/wechat-copy") return itemDetail({ id: "wechat-copy", title: "复制检查" });
    if (url.pathname === "/items/wechat-copy/markdown") {
      res.setHeader("Content-Type", "text/markdown; charset=utf-8");
      return res.end(markdown);
    }
  });
  const browser = await chromium.launch({ channel: "chromium" });
  let web: WebServer | undefined;
  try {
    web = await startWebServer(api);
    const context = await browser.newContext({
      viewport: { width: 1366, height: 900 },
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.50",
    });
    // As in WeChat: no async clipboard; a selection copy works, and what it copied is kept for the test.
    await context.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, "clipboard", { get: () => undefined });
      document.execCommand = (command: string) => {
        if (command !== "copy") return false;
        (window as { copied?: string }).copied = (document.activeElement as HTMLTextAreaElement | null)?.value;
        return true;
      };
    });
    const page = await context.newPage();
    await visit(page, web.origin + "/items/wechat-copy");
    await page.getByRole("button", { name: "更多操作" }).filter({ visible: true }).click();
    await page.getByRole("menuitem", { name: "复制 Markdown" }).click();
    await expect(page.getByRole("status")).toHaveText("Markdown 已复制");
    assert.equal(await page.evaluate(() => (window as { copied?: string }).copied), markdown);
  } finally {
    await browser.close();
    await web?.stop();
  }
});


test("feed cards expose real original links and verified institutions on desktop and phone", async () => {
  const original = "https://paper-source.example/abs/2611.21919";
  const evidenceUrl = "https://paper-source.example/html/2611.21919";
  const verified = feedItem({ id: "paper-credit", title: "机构署名检查", category: "paper", links: { original },
    paperAttribution: { institutions: ["Stanford University"], evidenceUrl, checkedAt: FIXTURE_AT, status: "verified" } });
  const unknown = feedItem({ id: "paper-unknown", title: "机构缺失检查", category: "paper", links: { original: "https://paper-source.example/unknown" } });
  const publisher = feedItem({ id: "paper-publisher", title: "官方发布方检查", category: "paper", links: { original: "https://research.google/blog/paper" },
    paperPublisher: { name: "Google Research", evidenceUrl: "https://research.google/blog/paper", kind: "official" } });
  const unavailable = feedItem({ id: "paper-unavailable", title: "原文读取失败", category: "paper", links: { original: "https://paper-source.example/abs/2611.11111" },
    paperAttribution: { institutions: [], evidenceUrl: "https://paper-source.example/html/2611.11111", checkedAt: FIXTURE_AT, status: "unavailable" } });
  const api = fakeApi(url => url.pathname === "/api/site/items/paper-credit" ? itemDetail({ ...verified, x: null, originalTitle: "Paper", readingMode: "summary-only" }) : url.pathname === "/api/site/pool" ? {
    filters: { channel: "all", category: null, tag: null, q: null, tab: "time" },
    items: [verified, unknown, publisher, unavailable], page: 1, pageCount: 1, total: 4, todayCount: 4, freshness: FIXTURE_AT,
  } : undefined);
  const browser = await chromium.launch({ channel: "chromium" });
  let web: WebServer | undefined;
  try {
    web = await startWebServer(api);
    for (const width of [1366, 390]) {
      const context = await browser.newContext({ viewport: { width, height: 900 } });
      await context.route("https://paper-source.example/**", route => route.fulfill({ contentType: "text/plain", body: "Original paper" }));
      const page = await context.newPage();
      await visit(page, web.origin + "/all");
      const card = page.locator('article[data-item-id="paper-credit"]');
      await expect(card.getByText("机构：斯坦福大学", { exact: true })).toBeVisible();
      await expect(card.getByRole("link", { name: "核验署名" })).toHaveAttribute("href", evidenceUrl);
      await expect(page.locator('article[data-item-id="paper-unknown"]').getByText("作者机构：尚未核验", { exact: true })).toBeVisible();
      await expect(page.locator('article[data-item-id="paper-publisher"]').getByText("官方发布方：Google Research", { exact: true })).toBeVisible();
      await expect(page.locator('article[data-item-id="paper-publisher"]')).not.toContainText("机构：待核实");
      await expect(page.locator('article[data-item-id="paper-unavailable"]').getByText("作者机构：原文暂时无法读取", { exact: true })).toBeVisible();
      const link = card.getByRole("link", { name: "查看原文", exact: true });
      await expect(link).toHaveAttribute("href", original);
      const opened = context.waitForEvent("page");
      await link.click();
      const popup = await opened;
      await popup.waitForLoadState();
      assert.equal(popup.url(), original, "card overlay must not intercept the original link");
      assert.equal(new URL(page.url()).pathname, "/all", "opening the source keeps the feed in place");
      await visit(page, web.origin + "/items/paper-credit");
      await expect(page.getByText("机构：斯坦福大学", { exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: "核验署名" })).toHaveAttribute("href", evidenceUrl);
      await context.close();
    }
  } finally { await browser.close(); await web?.stop(); }
});


test("phone preview opens the original while the full article response is still pending", async () => {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  const original = "https://paper-source.example/preview-original";
  const item = feedItem({ id: "pending-original", title: "正在加载的论文", links: { original } });
  const api = fakeApi(async url => {
    if (url.pathname === "/api/site/pool") return { filters: { channel: "all", category: null, tag: null, q: null, tab: "time" }, items: [item], page: 1, pageCount: 1, total: 1, todayCount: 1, freshness: FIXTURE_AT };
    if (url.pathname === "/api/site/items/pending-original") { await pending; return itemDetail({ ...item, x: null }); }
  });
  const browser = await chromium.launch({ channel: "chromium" });
  let web: WebServer | undefined;
  try {
    web = await startWebServer(api);
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.route("https://paper-source.example/**", route => route.fulfill({ contentType: "text/plain", body: "Original paper" }));
    const page = await context.newPage();
    await visit(page, web.origin + "/all");
    await page.getByRole("link", { name: item.title, exact: true }).click();
    const originalLink = page.getByRole("navigation", { name: "阅读工具" }).getByRole("link", { name: "查看原文", exact: true });
    await expect(originalLink).toBeVisible();
    await expect(originalLink).toHaveAttribute("href", original);
    const opened = context.waitForEvent("page");
    await originalLink.click();
    const popup = await opened;
    await popup.waitForLoadState();
    assert.equal(popup.url(), original);
    release();
    await context.close();
  } finally { release(); await browser.close(); await web?.stop(); }
});
